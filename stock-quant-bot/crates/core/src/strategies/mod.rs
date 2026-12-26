//! Strategy sleeves, benchmarks and the portfolio combiner.
//!
//! Convention: a sleeve returns `Targets` whose rows exist only on its rebalance dates;
//! each row's weights sum to <= 1 (rest = cash). A row decided on day t uses data up to
//! and including the close of t; the engine trades it on day t+1.
//!
//! Sleeves (trend, momentum, lowvol, lab signals) feed the US portfolio in `portfolio.rs`.
//! Whole-account strategies for any market (EU, crypto, stand-alone US) register in
//! `registry.rs`; lookbacks count bars, so check `p.periods_per_year` (252 or 365).
pub mod benchmarks;
pub mod common;
pub mod crypto_over_fund;
pub mod crypto_trend;
pub mod lowvol;
pub mod lrs;
pub mod momentum;
pub mod pie;
pub mod portfolio;
pub mod registry;
pub mod signals;
pub mod trend;
