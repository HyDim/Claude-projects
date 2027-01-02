//! Daily crypto candles in EUR from Coinbase Exchange, cross-checked against Binance.
//!
//! Coinbase Exchange's public candles endpoint
//! (`https://api.exchange.coinbase.com/products/BTC-EUR/candles?granularity=86400&start=..&end=..`)
//! returns at most 300 bars per call as `[time, low, high, open, close, volume]`, newest first.
//! A daily bar covers 00:00-24:00 UTC and is dated by its start, so the bar dated D closes at
//! 00:00 UTC on D+1 - the same print as bar D+1's open (research/07 §5). Only completed bars are
//! stored: the bar of the current UTC day is still forming and is skipped.
//!
//! Cross-check: Binance's public market-data mirror (`data-api.binance.vision`, klines BTCEUR /
//! ETHEUR, available from January 2020) - closes that differ by more than 2% are reported.
//!
//! Stored in the shared CSV layout (date, open, high, low, close, adjclose = close, volume in
//! coins, dividend 0, split 1, split_factor 1). Requests carry the User-Agent
//! "qbot-research/0.1" and nothing else about the user.
use super::yahoo::Bar;
use anyhow::{anyhow, Context, Result};
use chrono::{DateTime, Duration, NaiveDate, Utc};
use std::collections::BTreeMap;

const COINBASE: &str = "https://api.exchange.coinbase.com/products";
const BINANCE: &str = "https://data-api.binance.vision/api/v3/klines";
pub const USER_AGENT: &str = "qbot-research/0.1";

pub fn client() -> reqwest::blocking::Client {
    reqwest::blocking::Client::builder()
        .user_agent(USER_AGENT)
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .expect("http client")
}

fn get_json(cl: &reqwest::blocking::Client, url: &str, query: &[(&str, String)]) -> Result<serde_json::Value> {
    let mut last = anyhow!("no attempt");
    for attempt in 0..5u32 {
        match cl.get(url).query(query).send() {
            Ok(r) if r.status().as_u16() == 429 => last = anyhow!("rate limited"),
            Ok(r) if r.status().is_success() => return r.json().context("json"),
            Ok(r) => {
                let st = r.status();
                let body = r.text().unwrap_or_default();
                last = anyhow!("HTTP {st}: {}", body.chars().take(200).collect::<String>());
                if st.is_client_error() { return Err(last); }
            }
            Err(e) => last = e.into(),
        }
        std::thread::sleep(std::time::Duration::from_millis(500 << attempt));
    }
    Err(last)
}

fn day(ts: i64) -> NaiveDate { DateTime::from_timestamp(ts, 0).unwrap_or_default().date_naive() }

/// All completed daily candles of `product` (e.g. "BTC-EUR") from `since` to yesterday (UTC).
pub fn coinbase_daily(cl: &reqwest::blocking::Client, product: &str, since: NaiveDate) -> Result<Vec<Bar>> {
    let today = Utc::now().date_naive();
    let mut out: BTreeMap<NaiveDate, Bar> = BTreeMap::new();
    let mut from = since;
    while from < today {
        // 300 bars per request: [from, from + 299 days]
        let to = (from + Duration::days(299)).min(today - Duration::days(1));
        let v = get_json(cl, &format!("{COINBASE}/{product}/candles"), &[
            ("granularity", "86400".into()),
            ("start", format!("{from}T00:00:00Z")),
            ("end", format!("{to}T00:00:00Z")),
        ])?;
        let rows = v.as_array().ok_or_else(|| anyhow!("unexpected candles reply for {product}: {v}"))?;
        for r in rows {
            let a = r.as_array().ok_or_else(|| anyhow!("bad candle"))?;
            let num = |k: usize| a.get(k).and_then(|x| x.as_f64()).unwrap_or(f64::NAN);
            let date = day(a.first().and_then(|x| x.as_i64()).unwrap_or(0));
            if date >= today || date < since { continue; }
            let (low, high, open, close, volume) = (num(1), num(2), num(3), num(4), num(5));
            if !(close > 0.0) { continue; }
            out.insert(date, Bar {
                date, open: if open > 0.0 { open } else { close }, high, low, close, adjclose: close,
                volume: if volume.is_finite() { volume } else { 0.0 }, dividend: 0.0, split: 1.0, split_factor: 1.0,
            });
        }
        from = to + Duration::days(1);
        std::thread::sleep(std::time::Duration::from_millis(150)); // public limit: 10 requests/s
    }
    if out.len() < 30 { return Err(anyhow!("only {} daily candles for {product}", out.len())); }
    Ok(out.into_values().collect())
}

