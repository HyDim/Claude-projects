//! Everything that eats trading profit, in one place.
//!
//! Per trade:    commission (per-share / per-order / minimum / max-% schedules),
//!               SEC Section 31 fee (sells), FINRA TAF (sells, per share, capped),
//!               CAT fee (both sides), half bid-ask spread by liquidity tier
//!               (auction fills pay a fraction), market impact via the square-root law
//!               k * sigma_daily * sqrt(order$ / ADV$), plus latency/auction noise.
//! Per day:      margin interest on borrowed cash, stock-borrow fee on shorts,
//!               interest earned on idle cash (usually below the T-bill rate).
//! Per month:    fixed costs (market data, VPS, platform).
//! Per year:     taxes (see tax.rs).  Per dividend: withholding tax for non-US residents.
//!
//! Values and sources: research/04-costs-brokers-deployment.md (checked 2026-12-20).
//!
//! Non-US markets (research/05 §5 and §8, research/06 §4 and §9, research/07 §4 and §8):
//!   - commission as a percentage of notional, maker or taker (`Commission::pct`/`pct_maker`);
//!     fills are taker unless the backtest config says a fraction fills as maker;
//!   - an FX fee per conversion when the instrument's quote currency differs from the account
//!     currency (`fx_fee_bps`; 0 on EUR lines in an EUR account);
//!   - a minimum order in the account currency (`min_order_notional`);
//!   - `regulatory_fees = false` switches off SEC/FINRA/CAT outside the US;
//!   - quantity precision (`qty_decimals`: 6 for fractional shares, 8 for crypto);
//!   - per-ticker half-spreads, and no ADV participation cap or square-root impact for UCITS
//!     ETFs (market makers provide the liquidity, Xetra volume understates it) and BTC/ETH
//!     (measured impact <= 1 bp up to EUR 10k).
//!
//! Each preset lists the markets it belongs to (`markets`, empty = any).

use crate::market::Market;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Commission {
    pub per_share: f64,
    pub per_order: f64,
    pub minimum: f64,
    /// Cap as a fraction of trade value (IBKR: 1%).
    pub max_pct: f64,
    /// Exchange/clearing pass-through fees per share.
    pub pass_through_per_share: f64,
    /// Percentage commission as a fraction of notional for taker (marketable) orders.
    pub pct: f64,
    /// Percentage commission for maker (resting limit) orders.
    pub pct_maker: f64,
}

impl Default for Commission {
    fn default() -> Self {
        Commission { per_share: 0.0, per_order: 0.0, minimum: 0.0, max_pct: 1.0, pass_through_per_share: 0.0, pct: 0.0, pct_maker: 0.0 }
    }
}

impl Commission {
    /// Commission for a taker order (market and next-open orders are taker).
    pub fn cost(&self, shares: f64, notional: f64) -> f64 { self.cost_mixed(shares, notional, 0.0) }

