//! `qbot download [--market us|eu|crypto]`.
//!
//! us:     prices (Yahoo), S&P 500 point-in-time membership, risk-free rate (unchanged).
//! eu:     Xetra UCITS ETFs from Yahoo's chart API with period1/period2 (`range=max` silently
//!         returns monthly bars for these), run through the bad-print/split filter
//!         (`yahoo::clean_bad_prints`), into `data/eu/prices/`; SPY's US history and EURUSD=X
//!         into `data/eu/signals/` (the leverage rule's signal is SPY's US close).
//! tickers: `qbot download --tickers TSM,ASML` (and `POST /api/download-tickers`): any US-listed
//!         stock or ETF a pie needs, from the same Yahoo chart API into `data/prices/` in the
//!         same file format, run through the same bad-print filter as the EU files. Names are
//!         checked strictly first (`pie::valid_ticker`, at most [`MAX_TICKERS`] per request) and
//!         remembered in `data/user_tickers.json` so the live refresh keeps filtering them.
//! crypto: Coinbase Exchange EUR daily candles into `data/crypto/prices/`, cross-checked against
//!         Binance's public data mirror (warns when closes differ by more than 2%).
use anyhow::{anyhow, Result};
use chrono::{Duration, NaiveDate};
use qbot_core::data::{crypto, data_dir, edgar, panel::available, rf, universe, yahoo};
use qbot_core::market::Market;
use serde_json::json;
use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

const SP500_URL: &str = "https://raw.githubusercontent.com/fja05680/sp500/master/S%26P%20500%20Historical%20Components%20%26%20Changes%20(Updated).csv";

pub fn run(refresh: bool, etfs_only: bool) -> Result<()> {
    let dir = data_dir();
    std::fs::create_dir_all(dir.join("raw"))?;
    println!("Risk-free rate (Ken French data library)...");
    match rf::download(&dir) {
        Ok(n) => println!("  {n} days"),
        Err(e) => println!("  failed ({e}); cash will earn 0 until it works"),
    }
    let mut tickers = universe::all_etfs();
    if !etfs_only {
        println!("S&P 500 historical membership...");
        let mem = membership(&dir)?;
        tickers.extend(mem.tickers_since(NaiveDate::from_ymd_opt(2000, 1, 1).unwrap()));
        tickers.sort();
        tickers.dedup();
    }
    println!("Prices for {} tickers from Yahoo...", tickers.len());
    let start = NaiveDate::from_ymd_opt(1999, 1, 1).unwrap();
    let status = yahoo::download_many(&tickers, &dir.join("prices"), start, refresh);
    let missing: Vec<&String> = status.iter().filter(|(_, n)| *n == 0).map(|(t, _)| t).collect();
    std::fs::write(dir.join("download_status.json"), serde_json::to_string_pretty(&serde_json::json!({
        "ok": status.len() - missing.len(), "missing": missing,
    }))?)?;
    println!("Done: {} ok, {} missing (mostly delisted companies Yahoo no longer serves).", status.len() - missing.len(), missing.len());
    Ok(())
}

/// Most tickers fetched in one request.
pub const MAX_TICKERS: usize = 40;

/// Check a list of tickers (comma/space separated or given one by one): each must pass
/// `pie::valid_ticker`; duplicates are dropped; at most [`MAX_TICKERS`].
pub fn parse_tickers<S: AsRef<str>>(items: &[S]) -> Result<Vec<String>> {
    let mut out: Vec<String> = Vec::new();
    for raw in items {
        for part in raw.as_ref().split(|c: char| c == ',' || c.is_whitespace()).filter(|x| !x.is_empty()) {
            let t = qbot_core::strategies::pie::valid_ticker(part)?;
            if !out.contains(&t) { out.push(t); }
        }
    }
    if out.is_empty() { return Err(anyhow!("give at least one ticker")); }
    if out.len() > MAX_TICKERS { return Err(anyhow!("at most {MAX_TICKERS} tickers per request ({} given)", out.len())); }
    Ok(out)
}

use qbot_core::data::panel::{user_tickers, user_tickers_path};

