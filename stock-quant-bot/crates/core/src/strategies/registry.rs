//! Market-aware strategy registry: the plug-in point for whole-account strategies.
//!
//! The US default is still the sleeve portfolio (`portfolio.rs`: SLEEVES + lab signals,
//! combined by ERC with overlays); a request with no `strategy` runs it, unchanged. Everything
//! else - the EU and crypto strategies and any stand-alone US strategy - registers here.
//!
//! To add a strategy:
//!   1. write `strategies/<name>.rs` with `pub fn build(p: &Panel, ctx: &StrategyCtx) -> Result<Targets>`
//!      following the conventions in `strategies/mod.rs` (a row at t uses data up to the close
//!      of t and fills at the open of t+1; weights sum to <= 1, the rest is cash);
//!   2. add `pub mod <name>;` to `strategies/mod.rs` and a [`StrategyDef`] to [`STRATEGIES`]
//!      with its market and any engine settings it was specified with ([`EngineHints`]).
//!
//! The panel tells the strategy which market it is in (`p.market`, `p.periods_per_year`;
//! lookbacks are in bars, so "a year" is 252 bars on US/EU panels and 365 on crypto) and,
//! for EU, carries SPY's US close as a signal series (`p.signal("SPY")` + `p.visible(..)`).
//! `qbot backtest --market <m> --strategy <id>`, the API (`market`, `strategy`) and paper
//! sessions all pick strategies up from this table.
use crate::data::panel::Panel;
use crate::engine::{Execution, Targets};
use crate::market::Market;
use super::common::{period_ends, Freq};
use anyhow::{anyhow, Result};

/// Inputs a strategy may use besides the panel.
#[derive(Clone, Debug, Default)]
pub struct StrategyCtx {
    /// Starting capital in the account currency (for minimum-order aware sizing).
    pub capital: f64,
    /// Free-form parameters from the request (`params`). A pre-registered spec should ignore
    /// them or treat any change as a new trial.
    pub params: serde_json::Value,
}

/// Engine settings a strategy's spec fixes (None = the request's or the engine default).
#[derive(Clone, Copy, Debug, Default)]
pub struct EngineHints {
    /// Absolute no-trade band as a fraction of equity (0 = trade every change).
    pub rebalance_band: Option<f64>,
    /// Relative no-trade band as a fraction of the target weight.
    pub rebalance_band_rel: Option<f64>,
    pub cash_buffer: Option<f64>,
    /// Fraction of fills charged the maker fee.
    pub maker_fraction: Option<f64>,
    /// When the strategy's orders fill (its spec fixes it; the request can't change it).
    pub execution: Option<Execution>,
    /// Holding that takes whatever the others leave: it has no band of its own and trades only
    /// when another holding does (see `engine::residual_orders`).
    pub residual: Option<&'static str>,
}

impl EngineHints {
    pub const NONE: EngineHints = EngineHints { rebalance_band: None, rebalance_band_rel: None, cash_buffer: None, maker_fraction: None, execution: None, residual: None };
}

pub struct StrategyDef {
    pub id: &'static str,
    pub name: &'static str,
    pub market: Market,
    pub description: &'static str,
    /// Pre-selected in the dashboard for its market.
    pub default_on: bool,
    pub hints: EngineHints,
    /// Engine settings that depend on the request's params (applied after `hints`). Also the
    /// params check: an error here is a bad request.
    pub param_hints: Option<fn(&serde_json::Value) -> Result<EngineHints>>,
    pub build: fn(&Panel, &StrategyCtx) -> Result<Targets>,
}

pub static STRATEGIES: &[StrategyDef] = &[
    StrategyDef {
        id: "spy_buy_hold", name: "SPY buy & hold", market: Market::Us, default_on: false,
        description: "Holds SPY; rebalanced monthly so contributions are invested. The US benchmark as a stand-alone strategy.",
        hints: EngineHints::NONE, param_hints: None,
        build: |p, _| hold_fixed(p, &[("SPY", 1.0)]),
    },
    StrategyDef {
        id: "pie", name: "Your own pie (fixed weights)", market: Market::Us, default_on: false,
        description: "A fixed-weight basket you choose, like a Trading 212 pie. It holds exactly what you pick: no stock filter, no overlays. Beware hindsight: a pie of today's winners always looks good in the past.",
        hints: EngineHints::NONE, param_hints: Some(super::pie::hints),
        build: super::pie::build,
    },
    StrategyDef {
        id: "eu_buy_hold", name: "S&P 500 buy & hold (SXR8, EUR)", market: Market::Eu, default_on: true,
        description: "Holds the iShares Core S&P 500 UCITS ETF (SXR8) on Xetra in euros; monthly top-up of any cash. research/06 Spec A: the bar every EU strategy must beat.",
        hints: EngineHints::NONE, param_hints: None,
        build: |p, _| hold_fixed(p, &[("SXR8.DE", 1.0)]),
    },
    StrategyDef {
        id: "lrs2x", name: "Trend-gated 2x S&P 500 (LRS)", market: Market::Eu, default_on: false,
        description: "research/05 §8: when SPY's US close has been above 1.01x its 200-day average for 2 closes, hold the Xtrackers S&P 500 2x daily fund (DBPG, fallback XS2L.MI); after 2 closes below 0.99x, hold the EUR overnight-rate fund (XEON). Starts risk-off. Uses only US closes known before the next Xetra open. Usable from EUR 100 on a zero-commission broker (trading212_eur: still ahead of eu_buy_hold after costs). Paper-trade first: with next-open fills it made 15.8%/yr vs SXR8's 15.3% (2011-06..2026-12), short of the research's 17.9%, which assumed close fills.",
        hints: super::lrs::HINTS, param_hints: None,
        build: super::lrs::build,
    },
    StrategyDef {
        id: "crypto_trend_v1", name: "BTC/ETH trend ensemble, vol-capped", market: Market::Crypto, default_on: true,
        description: "research/07 §8 (pre-registered): BTC and ETH half each, scaled by ten trend votes (7 to 365 days, 50/200-day averages) and cut back when 20-day EWMA volatility exceeds 50%/yr; the rest in euros. Daily 00:00 UTC bars, 5% no-trade band, EUR 5 minimum order, all-taker fills.",
        hints: super::crypto_trend::HINTS, param_hints: None,
        build: super::crypto_trend::build,
    },
    StrategyDef {
        id: "crypto_buy_hold_5050", name: "BTC/ETH 50/50 buy & hold", market: Market::Crypto, default_on: false,
        description: "Half bitcoin, half ether in euros, rebalanced to 50/50 at each month end. Starts once both have prices (ETH-EUR from 2017).",
        hints: EngineHints::NONE, param_hints: None,
        build: |p, _| hold_fixed(p, &[("BTC-EUR", 0.5), ("ETH-EUR", 0.5)]),
    },
    StrategyDef {
        id: "crypto_buy_hold_btc", name: "BTC buy & hold", market: Market::Crypto, default_on: false,
        description: "Holds bitcoin in euros. The crypto benchmark.",
        hints: EngineHints::NONE, param_hints: None,
        build: |p, _| hold_fixed(p, &[("BTC-EUR", 1.0)]),
    },
    StrategyDef {
        id: "crypto_over_sp500", name: "Crypto trend over the S&P 500 fund", market: Market::Mixed, default_on: true,
        description: "The BTC/ETH trend rule decides how much crypto to hold, up to 30% of the account (or 50%), and everything else sits in the S&P 500 fund (SXR8). It decides on the 00:00 UTC crypto close and fills at that Xetra day's close, with a 5% band.",
        hints: super::crypto_over_fund::HINTS, param_hints: Some(super::crypto_over_fund::check_params),
        build: super::crypto_over_fund::build,
    },
];

