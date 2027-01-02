//! Shared helpers for sleeves.
use crate::data::panel::Panel;
use crate::engine::Targets;
use chrono::Datelike;
use std::collections::HashSet;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Freq { Week, Month }

/// Indices of the last trading day of each ISO week / calendar month.
///
/// The panel's last day counts as a period end in a backtest (the sample ends there). In live
/// use the panel knows the next session, and the last day counts only if that session starts a
/// new period; otherwise the strategy would rebalance every day.
pub fn period_ends(p: &Panel, freq: Freq) -> Vec<usize> {
    let key = |d: chrono::NaiveDate| match freq {
        Freq::Week => { let w = d.iso_week(); (w.year(), w.week()) }
        Freq::Month => (d.year(), d.month()),
    };
    let t = p.t();
    (0..t)
        .filter(|&i| {
            if i + 1 < t { return key(p.dates[i]) != key(p.dates[i + 1]); }
            p.next_session.is_none_or(|nx| key(p.dates[i]) != key(nx))
        })
        .collect()
}

/// Excess total return from t-lookback to t-skip over the compounded risk-free rate.
pub fn excess_return(p: &Panel, c: usize, t: usize, lookback: usize, skip: usize) -> f64 {
    if t < lookback { return f64::NAN; }
    let a = p.tr.get(t - lookback, c);
    let b = p.tr.get(t - skip, c);
    if !(a > 0.0 && b.is_finite()) { return f64::NAN; }
    let rf: f64 = p.rf[(t - lookback + 1)..=(t - skip)].iter().map(|r| 1.0 + r).product::<f64>() - 1.0;
    b / a - 1.0 - rf
}

/// Cap single weights at `cap`, redistributing the excess pro rata among uncapped names.
pub fn cap_weights(w: &mut [f64], cap: f64) {
    let total: f64 = w.iter().sum();
    let k = w.iter().filter(|x| **x > 0.0).count();
    if total <= 0.0 { return; }
    if cap * (k as f64) < total - 1e-12 {
        for x in w.iter_mut() { *x = x.min(cap); }
        return;
    }
    for _ in 0..50 {
        let excess: f64 = w.iter().filter(|x| **x > cap + 1e-12).map(|x| x - cap).sum();
        if excess <= 1e-12 { break; }
        for x in w.iter_mut() { if *x > cap { *x = cap; } }
        let free: f64 = w.iter().filter(|x| **x > 0.0 && **x < cap).sum();
        if free <= 0.0 { break; }
        for x in w.iter_mut() { if *x > 0.0 && *x < cap { *x += excess * *x / free; } }
    }
}

/// Keep holdings while their percentile >= exit; add names with percentile >= enter.
/// If more than `max_names` qualify, keep the best-scored ones.
pub fn hysteresis_select(pct: &[f64], held: &HashSet<usize>, enter: f64, exit: f64, max_names: usize) -> HashSet<usize> {
    let mut sel: Vec<usize> = (0..pct.len())
        .filter(|&c| pct[c].is_finite() && (pct[c] >= enter || (held.contains(&c) && pct[c] >= exit)))
        .collect();
    if sel.len() > max_names {
        // incumbents get a small tie-break bonus to limit churn
        sel.sort_by(|&a, &b| {
            let sa = pct[a] + if held.contains(&a) { 0.02 } else { 0.0 };
            let sb = pct[b] + if held.contains(&b) { 0.02 } else { 0.0 };
            sb.partial_cmp(&sa).unwrap()
        });
        sel.truncate(max_names.max(1));
    }
    sel.into_iter().collect()
}

/// Frictionless daily returns of holding `targets` (weights set at t-1 earn the return at t).
pub fn paper_returns(p: &Panel, rets: &crate::mat::Mat, targets: &Targets) -> Vec<f64> {
    let mut out = vec![0.0; p.t()];
    let mut cur: Option<&Vec<f64>> = None;
    for t in 0..p.t() {
        if let Some(w) = cur {
            let mut s = 0.0;
            for (c, x) in w.iter().enumerate() {
                if *x != 0.0 && x.is_finite() {
                    let r = rets.get(t, c);
                    if r.is_finite() { s += x * r; }
                }
            }
            out[t] = s;
        }
        if let Some(w) = targets.rows.get(&t) { cur = Some(w); }
    }
    out
}
