//! Combine sleeves into one portfolio and apply risk overlays.
//!
//! 1. Each sleeve produces weights (sum <= 1).
//! 2. Sleeves are combined by equal risk contribution (Maillard, Roncalli & Teiletche 2010)
//!    on a Ledoit-Wolf (2004) shrunk covariance of trailing 252-day sleeve paper returns,
//!    each sleeve held between 10% and 60% of capital; re-estimated monthly to limit churn.
//! 3. Overlays (research/01, research/03):
//!    - index_filter: SPY >1% below its 200-day SMA for 2 closes -> stock sleeves at 50%,
//!      back to 100% after 2 closes >1% above.
//!    - vol_target: forecast = 0.5 EWMA(halflife 20) + 0.5 63-day realised vol of the
//!      pre-overlay portfolio; if forecast > 1.25 x 12% target, scale to target/forecast
//!      (floor 0.25). Scales down only.
//!    - drawdown_control (Grossman & Zhou 1993): exposure x clip((Dmax-DD)/(Dmax(1-DD)), 0.25, 1).
//! 4. Uninvested capital sits in the T-bill ETF (BIL) once it exists.
//!
//! Targets are issued weekly (last trading day of the week).
use super::common::{paper_returns, period_ends, Freq};
use super::momentum::MomentumParams;
use super::{benchmarks, lowvol, momentum, signals, trend};
use crate::data::panel::Panel;
use crate::data::universe::CASH_PROXY;
use crate::engine::Targets;
use crate::mat::Mat;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};

pub struct SleeveInfo {
    pub id: &'static str,
    pub name: &'static str,
    pub equity: bool,
    pub default_on: bool,
    pub description: &'static str,
}

pub const SLEEVES: &[SleeveInfo] = &[
    SleeveInfo { id: "trend_etf", name: "Asset-class trend", equity: false, default_on: true,
        description: "Trend following on 11 asset-class ETFs (US and foreign stocks, bonds, gold, commodities, real estate). Holds what is trending up, sized by volatility; checked weekly." },
    SleeveInfo { id: "momentum", name: "Stock momentum", equity: true, default_on: true,
        description: "S&P 500 stocks with the strongest 12-month, residual and 52-week-high momentum. Four staggered monthly tranches; a crash rule halves it in panics." },
    SleeveInfo { id: "lowvol", name: "Low-volatility stocks", equity: true, default_on: true,
        description: "The calmest fifth of S&P 500 stocks, weighted by inverse volatility; monthly. Aims for market-like returns with less risk." },
    SleeveInfo { id: "sector", name: "Sector momentum", equity: true, default_on: false,
        description: "Top 3 of 9 sector ETFs by 12-1 month return when it beats T-bills; monthly. Weaker evidence, so off by default." },
];

/// A sleeve the portfolio can hold: a built-in one, or a lab signal (or `a+b` combination)
/// traded as a top-quintile stock sleeve.
#[derive(Clone, Debug)]
pub struct Sleeve {
    pub id: String,
    pub name: String,
    pub equity: bool,
    pub default_on: bool,
    pub description: String,
    /// true for sleeves built from lab signals (`signals.rs`)
    pub lab: bool,
}

/// Built-in sleeves, then one sleeve per lab signal (all off by default).
pub fn all_sleeves() -> Vec<Sleeve> {
    let mut v: Vec<Sleeve> = SLEEVES.iter().map(|s| Sleeve {
        id: s.id.into(), name: s.name.into(), equity: s.equity, default_on: s.default_on, description: s.description.into(), lab: false,
    }).collect();
    v.extend(signals::SIGNALS.iter().map(|s| Sleeve {
        id: s.id.into(), name: s.name.into(), equity: true, default_on: false, lab: true,
        description: format!("{} Top 20% of the liquid S&P 500, monthly.", s.description),
    }));
    v
}

/// Display name for a sleeve id (lab combinations are named after their spec).
pub fn sleeve_name(id: &str) -> String {
    all_sleeves().into_iter().find(|s| s.id == id).map_or_else(|| format!("Lab: {id}"), |s| s.name)
}

pub struct OverlayInfo {
    pub id: &'static str,
    pub name: &'static str,
    pub default_on: bool,
    pub description: &'static str,
}

