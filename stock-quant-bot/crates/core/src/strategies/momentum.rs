//! Cross-sectional stock momentum on the point-in-time S&P 500.
//!
//! Evidence: Jegadeesh & Titman (1993); Blitz, Huij & Martens (2011) residual momentum;
//! George & Hwang (2004) 52-week high; Daniel & Moskowitz (2016) momentum crashes.
//! Construction per research/01 section 2:
//!   score = mean of cross-sectional z-scores of (a) 12-1 month total return,
//!           (b) residual momentum: CAPM residuals vs SPY on 36 "months" of 21 days,
//!               sum of residuals over months t-12..t-2 / residual stdev,
//!           (c) close / 52-week high.
//!   Long-only; buy in the top 10%, hold until it drops below the top 25%; equal weight,
//!   max 5% a name. Four tranches rebalance on staggered weeks (each monthly).
//!   Panic rule: SPY 24-month return < 0 and 126-day vol in its top historical quintile
//!   -> run the sleeve at 50%.
//! Filters: index member that day, as-traded price >= $5, 60-day median $ volume >= $20M,
//! >= 252 days of history. `max_names` caps holdings so small accounts can still trade.
use super::common::{cap_weights, hysteresis_select, period_ends, Freq};
use crate::data::panel::Panel;
use crate::engine::Targets;
use crate::mat::{rank_pct, rolling, rolling_max, zscore, Mat};
use std::collections::HashSet;

pub const MONTH: usize = 21;

#[derive(Clone, Debug)]
pub struct MomentumParams {
    pub enter: f64,
    pub exit: f64,
    pub cap: f64,
    pub tranches: usize,
    pub panic: bool,
    pub max_names: usize,
}

impl Default for MomentumParams {
    fn default() -> Self { MomentumParams { enter: 0.90, exit: 0.75, cap: 0.05, tranches: 4, panic: true, max_names: 1000 } }
}

/// Liquidity/universe filter shared by the stock sleeves: [col][row].
pub fn stock_filter(p: &Panel) -> Vec<Vec<bool>> {
    let dv = p.close.zip_map(&p.volume, |c, v| c * v);
    let med = dv.map_cols(|x| rolling(x, 60, 40, median));
    (0..p.n()).map(|c| {
        if p.is_etf[c] { return vec![false; p.t()]; }
        let mut seen = 0usize;
        (0..p.t()).map(|r| {
            if p.tr.get(r, c).is_finite() { seen += 1; }
            p.eligible[c][r] && p.raw_close.get(r, c) >= 5.0 && med.get(r, c) >= 20e6 && seen >= 252
        }).collect()
    }).collect()
}

fn median(s: &[f64]) -> f64 {
    let mut v = s.to_vec();
    v.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let n = v.len();
    if n % 2 == 1 { v[n / 2] } else { 0.5 * (v[n / 2 - 1] + v[n / 2]) }
}

/// Residual momentum for all stocks at date index t (NaN where not computable).
pub fn residual_momentum(p: &Panel, t: usize, mkt: usize, months: usize) -> Vec<f64> {
    let mut out = vec![f64::NAN; p.n()];
    if t < MONTH * months { return out; }
    let idx: Vec<usize> = (0..=months).map(|k| t - MONTH * (months - k)).collect();
    let rm: Vec<f64> = (1..idx.len()).map(|k| p.tr.get(idx[k], mkt) / p.tr.get(idx[k - 1], mkt) - 1.0).collect();
    if rm.iter().any(|x| !x.is_finite()) { return out; }
    let mx = rm.iter().sum::<f64>() / months as f64;
    let sxx: f64 = rm.iter().map(|x| (x - mx) * (x - mx)).sum();
    for c in 0..p.n() {
        if p.is_etf[c] { continue; }
        let r: Vec<f64> = (1..idx.len()).map(|k| p.tr.get(idx[k], c) / p.tr.get(idx[k - 1], c) - 1.0).collect();
        if r.iter().any(|x| !x.is_finite()) { continue; }
        let my = r.iter().sum::<f64>() / months as f64;
        let sxy: f64 = rm.iter().zip(&r).map(|(x, y)| (x - mx) * (y - my)).sum();
        let beta = sxy / sxx;
        let a = my - beta * mx;
        let resid: Vec<f64> = rm.iter().zip(&r).map(|(x, y)| y - a - beta * x).collect();
        let sd = (resid.iter().map(|e| e * e).sum::<f64>() / (months as f64 - 2.0)).sqrt();
        let mom: f64 = resid[months - 12..months - 1].iter().sum();
        if sd > 0.0 { out[c] = mom / sd; }
    }
    out
}

