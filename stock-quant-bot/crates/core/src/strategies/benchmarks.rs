//! Benchmarks and simple reference strategies (also the optional sector sleeve).
//!  - SPY buy & hold: the bar every strategy must beat after costs.
//!  - 60/40 SPY/IEF, monthly rebalance.
//!  - Dual momentum / GEM (Antonacci 2014).
//!  - 1/N of the trend universe (DeMiguel, Garlappi & Uppal 2009).
//!  - Sector momentum (Moskowitz & Grinblatt 1999): top 3 of 9 sector SPDRs by 12-1
//!    return when their 12-month excess return is positive; monthly.
use super::common::{excess_return, period_ends, Freq};
use crate::data::panel::Panel;
use crate::data::universe::{SECTOR_ETFS, TREND_ETFS};
use crate::engine::Targets;

fn fixed(p: &Panel, alloc: &[(&str, f64)]) -> Targets {
    let mut out = Targets::new(p.n());
    let mut row = vec![0.0; p.n()];
    for (t, w) in alloc { if let Some(c) = p.col(t) { row[c] = *w; } }
    out.set(0, row.clone());
    for t in period_ends(p, Freq::Month) { out.set(t, row.clone()); }
    out
}

pub fn spy(p: &Panel) -> Targets { fixed(p, &[("SPY", 1.0)]) }
pub fn sixty_forty(p: &Panel) -> Targets { fixed(p, &[("SPY", 0.6), ("IEF", 0.4)]) }

pub fn dual_momentum(p: &Panel) -> Targets {
    let (Some(spy), Some(efa), Some(ief)) = (p.col("SPY"), p.col("EFA"), p.col("IEF")) else { return Targets::new(p.n()) };
    let mut out = Targets::new(p.n());
    for t in period_ends(p, Freq::Month) {
        let (es, ee) = (excess_return(p, spy, t, 252, 0), excess_return(p, efa, t, 252, 0));
        if !es.is_finite() || !ee.is_finite() { continue; }
        let mut row = vec![0.0; p.n()];
        row[if es > 0.0 { if es >= ee { spy } else { efa } } else { ief }] = 1.0;
        out.set(t, row);
    }
    out
}

pub fn equal_weight(p: &Panel) -> Targets {
    let cols: Vec<usize> = TREND_ETFS.iter().filter_map(|t| p.col(t)).collect();
    let mut out = Targets::new(p.n());
    for t in period_ends(p, Freq::Month) {
        let live: Vec<usize> = cols.iter().copied().filter(|&c| p.tr.get(t, c).is_finite()).collect();
        if live.is_empty() { continue; }
        let mut row = vec![0.0; p.n()];
        for c in &live { row[*c] = 1.0 / live.len() as f64; }
        out.set(t, row);
    }
    out
}

pub fn sector_momentum(p: &Panel) -> Targets {
    let cols: Vec<usize> = SECTOR_ETFS.iter().filter_map(|t| p.col(t)).collect();
    let top = 3;
    let mut out = Targets::new(p.n());
    for t in period_ends(p, Freq::Month) {
        if t < 252 { continue; }
        let mut m: Vec<(usize, f64)> = cols.iter().filter_map(|&c| {
            let a = p.tr.get(t - 252, c);
            let b = p.tr.get(t - 21, c);
            (a > 0.0 && b.is_finite()).then(|| (c, b / a - 1.0))
        }).collect();
        if m.len() < top { continue; }
        m.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap());
        let mut row = vec![0.0; p.n()];
        for (c, _) in m.into_iter().take(top) {
            if excess_return(p, c, t, 252, 21) > 0.0 { row[c] = 1.0 / top as f64; }
        }
        out.set(t, row);
    }
    out
}

pub const BENCHMARKS: &[(&str, &str)] = &[
    ("spy", "SPY buy & hold"), ("sixty_forty", "60/40 SPY/IEF"),
    ("dual_momentum", "Dual momentum (GEM)"), ("equal_weight", "1/N asset classes"),
];

pub fn benchmark(p: &Panel, id: &str) -> Targets {
    match id {
        "sixty_forty" => sixty_forty(p),
        "dual_momentum" => dual_momentum(p),
        "equal_weight" => equal_weight(p),
        _ => spy(p),
    }
}
