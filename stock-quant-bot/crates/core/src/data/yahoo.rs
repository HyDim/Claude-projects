//! Daily OHLCV from Yahoo Finance's public chart endpoint, stored as one CSV per ticker.
//!
//! Columns: date, open, high, low, close (split-adjusted), adjclose (split+dividend
//! adjusted), volume, dividend (per split-adjusted share), split (ratio on that day),
//! split_factor (product of all later splits: as-traded price = close * split_factor).
//! Keeping both lets the simulator hold real share counts at real prices.

use anyhow::{anyhow, Context, Result};
use chrono::{DateTime, NaiveDate, Utc};
use rayon::prelude::*;
use serde::Deserialize;
use std::collections::BTreeMap;
use std::path::Path;
use std::time::Duration;

const CHART_URL: &str = "https://query1.finance.yahoo.com/v8/finance/chart/";
const UA: &str = "Mozilla/5.0 (X11; Linux x86_64) qbot/0.1";

#[derive(Clone, Debug, Default)]
pub struct Bar {
    pub date: NaiveDate,
    pub open: f64,
    pub high: f64,
    pub low: f64,
    pub close: f64,
    pub adjclose: f64,
    pub volume: f64,
    pub dividend: f64,
    pub split: f64,
    pub split_factor: f64,
}

pub fn client() -> reqwest::blocking::Client {
    reqwest::blocking::Client::builder()
        .user_agent(UA)
        .timeout(Duration::from_secs(30))
        .build()
        .expect("http client")
}

/// Index-style tickers (BRK.B) -> Yahoo symbols (BRK-B).
pub fn yahoo_symbol(t: &str) -> String {
    t.replace('.', "-")
}