pub fn momentum_scores(p: &Panel, t: usize, filt: &[Vec<bool>], hi52: &Mat, mkt: usize) -> Vec<f64> {
    let n = p.n();
    let r12: Vec<f64> = (0..n).map(|c| {
        if !filt[c][t] || t < 12 * MONTH { return f64::NAN; }
        let a = p.tr.get(t - 12 * MONTH, c);
        let b = p.tr.get(t - MONTH, c);
        if a > 0.0 && b.is_finite() { b / a - 1.0 } else { f64::NAN }
    }).collect();
    let hi: Vec<f64> = (0..n).map(|c| if filt[c][t] { p.close.get(t, c) / hi52.get(t, c) } else { f64::NAN }).collect();
    let res: Vec<f64> = residual_momentum(p, t, mkt, 36).into_iter().enumerate()
        .map(|(c, v)| if filt[c][t] { v } else { f64::NAN }).collect();
    let comps = [zscore(&r12, 3.0), zscore(&res, 3.0), zscore(&hi, 3.0)];
    (0..n).map(|c| {
        if !filt[c][t] { return f64::NAN; }
        let v: Vec<f64> = comps.iter().map(|z| z[c]).filter(|x| x.is_finite()).collect();
        if v.is_empty() { f64::NAN } else { v.iter().sum::<f64>() / v.len() as f64 }
    }).collect()
}

/// Daniel-Moskowitz "panic" regime flag per date.
pub fn panic_state(p: &Panel, mkt: usize) -> Vec<bool> {
    let m = p.tr.col(mkt);
    let rets = crate::mat::pct_change(m, 1);
    let vol = crate::mat::rolling_std(&rets, 126, 100);
    let mut hist: Vec<f64> = Vec::new();
    (0..p.t()).map(|t| {
        let r24 = if t >= 24 * MONTH && m[t - 24 * MONTH] > 0.0 { m[t] / m[t - 24 * MONTH] - 1.0 } else { f64::NAN };
        let v = vol[t];
        let flag = if v.is_finite() && hist.len() >= 504 {
            let mut h = hist.clone();
            h.sort_by(|a, b| a.partial_cmp(b).unwrap());
            let q80 = h[((h.len() - 1) as f64 * 0.8) as usize];
            r24 < 0.0 && v > q80
        } else { false };
        if v.is_finite() { hist.push(v); }
        flag
    }).collect()
}

pub fn momentum(p: &Panel, prm: &MomentumParams) -> Targets {
    let mkt = p.col("SPY").expect("SPY needed");
    let filt = stock_filter(p);
    let hi52 = p.close.map_cols(|x| rolling_max(x, 252, 200));
    let panic = if prm.panic { panic_state(p, mkt) } else { vec![false; p.t()] };
    let tranches = if prm.max_names < 20 { 1 } else { prm.tranches.max(1) };
    let per_tranche = (prm.max_names as f64 / tranches as f64).ceil() as usize;
    let mut held: Vec<HashSet<usize>> = vec![HashSet::new(); tranches];
    let mut out = Targets::new(p.n());
    let weeks: Vec<usize> = period_ends(p, Freq::Week).into_iter().filter(|&t| t >= 260).collect();
    for (k, &t) in weeks.iter().enumerate() {
        let score = momentum_scores(p, t, &filt, &hi52, mkt);
        let pct = rank_pct(&score);
        if pct.iter().filter(|x| x.is_finite()).count() < 50 { continue; }
        let tr_id = k % tranches;
        held[tr_id] = hysteresis_select(&pct, &held[tr_id], prm.enter, prm.exit, per_tranche);
        for h in held.iter_mut() { h.retain(|c| pct[*c].is_finite()); }
        let mut w = vec![0.0; p.n()];
        for h in &held {
            if h.is_empty() { continue; }
            for &c in h { w[c] += 1.0 / (h.len() * tranches) as f64; }
        }
        let s: f64 = w.iter().sum();
        if s > 0.0 { for x in w.iter_mut() { *x /= s; } cap_weights(&mut w, prm.cap.max(1.0 / prm.max_names.max(1) as f64)); }
        if panic[t] { for x in w.iter_mut() { *x *= 0.5; } }
        out.set(t, w);
    }
    out
}
