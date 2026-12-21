//! Performance metrics and backtest validation statistics.
//!
//! * [`metrics`] — equity-curve metrics (CAGR, Sharpe, Sortino, drawdowns,
//!   turnover, cost drag, Newey–West alpha/beta, …).
//! * [`validation`] — overfitting and significance tests (PSR, DSR, MinTRL,
//!   stationary bootstrap CIs, Monte Carlo drawdowns, PBO/CSCV, walk-forward
//!   splits, Harvey–Liu haircuts, White Reality Check / Hansen SPA).
//!
//! Formulas follow `research/03-validation-sizing-risk.md`. Daily data with
//! 252 periods per year by default; every annualising function has a `*_ppy`
//! variant taking the market's periods per year (365 for crypto, which trades
//! every calendar day). The 252 versions call the `_ppy` ones with 252.0, so
//! their results are bit-for-bit what they were. All functions are NaN-robust and never panic on
//! empty or constant input; undefined results are `f64::NAN`.
// `!(x > 0.0)` is used on purpose: it is also true for NaN.
#![allow(clippy::neg_cmp_op_on_partial_ord)]

pub mod metrics;
pub mod util;
pub mod validation;

pub use metrics::{perf_metrics, perf_metrics_ppy, PerfMetrics};
pub use util::{norm_cdf, norm_ppf, PERIODS_PER_YEAR};
