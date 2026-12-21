//! Strategy sleeves, benchmarks and the portfolio combiner.
//!
//! Convention: a sleeve returns `Targets` whose rows exist only on its rebalance dates;
//! each row's weights sum to <= 1 (rest = cash). A row decided on day t uses data up to
//! and including the close of t; the engine trades it on day t+1.
pub mod benchmarks;
pub mod common;
pub mod lowvol;
pub mod momentum;
pub mod portfolio;
pub mod signals;
pub mod trend;
