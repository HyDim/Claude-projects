//! Daily risk-free rate (1-month T-bill) from the Ken French data library.
use anyhow::{anyhow, Result};
use chrono::NaiveDate;
use std::io::Read;
use std::path::Path;

const FF_URL: &str = "https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/F-F_Research_Data_Factors_daily_CSV.zip";

/// Download and store as `rf_daily.csv` (date, rf as a daily decimal).
pub fn download(dir: &Path) -> Result<usize> {
    let cl = super::yahoo::client();
    let bytes = cl.get(FF_URL).send()?.error_for_status()?.bytes()?;
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(bytes))?;
    let mut f = zip.by_index(0)?;
    let mut buf = Vec::new();
    f.read_to_end(&mut buf)?;
    let text = String::from_utf8_lossy(&buf);
    // write to a side file and swap it in only once the whole download parsed, so a changed
    // format can't leave a truncated rf_daily.csv behind
    let part = dir.join("rf_daily.csv.part");
    let mut w = csv::Writer::from_path(&part)?;
    w.write_record(["date", "rf"])?;
    let mut n = 0;
    for line in text.lines() {
        let p: Vec<&str> = line.split(',').map(|s| s.trim()).collect();
        if p.len() >= 5 && p[0].len() == 8 && p[0].chars().all(|c| c.is_ascii_digit()) {
            let d = NaiveDate::parse_from_str(p[0], "%Y%m%d")?;
            let rf: f64 = p[4].parse::<f64>()? / 100.0;
            w.write_record(&[d.to_string(), rf.to_string()])?;
            n += 1;
        }
    }
    w.flush()?;
    drop(w);
    if n < 1000 {
        let _ = std::fs::remove_file(&part);
        return Err(anyhow!("only {n} rows parsed from the Ken French file; keeping the old rf_daily.csv"));
    }
    std::fs::rename(&part, dir.join("rf_daily.csv"))?;
    Ok(n)
}

/// Load and align to a calendar; the series lags ~2 months, so the last value is carried forward.
pub fn load_aligned(dir: &Path, cal: &[NaiveDate]) -> Vec<f64> {
    let mut pts: Vec<(NaiveDate, f64)> = Vec::new();
    if let Ok(mut r) = csv::Reader::from_path(dir.join("rf_daily.csv")) {
        for rec in r.records().flatten() {
            if let (Ok(d), Ok(v)) = (NaiveDate::parse_from_str(&rec[0], "%Y-%m-%d"), rec[1].parse::<f64>()) {
                pts.push((d, v));
            }
        }
    }
    let mut out = Vec::with_capacity(cal.len());
    let mut j = 0;
    let mut last = 0.0;
    for d in cal {
        while j < pts.len() && pts[j].0 <= *d { last = pts[j].1; j += 1; }
        out.push(last);
    }
    out
}
