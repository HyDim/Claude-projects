//! Markets the bot can simulate and paper-trade.
//!
//! | market   | instruments                               | calendar                    | ppy | ccy | benchmark |
//! |----------|-------------------------------------------|-----------------------------|-----|-----|-----------|
//! | `us`     | US stocks and ETFs (Yahoo)                | NYSE sessions (SPY's bars)  | 252 | USD | SPY       |
//! | `eu`     | Xetra-listed UCITS ETFs in EUR (Yahoo)    | Xetra sessions (SXR8.DE)    | 252 | EUR | SXR8.DE   |
//! | `crypto` | BTC-EUR, ETH-EUR spot (Coinbase Exchange) | every UTC day (BTC-EUR)     | 365 | EUR | BTC-EUR   |
//! | `mixed`  | SXR8.DE plus BTC-EUR and ETH-EUR          | Xetra sessions (SXR8.DE)    | 254 | EUR | SXR8.DE   |
//!
//! `mixed` is one euro account holding crypto and the S&P 500 fund (research/16). It has no
//! files of its own: it reads the EU and crypto ones, and it is **paper only** (see
//! [`Market::paper_only`]). It annualises with 254, the sessions SXR8 actually had per calendar
//! year from 2018 to 2026 (254.1), because research/16 measures years on the calendar.
//!
//! Periods per year: US and EU both use 252. Xetra has 250-256 sessions a year (it closes on
//! fewer holidays than NYSE), but 252 keeps EU numbers comparable with research/05 and 06,
//! which annualised Xetra bars with 252; the difference in an annualised Sharpe ratio is at
//! most sqrt(256/252) - 1 = 0.8%. Crypto bars cover every calendar day, so 365.
//!
//! Data layout under the data root (`data/` or `$QBOT_DATA`):
//!   us:     `prices/`                (unchanged), `rf_daily.csv`, `raw/`, `fundamentals/`
//!   eu:     `eu/prices/` tradables,  `eu/signals/` series that are not traded on Xetra
//!           (SPY's US close for the leverage strategy, EURUSD=X)
//!   crypto: `crypto/prices/`
//! EU and crypto cash earns 0 (no EUR rate series is loaded; XEON.DE is the tradable EUR
//! overnight-rate fund for strategies that want a cash yield).
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq, Eq, Hash, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
pub enum Market {
    #[default]
    Us,
    Eu,
    Crypto,
    Mixed,
}

/// A tradable instrument of a non-US market (the US universe lives in `data::universe`).
#[derive(Clone, Copy, Debug)]
pub struct Instrument {
    pub ticker: &'static str,
    pub name: &'static str,
    /// Quote currency (an EUR account pays the FX fee on anything else).
    pub currency: &'static str,
    /// Download history from this date.
    pub since: (i32, u32, u32),
}

const EU_INSTRUMENTS: &[Instrument] = &[
    Instrument { ticker: "SXR8.DE", name: "iShares Core S&P 500 UCITS ETF (Acc), Xetra", currency: "EUR", since: (2010, 1, 1) },
    Instrument { ticker: "DBPG.DE", name: "Xtrackers S&P 500 2x Leveraged Daily Swap UCITS ETF 1C, Xetra", currency: "EUR", since: (2010, 1, 1) },
    Instrument { ticker: "XS2L.MI", name: "Xtrackers S&P 500 2x Leveraged Daily Swap UCITS ETF 1C, Borsa Italiana (DBPG fallback)", currency: "EUR", since: (2010, 1, 1) },
    Instrument { ticker: "XEON.DE", name: "Xtrackers II EUR Overnight Rate Swap UCITS ETF 1C, Xetra", currency: "EUR", since: (2010, 1, 1) },
    Instrument { ticker: "SPYL.DE", name: "SPDR S&P 500 UCITS ETF (Acc), Xetra", currency: "EUR", since: (2023, 10, 1) },
];

/// Listings kept only as a backup price for another fund (XS2L.MI stands in for DBPG.DE on a day
/// Xetra has no DBPG bar). They follow another exchange's calendar, so a missing bar on one of
/// them must not hold the live runner.
pub const FALLBACK_ONLY: &[&str] = &["XS2L.MI"];

/// Series the EU strategies read but don't trade (stored in `eu/signals/`).
const EU_SIGNALS: &[Instrument] = &[
    Instrument { ticker: "SPY", name: "SPDR S&P 500 ETF (US close, USD) - signal for the leverage rule", currency: "USD", since: (1999, 1, 1) },
    Instrument { ticker: "EURUSD=X", name: "EUR/USD spot (Yahoo)", currency: "USD", since: (2003, 12, 1) },
];

const CRYPTO_INSTRUMENTS: &[Instrument] = &[
    Instrument { ticker: "BTC-EUR", name: "Bitcoin / euro (Coinbase Exchange)", currency: "EUR", since: (2016, 1, 1) },
    Instrument { ticker: "ETH-EUR", name: "Ether / euro (Coinbase Exchange)", currency: "EUR", since: (2017, 1, 1) },
];

const MIXED_INSTRUMENTS: &[Instrument] = &[EU_INSTRUMENTS[0], CRYPTO_INSTRUMENTS[0], CRYPTO_INSTRUMENTS[1]];

impl Market {
    pub const ALL: [Market; 4] = [Market::Us, Market::Eu, Market::Crypto, Market::Mixed];