pub const OVERLAYS: &[OverlayInfo] = &[
    OverlayInfo { id: "index_filter", name: "Market trend filter", default_on: true,
        description: "Halves the stock sleeves while the S&P 500 is clearly below its 200-day average (2-day confirmation, 1% band)." },
    OverlayInfo { id: "vol_target", name: "Volatility cap", default_on: true,
        description: "Cuts exposure when forecast volatility runs well above 12% a year. Never adds leverage." },
    OverlayInfo { id: "drawdown_control", name: "Drawdown brake", default_on: false,
        description: "Scales exposure down as the portfolio falls from its peak (Grossman-Zhou, 25% limit). Off by default: it also slows recoveries." },
];

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct StrategyConfig {
    pub sleeves: BTreeMap<String, bool>,
    pub overlays: BTreeMap<String, bool>,
    pub vol_target: f64,
    pub dd_max: f64,
    pub sleeve_min: f64,
    pub sleeve_max: f64,
    pub use_cash_proxy: bool,
    /// Smallest position worth holding; caps the number of names for small accounts.
    pub min_position_value: f64,
    pub trend_target_vol: f64,
}

impl Default for StrategyConfig {
    fn default() -> Self {
        StrategyConfig {
            sleeves: SLEEVES.iter().map(|s| (s.id.to_string(), s.default_on)).collect(),
            overlays: OVERLAYS.iter().map(|s| (s.id.to_string(), s.default_on)).collect(),
            vol_target: 0.12, dd_max: 0.25, sleeve_min: 0.10, sleeve_max: 0.60, use_cash_proxy: true,
            min_position_value: 250.0, trend_target_vol: 0.10,
        }
    }
}

impl StrategyConfig {
    pub fn on(&self, id: &str) -> bool { self.sleeves.get(id).copied().unwrap_or(false) }
    pub fn overlay(&self, id: &str) -> bool { self.overlays.get(id).copied().unwrap_or(false) }
    /// Sleeves switched on, in registry order, then any `a+b` signal combinations.
    pub fn active(&self) -> Vec<Sleeve> {
        let mut v: Vec<Sleeve> = all_sleeves().into_iter().filter(|s| self.on(&s.id)).collect();
        for (k, on) in &self.sleeves {
            if *on && k.contains('+') && signals::parse(k).is_ok() {
                v.push(Sleeve { id: k.clone(), name: format!("Lab: {k}"), equity: true, default_on: false, lab: true,
                                description: format!("Combination of {k}, top 20%, monthly.") });
            }
        }
        v
    }
}

/// Cache of sleeve targets keyed by (sleeve id, max_names) so sweeps don't recompute.
#[derive(Default)]
pub struct SleeveCache {
    pub map: HashMap<(String, usize), Targets>,
}

pub fn max_names_for(capital: f64, n_sleeves: usize, min_pos: f64) -> usize {
    let share = capital / n_sleeves.max(1) as f64;
    ((share / min_pos.max(1.0)).floor() as usize).clamp(5, 1000)
}

pub fn sleeve_targets(p: &Panel, id: &str, max_names: usize, cfg: &StrategyConfig) -> Targets {
    match id {
        "trend_etf" => trend::trend_etf(p, cfg.trend_target_vol),
        "momentum" => momentum::momentum(p, &MomentumParams { max_names, ..Default::default() }),
        "lowvol" => lowvol::lowvol(p, 0.80, 0.70, 0.05, max_names),
        "sector" => benchmarks::sector_momentum(p),
        spec => signals::factor_sleeve(p, spec, max_names),
    }
}

pub struct Bundle {
    pub targets: Targets,
    pub sleeve_ids: Vec<String>,
    /// Weekly sleeve capital shares (date index -> share per sleeve).
    pub alloc: BTreeMap<usize, Vec<f64>>,
    /// Frictionless daily returns per sleeve.
    pub sleeve_returns: Vec<Vec<f64>>,
    pub first_index: usize,
}

/// Equal risk contribution weights by cyclical coordinate descent (Griveau-Billion et al. 2013).
pub fn erc_weights(cov: &[Vec<f64>]) -> Vec<f64> {
    let n = cov.len();
    let b = 1.0 / n as f64;
    let mut w: Vec<f64> = (0..n).map(|i| 1.0 / cov[i][i].max(1e-12).sqrt()).collect();
    let s: f64 = w.iter().sum();
    for x in w.iter_mut() { *x /= s; }
    for _ in 0..500 {
        let old = w.clone();
        for i in 0..n {
            let si: f64 = (0..n).filter(|&j| j != i).map(|j| cov[i][j] * w[j]).sum();
            let a = cov[i][i].max(1e-12);
            w[i] = (-si + (si * si + 4.0 * a * b).sqrt()) / (2.0 * a);
        }
        if w.iter().zip(&old).map(|(a, b)| (a - b).abs()).fold(0.0, f64::max) < 1e-10 { break; }
    }
    let s: f64 = w.iter().sum();
    w.iter().map(|x| x / s).collect()
}