/// Fetch `tickers` (already checked by [`parse_tickers`]) into `data/prices/`. A ticker that
/// already has a price file and wasn't fetched this way (SPY, an S&P 500 stock) is left alone:
/// the daily refresh keeps those files, and re-cleaning them would change every backtest.
/// Returns one status object per ticker:
/// `{ticker, ok, bars?, first?, last?, cleaned?, error?}`.
pub fn tickers(list: &[String]) -> Result<Vec<serde_json::Value>> {
    let dir = data_dir();
    let prices = dir.join("prices");
    std::fs::create_dir_all(&prices)?;
    let cl = yahoo::client();
    let start = NaiveDate::from_ymd_opt(1999, 1, 1).unwrap();
    let mut out = Vec::new();
    let mut fetched = Vec::new();
    let mine = user_tickers(&dir);
    for t in list {
        if prices.join(format!("{t}.csv")).exists() && !mine.contains(t) {
            out.push(json!({"ticker": t, "ok": true, "skipped": "already in the data set; the daily refresh keeps it current"}));
            continue;
        }
        let res = yahoo::fetch_history(&cl, t, start);
        out.push(match res {
            Ok(Some(mut bars)) => {
                let log = yahoo::clean_bad_prints(&mut bars);
                if bars.len() < 20 {
                    json!({"ticker": t, "ok": false, "error": "too little price history on Yahoo"})
                } else {
                    yahoo::write_csv(&prices.join(format!("{t}.csv")), &bars)?;
                    fetched.push(t.clone());
                    json!({"ticker": t, "ok": true, "bars": bars.len(), "first": bars[0].date.to_string(), "last": bars[bars.len() - 1].date.to_string(),
                           "cleaned": {"dropped_bad_prints": log.dropped.len(), "splits_adjusted": log.splits.len(),
                                       "trimmed_start": log.trimmed.map(|(n, _)| n), "unexplained_jumps": log.unexplained.len()}})
                }
            }
            Ok(None) => json!({"ticker": t, "ok": false, "error": "Yahoo has no such symbol"}),
            Err(e) => json!({"ticker": t, "ok": false, "error": format!("download failed: {e:#}")}),
        });
    }
    if !fetched.is_empty() {
        let mut all = mine;
        for t in fetched { if !all.contains(&t) { all.push(t); } }
        let path = user_tickers_path(&dir);
        let tmp = path.with_extension("json.part");
        std::fs::write(&tmp, serde_json::to_string_pretty(&all)?)?;
        std::fs::rename(&tmp, &path)?;
    }
    Ok(out)
}

/// `qbot download --tickers A,B,C`.
pub fn run_tickers(arg: &str) -> Result<()> {
    let list = parse_tickers(&[arg])?;
    println!("Prices for {} from Yahoo...", list.join(", "));
    let res = tickers(&list)?;
    let mut failed = 0;
    for r in &res {
        let t = r["ticker"].as_str().unwrap_or("");
        if r["ok"].as_bool() == Some(true) {
            let c = &r["cleaned"];
            let dropped = c["dropped_bad_prints"].as_u64().unwrap_or(0);
            println!("  {t:<8} {} bars {}..{}{}", r["bars"], r["first"].as_str().unwrap_or(""), r["last"].as_str().unwrap_or(""),
                     if dropped > 0 { format!(" ({dropped} bad prints dropped)") } else { String::new() });
        } else {
            failed += 1;
            println!("  {t:<8} {}", r["error"].as_str().unwrap_or("failed"));
        }
    }
    if failed == res.len() { return Err(anyhow!("none of the tickers could be downloaded")); }
    Ok(())
}

/// `qbot download --market m`.
pub fn run_market(m: Market, refresh: bool, etfs_only: bool) -> Result<()> {
    match m {
        Market::Us => run(refresh, etfs_only),
        Market::Eu => eu(refresh, true).map(|_| ()),
        Market::Crypto => crypto_download(refresh, true).map(|_| ()),
        // the mixed account reads the EU and crypto files
        Market::Mixed => { eu(refresh, true)?; crypto_download(refresh, true).map(|_| ()) }
    }
}

fn ymd((y, m, d): (i32, u32, u32)) -> NaiveDate { NaiveDate::from_ymd_opt(y, m, d).unwrap() }

