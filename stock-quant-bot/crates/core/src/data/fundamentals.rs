//! Point-in-time company fundamentals built from the EDGAR files (`edgar.rs`).
//!
//! Rules (research/02, "point-in-time pitfalls"):
//! - A value is usable from the trading day after its `filed` date, never from its period end.
//! - Restatements don't rewrite history: for each period the first-filed value is kept.
//! - Flow items (income, revenue, cash flow) are trailing twelve months, summed from discrete
//!   quarters. Quarters are taken directly where reported, or derived by differencing the
//!   year-to-date figures many companies report instead (Q2 = H1 - Q1, Q4 = FY - 9M, ...).
//! - Values whose period ended more than 15 months before the date are treated as missing.
//!
//! The result is, per company, one snapshot per filing date with everything known by then.
use super::edgar::{CompanyFile, Fact};
use chrono::NaiveDate;
use std::collections::{BTreeMap, HashMap};
use std::path::Path;

#[derive(Clone, Debug, Default)]
pub struct Snap {
    /// First date the snapshot may be used (the day after the filing).
    pub avail: NaiveDate,
    /// Period end of the latest balance sheet in the snapshot.
    pub bs_end: Option<NaiveDate>,
    pub assets: f64,
    /// Total assets about one year before `bs_end`.
    pub assets_1y: f64,
    pub liabilities: f64,
    pub equity: f64,
    pub net_income_ttm: f64,
    pub revenue_ttm: f64,
    pub gross_profit_ttm: f64,
    pub cfo_ttm: f64,
    /// Period end of the latest quarter in the trailing-twelve-month sums.
    pub ttm_end: Option<NaiveDate>,
    pub shares: f64,
    /// Date the share count was measured (the filing's cover date).
    pub shares_date: Option<NaiveDate>,
}

#[derive(Clone, Debug, Default)]
pub struct Company {
    pub sic: u32,
    pub snaps: Vec<Snap>,
}

/// Fundamentals for the panel's columns (`None` for ETFs and companies without data).
#[derive(Clone, Debug, Default)]
pub struct Fundamentals {
    pub by_col: Vec<Option<Company>>,
}

const STALE_DAYS: i64 = 450;

impl Fundamentals {
    pub fn is_empty(&self) -> bool { self.by_col.iter().all(|c| c.is_none()) }
    pub fn coverage(&self) -> usize { self.by_col.iter().filter(|c| c.is_some()).count() }

    pub fn sic(&self, col: usize) -> u32 { self.by_col.get(col).and_then(|c| c.as_ref()).map_or(0, |c| c.sic) }

    /// Latest snapshot usable on `date`, with stale parts blanked.
    pub fn at(&self, col: usize, date: NaiveDate) -> Option<Snap> {
        let co = self.by_col.get(col)?.as_ref()?;
        let k = co.snaps.partition_point(|s| s.avail <= date);
        if k == 0 { return None; }
        let mut s = co.snaps[k - 1].clone();
        let stale = |e: Option<NaiveDate>| e.is_none_or(|e| (date - e).num_days() > STALE_DAYS);
        if stale(s.bs_end) { s.assets = f64::NAN; s.assets_1y = f64::NAN; s.liabilities = f64::NAN; s.equity = f64::NAN; }
        if stale(s.ttm_end) { s.net_income_ttm = f64::NAN; s.revenue_ttm = f64::NAN; s.gross_profit_ttm = f64::NAN; s.cfo_ttm = f64::NAN; }
        if stale(s.shares_date) { s.shares = f64::NAN; }
        Some(s)
    }

    /// Load `dir/fundamentals/*.json` for the given tickers (index = panel column).
    pub fn load(dir: &Path, tickers: &[String], is_etf: &[bool]) -> Self {
        let fdir = dir.join("fundamentals");
        if !fdir.exists() { return Fundamentals::default(); }
        use rayon::prelude::*;
        let by_col = tickers.par_iter().zip(is_etf.par_iter()).map(|(t, etf)| {
            if *etf { return None; }
            let bytes = std::fs::read(fdir.join(format!("{t}.json"))).ok()?;
            let f: CompanyFile = serde_json::from_slice(&bytes).ok()?;
            let snaps = build_snaps(&f);
            if snaps.is_empty() { None } else { Some(Company { sic: f.sic, snaps }) }
        }).collect();
        Fundamentals { by_col }
    }
}

