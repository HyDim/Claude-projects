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

/// HTTP client for Yahoo. `QBOT_USER_AGENT` overrides the default User-Agent.
pub fn client() -> reqwest::blocking::Client {
    let ua = std::env::var("QBOT_USER_AGENT").ok().filter(|s| !s.trim().is_empty()).unwrap_or_else(|| UA.to_string());
    reqwest::blocking::Client::builder()
        .user_agent(ua)
        .timeout(Duration::from_secs(30))
        .build()
        .expect("http client")
}

/// Yahoo exchange suffixes (Xetra, Milan, Paris, London, ...): kept as they are.
const EXCHANGE_SUFFIXES: &[&str] = &["DE", "F", "MI", "PA", "L", "AS", "SW", "MC", "BR", "VI", "IR", "LS", "CO", "ST", "OL", "HE"];

/// Index-style tickers (BRK.B) -> Yahoo symbols (BRK-B); exchange-suffixed tickers (SXR8.DE)
/// and Yahoo's own symbols (EURUSD=X, ^GSPC) pass through.
pub fn yahoo_symbol(t: &str) -> String {
    match t.rsplit_once('.') {
        Some((_, suffix)) if EXCHANGE_SUFFIXES.contains(&suffix) => t.to_string(),
        _ => t.replace('.', "-"),
    }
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

/// What [`clean_bad_prints`] changed.
#[derive(Clone, Debug, Default)]
pub struct CleanLog {
    /// Bars dropped as bad prints (a jump that reverted within a few sessions).
    pub dropped: Vec<NaiveDate>,
    /// Unadjusted splits/consolidations detected and adjusted: (date, ratio new/old price).
    pub splits: Vec<(NaiveDate, f64)>,
    /// Bars dropped from the start of the history because the listing's first quotes end in
    /// an unexplained level shift (stale or mis-scaled early quotes): (count, first kept date).
    pub trimmed: Option<(usize, NaiveDate)>,
    /// Jumps that neither reverted nor matched a split ratio (kept, but suspicious).
    pub unexplained: Vec<(NaiveDate, f64)>,
}

impl CleanLog {
    pub fn is_clean(&self) -> bool {
        self.dropped.is_empty() && self.splits.is_empty() && self.unexplained.is_empty() && self.trimmed.is_none()
    }
}

/// Bad-print and split filter for thinly quoted listings (Yahoo's UCITS history; research/05
/// §4.1a found bad prints in DBPG.DE, prices 300x off in CL2.PA and an unadjusted 20:1
/// consolidation in 3USL.MI).
///
/// Rules, applied to the close from the last good bar:
/// * **Bad print**: a daily |log return| above 0.25 (a 22% fall or 28% rise; a 2x S&P 500 fund
///   lost 24% on its worst day) that comes back - within 5 sessions a close is within 10% of
///   the pre-jump level - is a bad print; the bars in between are dropped. (research/05 used a
///   0.5 trigger; on the current Yahoo history DBPG.DE's bad prints are zero-volume quotes about
///   1.45x off, log jumps of 0.27-0.40 that revert the next day, so 0.5 would miss them. The
///   tight reversion test keeps genuine crash-and-rebound days.) On a zero-volume bar - a quote,
///   not a trade - the trigger is 0.10 and the price must come back to within a third of the
///   jump (DBPG.DE has +17-18% zero-volume quotes in 2025-26 that revert the next day).
/// * **Split/consolidation**: a jump above 0.5 that persists and is within 5% of a whole ratio
///   (2, 3, 4, 5, 8, 10, 20, 25, 50, 100, 200, 250, 300, 500, 1000, either way) on a day Yahoo
///   recorded no split is an unadjusted split: earlier bars are rescaled to the new units
///   (prices x k, volume / k) and the day gets split = 1/k so share counts stay right.
/// * **Early-listing repair**: any other persistent jump above 0.25 in the first 300 bars, after
///   a stretch where most days had no volume, means the listing's first quotes are unreliable
///   (SXR8.DE quoted a stale ~EUR 97 until 2010-11-01, then 73): everything before it is dropped.
/// * Anything else is kept and reported as unexplained.
fn lr_abs_small(prev: f64, cur: f64) -> bool { (cur / prev).ln().abs() <= 0.10 }

pub fn clean_bad_prints(bars: &mut Vec<Bar>) -> CleanLog {
    const SPIKE: f64 = 0.25;
    const LIMIT: f64 = 0.5;
    const REVERT_WINDOW: usize = 5;
    const RATIOS: &[f64] = &[2.0, 3.0, 4.0, 5.0, 8.0, 10.0, 20.0, 25.0, 50.0, 100.0, 200.0, 250.0, 300.0, 500.0, 1000.0];
    let mut log = CleanLog::default();
    let mut i = 1;
    while i < bars.len() {
        let prev = bars[i - 1].close;
        let cur = bars[i].close;
        if !(prev > 0.0 && cur > 0.0) { i += 1; continue; }
        if lr_abs_small(prev, cur) { i += 1; continue; }
        let lr = (cur / prev).ln();
        let quote_only = !(bars[i].volume > 0.0);
        if lr.abs() <= if quote_only { 0.10 } else { SPIKE } { i += 1; continue; }
        // does it come back?
        let tol = 0.1f64.min(lr.abs() / 3.0);
        let back = (i + 1..bars.len().min(i + 1 + REVERT_WINDOW)).find(|&j| bars[j].close > 0.0 && (bars[j].close / prev).ln().abs() < tol);
        if let Some(j) = back {
            log.dropped.extend(bars[i..j].iter().map(|b| b.date));
            bars.drain(i..j);
            continue; // re-check the reverted bar against prev
        }
        let k = cur / prev;
        let nice = RATIOS.iter().flat_map(|r| [*r, 1.0 / *r]).find(|r| (k / r).ln().abs() < 0.05);
        match nice {
            Some(r) if lr.abs() > LIMIT && bars[i].split == 1.0 => {
                for b in bars[..i].iter_mut() {
                    b.open *= r; b.high *= r; b.low *= r; b.close *= r; b.adjclose *= r;
                    b.dividend *= r; b.volume /= r; b.split_factor /= r;
                }
                bars[i].split = 1.0 / r;
                log.splits.push((bars[i].date, r));
            }
            _ if i < 300 && log.trimmed.is_none() && bars[..i].iter().filter(|b| !(b.volume > 0.0)).count() * 2 >= i => {
                log.trimmed = Some((i, bars[i].date));
                log.dropped.retain(|d| *d > bars[i].date);
                log.splits.clear();
                bars.drain(..i);
                i = 1;
                continue;
            }
            _ => log.unexplained.push((bars[i].date, k)),
        }
        i += 1;
    }
    log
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

#[cfg(test)]
mod tests {
    use super::*;
    fn bars(closes: &[f64]) -> Vec<Bar> {
        let d0 = NaiveDate::from_ymd_opt(2012, 1, 2).unwrap();
        closes.iter().enumerate().map(|(k, c)| Bar {
            date: d0 + chrono::Duration::days(k as i64), open: *c, high: *c, low: *c, close: *c, adjclose: *c,
            volume: 1000.0, dividend: 0.0, split: 1.0, split_factor: 1.0,
        }).collect()
    }
    #[test]
    fn symbols() {
        assert_eq!(yahoo_symbol("BRK.B"), "BRK-B");
        assert_eq!(yahoo_symbol("SXR8.DE"), "SXR8.DE");
        assert_eq!(yahoo_symbol("XS2D.L"), "XS2D.L");
        assert_eq!(yahoo_symbol("EURUSD=X"), "EURUSD=X");
    }
    #[test]
    fn bad_print_dropped_split_adjusted() {
        // one-day spike that reverts: dropped
        let mut b = bars(&[10.0, 10.1, 30.0, 10.2, 10.3]);
        let log = clean_bad_prints(&mut b);
        assert_eq!(log.dropped.len(), 1);
        assert_eq!(b.iter().map(|x| x.close).collect::<Vec<_>>(), vec![10.0, 10.1, 10.2, 10.3]);
        // a three-day run quoted 300x off: all three dropped
        let mut b = bars(&[5.0, 1500.0, 1510.0, 1490.0, 5.1, 5.2]);
        let log = clean_bad_prints(&mut b);
        assert_eq!(log.dropped.len(), 3);
        assert_eq!(b.len(), 3);
        // an unadjusted 20:1 consolidation: history rescaled, split recorded
        let mut b = bars(&[1.0, 1.02, 20.5, 20.6]);
        let log = clean_bad_prints(&mut b);
        assert_eq!(log.splits, vec![(b[2].date, 20.0)]);
        assert!((b[1].close - 20.4).abs() < 1e-9 && (b[1].split_factor - 0.05).abs() < 1e-12);
        assert!((b[1].close * b[1].split_factor - 1.02).abs() < 1e-12, "as-traded price unchanged");
        assert_eq!(b[2].split, 0.05);
        // a +17% zero-volume quote that reverts is dropped; the same move on volume is kept
        let mut b = bars(&[20.0, 20.2, 23.9, 20.4, 20.5]);
        b[2].volume = 0.0;
        assert_eq!(clean_bad_prints(&mut b).dropped.len(), 1);
        let mut b = bars(&[20.0, 20.2, 23.9, 20.4, 20.5]);
        assert!(clean_bad_prints(&mut b).is_clean());
        // ordinary data untouched, including a crash that rebounds only partly
        let mut b = bars(&[10.0, 8.5, 9.0, 10.5]);
        assert!(clean_bad_prints(&mut b).is_clean());
        let mut b = bars(&[100.0, 76.0, 85.0, 80.0, 84.0, 86.0, 88.0]);
        let log = clean_bad_prints(&mut b);
        assert!(log.dropped.is_empty() && log.trimmed.is_none() && b.len() == 7, "a traded crash is kept");
        // a stale (no volume) early listing that ends in a level shift is trimmed
        let mut v = vec![97.0; 10];
        v.extend([73.0, 72.5, 73.1]);
        let mut b = bars(&v);
        for x in b.iter_mut().take(10) { x.volume = 0.0; }
        let log = clean_bad_prints(&mut b);
        assert_eq!(log.trimmed.map(|t| t.0), Some(10));
        assert_eq!(b.len(), 3);
        // ... but late in a history the jump is only reported
        let mut v: Vec<f64> = (0..400).map(|k| 50.0 + (k % 7) as f64 * 0.1).collect();
        v.extend([30.0, 30.2]);
        let mut b = bars(&v);
        let log = clean_bad_prints(&mut b);
        assert!(log.trimmed.is_none() && log.unexplained.len() == 1 && b.len() == 402);
    }
}
