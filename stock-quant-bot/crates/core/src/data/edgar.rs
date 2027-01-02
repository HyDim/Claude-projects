//! Company fundamentals from SEC EDGAR's XBRL API (free, from about 2009).
//!
//! For each stock we fetch `companyfacts` (every reported value with its period and filing
//! date) and `submissions` (for the SIC industry code), keep only the concepts the signals
//! use, and store them compactly in `data/fundamentals/{TICKER}.json`. Point-in-time handling
//! happens when loading (see `fundamentals.rs`), so every reported version is kept here.
//!
//! SEC asks automated clients to identify themselves with a contact in the User-Agent and to
//! stay under 10 requests a second. The User-Agent comes from `QBOT_SEC_USER_AGENT`
//! (for example "qbot you@example.com"); without it a generic name is sent.
use anyhow::{anyhow, Context as _, Result};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, HashMap};
use std::path::Path;
use std::time::{Duration, Instant};

const TICKERS_URL: &str = "https://www.sec.gov/files/company_tickers.json";
const GENERIC_UA: &str = "qbot-research/0.1";
/// Stay well under SEC's 10 requests a second.
const MIN_GAP: Duration = Duration::from_millis(125);

/// The XBRL tags kept, by the field they feed. Several tags mean the same thing at different
/// companies or in different years (revenue in particular); the loader merges them.
pub const CONCEPTS: &[(&str, &[&str])] = &[
    ("assets", &["Assets"]),
    ("liabilities", &["Liabilities"]),
    ("equity", &["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest"]),
    ("net_income", &["NetIncomeLoss", "ProfitLoss", "NetIncomeLossAvailableToCommonStockholdersBasic"]),
    ("revenue", &["Revenues", "RevenueFromContractWithCustomerExcludingAssessedTax", "SalesRevenueNet",
                  "RevenueFromContractWithCustomerIncludingAssessedTax", "SalesRevenueGoodsNet"]),
    ("cost_of_revenue", &["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold", "CostOfServices"]),
    ("gross_profit", &["GrossProfit"]),
    ("cfo", &["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"]),
    ("shares", &["EntityCommonStockSharesOutstanding", "CommonStockSharesOutstanding"]),
];

/// Companies whose ticker moved to a new filer (usually a holding-company reorganization), so
/// SEC's ticker map only finds the successor's short history. The predecessor's facts are used
/// for filings made before the successor's first one. Each CIK was checked against SEC's
/// submissions records (name and filing history) when this table was written.
pub const PREDECESSORS: &[(&str, &[u64])] = &[
    ("AA", &[4281]),        // Alcoa Inc. (now Howmet) before the 2016 separation
    ("APA", &[6769]),       // Apache Corp
    ("ASH", &[1305014]),    // Ashland Inc. (old)
    ("AVGO", &[1441634]),   // Avago Technologies
    ("BG", &[1144519]),     // Bunge Ltd
    ("BKR", &[808362]),     // Baker Hughes Inc. / Holdings LLC
    ("BLK", &[1364742]),    // BlackRock Inc. (old)
    ("CI", &[701221]),      // Cigna Corp (old)
    ("DD", &[30554]),       // E. I. du Pont de Nemours
    ("DIS", &[1001039]),    // Walt Disney Co (old, now TWDC Enterprises 18)
    ("DXC", &[23082]),      // Computer Sciences Corp
    ("ETN", &[31277]),      // Eaton Corp (Ohio)
    ("EVRG", &[54507]),     // Westar Energy
    ("FTI", &[1135152]),    // FMC Technologies
    ("GOOG", &[1288776]),   // Google Inc.
    ("GOOGL", &[1288776]),  // Google Inc.
    ("ICE", &[1174746]),    // IntercontinentalExchange (old)
    ("LIN", &[884905]),     // Praxair / Linde Inc.
    ("MDT", &[64670]),      // Medtronic Inc.
    ("MRVL", &[1058057]),   // Marvell Technology Group
    ("PRGO", &[820096]),    // Perrigo Co (old)
    ("SKYD", &[813828]),    // Paramount Global / CBS
    ("STE", &[815065]),     // STERIS Corp
    ("SW", &[1636023]),     // WestRock
    ("SYY", &[96021]),      // Sysco Corp
    ("TKO", &[1091907]),    // World Wrestling Entertainment
    ("TPL", &[97517]),      // Texas Pacific Land Trust
    ("VTRS", &[1623613]),   // Mylan
    ("XOM", &[34088]),      // Exxon Mobil Corp
    ("XRX", &[108772]),     // Xerox Corp
];

/// One reported value: [start or "", end, value, filed, form].
pub type Fact = (String, String, f64, String, String);