    /// Commission when a fraction `maker` (0-1) of the order fills as maker.
    pub fn cost_mixed(&self, shares: f64, notional: f64, maker: f64) -> f64 {
        let (q, v) = (shares.abs(), notional.abs());
        if q == 0.0 { return 0.0; }
        let mut base = q * self.per_share + self.per_order;
        let pct = if maker > 0.0 { self.pct * (1.0 - maker.min(1.0)) + self.pct_maker * maker.min(1.0) } else { self.pct };
        if pct != 0.0 { base += v * pct; }
        let c = base.max(self.minimum).min(v * self.max_pct);
        c + q * self.pass_through_per_share
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct CostModel {
    pub id: String,
    pub name: String,
    pub commission: Commission,
    /// $ per $1M of sale proceeds (SEC FY2026 rate, effective 2026-04-04).
    pub sec_fee_per_million: f64,
    pub finra_taf_per_share: f64,
    pub finra_taf_max: f64,
    pub cat_fee_per_share: f64,
    /// Round SEC/TAF up to the cent per order (Alpaca does).
    pub round_reg_fees_up: bool,
    /// (min ADV $, half-spread bps), descending thresholds.
    pub half_spread_bps_tiers: Vec<(f64, f64)>,
    pub auction_spread_multiplier: f64,
    pub impact_coef: f64,
    pub max_participation: f64,
    pub extra_slippage_bps: f64,
    /// Margin rate = T-bill rate + spread (annual).
    pub margin_rate_spread: f64,
    /// Cash earns max(T-bill - spread, 0) on balances above the minimum.
    pub cash_rate_spread: f64,
    pub cash_interest_min_balance: f64,
    pub borrow_fee_annual: f64,
    pub monthly_fixed: f64,
    pub fractional_shares: bool,
    /// Smallest order, in the account currency.
    pub min_order_notional: f64,
    pub dividend_withholding: f64,
    /// Markets this preset belongs to (empty = any market).
    pub markets: Vec<Market>,
    /// Charge US SEC/FINRA/CAT fees (US brokers only).
    pub regulatory_fees: bool,
    /// FX conversion fee in bp of notional, charged on each trade in an instrument quoted in
    /// another currency than the account's (0 on same-currency lines).
    pub fx_fee_bps: f64,
    /// Charge the FX fee on every trade, whatever the line's quote currency: the account is
    /// held in another currency than the whole market (a EUR account trading the US panel,
    /// whose prices are all in USD and which the engine accounts in USD).
    pub fx_on_all_trades: bool,
    /// Decimal places of fractional quantities (6 for fractional shares, 8 for crypto).
    pub qty_decimals: u32,
    /// Half-spread overrides in bp for named tickers (else the ADV tiers apply).
    pub half_spread_bps_by_ticker: BTreeMap<String, f64>,
    /// Yearly fee charged inside a held product, as a fraction (an exchange-traded crypto product
    /// takes it out of the coins behind each unit). Accrues daily on the calendar.
    pub holding_fee_by_ticker: BTreeMap<String, f64>,
}

impl Default for CostModel {
    fn default() -> Self {
        CostModel {
            id: "custom".into(), name: "Custom".into(), commission: Commission::default(),
            sec_fee_per_million: 20.60, finra_taf_per_share: 0.000195, finra_taf_max: 9.79,
            cat_fee_per_share: 0.000003, round_reg_fees_up: true,
            // Deliberately ~1.5-2x measured effective spreads (pessimistic).
            half_spread_bps_tiers: vec![(5e9, 0.5), (1e9, 2.0), (1e8, 4.0), (2e7, 8.0), (5e6, 20.0), (0.0, 50.0)],
            auction_spread_multiplier: 0.5, impact_coef: 0.75, max_participation: 0.01, extra_slippage_bps: 1.0,
            margin_rate_spread: 0.015, cash_rate_spread: 0.005, cash_interest_min_balance: 0.0,
            borrow_fee_annual: 0.0025, monthly_fixed: 0.0, fractional_shares: true, min_order_notional: 1.0,
            dividend_withholding: 0.0, markets: Vec::new(), regulatory_fees: true, fx_fee_bps: 0.0, fx_on_all_trades: false, qty_decimals: 6,
            half_spread_bps_by_ticker: BTreeMap::new(), holding_fee_by_ticker: BTreeMap::new(),
        }
    }
}

impl CostModel {
    pub fn half_spread_bps(&self, adv: f64) -> f64 {
        let adv = if adv.is_finite() { adv } else { 0.0 };
        for (thresh, bps) in &self.half_spread_bps_tiers {
            if adv >= *thresh { return *bps; }
        }
        self.half_spread_bps_tiers.last().map(|x| x.1).unwrap_or(0.0)
    }
    /// Spread + noise as a fraction of price.
    pub fn spread_frac(&self, adv: f64, auction: bool) -> f64 {
        let m = if auction { self.auction_spread_multiplier } else { 1.0 };
        (self.half_spread_bps(adv) * m + self.extra_slippage_bps) / 1e4
    }
    /// [`Self::spread_frac`] with the per-ticker half-spread override, if any.
    pub fn spread_frac_for(&self, ticker: &str, adv: f64, auction: bool) -> f64 {
        match self.half_spread_bps_by_ticker.get(ticker) {
            Some(bps) => {
                let m = if auction { self.auction_spread_multiplier } else { 1.0 };
                (bps * m + self.extra_slippage_bps) / 1e4
            }
            None => self.spread_frac(adv, auction),
        }
    }
    /// Largest order as shares given ADV (None = no participation cap).
    pub fn participation_cap(&self, adv: f64, px: f64) -> Option<f64> {
        (self.max_participation > 0.0 && adv.is_finite()).then(|| self.max_participation * adv / px)
    }
    /// FX fee for one trade (`foreign` = quoted in another currency than the account).
    pub fn fx_fee(&self, notional: f64, foreign: bool) -> f64 {
        if (foreign || self.fx_on_all_trades) && self.fx_fee_bps > 0.0 { notional.abs() * self.fx_fee_bps / 1e4 } else { 0.0 }
    }
    /// Round a fractional quantity to the preset's precision.
    pub fn round_qty(&self, q: f64) -> f64 {
        let scale = 10f64.powi(self.qty_decimals as i32);
        (q * scale).round() / scale
    }
    /// Round a quantity towards zero to the preset's precision (orders must not exceed cash).
    pub fn floor_qty(&self, q: f64) -> f64 {
        let scale = 10f64.powi(self.qty_decimals as i32);
        (q * scale).trunc() / scale
    }
    /// True if the preset can be used in market `m`. The mixed account needs its products' fees,
    /// so only a preset written for it will do.
    pub fn supports(&self, m: Market) -> bool { (self.markets.is_empty() && m != Market::Mixed) || self.markets.contains(&m) }
    /// Square-root market impact as a fraction of price.
    pub fn impact_frac(&self, notional: f64, adv: f64, daily_vol: f64) -> f64 {
        let adv = if adv.is_finite() && adv > 0.0 { adv } else { 1e6 };
        let sig = if daily_vol.is_finite() { daily_vol } else { 0.02 };
        self.impact_coef * sig * (notional.abs() / adv).sqrt()
    }
    /// (SEC fee, FINRA TAF + CAT) for one order; SEC and TAF on sells only.
    pub fn regulatory(&self, shares: f64, notional: f64) -> (f64, f64) {
        if !self.regulatory_fees { return (0.0, 0.0); }
        let sell = shares < 0.0;
        let mut sec = if sell { notional.abs() * self.sec_fee_per_million / 1e6 } else { 0.0 };
        let mut taf = if sell { (shares.abs() * self.finra_taf_per_share).min(self.finra_taf_max) } else { 0.0 };
        if self.round_reg_fees_up {
            sec = ceil_cent(sec);
            taf = ceil_cent(taf);
        }
        (sec, taf + shares.abs() * self.cat_fee_per_share)
    }
}

fn ceil_cent(x: f64) -> f64 {
    if x <= 0.0 { 0.0 } else { ((x * 100.0 * 1e6).round() / 1e6).ceil() / 100.0 }
}

/// Broker presets. Margin spreads are over the T-bill rate, calibrated to Dec-2026 quoted
/// rates (Alpaca ~6.5%, IBKR Pro ~5.6%, Schwab ~12.3%).
pub fn presets() -> Vec<CostModel> {
    let base = CostModel::default();
    vec![
        CostModel {
            id: "alpaca".into(), name: "Alpaca (commission-free API)".into(),
            extra_slippage_bps: 1.5, margin_rate_spread: 0.0275, cash_rate_spread: 1.0,
            fractional_shares: true, min_order_notional: 1.0, markets: vec![Market::Us], ..base.clone()
        },
        CostModel {
            id: "ibkr_pro_tiered".into(), name: "Interactive Brokers Pro (tiered)".into(),
            commission: Commission { per_share: 0.0035, minimum: 0.35, max_pct: 0.01, pass_through_per_share: 0.0015, ..Default::default() },
            extra_slippage_bps: 0.5, round_reg_fees_up: false, margin_rate_spread: 0.015, cash_rate_spread: 0.005,
            cash_interest_min_balance: 10_000.0, fractional_shares: false, min_order_notional: 0.0, markets: vec![Market::Us], ..base.clone()
        },
        CostModel {
            id: "ibkr_pro_fixed".into(), name: "Interactive Brokers Pro (fixed)".into(),
            commission: Commission { per_share: 0.005, minimum: 1.0, max_pct: 0.01, ..Default::default() },
            extra_slippage_bps: 0.5, round_reg_fees_up: false, margin_rate_spread: 0.015, cash_rate_spread: 0.005,
            cash_interest_min_balance: 10_000.0, fractional_shares: false, min_order_notional: 0.0, markets: vec![Market::Us], ..base.clone()
        },
        CostModel {
            id: "ibkr_lite".into(), name: "Interactive Brokers Lite".into(),
            extra_slippage_bps: 1.5, round_reg_fees_up: false, margin_rate_spread: 0.025, cash_rate_spread: 0.015,
            cash_interest_min_balance: 10_000.0, fractional_shares: false, min_order_notional: 0.0, markets: vec![Market::Us], ..base.clone()
        },
        CostModel {
            id: "schwab".into(), name: "Charles Schwab (API)".into(),
            extra_slippage_bps: 1.5, margin_rate_spread: 0.08, cash_rate_spread: 0.045,
            fractional_shares: false, min_order_notional: 0.0, markets: vec![Market::Us], ..base.clone()
        },
        CostModel {
            id: "zero_cost".into(), name: "Frictionless (reference only)".into(),
            sec_fee_per_million: 0.0, finra_taf_per_share: 0.0, cat_fee_per_share: 0.0, round_reg_fees_up: false,
            half_spread_bps_tiers: vec![(0.0, 0.0)], impact_coef: 0.0, extra_slippage_bps: 0.0,
            margin_rate_spread: 0.0, cash_rate_spread: 0.0, borrow_fee_annual: 0.0, min_order_notional: 0.0,
            regulatory_fees: false, ..base.clone()
        },
        CostModel {
            // Trading 212 Invest, EUR account buying US shares (pies): no commission; every buy
            // and sell converts EUR<->USD at a 0.15% FX fee; fractional shares (6 decimals,
            // from USD 1); the default liquidity-tiered half-spreads plus 2 bp slippage (as on
            // trading212_eur); no interest on the little idle cash. SEC fee and FINRA TAF on
            // sells are kept on: we could not confirm whether T212 passes them through, and
            // they are tiny. Results stay in USD: EUR/USD moves are not modelled.
            id: "trading212_usd".into(), name: "Trading 212 (EUR account buying US shares, zero commission, 0.15% FX)".into(),
            fx_fee_bps: 15.0, fx_on_all_trades: true, extra_slippage_bps: 2.0, cash_rate_spread: 1.0,
            fractional_shares: true, qty_decimals: 6, min_order_notional: 1.0, markets: vec![Market::Us], ..base.clone()
        },
        // ---- EU: Xetra UCITS ETFs in an EUR account (research/05 §5, research/06 §4) ----
        CostModel {
            // IBKR Ireland, Germany/Xetra tiered: 0.05% min EUR 1.25; whole shares via the API.
            // Half-spreads from research/05 §8: DBPG 5 bp, SXR8/XEON 1.5 bp. FX 0.03% (site banner)
            // only on non-EUR lines. No EUR rate series is loaded (EU rf = 0), so the margin
            // spread is the whole Dec-2026 EUR margin rate (BM + 1.5% = 4.111%).
            id: "ibkr_eu".into(), name: "Interactive Brokers (Xetra, tiered, EUR)".into(),
            commission: Commission { pct: 0.0005, pct_maker: 0.0005, minimum: 1.25, ..Default::default() },
            half_spread_bps_tiers: vec![(0.0, 5.0)], half_spread_bps_by_ticker: eu_spreads(1.5),
            extra_slippage_bps: 0.0, fx_fee_bps: 3.0, margin_rate_spread: 0.04111, cash_rate_spread: 1.0,
            fractional_shares: false, min_order_notional: 0.0, markets: vec![Market::Eu], ..eu_base()
        },
        CostModel {
            // Trading 212 Invest, EUR base: no commission, 0.15% FX only on non-EUR lines,
            // fractional from EUR 1; spread 5 bp + 2 bp slippage per side (research/06 §9 Spec B).
            id: "trading212_eur".into(), name: "Trading 212 (EUR account, zero commission)".into(),
            fx_fee_bps: 15.0, fractional_shares: true, min_order_notional: 1.0, markets: vec![Market::Eu], ..eu_base()
        },
        CostModel {
            // A EUR 1 flat-fee broker (Trade Republic style), fractional, no FX fee, same spread as
            // T212. research/06: at EUR 100 the fee alone wipes out short-term trading.
            id: "eur1_per_order".into(), name: "EUR 1 per order (Trade Republic style)".into(),
            commission: Commission { per_order: 1.0, ..Default::default() },
            fractional_shares: true, min_order_notional: 1.0, markets: vec![Market::Eu], ..eu_base()
        },
        // ---- crypto spot in EUR (research/07 §4 and §8) ----
        CostModel {
            // Bitvavo entry tier: maker 0.15%, taker 0.25%; half-spread 1 bp + 1 bp slippage on
            // BTC/ETH (measured <= 0.3 bp); EUR 5 minimum order; idle EUR earns nothing.
            id: "bitvavo".into(), name: "Bitvavo (entry tier: maker 0.15%, taker 0.25%)".into(),
            commission: Commission { pct: 0.0025, pct_maker: 0.0015, ..Default::default() },
            min_order_notional: 5.0, markets: vec![Market::Crypto], ..crypto_base()
        },
        CostModel {
            // Kraken Pro entry tier (< $2.5k 30-day volume): maker 0.40%, taker 0.80%; ~EUR 2.5 minimum.
            id: "kraken_pro_entry".into(), name: "Kraken Pro (entry tier: maker 0.40%, taker 0.80%)".into(),
            commission: Commission { pct: 0.0080, pct_maker: 0.0040, ..Default::default() },
            min_order_notional: 2.5, markets: vec![Market::Crypto], ..crypto_base()
        },
        CostModel {
            // research/16 §1: crypto through exchange-traded products on Xetra, 0.20% of every
            // trade and 1.5% a year; the S&P 500 fund 0.05% of every trade.
            id: "etp_xetra".into(), name: "Crypto products on Xetra".into(),
            half_spread_bps_tiers: vec![(0.0, 20.0)], extra_slippage_bps: 0.0,
            half_spread_bps_by_ticker: [("SXR8.DE", 5.0), ("BTC-EUR", 20.0), ("ETH-EUR", 20.0)].map(|(t, b)| (t.to_string(), b)).into(),
            holding_fee_by_ticker: [("BTC-EUR", 0.015), ("ETH-EUR", 0.015)].map(|(t, f)| (t.to_string(), f)).into(),
            min_order_notional: 1.0, markets: vec![Market::Mixed], ..crypto_base()
        },
    ]
}

/// Shared settings of the EUR presets: no US fees, flat spreads, no ADV cap or impact model,
/// no auction discount (Xetra orders are marketable limits after the auction), no cash yield.
fn eu_base() -> CostModel {
    CostModel {
        sec_fee_per_million: 0.0, finra_taf_per_share: 0.0, finra_taf_max: 0.0, cat_fee_per_share: 0.0,
        round_reg_fees_up: false, regulatory_fees: false,
        half_spread_bps_tiers: vec![(0.0, 5.0)], auction_spread_multiplier: 1.0, impact_coef: 0.0, max_participation: 0.0,
        extra_slippage_bps: 2.0, margin_rate_spread: 0.04111, cash_rate_spread: 1.0, cash_interest_min_balance: 0.0,
        borrow_fee_annual: 0.0, ..CostModel::default()
    }
}

fn crypto_base() -> CostModel {
    CostModel {
        half_spread_bps_tiers: vec![(0.0, 1.0)], extra_slippage_bps: 1.0, fractional_shares: true, qty_decimals: 8,
        ..eu_base()
    }
}

/// Per-ticker half-spreads for the Xetra lines: the 2x fund is wider (research/05 §8).
fn eu_spreads(core_bps: f64) -> BTreeMap<String, f64> {
    [("SXR8.DE", core_bps), ("XEON.DE", core_bps), ("SPYL.DE", core_bps), ("DBPG.DE", 5.0), ("XS2L.MI", 5.0)]
        .into_iter().map(|(t, b)| (t.to_string(), b)).collect()
}

/// Presets usable in market `m`.
pub fn presets_for(m: Market) -> Vec<CostModel> {
    presets().into_iter().filter(|p| p.supports(m)).collect()
}

pub fn preset(id: &str) -> Option<CostModel> {
    presets().into_iter().find(|p| p.id == id)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ibkr_commission_schedule() {
        let c = preset("ibkr_pro_fixed").unwrap().commission;
        assert_eq!(c.cost(10.0, 1000.0), 1.0);            // minimum
        assert!((c.cost(1000.0, 50_000.0) - 5.0).abs() < 1e-9);
        assert!((c.cost(1000.0, 50.0) - 0.5).abs() < 1e-9); // 1% cap
        assert_eq!(c.cost(0.0, 0.0), 0.0);
    }
    #[test]
    fn regulatory_fees_on_sells_only() {
        let m = preset("alpaca").unwrap();
        let (sec, taf) = m.regulatory(100.0, 10_000.0);
        assert_eq!(sec, 0.0);
        assert!(taf < 0.001);
        let (sec, taf) = m.regulatory(-100.0, 10_000.0);
        assert!((sec - 0.21).abs() < 1e-9, "{sec}");     // 0.206 -> rounded up to 0.21
        assert!((taf - 0.02).abs() < 1e-3, "{taf}");
        let (sec, _) = m.regulatory(-1.0, 1.0);
        assert_eq!(sec, 0.01);                            // tiny sell still pays a cent
    }
    #[test]
    fn percentage_maker_taker_and_minimum() {
        // Bitvavo: EUR 1,000 market buy pays the 0.25% taker fee, a maker fill 0.15%
        let b = preset("bitvavo").unwrap();
        assert!((b.commission.cost(0.02, 1000.0) - 2.5).abs() < 1e-12);
        assert!((b.commission.cost_mixed(0.02, 1000.0, 1.0) - 1.5).abs() < 1e-12);
        assert!((b.commission.cost_mixed(0.02, 1000.0, 0.5) - 2.0).abs() < 1e-12);
        assert_eq!(b.regulatory(-0.02, 1000.0), (0.0, 0.0), "no SEC/FINRA outside the US");
        assert_eq!(b.round_qty(0.123456789), 0.12345679, "8 decimals for crypto");
        assert!(b.participation_cap(1e6, 50_000.0).is_none());
        assert!((b.spread_frac_for("BTC-EUR", 1e9, false) - 2e-4).abs() < 1e-15, "1 bp + 1 bp");
        // Kraken entry tier is 0.80% taker
        let k = preset("kraken_pro_entry").unwrap();
        assert!((k.commission.cost(1.0, 100.0) - 0.8).abs() < 1e-12);
        // IBKR Xetra: 0.05% with a EUR 1.25 minimum; DBPG wider than SXR8
        let i = preset("ibkr_eu").unwrap();
        assert!((i.commission.cost(1.0, 1000.0) - 1.25).abs() < 1e-12, "minimum");
        assert!((i.commission.cost(100.0, 10_000.0) - 5.0).abs() < 1e-12);
        assert!((i.spread_frac_for("DBPG.DE", 0.0, true) - 5e-4).abs() < 1e-15);
        assert!((i.spread_frac_for("SXR8.DE", 0.0, true) - 1.5e-4).abs() < 1e-15);
        assert!(!i.fractional_shares);
        // Trading 212: no commission, FX only on foreign lines
        let t = preset("trading212_eur").unwrap();
        assert_eq!(t.commission.cost(0.1, 100.0), 0.0);
        assert_eq!(t.fx_fee(100.0, false), 0.0);
        assert!((t.fx_fee(100.0, true) - 0.15).abs() < 1e-12);
        assert!((t.spread_frac_for("SXR8.DE", 0.0, true) - 7e-4).abs() < 1e-15, "5 bp + 2 bp");
        // EUR 1 flat
        assert_eq!(preset("eur1_per_order").unwrap().commission.cost(0.1, 100.0), 1.0);
        // market tags
        assert!(preset("alpaca").unwrap().supports(Market::Us) && !preset("alpaca").unwrap().supports(Market::Crypto));
        assert!(preset("zero_cost").unwrap().supports(Market::Crypto));
        assert!(presets_for(Market::Eu).iter().any(|p| p.id == "trading212_eur"));
        assert!(presets_for(Market::Us).iter().all(|p| p.id != "bitvavo"));
    }
    #[test]
    fn us_presets_keep_their_fees() {
        let a = preset("alpaca").unwrap();
        assert!(a.regulatory_fees && a.fx_fee_bps == 0.0 && a.qty_decimals == 6 && a.commission.pct == 0.0);
        assert_eq!(a.round_qty(1.23456789), (1.23456789f64 * 1e6).round() / 1e6);
        // old JSON without the new fields keeps the US behaviour
        let old: CostModel = serde_json::from_str(r#"{"id":"x","name":"x"}"#).unwrap();
        assert!(old.regulatory_fees && old.qty_decimals == 6 && old.markets.is_empty());
    }
    #[test]
    fn trading212_usd_charges_fx_on_both_sides() {
        let t = preset("trading212_usd").unwrap();
        assert!(t.supports(Market::Us) && !t.supports(Market::Eu));
        assert_eq!(t.commission.cost(3.5, 1000.0), 0.0, "zero commission");
        assert!(t.fractional_shares && t.qty_decimals == 6, "fractional shares, no whole-share rounding");
        // a US line is not 'foreign' on the USD panel, yet a EUR account converts every trade
        assert!((t.fx_fee(1000.0, false) - 1.5).abs() < 1e-12, "buy");
        assert!((t.fx_fee(-1000.0, false) - 1.5).abs() < 1e-12, "sell");
        assert!(t.regulatory_fees, "SEC/FINRA kept on (pass-through unconfirmed)");
        assert_eq!(preset("alpaca").unwrap().fx_fee(1000.0, false), 0.0);
        assert_eq!(preset("trading212_eur").unwrap().fx_fee(1000.0, false), 0.0, "EUR lines in a EUR account pay none");
    }
    #[test]
    fn spread_tiers() {
        let m = CostModel::default();
        assert_eq!(m.half_spread_bps(1e10), 0.5);
        assert_eq!(m.half_spread_bps(5e8), 4.0);
        assert_eq!(m.half_spread_bps(f64::NAN), 50.0);
    }
}