#[derive(Deserialize)]
struct ChartResp { chart: Chart }
#[derive(Deserialize)]
struct Chart { result: Option<Vec<ChartResult>> }
#[derive(Deserialize)]
struct ChartResult {
    meta: serde_json::Value,
    timestamp: Option<Vec<i64>>,
    #[serde(default)]
    events: Option<Events>,
    indicators: Indicators,
}
#[derive(Deserialize, Default)]
struct Events {
    #[serde(default)]
    dividends: BTreeMap<String, DivEv>,
    #[serde(default)]
    splits: BTreeMap<String, SplitEv>,
}
#[derive(Deserialize)]
struct DivEv { amount: f64, date: i64 }
#[derive(Deserialize)]
struct SplitEv { date: i64, numerator: f64, denominator: f64 }
#[derive(Deserialize)]
struct Indicators { quote: Vec<Quote>, #[serde(default)] adjclose: Option<Vec<AdjClose>> }
#[derive(Deserialize)]
struct Quote {
    open: Option<Vec<Option<f64>>>,
    high: Option<Vec<Option<f64>>>,
    low: Option<Vec<Option<f64>>>,
    close: Option<Vec<Option<f64>>>,
    volume: Option<Vec<Option<f64>>>,
}
#[derive(Deserialize)]
struct AdjClose { adjclose: Option<Vec<Option<f64>>> }

/// Exchange-local calendar date of a UTC timestamp (US exchanges: New York, UTC-4/-5).
/// Daily bars are stamped at the 09:30 open, so shifting by -5h is always the right date.
fn ny_date(ts: i64) -> NaiveDate {
    let dt: DateTime<Utc> = DateTime::from_timestamp(ts - 5 * 3600, 0).unwrap_or_default();
    dt.date_naive()
}

/// Fetch full daily history. Ok(None) when Yahoo has no such symbol.
pub fn fetch_history(cl: &reqwest::blocking::Client, ticker: &str, start: NaiveDate) -> Result<Option<Vec<Bar>>> {
    let p1 = start.and_hms_opt(0, 0, 0).unwrap().and_utc().timestamp();
    let p2 = Utc::now().timestamp() + 86_400;
    let url = format!("{CHART_URL}{}", yahoo_symbol(ticker));
    let mut last_err = anyhow!("no attempt");
    for attempt in 0..4u32 {
        let resp = cl
            .get(&url)
            .query(&[("period1", p1.to_string()), ("period2", p2.to_string()), ("interval", "1d".into()),
                     ("events", "div,splits".into()), ("includeAdjustedClose", "true".into())])
            .send();
        match resp {
            Ok(r) if r.status().as_u16() == 404 => return Ok(None),
            Ok(r) if r.status().as_u16() == 429 => {
                std::thread::sleep(Duration::from_secs(2u64 << attempt));
                last_err = anyhow!("rate limited");
            }
            Ok(r) if r.status().is_success() => {
                let body: ChartResp = r.json().context("chart json")?;
                return Ok(body.chart.result.and_then(|mut v| v.pop()).and_then(parse));
            }
            Ok(r) => last_err = anyhow!("HTTP {}", r.status()),
            Err(e) => last_err = e.into(),
        }
        std::thread::sleep(Duration::from_millis(500 << attempt));
    }
    Err(last_err)
}

fn parse(res: ChartResult) -> Option<Vec<Bar>> {
    let ts = res.timestamp?;
    let q = res.indicators.quote.into_iter().next()?;
    let col = |v: &Option<Vec<Option<f64>>>, i: usize| v.as_ref().and_then(|x| x.get(i).copied().flatten()).unwrap_or(f64::NAN);
    let adj = res.indicators.adjclose.and_then(|mut a| a.pop()).and_then(|a| a.adjclose);
    let mut bars: BTreeMap<NaiveDate, Bar> = BTreeMap::new();
    for (i, &t) in ts.iter().enumerate() {
        let close = col(&q.close, i);
        if !(close > 0.0) { continue; }
        let d = ny_date(t);
        let mut open = col(&q.open, i);
        if !(open > 0.0) || open / close > 3.0 || close / open > 3.0 { open = close; }
        let high = col(&q.high, i);
        let low = col(&q.low, i);
        let ac = adj.as_ref().and_then(|a| a.get(i).copied().flatten()).unwrap_or(close);
        bars.insert(d, Bar {
            date: d, open, high: if high.is_finite() { high } else { close }, low: if low.is_finite() { low } else { close },
            close, adjclose: if ac.is_finite() { ac } else { close }, volume: col(&q.volume, i).max(0.0).max(0.0),
            dividend: 0.0, split: 1.0, split_factor: 1.0,
        });
    }
    if bars.len() < 20 { return None; }
    let ev = res.events.unwrap_or_default();
    for d in ev.dividends.values() {
        if let Some(b) = bars.get_mut(&ny_date(d.date)) { b.dividend += d.amount; }
    }
    for s in ev.splits.values() {
        if s.numerator > 0.0 && s.denominator > 0.0 {
            if let Some(b) = bars.get_mut(&ny_date(s.date)) { b.split *= s.numerator / s.denominator; }
        }
    }
    let mut v: Vec<Bar> = bars.into_values().collect();
    // NaN volume -> 0
    for b in v.iter_mut() { if !b.volume.is_finite() { b.volume = 0.0; } }
    // split_factor: product of splits strictly after each date
    let mut acc = 1.0;
    for b in v.iter_mut().rev() {
        b.split_factor = acc;
        acc *= b.split;
    }
    let _ = res.meta;
    Some(v)
}

/// Atomic write (temp file + rename) so a crash or a concurrent reader never sees half a file.
pub fn write_csv(path: &Path, bars: &[Bar]) -> Result<()> {
    let tmp = path.with_extension("csv.part");
    write_csv_raw(&tmp, bars)?;
    std::fs::rename(&tmp, path)?;
    Ok(())
}

fn write_csv_raw(path: &Path, bars: &[Bar]) -> Result<()> {
    let mut w = csv::Writer::from_path(path)?;
    w.write_record(["date", "open", "high", "low", "close", "adjclose", "volume", "dividend", "split", "split_factor"])?;
    for b in bars {
        w.write_record(&[
            b.date.to_string(), fmt(b.open), fmt(b.high), fmt(b.low), fmt(b.close), fmt(b.adjclose),
            fmt(b.volume), fmt(b.dividend), fmt(b.split), fmt(b.split_factor),
        ])?;
    }
    w.flush()?;
    Ok(())
}

fn fmt(x: f64) -> String {
    if x.is_finite() { format!("{x}") } else { String::new() }
}

pub fn read_csv(path: &Path) -> Result<Vec<Bar>> {
    let mut r = csv::Reader::from_path(path)?;
    let mut out = Vec::new();
    for rec in r.records() {
        let rec = rec?;
        let f = |i: usize| rec.get(i).and_then(|s| s.parse::<f64>().ok()).unwrap_or(f64::NAN);
        out.push(Bar {
            date: NaiveDate::parse_from_str(&rec[0], "%Y-%m-%d")?,
            open: f(1), high: f(2), low: f(3), close: f(4), adjclose: f(5), volume: f(6),
            dividend: f(7), split: f(8), split_factor: f(9),
        });
    }
    Ok(out)
}

/// Download many tickers in parallel into `dir/<TICKER>.csv`. Returns (ticker, rows) with 0 = missing.
pub fn download_many(tickers: &[String], dir: &Path, start: NaiveDate, refresh: bool) -> Vec<(String, usize)> {
    std::fs::create_dir_all(dir).ok();
    let cl = client();
    let pool = rayon::ThreadPoolBuilder::new().num_threads(8).build().expect("pool");
    pool.install(|| {
        tickers
            .par_iter()
            .map(|t| {
                let path = dir.join(format!("{t}.csv"));
                if path.exists() && !refresh {
                    let n = read_csv(&path).map(|b| b.len()).unwrap_or(0);
                    return (t.clone(), n);
                }
                match fetch_history(&cl, t, start) {
                    Ok(Some(bars)) => {
                        let n = bars.len();
                        if write_csv(&path, &bars).is_ok() { (t.clone(), n) } else { (t.clone(), 0) }
                    }
                    _ => (t.clone(), 0),
                }
            })
            .collect()
    })
}

#[derive(Clone, Debug, serde::Serialize)]
pub struct LiveQuote {
    pub price: f64,
    pub time: i64,
    pub prev_close: f64,
}

/// Latest regular-market price (used by the live paper trader for intraday marks and fills).
pub fn latest_quotes(cl: &reqwest::blocking::Client, tickers: &[String]) -> BTreeMap<String, LiveQuote> {
    let pool = rayon::ThreadPoolBuilder::new().num_threads(8).build().expect("pool");
    pool.install(|| {
        tickers
            .par_iter()
            .filter_map(|t| {
                let url = format!("{CHART_URL}{}", yahoo_symbol(t));
                let r = cl.get(&url).query(&[("range", "1d"), ("interval", "5m")]).send().ok()?;
                let v: serde_json::Value = r.json().ok()?;
                let meta = &v["chart"]["result"][0]["meta"];
                let price = meta["regularMarketPrice"].as_f64()?;
                Some((t.clone(), LiveQuote {
                    price,
                    time: meta["regularMarketTime"].as_i64().unwrap_or(0),
                    prev_close: meta["chartPreviousClose"].as_f64().unwrap_or(f64::NAN),
                }))
            })
            .collect()
    })
}