/// Xetra UCITS ETFs + signal series. Returns (ok, failed).
pub fn eu(refresh: bool, verbose: bool) -> Result<(usize, usize)> {
    let root = data_dir();
    let dir = Market::Eu.dir(&root);
    std::fs::create_dir_all(dir.join("prices"))?;
    std::fs::create_dir_all(dir.join("signals"))?;
    let cl = yahoo::client();
    let mut status = BTreeMap::new();
    let (mut ok, mut failed) = (0, 0);
    let jobs = Market::Eu.instruments().iter().map(|i| (i, "prices", true))
        .chain(Market::Eu.signal_series().iter().map(|i| (i, "signals", false)));
    for (inst, sub, clean) in jobs {
        let path = dir.join(sub).join(format!("{}.csv", inst.ticker));
        if path.exists() && !refresh {
            if verbose { println!("  {:<9} kept (use --refresh to re-download)", inst.ticker); }
            ok += 1;
            continue;
        }
        let fetched = chrono::Utc::now(); // today's bar isn't final yet (`Panel::final_bars`)
        match yahoo::fetch_history(&cl, inst.ticker, ymd(inst.since)) {
            Ok(Some(mut bars)) => {
                let log = if clean { yahoo::clean_bad_prints(&mut bars) } else { Default::default() };
                yahoo::write_csv(&path, &bars)?;
                ok += 1;
                let first = bars.first().map(|b| b.date.to_string()).unwrap_or_default();
                let last = bars.last().map(|b| b.date.to_string()).unwrap_or_default();
                if verbose {
                    println!("  {:<9} {} bars {first}..{last}{}", inst.ticker, bars.len(), if log.is_clean() { String::new() } else {
                        format!("; cleaned:{} {} bad prints dropped{}, {} splits adjusted{}, {} unexplained jumps kept{}",
                            log.trimmed.map(|(n, d)| format!(" first {n} bars dropped (unreliable early quotes; history starts {d}),")).unwrap_or_default(),
                            log.dropped.len(), sample(&log.dropped.iter().map(|d| d.to_string()).collect::<Vec<_>>()),
                            log.splits.len(), sample(&log.splits.iter().map(|(d, r)| format!("{d} x{r}")).collect::<Vec<_>>()),
                            log.unexplained.len(), sample(&log.unexplained.iter().map(|(d, r)| format!("{d} x{r:.3}")).collect::<Vec<_>>()))
                    });
                }
                status.insert(inst.ticker, json!({"bars": bars.len(), "first": first, "last": last, "fetched": fetched.to_rfc3339(),
                    "dropped_bad_prints": log.dropped.iter().map(|d| d.to_string()).collect::<Vec<_>>(),
                    "trimmed_start": log.trimmed.map(|(n, d)| json!({"bars": n, "history_starts": d.to_string()})),
                    "splits_adjusted": log.splits.iter().map(|(d, r)| json!([d.to_string(), r])).collect::<Vec<_>>(),
                    "unexplained_jumps": log.unexplained.iter().map(|(d, r)| json!([d.to_string(), r])).collect::<Vec<_>>()}));
            }
            Ok(None) => { failed += 1; if verbose { println!("  {:<9} not on Yahoo", inst.ticker); } }
            Err(e) => { failed += 1; if verbose { println!("  {:<9} failed: {e}", inst.ticker); } }
        }
    }
    if !status.is_empty() {
        // keep the entries of files that were kept rather than re-downloaded
        let path = dir.join("download_status.json");
        let mut all: BTreeMap<String, serde_json::Value> = std::fs::read_to_string(&path).ok()
            .and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default();
        for (k, v) in status { all.insert(k.to_string(), v); }
        std::fs::write(path, serde_json::to_string_pretty(&all)?)?;
    }
    Ok((ok, failed))
}

fn sample(v: &[String]) -> String {
    if v.is_empty() { return String::new(); }
    let head: Vec<&str> = v.iter().take(4).map(|s| s.as_str()).collect();
    format!(" ({}{})", head.join(", "), if v.len() > 4 { ", ..." } else { "" })
}

