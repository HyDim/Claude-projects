//! Aligned price panel (trading day x ticker) shared by strategies, the backtester and the live trader.
//!
//! Prices come in three flavours:
//!   `close`/`open`          split-adjusted (signals on price levels, e.g. 52-week high)
//!   `tr`                    total-return index (returns and momentum signals)
//!   `raw_open`/`raw_close`  as-traded prices (share counts, per-share fees)
//!
//! A panel belongs to one [`Market`]: its dates are that market's sessions (NYSE days, Xetra
//! days, or every UTC calendar day for crypto) and `periods_per_year` is what every
//! annualisation must use. EU panels also carry *signal series* from another exchange (SPY's US
//! close) with a look-ahead-free alignment, see [`Panel::visible`].

use super::{rf, universe, yahoo};
use crate::market::Market;
use crate::mat::Mat;
use anyhow::{anyhow, Result};
use chrono::{DateTime, NaiveDate, Utc};
use rayon::prelude::*;
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::Path;
use std::sync::Arc;

/// A daily series from another exchange that strategies read but don't trade (e.g. SPY's US
/// close as the signal for Xetra-traded funds). Its dates are its own exchange's sessions.
#[derive(Clone, Debug, Default)]
pub struct SignalSeries {
    pub ticker: String,
    pub dates: Vec<NaiveDate>,
    /// Split-adjusted close.
    pub close: Vec<f64>,
    /// Split- and dividend-adjusted close (total return).
    pub adjclose: Vec<f64>,
}

impl SignalSeries {
    pub fn from_bars(ticker: &str, bars: &[yahoo::Bar]) -> Self {
        let bars: Vec<&yahoo::Bar> = bars.iter().filter(|b| b.close.is_finite() && b.close > 0.0).collect();
        SignalSeries {
            ticker: ticker.to_string(),
            dates: bars.iter().map(|b| b.date).collect(),
            close: bars.iter().map(|b| b.close).collect(),
            adjclose: bars.iter().map(|b| if b.adjclose.is_finite() { b.adjclose } else { b.close }).collect(),
        }
    }
}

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
    /// Per column, ascending: the dates with a real and final bar in the price file. Forward-filled
    /// days and bars fetched before their day was over (UTC) aren't in it, although the price
    /// columns above hold them.
    pub final_bars: Vec<Vec<NaiveDate>>,
    /// Fraction of index members with price data, per date.
    pub coverage: Vec<f64>,
    /// The trading day after the last date, when the panel stops at a live "today" (set by the
    /// live runner from the exchange calendar). `None` in backtests, where the last date ends the
    /// sample and counts as the end of its week, month and year.
    pub next_session: Option<NaiveDate>,
    /// Point-in-time company fundamentals from SEC EDGAR (empty until `qbot download --fundamentals`).
    pub fund: std::sync::Arc<super::fundamentals::Fundamentals>,
    /// The market these dates and prices belong to.
    pub market: Market,
    /// Bars per year for annualising (252 US/EU, 365 crypto).
    pub periods_per_year: f64,
    /// Per column: quoted in another currency than the account (pays the FX fee).
    pub foreign_ccy: Vec<bool>,
    /// Non-traded series from other exchanges, by ticker (EU: SPY, EURUSD=X).
    pub signals: Arc<BTreeMap<String, SignalSeries>>,
    /// Another market's whole panel on its own calendar, for signals that must be computed there
    /// (mixed: the 7-day crypto panel behind the Xetra-dated crypto columns).
    pub linked: Option<Arc<Panel>>,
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

    /// The session after row `i`: the next row, or `next_session` after the last row (live).
    /// `None` at the end of a backtest sample.
    pub fn session_after(&self, i: usize) -> Option<NaiveDate> {
        if i + 1 < self.t() { Some(self.dates[i + 1]) } else { self.next_session }
    }

    /// Index of the last bar of signal series `s` that a target decided at panel row `i` may use.
    ///
    /// Alignment rule (no look-ahead): a bar dated t closes after this market's session on t
    /// (US close 22:00 CET vs Xetra 17:30 CET) and before the next session opens, and a target
    /// decided at row i trades at the open of the session after row i. So row i sees every bar
    /// with t < (session after row i): the US close of the same day, and of any US session that
    /// falls on a Xetra holiday before the next Xetra open. At the last row of a backtest (no
    /// known next session) it sees bars with t <= dates[i]. `None` before the series starts.
    pub fn visible(&self, s: &SignalSeries, i: usize) -> Option<usize> { self.visible_in(&s.dates, i) }

    /// [`Self::visible`] for any sorted list of bar dates. It also holds for crypto: the bar
    /// dated t closes at 00:00 UTC on t+1, before the Xetra session on t+1 opens.
    pub fn visible_in(&self, dates: &[NaiveDate], i: usize) -> Option<usize> {
        let k = match self.session_after(i) {
            Some(next) => dates.partition_point(|d| *d < next),
            None => dates.partition_point(|d| *d <= self.dates[i]),
        };
        k.checked_sub(1)
    }

    /// [`Self::visible`] for every row.
    pub fn visible_all(&self, s: &SignalSeries) -> Vec<Option<usize>> {
        (0..self.t()).map(|i| self.visible(s, i)).collect()
    }

    pub fn signal(&self, ticker: &str) -> Option<&SignalSeries> { self.signals.get(ticker) }
}