/// Daily closes of a Binance spot symbol (e.g. "BTCEUR"), completed days only.
pub fn binance_closes(cl: &reqwest::blocking::Client, symbol: &str, since: NaiveDate) -> Result<BTreeMap<NaiveDate, f64>> {
    let today = Utc::now().date_naive();
    let mut out = BTreeMap::new();
    let mut start_ms = since.and_hms_opt(0, 0, 0).unwrap().and_utc().timestamp_millis();
    loop {
        let v = get_json(cl, BINANCE, &[("symbol", symbol.into()), ("interval", "1d".into()),
                                        ("startTime", start_ms.to_string()), ("limit", "1000".into())])?;
        let rows = v.as_array().ok_or_else(|| anyhow!("unexpected klines reply for {symbol}"))?;
        if rows.is_empty() { break; }
        let mut last_open = start_ms;
        for r in rows {
            let open_ms = r[0].as_i64().unwrap_or(0);
            last_open = open_ms;
            let d = day(open_ms / 1000);
            let close: f64 = r[4].as_str().and_then(|s| s.parse().ok()).unwrap_or(f64::NAN);
            if d < today && close > 0.0 { out.insert(d, close); }
        }
        if rows.len() < 1000 { break; }
        start_ms = last_open + 86_400_000;
        std::thread::sleep(std::time::Duration::from_millis(150));
    }
    Ok(out)
}

/// Comparison of two close series on their common dates.
#[derive(Clone, Debug, Default, serde::Serialize)]
pub struct CrossCheck {
    pub common_days: usize,
    /// Days whose closes differ by more than 2%.
    pub over_2pct: usize,
    pub max_diff: f64,
    pub max_diff_date: Option<NaiveDate>,
    pub median_diff: f64,
}

pub fn cross_check(bars: &[Bar], other: &BTreeMap<NaiveDate, f64>) -> CrossCheck {
    let mut diffs: Vec<(NaiveDate, f64)> = bars.iter()
        .filter_map(|b| other.get(&b.date).map(|o| (b.date, (b.close / o - 1.0).abs())))
        .filter(|(_, x)| x.is_finite()).collect();
    let mut c = CrossCheck { common_days: diffs.len(), ..Default::default() };
    if diffs.is_empty() { return c; }
    c.over_2pct = diffs.iter().filter(|(_, x)| *x > 0.02).count();
    let (d, m) = diffs.iter().cloned().fold((None, 0.0f64), |acc, (d, x)| if x > acc.1 { (Some(d), x) } else { acc });
    c.max_diff = m;
    c.max_diff_date = d;
    diffs.sort_by(|a, b| a.1.total_cmp(&b.1));
    c.median_diff = diffs[diffs.len() / 2].1;
    c
}

/// Binance symbol for a Coinbase EUR product ("BTC-EUR" -> "BTCEUR").
pub fn binance_symbol(product: &str) -> String { product.replace('-', "") }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cross_check_counts_mismatches() {
        let d0 = NaiveDate::from_ymd_opt(2021, 1, 1).unwrap();
        let bars: Vec<Bar> = (0..5).map(|k| Bar { date: d0 + Duration::days(k), close: 100.0, ..Default::default() }).collect();
        let other: BTreeMap<NaiveDate, f64> = [(d0, 100.0), (d0 + Duration::days(1), 101.0), (d0 + Duration::days(2), 97.0)].into_iter().collect();
        let c = cross_check(&bars, &other);
        assert_eq!(c.common_days, 3);
        assert_eq!(c.over_2pct, 1);
        assert_eq!(c.max_diff_date, Some(d0 + Duration::days(2)));
        assert_eq!(binance_symbol("ETH-EUR"), "ETHEUR");
    }
}