pub fn get(id: &str) -> Option<&'static StrategyDef> { STRATEGIES.iter().find(|s| s.id == id) }

pub fn for_market(m: Market) -> Vec<&'static StrategyDef> { STRATEGIES.iter().filter(|s| s.market == m).collect() }

/// The strategy a request for market `m` runs when it names none (US: None = sleeve portfolio).
pub fn default_for(m: Market) -> Option<&'static str> {
    match m {
        Market::Us => None,
        _ => for_market(m).into_iter().find(|s| s.default_on).map(|s| s.id),
    }
}

/// Look up `id` and check it belongs to market `m`.
pub fn resolve(id: &str, m: Market) -> Result<&'static StrategyDef> {
    let s = get(id).ok_or_else(|| anyhow!("unknown strategy '{id}' (known: {})", STRATEGIES.iter().map(|s| s.id).collect::<Vec<_>>().join(", ")))?;
    if s.market != m { return Err(anyhow!("strategy '{id}' is for the {} market, not {}", s.market, m)); }
    Ok(s)
}

/// Fixed weights from the first row on which every named ticker has a close, re-issued at each
/// month end (so drift is reset and contributions are invested at the next open).
pub fn hold_fixed(p: &Panel, alloc: &[(&str, f64)]) -> Result<Targets> {
    let cols: Vec<(usize, f64)> = alloc.iter()
        .map(|(t, w)| p.col(t).map(|c| (c, *w)).ok_or_else(|| anyhow!("{t} has no price data in the {} panel", p.market)))
        .collect::<Result<_>>()?;
    let first = (0..p.t()).find(|&i| cols.iter().all(|(c, _)| p.close.get(i, *c).is_finite()))
        .ok_or_else(|| anyhow!("no day on which all of {} have prices", alloc.iter().map(|a| a.0).collect::<Vec<_>>().join(", ")))?;
    let mut row = vec![0.0; p.n()];
    for (c, w) in &cols { row[*c] = *w; }
    let mut out = Targets::new(p.n());
    out.set(first, row.clone());
    for t in period_ends(p, Freq::Month) { if t > first { out.set(t, row.clone()); } }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_market_has_a_default_and_ids_are_unique() {
        for m in [Market::Eu, Market::Crypto, Market::Mixed] {
            let id = default_for(m).expect("default strategy");
            assert_eq!(resolve(id, m).unwrap().market, m);
        }
        assert!(default_for(Market::Us).is_none(), "US default stays the sleeve portfolio");
        let mut ids: Vec<&str> = STRATEGIES.iter().map(|s| s.id).collect();
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), STRATEGIES.len());
        assert!(resolve("eu_buy_hold", Market::Crypto).is_err());
    }

    #[test]
    fn phase3_strategies_are_registered_for_their_markets() {
        let ids = |m: Market| for_market(m).iter().map(|s| s.id).collect::<Vec<_>>();
        assert!(ids(Market::Crypto).contains(&"crypto_trend_v1"));
        assert!(ids(Market::Eu).contains(&"lrs2x"));
        assert_eq!(default_for(Market::Crypto), Some("crypto_trend_v1"));
        assert_eq!(default_for(Market::Eu), Some("eu_buy_hold"));
        assert!(resolve("lrs2x", Market::Crypto).is_err() && resolve("crypto_trend_v1", Market::Eu).is_err());
        let ct = get("crypto_trend_v1").unwrap().hints;
        assert_eq!((ct.rebalance_band, ct.rebalance_band_rel, ct.maker_fraction), (Some(0.05), Some(0.0), Some(0.0)));
    }
}