/// Coinbase EUR candles (+ Binance cross-check). An existing file is extended from its last
/// month unless `refresh`. Returns (ok, failed).
pub fn crypto_download(refresh: bool, verbose: bool) -> Result<(usize, usize)> {
    let root = data_dir();
    let dir = Market::Crypto.dir(&root).join("prices");
    std::fs::create_dir_all(&dir)?;
    let cl = crypto::client();
    let mut status = BTreeMap::new();
    let (mut ok, mut failed) = (0, 0);
    for inst in Market::Crypto.instruments() {
        let path = dir.join(format!("{}.csv", inst.ticker));
        let old = if refresh { Vec::new() } else { yahoo::read_csv(&path).unwrap_or_default() };
        let since = match old.last() { Some(b) => b.date - Duration::days(30), None => ymd(inst.since) };
        let fresh = match crypto::coinbase_daily(&cl, inst.ticker, since) {
            Ok(b) => b,
            Err(e) => { failed += 1; if verbose { println!("  {:<8} failed: {e:#}", inst.ticker); } continue; }
        };
        // merge: new bars replace old ones on the same date
        let mut all: BTreeMap<NaiveDate, yahoo::Bar> = old.into_iter().map(|b| (b.date, b)).collect();
        for b in fresh { all.insert(b.date, b); }
        let bars: Vec<yahoo::Bar> = all.into_values().collect();
        let gaps = bars.windows(2).filter(|w| w[1].date - w[0].date != Duration::days(1)).count();
        yahoo::write_csv(&path, &bars)?;
        ok += 1;
        let (first, last) = (bars[0].date, bars[bars.len() - 1].date);
        // the live refresh only checks the recent months; a full download checks all of 2020+
        let check_from = if verbose { first.max(ymd((2019, 12, 1))) } else { last - Duration::days(60) };
        let check = crypto::binance_closes(&cl, &crypto::binance_symbol(inst.ticker), check_from)
            .map(|o| crypto::cross_check(&bars, &o));
        match &check {
            Ok(c) if c.over_2pct > 0 => tracing::warn!("{}: {} closes differ from Binance by more than 2% (max {:.2}% on {:?})",
                                                       inst.ticker, c.over_2pct, c.max_diff * 100.0, c.max_diff_date),
            _ => {}
        }
        if verbose {
            println!("  {:<8} {} daily bars {first}..{last} ({} gaps)", inst.ticker, bars.len(), gaps);
            match &check {
                Ok(c) if c.common_days > 0 => {
                    println!("           vs Binance {}: {} common days, median |diff| {:.3}%, max {:.2}% on {}, {} days > 2%",
                        crypto::binance_symbol(inst.ticker), c.common_days, c.median_diff * 100.0, c.max_diff * 100.0,
                        c.max_diff_date.map(|d| d.to_string()).unwrap_or_default(), c.over_2pct);
                    if c.over_2pct > 0 { println!("           WARNING: {} closes differ from Binance by more than 2%", c.over_2pct); }
                }
                Ok(_) => println!("           no Binance overlap to cross-check"),
                Err(e) => println!("           Binance cross-check unavailable: {e:#}"),
            }
        }
        status.insert(inst.ticker, json!({"bars": bars.len(), "first": first.to_string(), "last": last.to_string(), "gaps": gaps,
                                          "binance_check": check.ok()}));
    }
    if !status.is_empty() {
        std::fs::write(Market::Crypto.dir(&root).join("download_status.json"), serde_json::to_string_pretty(&status)?)?;
    }
    if ok == 0 { return Err(anyhow!("no crypto data could be downloaded")); }
    Ok((ok, failed))
}

/// True if market `m` has its calendar instrument's price file on disk (mixed: all three).
pub fn has_data(m: Market) -> bool {
    if m == Market::Mixed {
        let file = |of: Market, t: &str| of.dir(&data_dir()).join("prices").join(format!("{t}.csv")).exists();
        return file(Market::Eu, m.calendar_ticker()) && Market::Crypto.instruments().iter().all(|i| file(Market::Crypto, i.ticker));
    }
    m.dir(&data_dir()).join("prices").join(format!("{}.csv", m.calendar_ticker())).exists()
}

/// Refresh one market for the live runner, which refreshes each market on its own calendar
/// (US after the NYSE close, EU after the US close that follows Xetra's, crypto at 00:05 UTC).
/// Returns (ok, failed).
pub fn refresh_market(m: Market) -> Result<(usize, usize)> {
    match m {
        Market::Us => refresh_us(),
        Market::Eu => eu(true, false),
        Market::Crypto => crypto_download(false, false),
        Market::Mixed => {
            // each half on its own: one failing source must not hold back the other
            either(eu(true, false), crypto_download(false, false))
        }
    }
}

/// The sum of two downloads; an error only if neither got anything.
fn either(a: Result<(usize, usize)>, b: Result<(usize, usize)>) -> Result<(usize, usize)> {
    let (mut ok, mut failed) = (0, 0);
    for r in [a, b] {
        match r {
            Ok((x, y)) => { ok += x; failed += y; }
            Err(e) => { failed += 1; tracing::warn!("{e:#}"); }
        }
    }
    if ok == 0 { return Err(anyhow!("neither the fund nor crypto prices could be downloaded")); }
    Ok((ok, failed))
}

fn membership(dir: &Path) -> Result<universe::Membership> {
    let body = yahoo::client().get(SP500_URL).send()?.error_for_status()?.bytes()?;
    let path = dir.join("raw").join("sp500_history.csv");
    // write via a temp file so a reader never sees a half-written CSV
    let tmp = path.with_extension("csv.part");
    std::fs::write(&tmp, &body)?;
    std::fs::rename(&tmp, &path)?;
    universe::Membership::load(&path)
}

