//! Long-only low-volatility stocks (point-in-time S&P 500).
//!
//! Evidence: Blitz & van Vliet (2007); Frazzini & Pedersen (2014); Ang et al. (2006).
//! Microcap-driven results (Novy-Marx & Velikov 2022) are avoided by staying in liquid
//! large caps. Improves risk-adjusted rather than raw return (research/02 section 1).
//! Signal: stdev of daily log returns over 252 days (>= 200 obs); hold the lowest
//! quintile (enter bottom 20%, exit when it leaves the bottom 30%); inverse-vol weights,
//! max 5% a name; monthly.
use super::common::{cap_weights, hysteresis_select, period_ends, Freq};
use super::momentum::stock_filter;
use crate::data::panel::Panel;
use crate::engine::Targets;
use crate::mat::{rank_pct, rolling_std};
use std::collections::HashSet;

pub fn lowvol(p: &Panel, enter: f64, exit: f64, cap: f64, max_names: usize) -> Targets {
    let filt = stock_filter(p);
    let vol = p.tr.map_cols(|x| {
        let lr: Vec<f64> = (0..x.len()).map(|t| if t > 0 && x[t - 1] > 0.0 && x[t] > 0.0 { (x[t] / x[t - 1]).ln() } else { f64::NAN }).collect();
        rolling_std(&lr, 252, 200).iter().map(|v| v * 252f64.sqrt()).collect()
    });
    let mut held: HashSet<usize> = HashSet::new();
    let mut out = Targets::new(p.n());
    for t in period_ends(p, Freq::Month).into_iter().filter(|&t| t >= 260) {
        let v: Vec<f64> = (0..p.n()).map(|c| if filt[c][t] { vol.get(t, c) } else { f64::NAN }).collect();
        let neg: Vec<f64> = v.iter().map(|x| -x).collect();
        let pct = rank_pct(&neg); // 1.0 = calmest
        if pct.iter().filter(|x| x.is_finite()).count() < 50 { continue; }
        held = hysteresis_select(&pct, &held, enter, exit, max_names);
        let mut w = vec![0.0; p.n()];
        let inv: f64 = held.iter().map(|&c| 1.0 / v[c]).sum();
        for &c in &held { w[c] = 1.0 / v[c] / inv; }
        cap_weights(&mut w, cap.max(1.0 / max_names.max(1) as f64));
        out.set(t, w);
    }
    out
}