fn d(s: &str) -> Option<NaiveDate> { NaiveDate::parse_from_str(s, "%Y-%m-%d").ok() }

/// A fact parsed and keyed for point-in-time use.
#[derive(Clone, Copy)]
struct F { start: Option<NaiveDate>, end: NaiveDate, val: f64, filed: NaiveDate }

/// Parse and keep the first-filed value for each (start, end) period.
fn first_filed(facts: &[Fact]) -> Vec<F> {
    let mut best: HashMap<(Option<NaiveDate>, NaiveDate), F> = HashMap::new();
    for (s, e, v, filed, _form) in facts {
        let (Some(end), Some(filed)) = (d(e), d(filed)) else { continue };
        if !v.is_finite() { continue; }
        let f = F { start: d(s), end, val: *v, filed };
        best.entry((f.start, f.end)).and_modify(|b| if f.filed < b.filed { *b = f }).or_insert(f);
    }
    let mut v: Vec<F> = best.into_values().collect();
    v.sort_by_key(|f| (f.filed, f.end));
    v
}

/// Latest-period instant value known by `asof`.
fn instant(fs: &[F], asof: NaiveDate) -> Option<F> {
    fs.iter().filter(|f| f.filed <= asof).max_by_key(|f| (f.end, std::cmp::Reverse(f.filed))).copied()
}

/// Instant value for a period ending 330 to 400 days before `end`, known by `asof`.
fn instant_year_before(fs: &[F], end: NaiveDate, asof: NaiveDate) -> f64 {
    fs.iter().filter(|f| f.filed <= asof && (330..=400).contains(&(end - f.end).num_days()))
        .min_by_key(|f| ((end - f.end).num_days() - 365).abs()).map_or(f64::NAN, |f| f.val)
}

/// Discrete quarterly values (by quarter end) known by `asof`.
fn quarters(fs: &[F], asof: NaiveDate) -> BTreeMap<NaiveDate, f64> {
    let known: Vec<&F> = fs.iter().filter(|f| f.filed <= asof && f.start.is_some()).collect();
    let mut q: BTreeMap<NaiveDate, f64> = BTreeMap::new();
    // year-to-date chains: same start, cumulative over 1-4 quarters
    let mut by_start: BTreeMap<NaiveDate, Vec<&F>> = BTreeMap::new();
    for f in &known {
        let days = (f.end - f.start.unwrap()).num_days();
        let n_q = ((days as f64) / 91.3).round() as i64;
        if (1..=4).contains(&n_q) && (days - n_q * 91).abs() <= 20 { by_start.entry(f.start.unwrap()).or_default().push(f); }
    }
    for chain in by_start.values_mut() {
        chain.sort_by_key(|f| f.end);
        let mut prev: Option<&F> = None;
        for f in chain.iter() {
            let n_q = (((f.end - f.start.unwrap()).num_days() as f64) / 91.3).round() as i64;
            match prev {
                None if n_q == 1 => { q.entry(f.end).or_insert(f.val); }
                Some(p) => {
                    let pq = (((p.end - p.start.unwrap()).num_days() as f64) / 91.3).round() as i64;
                    if n_q == pq + 1 { q.entry(f.end).or_insert(f.val - p.val); }
                }
                None => {}
            }
            prev = Some(f);
        }
    }
    q
}

/// Sum of the latest four consecutive quarters known by `asof`, and the last quarter's end.
fn ttm(fs: &[F], asof: NaiveDate) -> (f64, Option<NaiveDate>) {
    let q = quarters(fs, asof);
    let last4: Vec<(&NaiveDate, &f64)> = q.iter().rev().take(4).collect();
    if last4.len() == 4 {
        let span = (*last4[0].0 - *last4[3].0).num_days();
        if (250..=300).contains(&span) { return (last4.iter().map(|(_, v)| **v).sum(), Some(*last4[0].0)); }
    }
    // fall back to the latest full fiscal year
    let fy = fs.iter().filter(|f| f.filed <= asof && f.start.is_some_and(|s| (350..=380).contains(&(f.end - s).num_days())))
        .max_by_key(|f| f.end);
    match fy { Some(f) => (f.val, Some(f.end)), None => (f64::NAN, None) }
}