/// US part of the live refresh: risk-free rate, membership, and fresh history for every
/// ticker we already have plus the ETFs and today's index members. Returns (ok, failed).
pub fn refresh_us() -> Result<(usize, usize)> {
    let dir = data_dir();
    std::fs::create_dir_all(dir.join("raw"))?;
    if let Err(e) = rf::download(&dir) { tracing::warn!("risk-free download failed: {e}"); }
    let mut tickers: BTreeSet<String> = available(&dir);
    tickers.extend(universe::all_etfs());
    match membership(&dir) {
        Ok(mem) => if let Some(now) = mem.on(chrono::Utc::now().date_naive()) { tickers.extend(now.iter().cloned()); },
        Err(e) => tracing::warn!("S&P 500 membership download failed: {e}"),
    }
    let tickers: Vec<String> = tickers.into_iter().collect();
    let status = yahoo::download_many(&tickers, &dir.join("prices"), NaiveDate::from_ymd_opt(1999, 1, 1).unwrap(), true);
    let ok = status.iter().filter(|(_, n)| *n > 0).count();
    // tickers fetched for pies get the same bad-print filter they had when first fetched
    for t in user_tickers(&dir) {
        let path = dir.join("prices").join(format!("{t}.csv"));
        if let Ok(mut bars) = yahoo::read_csv(&path) {
            if !yahoo::clean_bad_prints(&mut bars).is_clean() { yahoo::write_csv(&path, &bars)?; }
        }
    }
    // keep fundamentals current if the user downloaded them (files older than a week). A full
    // re-download takes many minutes, so it runs in the background instead of holding up the
    // runner; the next engine reload picks the new files up (each is written atomically).
    static FUND_REFRESH: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    if dir.join("fundamentals").exists() && !FUND_REFRESH.swap(true, std::sync::atomic::Ordering::SeqCst) {
        let etfs: BTreeSet<String> = universe::all_etfs().into_iter().collect();
        let stocks: Vec<String> = available(&dir).into_iter().filter(|t| !etfs.contains(t)).collect();
        let fdir = dir.clone();
        std::thread::spawn(move || {
            if let Err(e) = edgar::download(&fdir, &stocks, 7, &|_, _| {}) { tracing::warn!("fundamentals refresh failed: {e:#}"); }
            FUND_REFRESH.store(false, std::sync::atomic::Ordering::SeqCst);
        });
    }
    Ok((ok, status.len() - ok))
}

/// `qbot download --fundamentals`: SEC EDGAR facts for every stock that has prices.
/// Files younger than a week are kept unless `refresh`.
pub fn fundamentals(refresh: bool) -> Result<()> {
    let dir = data_dir();
    let etfs: BTreeSet<String> = universe::all_etfs().into_iter().collect();
    let tickers: Vec<String> = available(&dir).into_iter().filter(|t| !etfs.contains(t)).collect();
    if std::env::var("QBOT_SEC_USER_AGENT").map_or(true, |s| s.trim().is_empty()) {
        println!("Note: QBOT_SEC_USER_AGENT isn't set, so a generic client name is sent. SEC asks for a contact, e.g.\n  export QBOT_SEC_USER_AGENT=\"qbot you@example.com\"");
    }
    println!("Fundamentals for {} stocks from SEC EDGAR (8 requests a second)...", tickers.len());
    let (got, kept, missing) = edgar::download(&dir, &tickers, if refresh { 0 } else { 7 }, &|k, n| {
        if k % 50 == 0 || k == n { println!("  {k}/{n}"); }
    })?;
    println!("Done: {got} downloaded, {kept} already fresh, {missing} not at SEC (mostly companies that no longer file).");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn one_failed_source_does_not_hold_back_the_other() {
        assert_eq!(either(Ok((9, 0)), Err(anyhow!("Coinbase is down"))).unwrap(), (9, 1));
        assert_eq!(either(Err(anyhow!("Yahoo is down")), Ok((2, 0))).unwrap(), (2, 1));
        assert!(either(Ok((0, 9)), Err(anyhow!("offline"))).is_err());
    }
    #[test]
    fn ticker_lists_are_checked() {
        assert_eq!(parse_tickers(&["tsm, ASML  tsm"]).unwrap(), vec!["TSM", "ASML"]);
        assert_eq!(parse_tickers(&["BRK.B", "bf-b"]).unwrap(), vec!["BRK.B", "BF-B"]);
        for bad in ["../x", "", " , ", "TOOLONGTICKER", "A/B", "..", "%2e%2e"] {
            assert!(parse_tickers(&[bad]).is_err(), "{bad:?} should be refused");
        }
        let many: Vec<String> = (0..41).map(|k| format!("T{k}")).collect();
        assert!(parse_tickers(&many).is_err(), "more than 40");
        assert!(parse_tickers(&many[..40]).is_ok());
    }
}
