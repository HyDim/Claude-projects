//! Stock-selection signals: the place to add a new idea.
//!
//! A signal scores every stock in the investable universe on a date (higher = more attractive,
//! NaN = no opinion). Each one is usable in three ways with no extra code:
//! - `qbot lab <id>` tests it: quintile portfolios, long-short spread, information
//!   coefficient, turnover and a costed backtest (see `app/src/lab.rs`);
//! - `a+b+c` combines signals by averaging their z-scores;
//! - every signal (or combination) is also a portfolio sleeve: top quintile, monthly.
//!
//! To add one: write a function `fn(&SignalCtx, t) -> Vec<f64>` below and add a line to
//! `SIGNALS`. Use only data up to and including day `t` (prices) or filed by then
//! (`ctx.fund(c, t)`), and the backtest stays honest.
use super::common::{cap_weights, hysteresis_select, period_ends, Freq};
use super::momentum::stock_filter;
use crate::data::fundamentals::{is_financial, is_utility, sector, Snap};
use crate::data::panel::Panel;
use crate::engine::Targets;
use crate::mat::rank_pct;
use std::collections::{BTreeMap, HashSet};

pub struct SignalInfo {
    pub id: &'static str,
    pub name: &'static str,
    /// "price", "fundamental" or "composite"
    pub kind: &'static str,
    pub description: &'static str,
    /// Where the idea comes from; shown next to the results.
    pub evidence: &'static str,
    pub f: fn(&SignalCtx, usize) -> Vec<f64>,
}

pub const SIGNALS: &[SignalInfo] = &[
    SignalInfo { id: "mom_12_1", name: "Momentum 12-1", kind: "price", f: mom_12_1,
        description: "Total return over the past 12 months, skipping the latest month.",
        evidence: "Jegadeesh and Titman (1993)" },
    SignalInfo { id: "high_52w", name: "Near 52-week high", kind: "price", f: high_52w,
        description: "Price as a fraction of its 52-week high.",
        evidence: "George and Hwang (2004)" },
    SignalInfo { id: "low_vol", name: "Low volatility", kind: "price", f: low_vol,
        description: "Minus the annualized volatility of daily returns over the past year.",
        evidence: "Blitz and van Vliet (2007)" },
    SignalInfo { id: "reversal_1m", name: "Short-term reversal", kind: "price", f: reversal_1m,
        description: "Minus the past month's return. Strong on paper but excluded from the bot: costs eat it.",
        evidence: "Jegadeesh (1990); excluded in research/01" },
    SignalInfo { id: "book_to_market", name: "Book to market", kind: "fundamental", f: book_to_market,
        description: "Shareholders' equity over market value (positive equity only).",
        evidence: "Fama and French (1992)" },
    SignalInfo { id: "earnings_yield", name: "Earnings yield", kind: "fundamental", f: earnings_yield,
        description: "Trailing twelve months' net income over market value.",
        evidence: "Basu (1977)" },
    SignalInfo { id: "cashflow_yield", name: "Cash-flow yield", kind: "fundamental", f: cashflow_yield,
        description: "Trailing twelve months' operating cash flow over market value.",
        evidence: "Lakonishok, Shleifer and Vishny (1994)" },
    SignalInfo { id: "gross_profitability", name: "Gross profitability", kind: "fundamental", f: gross_profitability,
        description: "Trailing gross profit over total assets. Financials and utilities excluded.",
        evidence: "Novy-Marx (2013)" },
    SignalInfo { id: "roe", name: "Return on equity", kind: "fundamental", f: roe,
        description: "Trailing net income over shareholders' equity (positive equity only).",
        evidence: "Asness, Frazzini and Pedersen (2019), QMJ profitability leg" },
    SignalInfo { id: "low_leverage", name: "Low leverage", kind: "fundamental", f: low_leverage,
        description: "Minus total liabilities over total assets. Financials excluded.",
        evidence: "Asness, Frazzini and Pedersen (2019), QMJ safety leg" },
    SignalInfo { id: "investment", name: "Low asset growth", kind: "fundamental", f: investment,
        description: "Minus year-on-year growth in total assets. Financials excluded.",
        evidence: "Cooper, Gulen and Schill (2008); Fama and French (2015) CMA" },
    SignalInfo { id: "value", name: "Value composite", kind: "composite", f: value,
        description: "Average sector-neutral z-score of book to market and earnings yield.",
        evidence: "research/02 section 2" },
    SignalInfo { id: "quality", name: "Quality composite", kind: "composite", f: quality,
        description: "Average z-score of gross profitability, return on equity and low leverage.",
        evidence: "Asness, Frazzini and Pedersen (2019); Novy-Marx (2013)" },
    SignalInfo { id: "multifactor", name: "Multi-factor composite", kind: "composite", f: multifactor,
        description: "Equal-weight z-scores of value, gross profitability, low asset growth, low volatility and 12-1 momentum.",
        evidence: "Asness, Moskowitz and Pedersen (2013); research/02 section 4" },
];