pub fn build_snaps(file: &CompanyFile) -> Vec<Snap> {
    let get = |k: &str| file.facts.get(k).map(|v| first_filed(v)).unwrap_or_default();
    let (assets, liab, eq, ni, rev, cor, gp, cfo, sh) =
        (get("assets"), get("liabilities"), get("equity"), get("net_income"), get("revenue"),
         get("cost_of_revenue"), get("gross_profit"), get("cfo"), get("shares"));
    let mut filings: Vec<NaiveDate> = [&assets, &eq, &ni, &rev, &gp, &cfo, &sh].iter()
        .flat_map(|v| v.iter().map(|f| f.filed)).collect();
    filings.sort();
    filings.dedup();
    let mut out = Vec::with_capacity(filings.len());
    for asof in filings {
        let a = instant(&assets, asof);
        let bs_end = a.map(|f| f.end);
        let at_bs = |fs: &[F]| match (instant(fs, asof), bs_end) {
            (Some(f), Some(e)) if f.end == e => f.val,
            _ => f64::NAN,
        };
        let (ni_ttm, ni_end) = ttm(&ni, asof);
        let (rev_ttm, rev_end) = ttm(&rev, asof);
        let (cfo_ttm, cfo_end) = ttm(&cfo, asof);
        let (gp_ttm, gp_end) = {
            let (g, g_end) = ttm(&gp, asof);
            if g.is_finite() && g_end.is_some() && g_end >= rev_end { (g, g_end) } else {
                let (c, c_end) = ttm(&cor, asof);
                if c_end == rev_end { (rev_ttm - c, rev_end) } else { (f64::NAN, None) }
            }
        };
        // `at` judges staleness by `ttm_end` alone, so a flow item whose own TTM ends more
        // than about a quarter before it (an old fiscal-year fallback) is dropped here
        let ttm_end = ni_end.or(rev_end);
        let current = |v: f64, e: Option<NaiveDate>| match (e, ttm_end) {
            (Some(e), Some(t)) if (t - e).num_days() <= 100 => v,
            _ => f64::NAN,
        };
        let s = instant(&sh, asof);
        out.push(Snap {
            avail: asof.succ_opt().unwrap_or(asof),
            bs_end,
            assets: a.map_or(f64::NAN, |f| f.val),
            assets_1y: bs_end.map_or(f64::NAN, |e| instant_year_before(&assets, e, asof)),
            liabilities: at_bs(&liab),
            equity: at_bs(&eq),
            net_income_ttm: ni_ttm,
            revenue_ttm: current(rev_ttm, rev_end),
            gross_profit_ttm: current(gp_ttm, gp_end),
            cfo_ttm: current(cfo_ttm, cfo_end),
            ttm_end,
            shares: s.map_or(f64::NAN, |f| f.val),
            shares_date: s.map(|f| f.end),
        });
    }
    out
}

/// Broad sector from the SIC code, for sector-neutral ranking.
pub fn sector(sic: u32) -> u8 {
    match sic {
        0 => 0,
        100..=999 => 1,                  // agriculture
        1000..=1499 => 2,                // mining, oil and gas
        1500..=1799 => 3,                // construction
        2000..=2799 => 4,                // food, textiles, paper, printing
        2800..=2899 => 5,                // chemicals and pharma
        2900..=3399 => 6,                // refining, materials, metals
        3400..=3599 => 7,                // machinery, computers
        3600..=3699 => 8,                // electronics, semiconductors
        3700..=3999 => 9,                // vehicles, instruments, other manufacturing
        4000..=4799 => 10,               // transport
        4800..=4899 => 11,               // communications
        4900..=4999 => 12,               // utilities
        5000..=5999 => 13,               // wholesale and retail
        6000..=6799 => 14,               // finance, insurance, real estate
        7000..=7399 => 15,               // business services, software
        7400..=8999 => 16,               // health and other services
        _ => 17,
    }
}

