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

use serde::{Deserialize, Serialize};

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
}

impl Default for Commission {
    fn default() -> Self { Commission { per_share: 0.0, per_order: 0.0, minimum: 0.0, max_pct: 1.0, pass_through_per_share: 0.0 } }
}

impl Commission {
    pub fn cost(&self, shares: f64, notional: f64) -> f64 {
        let (q, v) = (shares.abs(), notional.abs());
        if q == 0.0 { return 0.0; }
        let c = (q * self.per_share + self.per_order).max(self.minimum).min(v * self.max_pct);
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
    pub min_order_notional: f64,
    pub dividend_withholding: f64,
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
            dividend_withholding: 0.0,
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
    /// Square-root market impact as a fraction of price.
    pub fn impact_frac(&self, notional: f64, adv: f64, daily_vol: f64) -> f64 {
        let adv = if adv.is_finite() && adv > 0.0 { adv } else { 1e6 };
        let sig = if daily_vol.is_finite() { daily_vol } else { 0.02 };
        self.impact_coef * sig * (notional.abs() / adv).sqrt()
    }
    /// (SEC fee, FINRA TAF + CAT) for one order; SEC and TAF on sells only.
    pub fn regulatory(&self, shares: f64, notional: f64) -> (f64, f64) {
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
            fractional_shares: true, min_order_notional: 1.0, ..base.clone()
        },
        CostModel {
            id: "ibkr_pro_tiered".into(), name: "Interactive Brokers Pro (tiered)".into(),
            commission: Commission { per_share: 0.0035, minimum: 0.35, max_pct: 0.01, pass_through_per_share: 0.0015, ..Default::default() },
            extra_slippage_bps: 0.5, round_reg_fees_up: false, margin_rate_spread: 0.015, cash_rate_spread: 0.005,
            cash_interest_min_balance: 10_000.0, fractional_shares: false, min_order_notional: 0.0, ..base.clone()
        },
        CostModel {
            id: "ibkr_pro_fixed".into(), name: "Interactive Brokers Pro (fixed)".into(),
            commission: Commission { per_share: 0.005, minimum: 1.0, max_pct: 0.01, ..Default::default() },
            extra_slippage_bps: 0.5, round_reg_fees_up: false, margin_rate_spread: 0.015, cash_rate_spread: 0.005,
            cash_interest_min_balance: 10_000.0, fractional_shares: false, min_order_notional: 0.0, ..base.clone()
        },
        CostModel {
            id: "ibkr_lite".into(), name: "Interactive Brokers Lite".into(),
            extra_slippage_bps: 1.5, round_reg_fees_up: false, margin_rate_spread: 0.025, cash_rate_spread: 0.015,
            cash_interest_min_balance: 10_000.0, fractional_shares: false, min_order_notional: 0.0, ..base.clone()
        },
        CostModel {
            id: "schwab".into(), name: "Charles Schwab (API)".into(),
            extra_slippage_bps: 1.5, margin_rate_spread: 0.08, cash_rate_spread: 0.045,
            fractional_shares: false, min_order_notional: 0.0, ..base.clone()
        },
        CostModel {
            id: "zero_cost".into(), name: "Frictionless (reference only)".into(),
            sec_fee_per_million: 0.0, finra_taf_per_share: 0.0, cat_fee_per_share: 0.0, round_reg_fees_up: false,
            half_spread_bps_tiers: vec![(0.0, 0.0)], impact_coef: 0.0, extra_slippage_bps: 0.0,
            margin_rate_spread: 0.0, cash_rate_spread: 0.0, borrow_fee_annual: 0.0, min_order_notional: 0.0,
            ..base
        },
    ]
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
    fn spread_tiers() {
        let m = CostModel::default();
        assert_eq!(m.half_spread_bps(1e10), 0.5);
        assert_eq!(m.half_spread_bps(5e8), 4.0);
        assert_eq!(m.half_spread_bps(f64::NAN), 50.0);
    }
}
