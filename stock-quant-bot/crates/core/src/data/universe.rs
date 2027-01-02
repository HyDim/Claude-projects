//! Tradable universes.
//!
//! ETFs: liquid asset-class and sector ETFs that all still trade (no survivorship issue).
//! Stocks: point-in-time S&P 500 membership (github.com/fja05680/sp500). On each date
//! only stocks in the index that day are eligible. Yahoo lacks most delisted names, so
//! some survivorship bias remains; `coverage` measures how much.

use anyhow::Result;
use chrono::NaiveDate;
use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

pub const TREND_ETFS: &[&str] = &["SPY", "IWM", "EFA", "EEM", "VNQ", "IEF", "TLT", "TIP", "LQD", "GLD", "DBC"];
pub const SECTOR_ETFS: &[&str] = &["XLB", "XLE", "XLF", "XLI", "XLK", "XLP", "XLU", "XLV", "XLY"];
pub const OTHER_ETFS: &[&str] = &["QQQ", "SHY", "HYG", "AGG", "RSP"];
pub const CASH_PROXY: &str = "BIL";
pub const BENCHMARK: &str = "SPY";

pub fn all_etfs() -> Vec<String> {
    let mut v: BTreeSet<String> = BTreeSet::new();
    for t in TREND_ETFS.iter().chain(SECTOR_ETFS).chain(OTHER_ETFS) {
        v.insert(t.to_string());
    }
    v.insert(CASH_PROXY.into());
    v.into_iter().collect()
}

pub fn etf_description(t: &str) -> &'static str {
    match t {
        "SPY" => "US large caps", "IWM" => "US small caps", "EFA" => "Developed ex-US stocks",
        "EEM" => "Emerging-market stocks", "VNQ" => "US real estate", "IEF" => "7-10y Treasuries",
        "TLT" => "20y+ Treasuries", "TIP" => "Inflation-linked Treasuries", "LQD" => "Investment-grade corporates",
        "GLD" => "Gold", "DBC" => "Broad commodities", "BIL" => "1-3 month T-bills", "QQQ" => "Nasdaq-100",
        "XLB" => "Materials", "XLE" => "Energy", "XLF" => "Financials", "XLI" => "Industrials",
        "XLK" => "Technology", "XLP" => "Consumer staples", "XLU" => "Utilities", "XLV" => "Health care",
        "XLY" => "Consumer discretionary", "RSP" => "Equal-weight S&P 500", _ => "",
    }
}

/// Change-dated membership: date -> set of tickers in the index from that date.
pub struct Membership {
    pub snapshots: BTreeMap<NaiveDate, BTreeSet<String>>,
}

impl Membership {
    pub fn load(path: &Path) -> Result<Self> {
        let mut rdr = csv::Reader::from_path(path)?;
        let mut snapshots = BTreeMap::new();
        for rec in rdr.records() {
            let rec = rec?;
            let d = NaiveDate::parse_from_str(&rec[0], "%Y-%m-%d")?;
            let set: BTreeSet<String> = rec[1].split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect();
            snapshots.insert(d, set);
        }
        Ok(Membership { snapshots })
    }

    /// Every ticker that was a member at some point on/after `since`.
    pub fn tickers_since(&self, since: NaiveDate) -> Vec<String> {
        let mut all = BTreeSet::new();
        // include the snapshot in force at `since`
        if let Some((_, s)) = self.snapshots.range(..=since).next_back() {
            all.extend(s.iter().cloned());
        }
        for (_, s) in self.snapshots.range(since..) {
            all.extend(s.iter().cloned());
        }
        all.into_iter().collect()
    }

    /// Members in force on `d` (last snapshot on or before d).
    pub fn on(&self, d: NaiveDate) -> Option<&BTreeSet<String>> {
        self.snapshots.range(..=d).next_back().map(|(_, s)| s)
    }
}
