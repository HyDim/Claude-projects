//! Market data: download (Yahoo, Ken French, S&P 500 membership, Coinbase/Binance crypto candles),
//! storage (CSV) and the aligned panel.
pub mod crypto;
pub mod edgar;
pub mod fundamentals;
pub mod panel;
pub mod rf;
pub mod universe;
pub mod yahoo;

use std::path::PathBuf;

/// Root data directory: $QBOT_DATA or ./data
pub fn data_dir() -> PathBuf {
    std::env::var("QBOT_DATA").map(PathBuf::from).unwrap_or_else(|_| PathBuf::from("data"))
}
