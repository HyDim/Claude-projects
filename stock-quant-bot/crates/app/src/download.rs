//! `qbot download`: prices (Yahoo), S&P 500 point-in-time membership, risk-free rate.
use anyhow::Result;
use chrono::NaiveDate;
use qbot_core::data::{data_dir, panel::available, rf, universe, yahoo};
use std::collections::BTreeSet;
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

fn membership(dir: &Path) -> Result<universe::Membership> {
    let body = yahoo::client().get(SP500_URL).send()?.error_for_status()?.bytes()?;
    let path = dir.join("raw").join("sp500_history.csv");
    // write via a temp file so a reader never sees a half-written CSV
    let tmp = path.with_extension("csv.part");
    std::fs::write(&tmp, &body)?;
    std::fs::rename(&tmp, &path)?;
    universe::Membership::load(&path)
}

/// Daily refresh for the live runner: risk-free rate, membership, and fresh history for every
/// ticker we already have plus the ETFs and today's index members. Returns (ok, failed).
pub fn refresh_for_live() -> Result<(usize, usize)> {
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
    Ok((ok, status.len() - ok))
}
