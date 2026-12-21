//! Aligned price panel (trading day x ticker) shared by strategies, the backtester and the live trader.
//!
//! Prices come in three flavours:
//!   `close`/`open`          split-adjusted (signals on price levels, e.g. 52-week high)
//!   `tr`                    total-return index (returns and momentum signals)
//!   `raw_open`/`raw_close`  as-traded prices (share counts, per-share fees)

use super::{rf, universe, yahoo};
use crate::mat::Mat;
use anyhow::{anyhow, Result};
use chrono::NaiveDate;
use rayon::prelude::*;
use std::collections::{BTreeSet, HashMap};
use std::path::Path;

#[derive(Clone)]
pub struct Panel {
    pub dates: Vec<NaiveDate>,
    pub tickers: Vec<String>,
    pub index: HashMap<String, usize>,
    pub open: Mat,
    pub close: Mat,
    pub tr: Mat,
    pub raw_open: Mat,
    pub raw_close: Mat,
    pub raw_div: Mat,
    pub split: Mat,
    pub volume: Mat,
    /// Daily risk-free rate (decimal per trading day).
    pub rf: Vec<f64>,
    /// Point-in-time *stock* universe membership (ETFs are always false).
    pub eligible: Vec<Vec<bool>>, // [col][row]
    pub is_etf: Vec<bool>,
    /// Fraction of index members with price data, per date.
    pub coverage: Vec<f64>,
    /// The trading day after the last date, when the panel stops at a live "today" (set by the
    /// live runner from the exchange calendar). `None` in backtests, where the last date ends the
    /// sample and counts as the end of its week, month and year.
    pub next_session: Option<NaiveDate>,
    /// Point-in-time company fundamentals from SEC EDGAR (empty until `qbot download --fundamentals`).
    pub fund: std::sync::Arc<super::fundamentals::Fundamentals>,
}

impl Panel {
    pub fn t(&self) -> usize { self.dates.len() }
    pub fn n(&self) -> usize { self.tickers.len() }
    pub fn col(&self, ticker: &str) -> Option<usize> { self.index.get(ticker).copied() }

    /// Close-to-close total returns.
    pub fn returns(&self) -> Mat {
        self.tr.map_cols(|x| crate::mat::pct_change(x, 1))
    }

    /// Rolling mean daily traded value in dollars (split-adjusted price x volume = real $).
    pub fn dollar_volume(&self, window: usize) -> Mat {
        let dv = self.close.zip_map(&self.volume, |c, v| c * v);
        dv.map_cols(|x| crate::mat::rolling_mean(x, window, 5))
    }

    pub fn date_index(&self, d: NaiveDate) -> Option<usize> {
        self.dates.binary_search(&d).ok()
    }

    /// First index with date >= d.
    pub fn first_on_or_after(&self, d: NaiveDate) -> usize {
        self.dates.partition_point(|x| *x < d)
    }
}

struct Loaded {
    ticker: String,
    bars: Vec<yahoo::Bar>,
}

