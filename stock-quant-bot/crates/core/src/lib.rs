//! qbot-core: market data, cost model, account simulator and strategies.
pub mod costs;
pub mod data;
pub mod engine;
pub mod market;
pub mod mat;
pub mod strategies;
pub mod tax;

pub use chrono::NaiveDate as Date;