#[derive(Serialize, Deserialize, Default)]
pub struct CompanyFile {
    pub ticker: String,
    pub cik: u64,
    pub name: String,
    pub sic: u32,
    /// Predecessor CIKs merged in (see `PREDECESSORS`).
    #[serde(default)]
    pub predecessors: Vec<u64>,
    /// field -> facts (all tags for that field, all versions)
    pub facts: BTreeMap<String, Vec<Fact>>,
}

pub fn user_agent() -> String {
    std::env::var("QBOT_SEC_USER_AGENT").ok().filter(|s| !s.trim().is_empty()).unwrap_or_else(|| GENERIC_UA.to_string())
}

struct Sec { cl: reqwest::blocking::Client, last: Option<Instant> }

impl Sec {
    fn new() -> Result<Self> {
        let cl = reqwest::blocking::Client::builder().user_agent(user_agent()).timeout(Duration::from_secs(60)).gzip(true).build()?;
        Ok(Sec { cl, last: None })
    }
    fn get(&mut self, url: &str) -> Result<Option<Value>> {
        for attempt in 0..4 {
            if let Some(t) = self.last { let e = t.elapsed(); if e < MIN_GAP { std::thread::sleep(MIN_GAP - e); } }
            self.last = Some(Instant::now());
            let r = self.cl.get(url).send();
            match r {
                Ok(r) if r.status() == reqwest::StatusCode::NOT_FOUND => return Ok(None),
                Ok(r) if r.status() == reqwest::StatusCode::TOO_MANY_REQUESTS || r.status().is_server_error() => {
                    std::thread::sleep(Duration::from_secs(2u64 << attempt));
                }
                Ok(r) => return Ok(Some(r.error_for_status()?.json()?)),
                Err(e) if attempt == 3 => return Err(e.into()),
                Err(_) => std::thread::sleep(Duration::from_secs(2u64 << attempt)),
            }
        }
        Err(anyhow!("SEC kept refusing {url}"))
    }
}

/// Index-style ticker (BRK.B) -> SEC style (BRK-B).
fn sec_symbol(t: &str) -> String { t.replace('.', "-").to_uppercase() }

/// Pull the kept concepts out of a companyfacts document.
pub fn extract(doc: &Value) -> BTreeMap<String, Vec<Fact>> {
    let mut out: BTreeMap<String, Vec<Fact>> = BTreeMap::new();
    let facts = &doc["facts"];
    for (field, tags) in CONCEPTS {
        let mut v: Vec<Fact> = Vec::new();
        for tag in *tags {
            for ns in ["us-gaap", "dei"] {
                let Some(units) = facts[ns][*tag]["units"].as_object() else { continue };
                let unit = if *field == "shares" { "shares" } else { "USD" };
                let Some(arr) = units.get(unit).and_then(|u| u.as_array()) else { continue };
                for f in arr {
                    let (Some(end), Some(val), Some(filed)) = (f["end"].as_str(), f["val"].as_f64(), f["filed"].as_str()) else { continue };
                    let form = f["form"].as_str().unwrap_or("");
                    // annual and quarterly reports (and their amendments) only
                    if !(form.starts_with("10-K") || form.starts_with("10-Q") || form.starts_with("20-F") || form.starts_with("40-F")) { continue; }
                    v.push((f["start"].as_str().unwrap_or("").to_string(), end.to_string(), val, filed.to_string(), form.to_string()));
                }
            }
        }
        if !v.is_empty() { out.insert(field.to_string(), v); }
    }
    out
}