/// Ledoit-Wolf (2004) shrinkage towards a scaled identity (as in scikit-learn).
pub fn ledoit_wolf(x: &[Vec<f64>]) -> Vec<Vec<f64>> {
    // x: columns of equal length T
    let p = x.len();
    let t = x.first().map_or(0, |c| c.len());
    if t < 2 { return vec![vec![0.0; p]; p]; }
    let means: Vec<f64> = x.iter().map(|c| c.iter().sum::<f64>() / t as f64).collect();
    let xc: Vec<Vec<f64>> = x.iter().zip(&means).map(|(c, m)| c.iter().map(|v| v - m).collect()).collect();
    let mut s = vec![vec![0.0; p]; p];
    for i in 0..p { for j in 0..p { s[i][j] = (0..t).map(|k| xc[i][k] * xc[j][k]).sum::<f64>() / t as f64; } }
    let mu = (0..p).map(|i| s[i][i]).sum::<f64>() / p as f64;
    let mut d2 = 0.0;
    for i in 0..p { for j in 0..p { let v = s[i][j] - if i == j { mu } else { 0.0 }; d2 += v * v; } }
    let mut b2 = 0.0;
    for k in 0..t {
        for i in 0..p { for j in 0..p {
            let v = xc[i][k] * xc[j][k] - s[i][j];
            b2 += v * v;
        } }
    }
    b2 /= (t * t) as f64;
    let shrink = if d2 > 0.0 { (b2.min(d2)) / d2 } else { 1.0 };
    let mut out = s.clone();
    for i in 0..p { for j in 0..p { out[i][j] = (1.0 - shrink) * s[i][j] + if i == j { shrink * mu } else { 0.0 }; } }
    out
}

fn bounded(mut w: Vec<f64>, lo: f64, hi: f64) -> Vec<f64> {
    let n = w.len() as f64;
    let (lo, hi) = (lo.min(1.0 / n), hi.max(1.0 / n));
    for _ in 0..50 {
        for x in w.iter_mut() { *x = x.clamp(lo, hi); }
        let s: f64 = w.iter().sum();
        for x in w.iter_mut() { *x /= s; }
        if w.iter().all(|x| *x >= lo - 1e-9 && *x <= hi + 1e-9) { break; }
    }
    w
}

/// 1.0 = risk on, 0.0 = risk off (2-day confirmation, 1% hysteresis band around SMA200).
pub fn index_filter_state(p: &Panel, ticker: &str) -> Vec<f64> {
    let Some(c) = p.col(ticker) else { return vec![1.0; p.t()] };
    let close = p.close.col(c);
    let sma = crate::mat::rolling_mean(close, 200, 200);
    let mut state = vec![1.0; p.t()];
    let mut cur = 1.0;
    for t in 0..p.t() {
        let below = |k: usize| sma[k].is_finite() && close[k] < sma[k] * 0.99;
        let above = |k: usize| sma[k].is_finite() && close[k] > sma[k] * 1.01;
        if t >= 1 && below(t) && below(t - 1) { cur = 0.0 } else if t >= 1 && above(t) && above(t - 1) { cur = 1.0 }
        state[t] = cur;
    }
    state
}