/// Build a panel for `tickers` on the calendar of `calendar_ticker`, between start and end.
pub fn load_panel(dir: &Path, tickers: &[String], start: Option<NaiveDate>, end: Option<NaiveDate>,
                  calendar_ticker: &str) -> Result<Panel> {
    let prices = dir.join("prices");
    let cal_bars = yahoo::read_csv(&prices.join(format!("{calendar_ticker}.csv")))
        .map_err(|e| anyhow!("calendar {calendar_ticker} missing - run `qbot download` first ({e})"))?;
    let dates: Vec<NaiveDate> = cal_bars.iter().map(|b| b.date)
        .filter(|d| start.is_none_or(|s| *d >= s) && end.is_none_or(|e| *d <= e)).collect();
    if dates.len() < 2 { return Err(anyhow!("no trading days in the requested range")); }
    let loaded: Vec<Loaded> = tickers.par_iter().filter_map(|t| {
        let bars = yahoo::read_csv(&prices.join(format!("{t}.csv"))).ok()?;
        if bars.is_empty() { return None; }
        Some(Loaded { ticker: t.clone(), bars })
    }).collect();
    let n = loaded.len();
    let t = dates.len();
    let pos: HashMap<NaiveDate, usize> = dates.iter().enumerate().map(|(i, d)| (*d, i)).collect();
    let mut m: Vec<Mat> = (0..9).map(|_| Mat::nan(t, n)).collect(); // open close adj vol div split sf high low
    for (c, l) in loaded.iter().enumerate() {
        for b in &l.bars {
            if let Some(&r) = pos.get(&b.date) {
                m[0].set(r, c, b.open); m[1].set(r, c, b.close); m[2].set(r, c, b.adjclose);
                m[3].set(r, c, b.volume); m[4].set(r, c, b.dividend); m[5].set(r, c, b.split);
                m[6].set(r, c, b.split_factor);
            }
        }
    }
    let (mut open, mut close, mut tr, mut vol, div, split, sf) =
        (m[0].clone(), m[1].clone(), m[2].clone(), m[3].clone(), m[4].clone(), m[5].clone(), m[6].clone());
    let mut raw_open = Mat::nan(t, n);
    let mut raw_close = Mat::nan(t, n);
    let mut raw_div = Mat::new(t, n, 0.0);
    let mut split_m = Mat::new(t, n, 1.0);
    for c in 0..n {
        // alive = between first and last valid close; forward-fill inside (halts)
        let col = close.col(c);
        let first = col.iter().position(|v| v.is_finite());
        let last = col.iter().rposition(|v| v.is_finite());
        let (Some(f), Some(l)) = (first, last) else { continue };
        let mut lc = f64::NAN; let mut ltr = f64::NAN; let mut lsf = f64::NAN;
        // split_factor of the first valid day, for back-fill
        let sf0 = sf.col(c)[f];
        for r in 0..t {
            if r < f || r > l {
                close.set(r, c, f64::NAN); open.set(r, c, f64::NAN); tr.set(r, c, f64::NAN); vol.set(r, c, f64::NAN);
                continue;
            }
            let cv = close.get(r, c);
            if cv.is_finite() { lc = cv; } else { close.set(r, c, lc); }
            let ov = open.get(r, c);
            if !ov.is_finite() { open.set(r, c, close.get(r, c)); }
            let tv = tr.get(r, c);
            if tv.is_finite() { ltr = tv; } else { tr.set(r, c, ltr); }
            let s = sf.get(r, c);
            if s.is_finite() { lsf = s; }
            let factor = if lsf.is_finite() { lsf } else { sf0 };
            raw_open.set(r, c, open.get(r, c) * factor);
            raw_close.set(r, c, close.get(r, c) * factor);
            let d = div.get(r, c);
            if d.is_finite() && d > 0.0 { raw_div.set(r, c, d * factor); }
            let sp = split.get(r, c);
            if sp.is_finite() && sp > 0.0 { split_m.set(r, c, sp); }
            if !vol.get(r, c).is_finite() { vol.set(r, c, 0.0); }
        }
    }
    let tickers: Vec<String> = loaded.into_iter().map(|l| l.ticker).collect();
    let index = tickers.iter().enumerate().map(|(i, s)| (s.clone(), i)).collect();
    let etfs: BTreeSet<String> = universe::all_etfs().into_iter().collect();
    let is_etf: Vec<bool> = tickers.iter().map(|s| etfs.contains(s)).collect();
    let rf = rf::load_aligned(dir, &dates);
    Ok(Panel {
        eligible: vec![vec![false; t]; n],
        coverage: vec![f64::NAN; t],
        dates, tickers, index, open, close, tr, raw_open, raw_close, raw_div, split: split_m, volume: vol, rf, is_etf, next_session: None, fund: Default::default(),
    })
}

/// All tickers with a price file on disk.
pub fn available(dir: &Path) -> BTreeSet<String> {
    std::fs::read_dir(dir.join("prices"))
        .map(|rd| rd.flatten().filter_map(|e| e.file_name().to_str()?.strip_suffix(".csv").map(String::from)).collect())
        .unwrap_or_default()
}

/// ETFs + point-in-time S&P 500 stocks on one calendar, with the stock eligibility mask.
pub fn load_full_panel(dir: &Path, start: Option<NaiveDate>, end: Option<NaiveDate>) -> Result<Panel> {
    let avail = available(dir);
    let etfs = universe::all_etfs();
    let mem_path = dir.join("raw").join("sp500_history.csv");
    let membership = universe::Membership::load(&mem_path).ok();
    let mut names: Vec<String> = etfs.iter().filter(|t| avail.contains(*t)).cloned().collect();
    if let Some(mem) = &membership {
        let since = start.unwrap_or(NaiveDate::from_ymd_opt(2000, 1, 1).unwrap());
        for t in mem.tickers_since(since) {
            if avail.contains(&t) && !etfs.contains(&t) { names.push(t); }
        }
    }
    let mut p = load_panel(dir, &names, start, end, universe::BENCHMARK)?;
    if let Some(mem) = &membership {
        for (r, d) in p.dates.clone().iter().enumerate() {
            if let Some(set) = mem.on(*d) {
                let mut have = 0usize;
                for t in set {
                    if let Some(c) = p.col(t) {
                        if !p.is_etf[c] && p.close.get(r, c).is_finite() {
                            p.eligible[c][r] = true;
                            have += 1;
                        }
                    }
                }
                p.coverage[r] = have as f64 / set.len().max(1) as f64;
            }
        }
    }
    p.fund = std::sync::Arc::new(super::fundamentals::Fundamentals::load(dir, &p.tickers, &p.is_etf));
    Ok(p)
}