/// Download fundamentals for `tickers` into `dir/fundamentals`. Existing files younger than
/// `max_age_days` are kept. Returns (downloaded, kept, not at SEC).
pub fn download(dir: &Path, tickers: &[String], max_age_days: u64, progress: &dyn Fn(usize, usize)) -> Result<(usize, usize, usize)> {
    let out_dir = dir.join("fundamentals");
    std::fs::create_dir_all(&out_dir)?;
    let mut sec = Sec::new()?;
    let map = sec.get(TICKERS_URL)?.ok_or_else(|| anyhow!("SEC ticker list not found"))?;
    let mut cik_of: HashMap<String, (u64, String)> = HashMap::new();
    if let Some(o) = map.as_object() {
        for v in o.values() {
            if let (Some(t), Some(c)) = (v["ticker"].as_str(), v["cik_str"].as_u64()) {
                cik_of.insert(t.to_uppercase(), (c, v["title"].as_str().unwrap_or("").to_string()));
            }
        }
    }
    let (mut got, mut kept, mut missing) = (0, 0, 0);
    for (k, t) in tickers.iter().enumerate() {
        progress(k, tickers.len());
        let path = out_dir.join(format!("{t}.json"));
        let fresh = std::fs::metadata(&path).and_then(|m| m.modified()).ok()
            .and_then(|m| m.elapsed().ok()).is_some_and(|age| age.as_secs() < max_age_days * 86_400);
        if fresh { kept += 1; continue; }
        let Some((cik, name)) = cik_of.get(&sec_symbol(t)).cloned() else { missing += 1; continue };
        let mut facts = match sec.get(&format!("https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010}.json")) {
            Ok(Some(doc)) => extract(&doc),
            Ok(None) => BTreeMap::new(),
            Err(e) => { eprintln!("  {t}: {e:#}"); continue }
        };
        let preds: Vec<u64> = PREDECESSORS.iter().find(|(x, _)| *x == t.as_str()).map(|(_, c)| c.to_vec()).unwrap_or_default();
        for pc in &preds {
            if let Ok(Some(doc)) = sec.get(&format!("https://data.sec.gov/api/xbrl/companyfacts/CIK{pc:010}.json")) {
                merge_predecessor(&mut facts, extract(&doc));
            }
        }
        if facts.is_empty() { missing += 1; continue; }
        // a failed lookup must not save SIC 0: that would hide a bank from the financials
        // exclusions until the next refresh. Keep the old file (if any) and move on instead.
        let sic = match sec.get(&format!("https://data.sec.gov/submissions/CIK{cik:010}.json")) {
            Ok(s) => s.and_then(|s| s["sic"].as_str().and_then(|x| x.parse().ok())).unwrap_or(0),
            Err(e) => { eprintln!("  {t}: industry code: {e:#}"); continue }
        };
        let file = CompanyFile { ticker: t.clone(), cik, name, sic, predecessors: preds, facts };
        let tmp = path.with_extension("json.part");
        std::fs::write(&tmp, serde_json::to_vec(&file)?).with_context(|| format!("writing {}", tmp.display()))?;
        std::fs::rename(&tmp, &path)?;
        got += 1;
    }
    progress(tickers.len(), tickers.len());
    Ok((got, kept, missing))
}

/// Add a predecessor's facts that were filed before the successor's first filing.
pub fn merge_predecessor(facts: &mut BTreeMap<String, Vec<Fact>>, old: BTreeMap<String, Vec<Fact>>) {
    let first = facts.values().flatten().map(|f| f.3.clone()).min().unwrap_or_else(|| "9999-12-31".into());
    for (k, v) in old {
        let keep: Vec<Fact> = v.into_iter().filter(|f| f.3 < first).collect();
        facts.entry(k).or_default().extend(keep);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn predecessor_facts_stop_at_the_successor() {
        let f = |filed: &str| -> Fact { ("".into(), "2010-12-31".into(), 1.0, filed.into(), "10-K".into()) };
        let mut new: BTreeMap<String, Vec<Fact>> = [("assets".to_string(), vec![f("2017-11-06")])].into();
        let old: BTreeMap<String, Vec<Fact>> = [("assets".to_string(), vec![f("2016-02-01"), f("2018-02-01")]), ("equity".to_string(), vec![f("2015-02-01")])].into();
        merge_predecessor(&mut new, old);
        assert_eq!(new["assets"].len(), 2, "the 2018 filing by the old entity is dropped");
        assert_eq!(new["equity"].len(), 1);
    }
    #[test]
    fn extract_keeps_reports_and_merges_tags() {
        let doc = serde_json::json!({"facts": {
            "us-gaap": {
                "Revenues": {"units": {"USD": [
                    {"start": "2015-01-01", "end": "2015-12-31", "val": 100.0, "filed": "2016-02-01", "form": "10-K"},
                    {"start": "2015-01-01", "end": "2015-12-31", "val": 100.0, "filed": "2016-02-01", "form": "8-K"}]}},
                "RevenueFromContractWithCustomerExcludingAssessedTax": {"units": {"USD": [
                    {"start": "2019-01-01", "end": "2019-03-31", "val": 30.0, "filed": "2019-05-01", "form": "10-Q"}]}},
                "Assets": {"units": {"USD": [{"end": "2019-03-31", "val": 500.0, "filed": "2019-05-01", "form": "10-Q"}]}}
            },
            "dei": {"EntityCommonStockSharesOutstanding": {"units": {"shares": [
                {"end": "2019-04-20", "val": 10.0, "filed": "2019-05-01", "form": "10-Q"}]}}}
        }});
        let f = extract(&doc);
        assert_eq!(f["revenue"].len(), 2, "8-K dropped, both revenue tags kept");
        assert_eq!(f["assets"][0].0, "", "instants have no start");
        assert_eq!(f["shares"][0].2, 10.0);
    }
}