struct Loaded {
    ticker: String,
    bars: Vec<yahoo::Bar>,
    final_bars: Vec<NaiveDate>,
}

/// The UTC day on which `ticker`'s price file was fetched: as noted by the download, else the
/// file's own time. A bar is final if its day was over by then.
fn fetched_on(status: &serde_json::Value, ticker: &str, path: &Path) -> Option<NaiveDate> {
    let noted = status[ticker]["fetched"].as_str().and_then(|s| s.parse::<DateTime<Utc>>().ok());
    noted.or_else(|| Some(std::fs::metadata(path).ok()?.modified().ok()?.into())).map(|t| t.date_naive())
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
    let status: serde_json::Value = std::fs::read_to_string(dir.join("download_status.json")).ok()
        .and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default();
    let loaded: Vec<Loaded> = tickers.par_iter().filter_map(|t| {
        let path = prices.join(format!("{t}.csv"));
        let bars = yahoo::read_csv(&path).ok()?;
        if bars.is_empty() { return None; }
        let fetched = fetched_on(&status, t, &path);
        let final_bars = bars.iter().filter(|b| b.close.is_finite() && fetched.is_some_and(|f| b.date < f)).map(|b| b.date).collect();
        Some(Loaded { ticker: t.clone(), bars, final_bars })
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
    let (tickers, final_bars): (Vec<String>, Vec<_>) = loaded.into_iter().map(|l| (l.ticker, l.final_bars)).unzip();
    let index = tickers.iter().enumerate().map(|(i, s)| (s.clone(), i)).collect();
    let etfs: BTreeSet<String> = universe::all_etfs().into_iter().collect();
    let is_etf: Vec<bool> = tickers.iter().map(|s| etfs.contains(s)).collect();
    let rf = rf::load_aligned(dir, &dates);
    Ok(Panel {
        eligible: vec![vec![false; t]; n],
        coverage: vec![f64::NAN; t],
        foreign_ccy: vec![false; n],
        final_bars,
        dates, tickers, index, open, close, tr, raw_open, raw_close, raw_div, split: split_m, volume: vol, rf, is_etf, next_session: None, fund: Default::default(),
        market: Market::Us, periods_per_year: Market::Us.periods_per_year(), signals: Default::default(), linked: None,
    })
}

impl Panel {
    /// A synthetic panel for tests and examples: `px` (rows = `dates`) is every price field,
    /// volume is 1e7 a day, no splits or dividends, rf = 0, columns are not index members.
    pub fn from_prices(market: Market, dates: Vec<NaiveDate>, tickers: Vec<String>, px: Mat) -> Panel {
        let (t, n) = (dates.len(), tickers.len());
        assert_eq!((px.rows, px.cols), (t, n), "price matrix must be dates x tickers");
        let final_bars = (0..n).map(|c| (0..t).filter(|&r| px.get(r, c).is_finite()).map(|r| dates[r]).collect()).collect();
        let volume = px.map(|p| if p.is_finite() { 1e7 } else { f64::NAN });
        Panel {
            index: tickers.iter().enumerate().map(|(i, s)| (s.clone(), i)).collect(),
            open: px.clone(), close: px.clone(), tr: px.clone(), raw_open: px.clone(), raw_close: px,
            raw_div: Mat::new(t, n, 0.0), split: Mat::new(t, n, 1.0), volume, rf: vec![0.0; t],
            eligible: vec![vec![false; t]; n], is_etf: vec![market == Market::Eu; n], coverage: vec![f64::NAN; t],
            foreign_ccy: tickers.iter().map(|s| market.quote_currency(s) != market.currency()).collect(),
            next_session: None, fund: Default::default(), market, periods_per_year: market.periods_per_year(),
            signals: Default::default(), linked: None, final_bars, dates, tickers,
        }
    }

    /// Add every column of `other` and keep `other` as [`Self::linked`]. Only the days on which
    /// every column has a final bar of that date stay (see [`Self::missing_on`]): nothing is
    /// traded or valued at another day's price. `other` must have no splits or dividends (crypto).
    pub fn link(mut self, other: Panel) -> Panel {
        let rows: Vec<Option<usize>> = self.dates.iter().map(|d| other.date_index(*d)).collect();
        for c in 0..other.n() {
            for (mine, theirs) in [(&mut self.open, &other.open), (&mut self.close, &other.close), (&mut self.tr, &other.tr),
                                   (&mut self.raw_open, &other.raw_open), (&mut self.raw_close, &other.raw_close),
                                   (&mut self.raw_div, &other.raw_div), (&mut self.split, &other.split), (&mut self.volume, &other.volume)] {
                mine.data.extend(rows.iter().map(|r| r.map_or(f64::NAN, |r| theirs.get(r, c))));
                mine.cols += 1;
            }
            self.index.insert(other.tickers[c].clone(), self.tickers.len());
            self.tickers.push(other.tickers[c].clone());
            self.eligible.push(vec![false; self.dates.len()]);
            self.is_etf.push(false);
            self.foreign_ccy.push(other.foreign_ccy[c]);
            self.final_bars.push(other.final_bars[c].clone());
        }
        self.linked = Some(Arc::new(other));
        let keep: Vec<usize> = (0..self.t()).filter(|&i| self.missing_on(self.dates[i]).is_empty()).collect();
        self.keep_rows(&keep)
    }

    /// The columns whose final price for `day` isn't there, although they had one before. This
    /// reads [`Self::final_bars`] only, so it also answers for days without a row.
    pub fn missing_on(&self, day: NaiveDate) -> Vec<usize> {
        (0..self.n()).filter(|&c| {
            let days = &self.final_bars[c];
            days.first().is_none_or(|f| *f <= day) && days.binary_search(&day).is_err()
        }).collect()
    }

    /// The panel with only the rows in `keep` (ascending). A split or dividend of a dropped day
    /// moves to the next kept one, in that day's units.
    fn keep_rows(self, keep: &[usize]) -> Panel {
        let (mut split, mut raw_div) = (Mat::new(keep.len(), self.n(), 1.0), Mat::new(keep.len(), self.n(), 0.0));
        for c in 0..self.n() {
            let mut from = 0;
            for (r, &i) in keep.iter().enumerate() {
                let (mut s, mut d) = (1.0, 0.0);
                for j in from..=i {
                    let (sj, dj) = (self.split.get(j, c), self.raw_div.get(j, c));
                    if sj > 0.0 { s *= sj; d /= sj; }
                    if dj > 0.0 { d += dj; }
                }
                split.set(r, c, s);
                raw_div.set(r, c, d);
                from = i + 1;
            }
        }
        let pick = |v: &[f64]| keep.iter().map(|&i| v[i]).collect::<Vec<_>>();
        let mat = |m: &Mat| Mat { rows: keep.len(), cols: m.cols, data: (0..m.cols).flat_map(|c| pick(m.col(c))).collect() };
        Panel {
            dates: keep.iter().map(|&i| self.dates[i]).collect(),
            open: mat(&self.open), close: mat(&self.close), tr: mat(&self.tr), raw_open: mat(&self.raw_open), raw_close: mat(&self.raw_close),
            volume: mat(&self.volume), rf: pick(&self.rf), coverage: pick(&self.coverage), split, raw_div,
            eligible: self.eligible.iter().map(|v| keep.iter().map(|&i| v[i]).collect()).collect(),
            ..self
        }
    }
}

/// Load the panel of any market from the data root (`data/` or `$QBOT_DATA`).
///
/// US: [`load_full_panel`] (ETFs + point-in-time S&P 500). EU and crypto: the market's
/// instruments that have a price file, on the calendar instrument's dates, with cash earning
/// 0 (no rf file in their folders) and, for EU, the signal series from `eu/signals/` (SPY falls
/// back to the US `prices/SPY.csv`). Mixed: SXR8 on the Xetra dates that have every final price,
/// with the crypto panel linked (all of its bars, also past `end`: `Panel::visible_in` decides what
/// each row can see).
pub fn load_market_panel(root: &Path, market: Market, start: Option<NaiveDate>, end: Option<NaiveDate>) -> Result<Panel> {
    if market == Market::Us { return load_full_panel(root, start, end); }
    if market == Market::Mixed {
        let fund = market.calendar_ticker();
        let mut p = load_panel(&Market::Eu.dir(root), &[fund.to_string()], start, end, fund)?;
        p.market = market;
        p.periods_per_year = market.periods_per_year();
        p.is_etf = vec![true];
        let p = p.link(load_market_panel(root, Market::Crypto, None, None)?);
        if p.t() < 2 { return Err(anyhow!("no two days with a final price for {}", p.tickers.join(", "))); }
        return Ok(p);
    }
    let dir = market.dir(root);
    let avail = available(&dir);
    let names: Vec<String> = market.instruments().iter().map(|i| i.ticker.to_string()).filter(|t| avail.contains(t)).collect();
    let cal = market.calendar_ticker();
    if !avail.contains(cal) {
        return Err(anyhow!("no {} data - run `qbot download --market {}` first", market.id(), market.id()));
    }
    let mut p = load_panel(&dir, &names, start, end, cal)?;
    p.market = market;
    p.periods_per_year = market.periods_per_year();
    p.is_etf = vec![market == Market::Eu; p.n()];
    p.foreign_ccy = p.tickers.iter().map(|t| market.quote_currency(t) != market.currency()).collect();
    let mut sig = BTreeMap::new();
    for s in market.signal_series() {
        let own = dir.join("signals").join(format!("{}.csv", s.ticker));
        let us = root.join("prices").join(format!("{}.csv", s.ticker));
        let bars = yahoo::read_csv(&own).or_else(|_| yahoo::read_csv(&us));
        if let Ok(bars) = bars {
            // later bars may be on disk; `Panel::visible` decides what each row can see
            sig.insert(s.ticker.to_string(), SignalSeries::from_bars(s.ticker, &bars));
        }
    }
    p.signals = Arc::new(sig);
    Ok(p)
}

/// The file listing tickers fetched on request for pies.
pub fn user_tickers_path(dir: &Path) -> std::path::PathBuf { dir.join("user_tickers.json") }

/// Tickers fetched on request for pies, in the order they were first fetched.
pub fn user_tickers(dir: &Path) -> Vec<String> {
    let list: Vec<String> = std::fs::read_to_string(user_tickers_path(dir)).ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    let mut out: Vec<String> = Vec::new();
    for t in list {
        if crate::strategies::pie::valid_ticker(&t).is_ok() && !out.contains(&t) { out.push(t); }
    }
    out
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
    // Tickers fetched on request for pies (`qbot download --tickers`, the dashboard) join as
    // extra columns after the universe, in the order they were fetched: never eligible and not
    // ETFs, so the sleeves can't pick them, and a new fetch only appends a column.
    let have: BTreeSet<String> = names.iter().cloned().collect();
    names.extend(user_tickers(dir).into_iter().filter(|t| avail.contains(t) && !have.contains(t)));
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

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{Datelike, Weekday};

    fn d(y: i32, m: u32, dd: u32) -> NaiveDate { NaiveDate::from_ymd_opt(y, m, dd).unwrap() }

    fn days(from: NaiveDate, to: NaiveDate, keep: impl Fn(NaiveDate) -> bool) -> Vec<NaiveDate> {
        let mut out = Vec::new();
        let mut x = from;
        while x <= to { if keep(x) { out.push(x); } x = x.succ_opt().unwrap(); }
        out
    }
    fn weekday(x: NaiveDate) -> bool { !matches!(x.weekday(), Weekday::Sat | Weekday::Sun) }

    /// Xetra and NYSE around Christmas 2024 / New Year 2025: Xetra is shut on Dec 24, 25, 26, 31
    /// and Jan 1; NYSE on Dec 25 and Jan 1 only.
    fn xetra_and_us() -> (Panel, SignalSeries) {
        let xetra_off = [d(2024, 12, 24), d(2024, 12, 25), d(2024, 12, 26), d(2024, 12, 31), d(2025, 1, 1)];
        let us_off = [d(2024, 12, 25), d(2025, 1, 1)];
        let xd = days(d(2024, 12, 16), d(2025, 1, 10), |x| weekday(x) && !xetra_off.contains(&x));
        let ud = days(d(2024, 12, 16), d(2025, 1, 10), |x| weekday(x) && !us_off.contains(&x));
        let px = Mat::new(xd.len(), 1, 100.0);
        let p = Panel::from_prices(Market::Eu, xd, vec!["SXR8.DE".into()], px);
        let close: Vec<f64> = (0..ud.len()).map(|k| 500.0 + k as f64).collect();
        let s = SignalSeries { ticker: "SPY".into(), dates: ud, adjclose: close.clone(), close };
        (p, s)
    }

    #[test]
    fn us_signal_alignment_has_no_look_ahead() {
        let (mut p, s) = xetra_and_us();
        let row = |x: NaiveDate| p.date_index(x).unwrap();
        let seen = |p: &Panel, x: NaiveDate| s.dates[p.visible(&s, p.date_index(x).unwrap()).unwrap()];
        // Monday Dec 23: the next Xetra open is Friday Dec 27, so the US closes of Dec 23, 24
        // and 26 (all before that open) are known; Dec 27's US close is not.
        assert_eq!(seen(&p, d(2024, 12, 23)), d(2024, 12, 26));
        // Friday Dec 27 trades Monday Dec 30 with Friday's US close
        assert_eq!(seen(&p, d(2024, 12, 27)), d(2024, 12, 27));
        // Monday Dec 30: next Xetra open is Jan 2, after the US Dec 31 close (NYSE open, Xetra shut)
        assert_eq!(seen(&p, d(2024, 12, 30)), d(2024, 12, 31));
        // an ordinary day: same-day US close (22:00 CET, after Xetra's 17:30 close)
        assert_eq!(seen(&p, d(2025, 1, 7)), d(2025, 1, 7));
        // the general property: every row sees only bars dated before the session it trades
        // in, and the latest of them
        for i in 0..p.t() - 1 {
            let k = p.visible(&s, i).unwrap();
            assert!(s.dates[k] < p.dates[i + 1], "row {} sees {}", p.dates[i], s.dates[k]);
            assert!(k + 1 == s.dates.len() || s.dates[k + 1] >= p.dates[i + 1]);
        }
        // before the series starts there is nothing to see
        let late = SignalSeries { ticker: "SPY".into(), dates: vec![d(2025, 1, 6)], close: vec![1.0], adjclose: vec![1.0] };
        assert_eq!(p.visible(&late, row(d(2024, 12, 16))), None);
        // last row: in a backtest it sees bars up to its own date; live, up to the next session
        let last = p.t() - 1;
        assert_eq!(p.dates[last], d(2025, 1, 10));
        let mut s2 = s.clone();
        s2.dates.push(d(2025, 1, 13)); s2.close.push(1.0); s2.adjclose.push(1.0);
        assert_eq!(s2.dates[p.visible(&s2, last).unwrap()], d(2025, 1, 10));
        p.next_session = Some(d(2025, 1, 13));
        assert_eq!(s2.dates[p.visible(&s2, last).unwrap()], d(2025, 1, 10), "Monday's US close comes after Monday's Xetra open");
        assert_eq!(p.visible_all(&s2).len(), p.t());
    }

    #[test]
    fn seven_day_calendar_panel() {
        let dates = days(d(2024, 1, 1), d(2024, 12, 31), |_| true);
        assert_eq!(dates.len(), 366);
        let px = Mat::new(dates.len(), 2, 1.0);
        let p = Panel::from_prices(Market::Crypto, dates, vec!["BTC-EUR".into(), "ETH-EUR".into()], px);
        assert_eq!(p.periods_per_year, 365.0);
        assert!(p.foreign_ccy.iter().all(|f| !f), "EUR pairs in an EUR account");
        // weekends are sessions: month ends fall on Saturdays and Sundays too
        let me = crate::strategies::common::period_ends(&p, crate::strategies::common::Freq::Month);
        assert_eq!(me.len(), 12);
        assert_eq!(p.dates[me[2]], d(2024, 3, 31));
        assert_eq!(p.dates[me[2]].weekday(), Weekday::Sun);
        assert_eq!(p.session_after(me[2]), Some(d(2024, 4, 1)));
    }

    /// A data folder with the fund on weekdays and both coins on every day of December 2026 up to
    /// `last`, all at 100 plus the day of the month. `edit` changes the bars before they are written.
    fn mixed_root(last: u32, edit: impl Fn(&str, &mut Vec<yahoo::Bar>)) -> std::path::PathBuf {
        static N: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
        let root = std::env::temp_dir().join(format!("qbot-panel-{}-{}", std::process::id(), N.fetch_add(1, std::sync::atomic::Ordering::Relaxed)));
        for (dir, t) in [("eu", "SXR8.DE"), ("crypto", "BTC-EUR"), ("crypto", "ETH-EUR")] {
            let mut bars: Vec<yahoo::Bar> = days(d(2026, 12, 1), d(2026, 12, last), |x| dir == "crypto" || weekday(x)).into_iter().map(|date| {
                let px = 100.0 + chrono::Datelike::day(&date) as f64;
                yahoo::Bar { date, open: px, high: px, low: px, close: px, adjclose: px, volume: 1e6, dividend: 0.0, split: 1.0, split_factor: 1.0 }
            }).collect();
            edit(t, &mut bars);
            std::fs::create_dir_all(root.join(dir).join("prices")).unwrap();
            yahoo::write_csv(&root.join(dir).join("prices").join(format!("{t}.csv")), &bars).unwrap();
            fetched(&root, dir, t, "2026-12-31T09:00:00+00:00");
        }
        root
    }
    fn fetched(root: &Path, dir: &str, t: &str, at: &str) {
        let path = root.join(dir).join("prices").join(format!("{t}.csv"));
        let at: std::time::SystemTime = at.parse::<DateTime<Utc>>().unwrap().into();
        std::fs::File::options().write(true).open(path).unwrap().set_modified(at).unwrap();
    }
    fn mixed(root: &Path) -> Panel {
        let p = load_market_panel(root, Market::Mixed, None, None).unwrap();
        std::fs::remove_dir_all(root).unwrap();
        p
    }

    /// Ether has no bar on Tuesday 15 December. Within its own panel that day is forward-filled,
    /// but the mixed account has no row for it, whether later bars exist or not.
    #[test]
    fn a_mixed_day_without_a_real_price_has_no_row() {
        let hole = d(2026, 12, 15);
        for last in [15, 17] {
            let p = mixed(&mixed_root(last, |t, b| if t == "ETH-EUR" { b.retain(|x| x.date != hole) }));
            assert_eq!(p.date_index(hole), None);
            assert_eq!(p.missing_on(hole), vec![p.col("ETH-EUR").unwrap()]);
            assert!(p.date_index(d(2026, 12, 14)).is_some() && p.missing_on(d(2026, 12, 14)).is_empty());
            assert_eq!(p.dates.last(), Some(&if last == 15 { d(2026, 12, 14) } else { d(2026, 12, 17) }));
        }
    }

    /// The case of 22 December 2026: SXR8's file was written at 12:41 UTC and has a bar of that
    /// day, hours before Xetra's close. It counts once the file is fetched after the day.
    #[test]
    fn a_bar_fetched_during_its_day_is_not_final() {
        let (fund, tue) = ("SXR8.DE", d(2026, 12, 22));
        let load = |file_time: &str, noted: Option<&str>| {
            let root = mixed_root(22, |_, _| {});
            fetched(&root, "eu", fund, file_time);
            if let Some(at) = noted { std::fs::write(root.join("eu/download_status.json"), format!(r#"{{"{fund}": {{"fetched": "{at}"}}}}"#)).unwrap(); }
            mixed(&root)
        };
        let midday = load("2026-12-22T12:41:50+00:00", None);
        assert_eq!((midday.dates.last(), midday.missing_on(tue)), (Some(&d(2026, 12, 21)), vec![0]));
        assert_eq!(load("2026-12-23T00:05:00+00:00", None).dates.last(), Some(&tue));
        // the noted time beats the file's, which a copy of the folder resets
        assert_eq!(load("2026-12-23T00:05:00+00:00", Some("2026-12-22T12:41:50+00:00")).dates.last(), Some(&d(2026, 12, 21)));
    }

    /// A 2:1 split and a dividend on a day that has no row still reach the holder.
    #[test]
    fn a_dropped_day_passes_on_its_split_and_dividend() {
        let hole = d(2026, 12, 15);
        let p = mixed(&mixed_root(17, |t, b| if t == "ETH-EUR" { b.retain(|x| x.date != hole) } else if t == "SXR8.DE" {
            for x in b.iter_mut() {
                if x.date < hole { x.split_factor = 2.0; }
                if x.date == hole { x.split = 2.0; x.dividend = 3.0; }
            }
        }));
        let i = p.date_index(d(2026, 12, 16)).unwrap();
        assert_eq!((p.split.get(i, 0), p.raw_div.get(i, 0)), (2.0, 3.0));
        assert_eq!((p.split.get(i + 1, 0), p.raw_div.get(i + 1, 0)), (1.0, 0.0));
    }

    /// Only ether's last bar is late: a mixed backtest ends the day before instead of selling the
    /// ether as delisted.
    #[test]
    fn a_mixed_backtest_ends_with_the_last_full_day() {
        use crate::engine::{liquidity, run_backtest, BacktestConfig, Targets};
        let p = mixed(&mixed_root(17, |t, b| if t == "ETH-EUR" { b.pop(); }));
        let mut targets = Targets::new(3);
        targets.set(0, vec![0.4, 0.3, 0.3]);
        let r = run_backtest(&p, &liquidity(&p), &targets, &BacktestConfig::default(), 1, p.t() - 1, false);
        assert_eq!(r.days.last().unwrap().date, d(2026, 12, 16));
        assert!(r.positions.iter().any(|x| x.ticker == "ETH-EUR"));
        assert!(r.trades.iter().all(|t| t.reason != "delisted"), "{:?}", r.trades);
    }
}