pub fn is_financial(sic: u32) -> bool { (6000..=6799).contains(&sic) }
pub fn is_utility(sic: u32) -> bool { (4900..=4999).contains(&sic) }

#[cfg(test)]
mod tests {
    use super::*;
    fn fact(s: &str, e: &str, v: f64, filed: &str) -> Fact { (s.into(), e.into(), v, filed.into(), "10-Q".into()) }
    fn ymd(s: &str) -> NaiveDate { d(s).unwrap() }

    fn company() -> CompanyFile {
        let mut facts = BTreeMap::new();
        // net income reported year-to-date only, as many companies do for cash flow
        facts.insert("net_income".into(), vec![
            fact("2019-01-01", "2019-03-31", 10.0, "2019-05-01"),
            fact("2019-01-01", "2019-06-30", 25.0, "2019-08-01"),
            fact("2019-01-01", "2019-09-30", 45.0, "2019-11-01"),
            fact("2019-01-01", "2019-12-31", 70.0, "2020-02-15"),
            fact("2020-01-01", "2020-03-31", 30.0, "2020-05-01"),
            // a later restatement of 2019 Q1 must not leak into the past
            fact("2019-01-01", "2019-03-31", 999.0, "2020-05-01"),
        ]);
        facts.insert("assets".into(), vec![
            fact("", "2018-12-31", 800.0, "2019-02-15"),
            fact("", "2019-12-31", 1000.0, "2020-02-15"),
            fact("", "2020-03-31", 1100.0, "2020-05-01"),
        ]);
        facts.insert("shares".into(), vec![fact("", "2020-04-20", 50.0, "2020-05-01")]);
        CompanyFile { ticker: "X".into(), cik: 1, name: "X".into(), sic: 3571, predecessors: vec![], facts }
    }

    #[test]
    fn ytd_differencing_and_ttm() {
        let f = Fundamentals { by_col: vec![Some(Company { sic: 3571, snaps: build_snaps(&company()) })] };
        // before the FY filing only 3 quarters exist: TTM falls back to nothing usable
        assert!(f.at(0, ymd("2019-11-15")).unwrap().net_income_ttm.is_nan());
        // after the 10-K: Q1..Q4 = 10, 15, 20, 25
        let s = f.at(0, ymd("2020-03-01")).unwrap();
        assert_eq!(s.net_income_ttm, 70.0);
        // after 2020 Q1: 15 + 20 + 25 + 30, and the restated 2019 Q1 (999) only replaces nothing
        let s = f.at(0, ymd("2020-05-04")).unwrap();
        assert_eq!(s.net_income_ttm, 90.0);
    }

    #[test]
    fn values_wait_for_the_filing_and_go_stale() {
        let f = Fundamentals { by_col: vec![Some(Company { sic: 3571, snaps: build_snaps(&company()) })] };
        // filed 2020-02-15: not usable on the 15th, usable on the 16th
        assert_eq!(f.at(0, ymd("2020-02-15")).unwrap().assets, 800.0);
        let s = f.at(0, ymd("2020-02-16")).unwrap();
        assert_eq!(s.assets, 1000.0);
        assert_eq!(s.assets_1y, 800.0);
        assert!(f.at(0, ymd("2019-02-15")).is_none(), "nothing known before the first filing");
        // 15+ months after the last balance sheet, it is ignored
        assert!(f.at(0, ymd("2021-08-01")).unwrap().assets.is_nan());
    }

    #[test]
    fn first_filed_value_wins() {
        let v = first_filed(&[fact("2019-01-01", "2019-03-31", 10.0, "2019-05-01"), fact("2019-01-01", "2019-03-31", 999.0, "2020-05-01")]);
        assert_eq!(v.len(), 1);
        assert_eq!(v[0].val, 10.0);
    }
}