pub fn info(id: &str) -> Option<&'static SignalInfo> { SIGNALS.iter().find(|s| s.id == id) }

/// Check a spec: a signal id or ids joined with `+`.
pub fn parse(spec: &str) -> anyhow::Result<Vec<&'static SignalInfo>> {
    let parts: Vec<&str> = spec.split('+').map(str::trim).filter(|s| !s.is_empty()).collect();
    if parts.is_empty() { anyhow::bail!("empty signal"); }
    parts.iter().map(|id| info(id).ok_or_else(|| anyhow::anyhow!(
        "unknown signal '{id}'; known: {}", SIGNALS.iter().map(|s| s.id).collect::<Vec<_>>().join(", ")))).collect()
}

pub fn needs_fundamentals(spec: &str) -> bool {
    parse(spec).map(|v| v.iter().any(|s| s.kind != "price")).unwrap_or(false)
}

/// Shared inputs for scoring: the panel and the liquid, point-in-time S&P 500 universe.
pub struct SignalCtx<'a> {
    pub p: &'a Panel,
    /// [col][row]: in the index, price >= $5, median dollar volume >= $20M, a year of history.
    pub universe: Vec<Vec<bool>>,
}

impl<'a> SignalCtx<'a> {
    pub fn new(p: &'a Panel) -> Self { SignalCtx { p, universe: stock_filter(p) } }
    pub fn in_universe(&self, c: usize, t: usize) -> bool { self.universe[c][t] }
    /// Fundamentals known on day t (filed before it).
    pub fn fund(&self, c: usize, t: usize) -> Option<Snap> { self.p.fund.at(c, self.p.dates[t]) }
    pub fn sic(&self, c: usize) -> u32 { self.p.fund.sic(c) }
    /// Market value on day t from the latest reported share count, adjusted for later splits.
    pub fn market_cap(&self, c: usize, t: usize, s: &Snap) -> f64 {
        let (Some(sd), true) = (s.shares_date, s.shares > 0.0) else { return f64::NAN };
        let p = self.p;
        let k = p.dates.partition_point(|d| *d <= sd);
        if k == 0 { return f64::NAN; }
        let c0 = k - 1;
        let (raw0, adj0, adj) = (p.raw_close.get(c0, c), p.close.get(c0, c), p.close.get(t, c));
        if !(raw0 > 0.0 && adj0 > 0.0 && adj > 0.0) { return f64::NAN; }
        s.shares * adj * raw0 / adj0
    }
    /// Apply `f` to every stock in the universe on day t.
    pub fn each(&self, t: usize, f: impl Fn(usize) -> f64) -> Vec<f64> {
        (0..self.p.n()).map(|c| if self.in_universe(c, t) { let v = f(c); if v.is_finite() { v } else { f64::NAN } } else { f64::NAN }).collect()
    }
    /// Apply `f` to every stock with fundamentals on day t.
    pub fn each_fund(&self, t: usize, f: impl Fn(usize, &Snap) -> f64) -> Vec<f64> {
        self.each(t, |c| self.fund(c, t).map_or(f64::NAN, |s| f(c, &s)))
    }
}

/// Score a spec (one id or `a+b+...`) on day t. Higher is better; NaN means no score.
pub fn scores(ctx: &SignalCtx, spec: &str, t: usize) -> anyhow::Result<Vec<f64>> {
    let parts = parse(spec)?;
    if parts.len() == 1 { return Ok((parts[0].f)(ctx, t)); }
    let comps: Vec<(Vec<f64>, bool)> = parts.iter().map(|s| ((s.f)(ctx, t), s.kind != "price")).collect();
    Ok(combine(ctx, &comps.iter().map(|(v, f)| (v.as_slice(), *f)).collect::<Vec<_>>()))
}

// ---- helpers --------------------------------------------------------------------------

fn tr_ret(p: &Panel, c: usize, from: usize, to: usize) -> f64 {
    let (a, b) = (p.tr.get(from, c), p.tr.get(to, c));
    if a > 0.0 && b > 0.0 { b / a - 1.0 } else { f64::NAN }
}

/// Clip at the 1st and 99th percentiles, then z-score, within sectors when `by_sector`.
pub fn zscore_w(ctx: &SignalCtx, x: &[f64], by_sector: bool) -> Vec<f64> {
    let mut groups: BTreeMap<u8, Vec<usize>> = BTreeMap::new();
    for (c, v) in x.iter().enumerate() {
        if v.is_finite() { groups.entry(if by_sector { sector(ctx.sic(c)) } else { 0 }).or_default().push(c); }
    }
    let mut out = vec![f64::NAN; x.len()];
    for idx in groups.values() {
        if idx.len() < 5 { continue; }
        let mut v: Vec<f64> = idx.iter().map(|&c| x[c]).collect();
        v.sort_by(|a, b| a.partial_cmp(b).unwrap());
        let q = |p: f64| v[((v.len() - 1) as f64 * p).round() as usize];
        let (lo, hi) = (q(0.01), q(0.99));
        let w: Vec<f64> = idx.iter().map(|&c| x[c].clamp(lo, hi)).collect();
        let (m, s, _) = crate::mat::mean_std(&w);
        if !(s > 0.0) { continue; }
        for (k, &c) in idx.iter().enumerate() { out[c] = (w[k] - m) / s; }
    }
    out
}

/// Average the available z-scores per stock (missing components are skipped).
fn combine(ctx: &SignalCtx, comps: &[(&[f64], bool)]) -> Vec<f64> {
    let z: Vec<Vec<f64>> = comps.iter().map(|(x, by_sector)| zscore_w(ctx, x, *by_sector)).collect();
    (0..ctx.p.n()).map(|c| {
        let v: Vec<f64> = z.iter().map(|zz| zz[c]).filter(|x| x.is_finite()).collect();
        if v.is_empty() { f64::NAN } else { v.iter().sum::<f64>() / v.len() as f64 }
    }).collect()
}

// ---- price signals --------------------------------------------------------------------

fn mom_12_1(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    if t < 252 { return vec![f64::NAN; ctx.p.n()]; }
    ctx.each(t, |c| tr_ret(ctx.p, c, t - 252, t - 21))
}

fn high_52w(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    if t < 251 { return vec![f64::NAN; ctx.p.n()]; }
    ctx.each(t, |c| {
        let col = &ctx.p.close.col(c)[t - 251..=t];
        let hi = col.iter().cloned().filter(|x| x.is_finite()).fold(f64::NAN, f64::max);
        col[251] / hi
    })
}

fn low_vol(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    if t < 252 { return vec![f64::NAN; ctx.p.n()]; }
    ctx.each(t, |c| {
        let x = &ctx.p.tr.col(c)[t - 252..=t];
        let lr: Vec<f64> = x.windows(2).filter(|w| w[0] > 0.0 && w[1] > 0.0).map(|w| (w[1] / w[0]).ln()).collect();
        if lr.len() < 200 { return f64::NAN; }
        -crate::mat::mean_std(&lr).1 * 252f64.sqrt()
    })
}

fn reversal_1m(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    if t < 21 { return vec![f64::NAN; ctx.p.n()]; }
    ctx.each(t, |c| -tr_ret(ctx.p, c, t - 21, t))
}

// ---- fundamental signals --------------------------------------------------------------

fn book_to_market(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    ctx.each_fund(t, |c, s| if s.equity > 0.0 { s.equity / ctx.market_cap(c, t, s) } else { f64::NAN })
}

fn earnings_yield(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    ctx.each_fund(t, |c, s| s.net_income_ttm / ctx.market_cap(c, t, s))
}

fn cashflow_yield(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    ctx.each_fund(t, |c, s| s.cfo_ttm / ctx.market_cap(c, t, s))
}

fn gross_profitability(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    ctx.each_fund(t, |c, s| {
        let sic = ctx.sic(c);
        if is_financial(sic) || is_utility(sic) || !(s.assets > 0.0) { f64::NAN } else { s.gross_profit_ttm / s.assets }
    })
}

fn roe(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    ctx.each_fund(t, |_, s| if s.equity > 0.0 { s.net_income_ttm / s.equity } else { f64::NAN })
}

fn low_leverage(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    ctx.each_fund(t, |c, s| if is_financial(ctx.sic(c)) || !(s.assets > 0.0) { f64::NAN } else { -s.liabilities / s.assets })
}

fn investment(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    ctx.each_fund(t, |c, s| if is_financial(ctx.sic(c)) || !(s.assets_1y > 0.0) { f64::NAN } else { -(s.assets / s.assets_1y - 1.0) })
}

// ---- composites -----------------------------------------------------------------------

fn value(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    combine(ctx, &[(&book_to_market(ctx, t), true), (&earnings_yield(ctx, t), true)])
}

fn quality(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    combine(ctx, &[(&gross_profitability(ctx, t), true), (&roe(ctx, t), true), (&low_leverage(ctx, t), true)])
}

fn multifactor(ctx: &SignalCtx, t: usize) -> Vec<f64> {
    combine(ctx, &[(&value(ctx, t), false), (&gross_profitability(ctx, t), true), (&investment(ctx, t), true),
                   (&low_vol(ctx, t), false), (&mom_12_1(ctx, t), false)])
}

// ---- as a portfolio sleeve -------------------------------------------------------------

/// Long-only sleeve from a signal: month-end ranks, buy the top 20%, hold until a name drops
/// out of the top 35% (research/02 section 4), equal weights, at most 5% a name.
pub fn factor_sleeve(p: &Panel, spec: &str, max_names: usize) -> Targets {
    let mut out = Targets::new(p.n());
    if parse(spec).is_err() { return out; }
    let ctx = SignalCtx::new(p);
    let mut held: HashSet<usize> = HashSet::new();
    for t in period_ends(p, Freq::Month).into_iter().filter(|&t| t >= 260) {
        let Ok(s) = scores(&ctx, spec, t) else { return out };
        let pct = rank_pct(&s);
        if pct.iter().filter(|x| x.is_finite()).count() < 50 { continue; }
        held = hysteresis_select(&pct, &held, 0.80, 0.65, max_names);
        if held.is_empty() { continue; }
        let mut w = vec![0.0; p.n()];
        for &c in &held { w[c] = 1.0 / held.len() as f64; }
        cap_weights(&mut w, 0.05f64.max(1.0 / max_names.max(1) as f64));
        out.set(t, w);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn specs_parse() {
        assert_eq!(parse("value+mom_12_1").unwrap().len(), 2);
        assert!(parse("nope").is_err());
        assert!(needs_fundamentals("low_vol+value"));
        assert!(!needs_fundamentals("low_vol+mom_12_1"));
        let ids: HashSet<&str> = SIGNALS.iter().map(|s| s.id).collect();
        assert_eq!(ids.len(), SIGNALS.len(), "ids are unique");
        assert!(SIGNALS.iter().all(|s| !s.id.contains('+')));
        assert_eq!(parse(" roe + mom_12_1 ").unwrap().iter().map(|s| s.id).collect::<Vec<_>>(), ["roe", "mom_12_1"]);
        assert!(parse("+").is_err() && parse("roe+nope").is_err());
    }

    use crate::data::edgar::{CompanyFile, Fact};
    use crate::data::fundamentals::{build_snaps, Company, Fundamentals};
    use crate::mat::Mat;
    use chrono::{Datelike, NaiveDate, Weekday};

    const T: usize = 300;

    /// Weekday calendar from 2019-01-01; every stock liquid and in the index (universe from row 251).
    fn panel(px: &[Vec<f64>], fund: Vec<Option<Company>>) -> Panel {
        let n = px.len();
        let mut m = Mat::nan(T, n);
        for (c, col) in px.iter().enumerate() { m.col_mut(c).copy_from_slice(col); }
        let mut dates = Vec::new();
        let mut d = NaiveDate::from_ymd_opt(2019, 1, 1).unwrap();
        while dates.len() < T { if d.weekday().number_from_monday() <= 5 { dates.push(d); } d = d.succ_opt().unwrap(); }
        let tickers: Vec<String> = (0..n).map(|c| format!("T{c}")).collect();
        Panel {
            dates, index: tickers.iter().enumerate().map(|(i, s)| (s.clone(), i)).collect(), tickers,
            open: m.clone(), close: m.clone(), tr: m.clone(), raw_open: m.clone(), raw_close: m.clone(),
            raw_div: Mat::new(T, n, 0.0), split: Mat::new(T, n, 1.0), volume: m.map(|_| 1e7), rf: vec![0.0; T], next_session: None,
            fund: std::sync::Arc::new(Fundamentals { by_col: fund }),
            market: Default::default(), periods_per_year: 252.0, foreign_ccy: vec![false; n], signals: Default::default(), final_bars: Vec::new(), linked: None,
            eligible: vec![vec![true; T]; n], is_etf: vec![false; n], coverage: vec![1.0; T],
        }
    }

    fn fact(start: &str, end: &str, v: f64, filed: &str) -> Fact { (start.into(), end.into(), v, filed.into(), "10-Q".into()) }

    /// A company with four quarters of net income `q` and equity 100 filed by 2019-11-01, then a
    /// 10-K filed on `filed`: Q4 net income `q4`, equity `eq`. 10 shares outstanding throughout.
    fn company(sic: u32, q: f64, q4: f64, eq: f64, filed: &str) -> Company {
        let mut facts = std::collections::BTreeMap::new();
        facts.insert("net_income".into(), vec![
            fact("2018-10-01", "2018-12-31", q, "2019-02-15"), fact("2019-01-01", "2019-03-31", q, "2019-05-01"),
            fact("2019-04-01", "2019-06-30", q, "2019-08-01"), fact("2019-07-01", "2019-09-30", q, "2019-11-01"),
            fact("2019-10-01", "2019-12-31", q4, filed),
        ]);
        facts.insert("assets".into(), vec![fact("", "2019-09-30", 1000.0, "2019-11-01"), fact("", "2019-12-31", 1000.0, filed)]);
        facts.insert("equity".into(), vec![fact("", "2019-09-30", 100.0, "2019-11-01"), fact("", "2019-12-31", eq, filed)]);
        facts.insert("shares".into(), vec![fact("", "2019-10-25", 10.0, "2019-11-01"), fact("", "2019-12-20", 10.0, filed)]);
        let file = CompanyFile { ticker: "X".into(), cik: 1, name: "X".into(), sic, predecessors: vec![], facts };
        Company { sic, snaps: build_snaps(&file) }
    }

    /// A 10-K filed on the ranking date (a Friday) must not move that day's score; it may from
    /// the next trading day (Monday), the first day it could have been read before the close.
    #[test]
    fn filing_counts_from_the_day_after_it_is_filed() {
        let probe = panel(&[vec![100.0; T]], vec![None]);
        let t = (260..T - 1).find(|&r| probe.dates[r].weekday() == Weekday::Fri).unwrap();
        let filed = probe.dates[t].to_string();
        let p = panel(&vec![vec![100.0; T]; 2], vec![Some(company(3571, 5.0, 45.0, 200.0, &filed)), None]);
        let ctx = SignalCtx::new(&p);
        assert!(ctx.in_universe(0, t) && p.dates[t + 1].weekday() == Weekday::Mon);
        let at = |spec: &str, row: usize| scores(&ctx, spec, row).unwrap()[0];
        // before: equity 100, TTM income 4 x 5 = 20, market value 10 shares x $100
        for row in [t - 1, t] {
            assert!((at("book_to_market", row) - 0.1).abs() < 1e-12, "row {row}: {}", at("book_to_market", row));
            assert!((at("roe", row) - 0.2).abs() < 1e-12, "row {row}: {}", at("roe", row));
        }
        // after: equity 200, TTM income 5 + 5 + 5 + 45 = 60
        assert!((at("book_to_market", t + 1) - 0.2).abs() < 1e-12, "{}", at("book_to_market", t + 1));
        assert!((at("roe", t + 1) - 0.3).abs() < 1e-12, "{}", at("roe", t + 1));
        assert_eq!(ctx.fund(0, t).unwrap().avail.to_string(), "2019-11-02", "on the filing day the old 10-Q is the latest");
        assert_eq!(ctx.fund(0, t + 1).unwrap().avail, p.dates[t].succ_opt().unwrap(), "usable from the (calendar) day after");
        assert!(scores(&ctx, "roe", t).unwrap()[1].is_nan(), "no fundamentals, no score");
    }

    /// `a+b` is the per-stock average of the components' z-scores (fundamental components within
    /// sectors, price components across the universe). A stock missing a component is averaged
    /// over the components it has, as `combine` documents; with none it gets no score.
    #[test]
    fn composite_averages_available_z_scores() {
        let n = 20;
        // different one-month returns for every stock, so reversal_1m scores them all
        let px: Vec<Vec<f64>> = (0..n).map(|c| (0..T).map(|r| 100.0 * (1.0 + 0.002 * (c as f64 + 1.0) * r as f64 / T as f64).powi(1 + (c % 3) as i32)).collect()).collect();
        // stocks 0-8 in one sector with filings, 9 alone in another, 10-19 without fundamentals
        let fund = (0..n).map(|c| match c {
            0..=8 => Some(company(3571, 1.0 + c as f64, 1.0 + c as f64, 100.0, "2019-11-01")),
            9 => Some(company(2834, 3.0, 3.0, 100.0, "2019-11-01")),
            _ => None,
        }).collect();
        let mut p = panel(&px, fund);
        let t = 280;
        p.eligible[n - 1][t] = false;
        let ctx = SignalCtx::new(&p);
        let (roe_raw, rev_raw) = (roe(&ctx, t), reversal_1m(&ctx, t));
        let (zr, zv) = (zscore_w(&ctx, &roe_raw, true), zscore_w(&ctx, &rev_raw, false));
        let s = scores(&ctx, "roe+reversal_1m", t).unwrap();
        for c in 0..9 {
            assert!(zr[c].is_finite() && zv[c].is_finite());
            assert!((s[c] - (zr[c] + zv[c]) / 2.0).abs() < 1e-12, "stock {c}: {} vs mean of {} and {}", s[c], zr[c], zv[c]);
        }
        // stock 9 has an ROE but is alone in its sector (fewer than 5): no z-score for that leg
        assert!(roe_raw[9].is_finite() && zr[9].is_nan());
        for c in 9..n - 1 { assert_eq!(s[c], zv[c], "stock {c} scored on reversal alone"); }
        assert!(s[n - 1].is_nan(), "outside the universe: no component, no score");
        // order and spacing don't matter
        let s2 = scores(&ctx, "reversal_1m + roe", t).unwrap();
        assert!(s.iter().zip(&s2).all(|(a, b)| a == b || (a.is_nan() && b.is_nan())));
        // a single signal is its raw value, not a z-score
        assert_eq!(scores(&ctx, "roe", t).unwrap()[3], roe_raw[3]);
        // z-scores: mean 0, sd 1 over the scored names (no clipping bites on these values)
        let (m, sd, k) = crate::mat::mean_std(&zv);
        assert!(m.abs() < 1e-12 && (sd - 1.0).abs() < 1e-12 && k == n - 1, "{m} {sd} {k}");
    }
}