    /// Sessions of this market may never be sent to a broker, whatever flags are given.
    pub fn paper_only(self) -> bool { self == Market::Mixed }

    pub fn id(self) -> &'static str {
        match self { Market::Us => "us", Market::Eu => "eu", Market::Crypto => "crypto", Market::Mixed => "mixed" }
    }
    pub fn name(self) -> &'static str {
        match self {
            Market::Us => "US stocks and ETFs (USD)",
            Market::Eu => "Xetra UCITS ETFs (EUR)",
            Market::Crypto => "Crypto spot, BTC and ETH (EUR)",
            Market::Mixed => "Crypto plus the S&P 500 fund, paper only (EUR)",
        }
    }
    pub fn parse(s: &str) -> Option<Market> {
        match s.trim().to_ascii_lowercase().as_str() {
            "us" | "usa" | "nyse" => Some(Market::Us),
            "eu" | "xetra" | "europe" => Some(Market::Eu),
            "crypto" | "btc" => Some(Market::Crypto),
            "mixed" => Some(Market::Mixed),
            _ => None,
        }
    }
    /// Directory holding this market's `prices/` (and `signals/` for EU). `mixed` has none: its
    /// panel is put together from the EU and crypto files.
    pub fn dir(self, root: &Path) -> PathBuf {
        match self { Market::Us => root.to_path_buf(), Market::Eu => root.join("eu"), Market::Crypto => root.join("crypto"), Market::Mixed => root.join("mixed") }
    }
    /// The instrument whose bars define the trading calendar.
    pub fn calendar_ticker(self) -> &'static str {
        match self { Market::Us => "SPY", Market::Eu | Market::Mixed => "SXR8.DE", Market::Crypto => "BTC-EUR" }
    }
    /// Bars per year used for every annualisation (see the module notes for EU).
    pub fn periods_per_year(self) -> f64 {
        match self { Market::Us | Market::Eu => 252.0, Market::Crypto => 365.0, Market::Mixed => 254.0 }
    }
    pub fn currency(self) -> &'static str {
        match self { Market::Us => "USD", _ => "EUR" }
    }
    /// Currency symbol for labels.
    pub fn currency_symbol(self) -> &'static str {
        match self { Market::Us => "$", _ => "€" }
    }
    pub fn benchmark(self) -> &'static str {
        match self { Market::Us => "SPY", Market::Eu | Market::Mixed => "SXR8.DE", Market::Crypto => "BTC-EUR" }
    }
    /// Cost preset used when a request doesn't name one.
    pub fn default_cost_preset(self) -> &'static str {
        match self { Market::Us => "alpaca", Market::Eu => "ibkr_eu", Market::Crypto => "bitvavo", Market::Mixed => "etp_xetra" }
    }
    /// Panel column treated as cash for the exposure statistic.
    pub fn cash_proxy(self) -> Option<&'static str> {
        match self { Market::Us => Some(crate::data::universe::CASH_PROXY), Market::Eu => Some("XEON.DE"), Market::Crypto | Market::Mixed => None }
    }
    /// Tradable instruments of EU/crypto (empty for the US, whose universe is in `data::universe`).
    pub fn instruments(self) -> &'static [Instrument] {
        match self { Market::Us => &[], Market::Eu => EU_INSTRUMENTS, Market::Crypto => CRYPTO_INSTRUMENTS, Market::Mixed => MIXED_INSTRUMENTS }
    }
    /// Non-traded signal series stored in `<dir>/signals/`.
    pub fn signal_series(self) -> &'static [Instrument] {
        match self { Market::Eu => EU_SIGNALS, _ => &[] }
    }
    pub fn instrument(self, ticker: &str) -> Option<&'static Instrument> {
        self.instruments().iter().chain(self.signal_series()).find(|i| i.ticker == ticker)
    }
    /// Quote currency of a ticker in this market (the market currency if unknown).
    pub fn quote_currency(self, ticker: &str) -> &'static str {
        self.instrument(ticker).map_or(self.currency(), |i| i.currency)
    }
    /// Bars cover every calendar day (no weekends or holidays).
    pub fn seven_day(self) -> bool { self == Market::Crypto }
}

impl std::fmt::Display for Market {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result { f.write_str(self.id()) }
}

impl std::str::FromStr for Market {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Market::parse(s).ok_or_else(|| format!("unknown market '{s}' (use us, eu, crypto or mixed)"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn market_basics() {
        assert_eq!(Market::default(), Market::Us);
        assert_eq!("crypto".parse::<Market>().unwrap(), Market::Crypto);
        assert_eq!(serde_json::to_string(&Market::Eu).unwrap(), "\"eu\"");
        assert_eq!(Market::Crypto.periods_per_year(), 365.0);
        assert_eq!(Market::Us.periods_per_year(), 252.0);
        let root = Path::new("data");
        assert_eq!(Market::Us.dir(root), Path::new("data"));
        assert_eq!(Market::Eu.dir(root).join("prices"), Path::new("data/eu/prices"));
        assert_eq!(Market::Eu.quote_currency("SPY"), "USD");
        assert_eq!(Market::Eu.quote_currency("DBPG.DE"), "EUR");
        for m in Market::ALL {
            assert!(crate::costs::preset(m.default_cost_preset()).is_some_and(|c| c.supports(m)), "{m}");
        }
    }
}