pub fn build_targets(p: &Panel, cfg: &StrategyConfig, capital: f64, cache: &mut SleeveCache) -> anyhow::Result<Bundle> {
    let active = cfg.active();
    if active.is_empty() { anyhow::bail!("select at least one sleeve"); }
    let max_names = max_names_for(capital, active.len(), cfg.min_position_value);
    let rets: Mat = p.returns();
    let mut sleeves: Vec<Targets> = Vec::new();
    for s in &active {
        let key = (s.id.to_string(), if s.equity { max_names } else { 0 });
        if !cache.map.contains_key(&key) {
            let t = sleeve_targets(p, &s.id, max_names, cfg);
            cache.map.insert(key.clone(), t);
        }
        sleeves.push(cache.map[&key].clone());
    }
    let sleeve_rets: Vec<Vec<f64>> = sleeves.iter().map(|t| paper_returns(p, &rets, t)).collect();
    let first = sleeves.iter().map(|t| t.rows.keys().next().copied()).collect::<Option<Vec<_>>>()
        .ok_or_else(|| anyhow::anyhow!("a sleeve produced no targets (not enough history)"))?
        .into_iter().max().unwrap();
    let weeks: Vec<usize> = period_ends(p, Freq::Week).into_iter().filter(|&t| t >= first).collect();
    let months: std::collections::HashSet<usize> = period_ends(p, Freq::Month).into_iter().collect();
    let k = sleeves.len();

    // 1. sleeve allocation (ERC, re-estimated monthly)
    let mut alloc: BTreeMap<usize, Vec<f64>> = BTreeMap::new();
    let mut cur = vec![1.0 / k as f64; k];
    for &t in &weeks {
        if k > 1 && (months.contains(&t) || alloc.is_empty()) {
            let lo = t.saturating_sub(251).max(first + 1);
            if t + 1 > lo + 126 {
                let x: Vec<Vec<f64>> = sleeve_rets.iter().map(|r| r[lo..=t].to_vec()).collect();
                let cov = ledoit_wolf(&x);
                cur = bounded(erc_weights(&cov), cfg.sleeve_min, cfg.sleeve_max);
            }
        } else if k == 1 { cur = vec![1.0]; }
        alloc.insert(t, cur.clone());
    }

    // 2. combine sleeves (each sleeve's latest row held between its rebalances)
    let risk_on = if cfg.overlay("index_filter") { index_filter_state(p, "SPY") } else { vec![1.0; p.t()] };
    let mut combined: BTreeMap<usize, Vec<f64>> = BTreeMap::new();
    for &t in &weeks {
        let mut row = vec![0.0; p.n()];
        for (j, s) in active.iter().enumerate() {
            let Some(w) = sleeves[j].ffill_at(t) else { continue };
            let mult = if s.equity { 0.5 + 0.5 * risk_on[t] } else { 1.0 };
            let a = alloc[&t][j] * mult;
            for (c, x) in w.iter().enumerate() { if *x != 0.0 && x.is_finite() { row[c] += a * x; } }
        }
        combined.insert(t, row);
    }

    // 3. portfolio-level overlays
    let mut pre_t = Targets::new(p.n());
    for (t, r) in &combined { pre_t.set(*t, r.clone()); }
    let pre = paper_returns(p, &rets, &pre_t);
    let mut scale: BTreeMap<usize, f64> = weeks.iter().map(|t| (*t, 1.0)).collect();
    if cfg.overlay("vol_target") {
        let ew = crate::mat::ewm_std(&pre, 1.0 - 0.5f64.powf(1.0 / 20.0), 20);
        let rv = crate::mat::rolling_std(&pre, 63, 40);
        for &t in &weeks {
            let f = (0.5 * ew[t] + 0.5 * rv[t]) * 252f64.sqrt();
            if f.is_finite() && f > 1.25 * cfg.vol_target {
                *scale.get_mut(&t).unwrap() *= (cfg.vol_target / f).max(0.25);
            }
        }
    }
    if cfg.overlay("drawdown_control") {
        let mut tmp = Targets::new(p.n());
        for (t, r) in &combined { let s = scale[t]; tmp.set(*t, r.iter().map(|x| x * s).collect()); }
        let r = paper_returns(p, &rets, &tmp);
        let mut eq = 1.0; let mut peak = 1.0;
        let mut dd = vec![0.0; p.t()];
        for t in 0..p.t() { eq *= 1.0 + r[t]; peak = f64::max(peak, eq); dd[t] = 1.0 - eq / peak; }
        for &t in &weeks {
            let e = ((cfg.dd_max - dd[t]) / (cfg.dd_max * (1.0 - dd[t]))).clamp(0.25, 1.0);
            *scale.get_mut(&t).unwrap() *= e;
        }
    }

    // 4. idle cash into T-bills
    let bil = p.col(CASH_PROXY);
    let mut targets = Targets::new(p.n());
    for &t in &weeks {
        let s = scale[&t];
        let mut row: Vec<f64> = combined[&t].iter().map(|x| x * s).collect();
        if cfg.use_cash_proxy {
            if let Some(b) = bil {
                if p.tr.get(t, b).is_finite() {
                    let resid = 1.0 - row.iter().sum::<f64>();
                    if resid > 0.02 { row[b] += resid; }
                }
            }
        }
        targets.set(t, row);
    }
    Ok(Bundle {
        targets, sleeve_ids: active.iter().map(|s| s.id.to_string()).collect(), alloc,
        sleeve_returns: sleeve_rets, first_index: first,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn erc_equalises_risk() {
        let cov = vec![vec![0.04, 0.0], vec![0.0, 0.01]];
        let w = erc_weights(&cov);
        assert!((w[0] - 1.0 / 3.0).abs() < 1e-6 && (w[1] - 2.0 / 3.0).abs() < 1e-6, "{w:?}");
    }
    #[test]
    fn ledoit_wolf_is_symmetric_psd_ish() {
        let x = vec![(0..100).map(|i| ((i * 37) % 11) as f64 / 10.0).collect::<Vec<_>>(),
                     (0..100).map(|i| ((i * 53) % 7) as f64 / 10.0).collect::<Vec<_>>()];
        let c = ledoit_wolf(&x);
        assert!((c[0][1] - c[1][0]).abs() < 1e-12);
        assert!(c[0][0] > 0.0 && c[1][1] > 0.0);
        assert!(c[0][0] * c[1][1] >= c[0][1] * c[0][1]);
    }
    #[test]
    fn max_names_scales_with_capital() {
        assert_eq!(max_names_for(1_000.0, 3, 250.0), 5);
        assert_eq!(max_names_for(30_000.0, 3, 250.0), 40);
        assert_eq!(max_names_for(1e9, 3, 250.0), 1000);
    }
}
