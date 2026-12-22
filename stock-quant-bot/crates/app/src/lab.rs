//! `qbot lab <signal>`: test a stock-selection signal the way the factor literature does,
//! then as a real, costed sleeve.
//!
//! 1. Each month-end, rank the liquid point-in-time S&P 500 by the signal and form five
//!    equal-weight quintile portfolios. Next month's total return (delisted names keep their
//!    last price) gives the quintile returns, the top-minus-bottom spread with a Newey-West
//!    t-statistic, and top-minus-universe.
//! 2. Information coefficient: the rank correlation of the signal with next month's returns,
//!    its t-statistic and how it decays over 1 to 12 months.
//! 3. Turnover of the top quintile, coverage, and the spread year by year.
//! 4. Through the real engine with Alpaca costs: the signal alone as a top-20% sleeve, the
//!    default portfolio, and the default portfolio with this sleeve added.
//!
//! A stock-selection signal is judged on its return over SPY (the information ratio), since
//! any long-only stock sleeve beats cash most of the time. Every run is logged in
//! reports/lab/trials.json, and the deflated ratio counts every signal tested so far: the
//! more ideas you try, the higher the bar.
use anyhow::{anyhow, Result};
use chrono::{Datelike, NaiveDate, Utc};
use qbot_core::strategies::common::{period_ends, Freq};
use qbot_core::strategies::portfolio::{SleeveCache, OVERLAYS, SLEEVES};
use qbot_core::strategies::signals::{self, SignalCtx};
use qbot_core::data::panel::Panel;
use qbot_core::mat::rank_pct;
use qbot_stats::{metrics, validation as v};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;

use crate::report::{self, perf, BacktestRequest, Context};
use crate::research::{excess, n2, pct, perf_row, table, PERF_COLS};

pub fn lab_dir() -> PathBuf { PathBuf::from("reports").join("lab") }

/// File name for a spec's results (`+` is fine on every OS but reads badly in URLs).
pub fn file_for(spec: &str) -> PathBuf { lab_dir().join(format!("{}.json", spec.replace('+', "__"))) }

pub struct Options { pub start: NaiveDate, pub capital: f64 }

impl Default for Options {
    fn default() -> Self { Options { start: NaiveDate::from_ymd_opt(2011, 1, 1).unwrap(), capital: 100_000.0 } }
}

fn beat(x: f64) -> &'static str { if x >= 0.0 { "beat" } else { "trailed" } }

fn mean(x: &[f64]) -> f64 { let v: Vec<f64> = x.iter().cloned().filter(|a| a.is_finite()).collect(); if v.is_empty() { f64::NAN } else { v.iter().sum::<f64>() / v.len() as f64 } }

fn pearson(a: &[f64], b: &[f64]) -> f64 {
    let (ma, mb) = (mean(a), mean(b));
    let (mut sab, mut saa, mut sbb) = (0.0, 0.0, 0.0);
    for (x, y) in a.iter().zip(b) { sab += (x - ma) * (y - mb); saa += (x - ma).powi(2); sbb += (y - mb).powi(2); }
    if saa > 0.0 && sbb > 0.0 { sab / (saa * sbb).sqrt() } else { f64::NAN }
}

/// Rank correlation over names where both are finite.
fn spearman(s: &[f64], r: &[f64]) -> f64 {
    let (a, b): (Vec<f64>, Vec<f64>) = s.iter().zip(r).filter(|(x, y)| x.is_finite() && y.is_finite()).map(|(x, y)| (*x, *y)).unzip();
    if a.len() < 20 { return f64::NAN; }
    pearson(&rank_pct(&a), &rank_pct(&b))
}

/// Total return from the close of row i to the close of row j; a name with no price at j
/// keeps its last price before it (0% if that is row i's: delisted right after ranking).
fn fwd(p: &Panel, c: usize, i: usize, j: usize) -> f64 {
    let a = p.tr.get(i, c);
    if !(a > 0.0) { return f64::NAN; }
    (i..=j).rev().map(|k| p.tr.get(k, c)).find(|x| x.is_finite() && *x > 0.0).map_or(f64::NAN, |b| b / a - 1.0)
}

/// Monthly series stats: (annual mean, annual vol, Sharpe vs rf, CAGR).
fn monthly_stats(r: &[f64], rf: &[f64]) -> (f64, f64, f64, f64) {
    let ex: Vec<f64> = r.iter().zip(rf).map(|(a, b)| a - b).collect();
    let (m, s) = (mean(r), qbot_stats::util::std_dev(r));
    let sh = mean(&ex) / qbot_stats::util::std_dev(&ex) * 12f64.sqrt();
    let growth: f64 = r.iter().map(|x| 1.0 + x).product();
    (m * 12.0, s * 12f64.sqrt(), sh, growth.powf(12.0 / r.len().max(1) as f64) - 1.0)
}

/// Months ahead for the IC decay table.
const HORIZONS: [usize; 5] = [1, 2, 3, 6, 12];
/// A month counts only if the signal scores at least this many stocks.
const MIN_SCORED: usize = 50;

/// Score each month end (`score(k, months[k])`); `None` where fewer than `MIN_SCORED` stocks
/// get a score.
fn score_months(months: &[usize], mut score: impl FnMut(usize, usize) -> Result<Vec<f64>>) -> Result<Vec<Option<Vec<f64>>>> {
    months.iter().enumerate().map(|(k, &t)| {
        let s = score(k, t)?;
        Ok((s.iter().filter(|x| x.is_finite()).count() >= MIN_SCORED).then_some(s))
    }).collect()
}

/// What ranking by a signal each month end earned over the following month, before costs.
/// Entry i of every monthly series is the month that ends on `dates[i]`.
struct Study {
    /// [quintile][month] equal-weight return; quintile 0 is the lowest scores.
    q_ret: Vec<Vec<f64>>,
    /// Equal-weight return of the whole universe on the ranking date.
    uni: Vec<f64>,
    /// [horizon][ranking month] Spearman rank correlation of the scores with the return h
    /// months after ranking (`HORIZONS`); `ic_h[0]` is the monthly IC.
    ic_h: Vec<Vec<f64>>,
    rf_m: Vec<f64>,
    turnover: Vec<f64>,
    cover: Vec<f64>,
    dates: Vec<NaiveDate>,
    /// Top minus bottom quintile, and top minus universe, per month.
    ls: Vec<f64>,
    tmu: Vec<f64>,
    ls_m: f64, ls_t: f64, tmu_m: f64, tmu_t: f64,
    alpha_m: f64, beta_top: f64, alpha_t: f64,
    ic_mean: f64, ic_sd: f64, ic_t: f64, ic_hit: f64,
}

/// Rank the universe into quintiles at each scored month end (`scores[k]` belongs to
/// `months[k]`) and measure each quintile over the following month: from the ranking day's
/// close to the next month end's close, so nothing on or before the ranking day counts.
fn study(p: &Panel, in_universe: &dyn Fn(usize, usize) -> bool, months: &[usize], scores: &[Option<Vec<f64>>]) -> Study {
    assert_eq!(months.len(), scores.len());
    let mut q_ret: Vec<Vec<f64>> = vec![Vec::new(); 5];
    let (mut uni, mut ic, mut rf_m, mut turnover, mut cover) = (Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new());
    let mut ic_h: Vec<Vec<f64>> = vec![Vec::new(); HORIZONS.len()];
    let mut dates: Vec<NaiveDate> = Vec::new();
    let mut prev_top: Option<Vec<usize>> = None;
    for k in 0..months.len().saturating_sub(1) {
        // a month the signal can't score is no ranking date, and breaks the turnover chain
        let Some(s) = &scores[k] else { prev_top = None; continue };
        // always the next calendar month end, scored or not
        let (t, t1) = (months[k], months[k + 1]);
        let n_uni = (0..p.n()).filter(|&c| in_universe(c, t)).count();
        let pr = rank_pct(s);
        let r: Vec<f64> = (0..p.n()).map(|c| if in_universe(c, t) { fwd(p, c, t, t1) } else { f64::NAN }).collect();
        let mut buckets: Vec<Vec<f64>> = vec![Vec::new(); 5];
        let mut top = Vec::new();
        for c in 0..p.n() {
            if !(pr[c].is_finite() && r[c].is_finite()) { continue; }
            let q = ((pr[c] * 5.0).ceil() as usize).clamp(1, 5) - 1;
            buckets[q].push(r[c]);
            if q == 4 { top.push(c); }
        }
        for q in 0..5 { q_ret[q].push(mean(&buckets[q])); }
        uni.push(mean(&r));
        ic.push(spearman(s, &r));
        for (h_i, &h) in HORIZONS.iter().enumerate() {
            if k + h < months.len() {
                let (a, b) = (months[k + h - 1], months[k + h]);
                let rh: Vec<f64> = (0..p.n()).map(|c| if in_universe(c, t) { fwd(p, c, a, b) } else { f64::NAN }).collect();
                ic_h[h_i].push(spearman(s, &rh));
            }
        }
        rf_m.push(p.rf[t + 1..=t1].iter().map(|x| 1.0 + x).product::<f64>() - 1.0);
        if let Some(pt) = &prev_top {
            let kept = top.iter().filter(|c| pt.contains(c)).count();
            if !pt.is_empty() { turnover.push(1.0 - kept as f64 / pt.len() as f64); }
        }
        prev_top = Some(top);
        cover.push(s.iter().filter(|x| x.is_finite()).count() as f64 / n_uni.max(1) as f64);
        dates.push(p.dates[t1]);
    }
    let n_m = uni.len();
    let ls: Vec<f64> = (0..n_m).map(|i| q_ret[4][i] - q_ret[0][i]).collect();
    let tmu: Vec<f64> = (0..n_m).map(|i| q_ret[4][i] - uni[i]).collect();
    let zeros = vec![0.0; n_m];
    let (ls_m, _, ls_t, _) = metrics::newey_west_ols(&ls, &zeros, Some(3));
    let (tmu_m, _, tmu_t, _) = metrics::newey_west_ols(&tmu, &zeros, Some(3));
    // risk-adjusted: the top quintile's alpha over the equal-weight universe (CAPM-style, NW t)
    let top_ex: Vec<f64> = (0..n_m).map(|i| q_ret[4][i] - rf_m[i]).collect();
    let uni_ex: Vec<f64> = (0..n_m).map(|i| uni[i] - rf_m[i]).collect();
    let (alpha_m, beta_top, alpha_t, _) = metrics::newey_west_ols(&top_ex, &uni_ex, Some(3));
    let ic_f: Vec<f64> = ic.iter().cloned().filter(|x| x.is_finite()).collect();
    let (ic_mean, ic_sd) = (mean(&ic_f), qbot_stats::util::std_dev(&ic_f));
    let ic_t = ic_mean / ic_sd * (ic_f.len() as f64).sqrt();
    let ic_hit = ic_f.iter().filter(|x| **x > 0.0).count() as f64 / ic_f.len().max(1) as f64;
    Study { q_ret, uni, ic_h, rf_m, turnover, cover, dates, ls, tmu, ls_m, ls_t, tmu_m, tmu_t, alpha_m, beta_top, alpha_t, ic_mean, ic_sd, ic_t, ic_hit }
}

pub fn run(ctx: &Context, spec: &str, o: &Options, cache: &mut SleeveCache, progress: &dyn Fn(f64, &str)) -> Result<Value> {
    let parts = signals::parse(spec)?;
    let p = &ctx.panel;
    if signals::needs_fundamentals(spec) && p.fund.is_empty() {
        return Err(anyhow!("'{spec}' needs company fundamentals: run `qbot download --fundamentals` first"));
    }
    progress(0.02, "Scoring stocks each month");
    let sctx = SignalCtx::new(p);
    let first = p.first_on_or_after(o.start).max(260);
    let months: Vec<usize> = period_ends(p, Freq::Month).into_iter().filter(|&t| t >= first).collect();
    if months.len() < 24 { return Err(anyhow!("fewer than 24 months of data after {}", o.start)); }

    // per month: scores and the universe
    let scored = score_months(&months, |k, t| {
        if k % 12 == 0 { progress(0.02 + 0.38 * k as f64 / months.len() as f64, "Scoring stocks each month"); }
        signals::scores(&sctx, spec, t)
    })?;
    let n_scored = scored.iter().filter(|s| s.is_some()).count();
    if n_scored < 24 { return Err(anyhow!("the signal scored at least 50 stocks in only {n_scored} months; not enough to test")); }

    // quintiles, IC, turnover
    progress(0.40, "Quintile portfolios and information coefficient");
    let st = study(p, &|c, t| sctx.in_universe(c, t), &months, &scored);
    if st.dates.is_empty() { return Err(anyhow!("no month with a following month to measure")); }
    let Study { q_ret, uni, ic_h, rf_m, turnover, cover, dates, ls, tmu, ls_m, ls_t, tmu_m, tmu_t, alpha_m, beta_top, alpha_t,
                ic_mean, ic_sd, ic_t, ic_hit, .. } = st;
    let horizons = HORIZONS;
    let n_m = uni.len();

    let mut tables = Vec::new();
    let qnames = ["Bottom 20%", "2nd", "3rd", "4th", "Top 20%"];
    let mut rows: Vec<Vec<Value>> = (0..5).map(|q| {
        let (m, s, sh, cg) = monthly_stats(&q_ret[q], &rf_m);
        vec![json!(qnames[q]), pct(cg), pct(m), pct(s), n2(sh)]
    }).collect();
    let (m, s, sh, cg) = monthly_stats(&uni, &rf_m);
    rows.push(vec![json!("Whole universe, equal weight"), pct(cg), pct(m), pct(s), n2(sh)]);
    tables.push(table(&format!("Quintile portfolios, {} to {}, equal weight, before costs", dates[0].format("%b %Y"), dates[n_m - 1].format("%b %Y")),
                      &["Quintile", "CAGR", "Mean / yr", "Volatility", "Sharpe"], rows));
    tables.push(table("Is the spread real?", &["Measure", "Value", "Reading"], vec![
        vec![json!("Top minus bottom, a year"), pct(ls_m * 12.0), json!(format!("Newey-West t = {:.2}", ls_t))],
        vec![json!("Top minus universe, a year"), pct(tmu_m * 12.0), json!(format!("Newey-West t = {:.2}", tmu_t))],
        vec![json!("Top 20% alpha over the universe, a year"), pct(alpha_m * 12.0), json!(format!("beta {:.2}, Newey-West t = {:.2}", beta_top, alpha_t))],
        vec![json!("Information coefficient (mean)"), n2(ic_mean), json!(format!("t = {:.2}; positive in {:.0}% of months", ic_t, ic_hit * 100.0))],
        vec![json!("IC information ratio"), n2(ic_mean / ic_sd * 12f64.sqrt()), json!("annualized mean / volatility of the monthly IC")],
        vec![json!("Top-quintile turnover a month"), pct(mean(&turnover)), json!("share of the top 20% replaced each month")],
        vec![json!("Coverage"), pct(mean(&cover)), json!("share of the liquid S&P 500 the signal can score")],
    ]));
    tables.push(table("How fast the signal fades (mean IC of the return h months after ranking)",
        &["Months ahead", "Mean IC", "t"],
        horizons.iter().zip(&ic_h).map(|(h, x)| {
            let f: Vec<f64> = x.iter().cloned().filter(|a| a.is_finite()).collect();
            let t = mean(&f) / qbot_stats::util::std_dev(&f) * (f.len() as f64).sqrt();
            vec![json!(h), n2(mean(&f)), n2(t)]
        }).collect()));
    let mut by_year: BTreeMap<i32, (f64, f64)> = BTreeMap::new();
    for i in 0..n_m {
        let e = by_year.entry(dates[i].year()).or_insert((1.0, 1.0));
        e.0 *= 1.0 + ls[i];
        e.1 *= 1.0 + tmu[i];
    }
    tables.push(table("Spread by year", &["Year", "Top minus bottom", "Top minus universe"],
        by_year.iter().map(|(y, (a, b))| vec![json!(y), pct(a - 1.0), pct(b - 1.0)]).collect()));

    // today's top names
    let (t_last, s_last) = months.iter().zip(&scored).rev().find_map(|(t, s)| s.as_ref().map(|s| (t, s))).unwrap();
    let mut best: Vec<(usize, f64)> = s_last.iter().cloned().enumerate().filter(|(_, x)| x.is_finite()).collect();
    best.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap());
    tables.push(table(&format!("Highest-scoring stocks after the {} close", p.dates[*t_last]), &["Ticker", "Score"],
        best.iter().take(15).map(|(c, x)| vec![json!(p.tickers[*c]), n2(*x)]).collect()));

    // costed backtests through the engine
    progress(0.45, "Backtesting the signal as a sleeve, with costs");
    let only = |r: &mut BacktestRequest| {
        for s in SLEEVES { r.sleeves.insert(s.id.into(), false); }
        r.sleeves.insert(spec.into(), true);
        for ov in OVERLAYS { r.overlays.insert(ov.id.into(), false); }
    };
    let mut alone_req = BacktestRequest { capital: o.capital, start: o.start, ..Default::default() };
    only(&mut alone_req);
    let alone = report::simulate(ctx, &alone_req, cache)?;
    let common = p.dates[alone.start];
    progress(0.70, "Backtesting the default portfolio");
    let base = BacktestRequest { capital: o.capital, start: common, ..Default::default() };
    let default = report::simulate(ctx, &base, cache)?;
    progress(0.85, "Backtesting the default portfolio plus this sleeve");
    let mut plus_req = base.clone();
    plus_req.sleeves.insert(spec.into(), true);
    let plus = report::simulate(ctx, &plus_req, cache)?;
    // the default portfolio's sleeves can need more history than the signal's (an early start
    // date): rerun any backtest that started before the latest start, so all three share it
    let s0 = alone.start.max(default.start).max(plus.start);
    let align = |raw: report::Raw, req: &BacktestRequest, cache: &mut SleeveCache| -> Result<report::Raw> {
        if raw.start == s0 { return Ok(raw); }
        report::simulate(ctx, &BacktestRequest { start: p.dates[s0], ..req.clone() }, cache)
    };
    let alone = align(alone, &alone_req, cache)?;
    let default = align(default, &base, cache)?;
    let plus = align(plus, &plus_req, cache)?;
    let e0 = alone.end;
    let clip = |raw: &report::Raw| -> Result<qbot_stats::metrics::PerfMetrics> {
        if raw.start != s0 || raw.end != e0 { return Err(anyhow!("backtests don't share a date range ({} vs {})", p.dates[raw.start], p.dates[s0])); }
        Ok(perf(&raw.result, &p.rf[s0..=e0], Some(&raw.bench)))
    };
    let (m_alone, m_def, m_plus) = (clip(&alone)?, clip(&default)?, clip(&plus)?);
    let m_spy = perf(&alone.bench, &p.rf[s0..=e0], None);
    tables.push(table(&format!("Through the engine with Alpaca costs, ${:.0}, {} to {}", o.capital, p.dates[s0], p.dates[e0]), PERF_COLS, vec![
        perf_row("This signal alone (top 20%, monthly, no overlays)", &m_alone),
        perf_row("Default portfolio", &m_def),
        perf_row("Default portfolio plus this sleeve", &m_plus),
        perf_row("SPY buy and hold", &m_spy),
    ]));

    // multiple testing across every lab run
    progress(0.95, "Deflated information ratio across every signal tried");
    // active daily return over SPY, through the same engine and costs
    let active = excess(&alone.result.returns(), &alone.bench.returns());
    let ir_daily = v::sharpe_daily(&active, None);
    let mut log = read_trials();
    log.insert(spec.to_string(), json!({"daily_ir_vs_spy": ir_daily, "tested": Utc::now().to_rfc3339(), "start": p.dates[s0].to_string()}));
    let irs: Vec<f64> = log.values().filter_map(|x| x["daily_ir_vs_spy"].as_f64()).collect();
    let dsr = v::dsr(&active, &irs);
    let psr = v::psr(&active, 0.0);

    // a verdict that follows the numbers
    let spread_ok = ls_t >= 2.0 && ic_t >= 2.0;
    let verdict = if !spread_ok && alpha_t >= 2.0 && dsr.dsr >= 0.95 { "The signal earns significant risk-adjusted alpha, and its sleeve beats SPY after costs even after counting every signal tried." }
        else if !spread_ok && alpha_t >= 2.0 { "The signal doesn't raise returns, but its top fifth earns significant risk-adjusted alpha: similar return for less market risk." }
        else if spread_ok && dsr.dsr >= 0.95 { "The signal separates winners from losers, and its sleeve beats SPY after costs even after counting every signal tried." }
        else if spread_ok { "The signal separates winners from losers, but its sleeve does not clearly beat SPY once costs and every signal tried are counted." }
        else if ls_t >= 2.0 || ic_t >= 2.0 { "The evidence is mixed: one test is significant, the other is not." }
        else { "No reliable edge: the spread, the information coefficient and the risk-adjusted alpha are all statistically insignificant." };
    let helps = if m_plus.sharpe > m_def.sharpe + 0.02 { "Adding it to the default portfolio raised the Sharpe ratio" }
        else if m_plus.sharpe < m_def.sharpe - 0.02 { "Adding it to the default portfolio lowered the Sharpe ratio" }
        else { "Adding it to the default portfolio left the Sharpe ratio about the same" };
    let info = parts.iter().map(|s| format!("{} ({})", s.name, s.evidence)).collect::<Vec<_>>().join("; ");
    let summary = format!(
        "{verdict} Over {} months the top fifth {} the bottom fifth by {:.1}% a year (t = {:.2}) and {} the universe by {:.1}% a year (t = {:.2}), before costs. Adjusted for risk, the top fifth's alpha was {:.1}% a year (beta {:.2}, t = {:.2}), and the mean information coefficient was {:.3} (t = {:.2}). \
As a top-20% sleeve with Alpaca costs it returned {:.1}% a year with a Sharpe ratio of {:.2} (worst loss {:.1}%), against {:.2} for SPY. {helps} ({:.2} to {:.2}). \
The probability that it truly beats SPY after costs is {:.2} ({:.2} after deflating for the {} tested in the lab so far).",
        n_m, beat(ls_m), ls_m.abs() * 1200.0, ls_t, beat(tmu_m), tmu_m.abs() * 1200.0, tmu_t, alpha_m * 1200.0, beta_top, alpha_t, ic_mean, ic_t,
        m_alone.cagr * 100.0, m_alone.sharpe, m_alone.max_drawdown * 100.0, m_spy.sharpe, m_def.sharpe, m_plus.sharpe, psr, dsr.dsr,
        if dsr.n_trials == 1 { "one signal".to_string() } else { format!("{} signals", dsr.n_trials) });

    let cum = |x: &[f64]| { let mut e = 1.0; x.iter().map(|r| { e *= 1.0 + r; (e * 1e4).round() / 1e4 }).collect::<Vec<f64>>() };
    let out = json!({
        "spec": spec, "name": parts.iter().map(|s| s.name).collect::<Vec<_>>().join(" + "), "evidence": info,
        "description": parts.iter().map(|s| s.description).collect::<Vec<_>>().join(" "),
        "generated_at": Utc::now().format("%Y-%m-%d %H:%M UTC").to_string(),
        "summary": summary, "tables": tables,
        "key_numbers": {
            "months": n_m, "spread_annual": ls_m * 12.0, "spread_t": ls_t, "top_vs_universe_annual": tmu_m * 12.0, "top_vs_universe_t": tmu_t,
            "ic_mean": ic_mean, "ic_t": ic_t, "alpha_annual": alpha_m * 12.0, "alpha_t": alpha_t, "beta": beta_top, "turnover_monthly": mean(&turnover), "coverage": mean(&cover),
            "alone": report::metrics_json(&m_alone), "default": report::metrics_json(&m_def), "default_plus": report::metrics_json(&m_plus),
            "ir_vs_spy_annual": ir_daily * p.periods_per_year.sqrt(), "dsr_vs_spy": dsr.dsr, "psr_vs_spy": psr, "n_trials": dsr.n_trials,
        },
        "chart": {
            "dates": dates.iter().map(|d| d.to_string()).collect::<Vec<_>>(),
            "quintiles": (0..5).map(|q| cum(&q_ret[q])).collect::<Vec<_>>(),
            "universe": cum(&uni),
            "spread": cum(&ls),
        },
    });
    std::fs::create_dir_all(lab_dir())?;
    std::fs::write(file_for(spec), serde_json::to_string_pretty(&out)?)?;
    std::fs::write(lab_dir().join("trials.json"), serde_json::to_string_pretty(&Value::Object(log))?)?;
    progress(1.0, "Done");
    Ok(out)
}

pub fn read_trials() -> serde_json::Map<String, Value> {
    std::fs::read(lab_dir().join("trials.json")).ok()
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .and_then(|v| v.as_object().cloned()).unwrap_or_default()
}

/// Every signal in the registry, for the dashboard.
pub fn list() -> Value {
    json!(signals::SIGNALS.iter().map(|s| json!({
        "id": s.id, "name": s.name, "kind": s.kind, "description": s.description, "evidence": s.evidence,
    })).collect::<Vec<_>>())
}

/// Every spec tested so far (singles and combinations), newest first, with headline numbers.
pub fn tested() -> Value {
    let trials = read_trials();
    let mut rows: Vec<(String, Value)> = trials.iter().filter_map(|(spec, t)| {
        let r: Value = serde_json::from_slice(&std::fs::read(file_for(spec)).ok()?).ok()?;
        let k = &r["key_numbers"];
        Some((t["tested"].as_str().unwrap_or("").to_string(), json!({
            "spec": spec, "name": r["name"], "tested": t["tested"], "start": t["start"],
            "spread_annual": k["spread_annual"], "spread_t": k["spread_t"], "alpha_annual": k["alpha_annual"], "alpha_t": k["alpha_t"],
            "ic_t": k["ic_t"], "sharpe_alone": k["alone"]["sharpe"], "ir_vs_spy": k["ir_vs_spy_annual"], "dsr_vs_spy": k["dsr_vs_spy"],
            "default_sharpe": k["default"]["sharpe"], "default_plus_sharpe": k["default_plus"]["sharpe"],
        })))
    }).collect();
    rows.sort_by(|a, b| b.0.cmp(&a.0));
    json!(rows.into_iter().map(|(_, v)| v).collect::<Vec<_>>())
}

pub fn cli(spec: &str, start: NaiveDate) -> Result<()> {
    println!("Loading data...");
    let ctx = Context::load()?;
    if ctx.panel.fund.is_empty() { println!("(no fundamentals loaded; price signals only. `qbot download --fundamentals` adds them)"); }
    let o = Options { start, ..Default::default() };
    let last = std::sync::Mutex::new(String::new());
    let out = run(&ctx, spec, &o, &mut SleeveCache::default(), &|_, stage| {
        let mut l = last.lock().unwrap();
        if *l != stage { println!("  {stage}..."); *l = stage.to_string(); }
    })?;
    for t in out["tables"].as_array().unwrap() {
        println!("\n{}", t["title"].as_str().unwrap_or(""));
        let cols: Vec<String> = t["columns"].as_array().unwrap().iter().map(|c| c.as_str().unwrap_or("").to_string()).collect();
        println!("  {}", cols.join(" | "));
        for r in t["rows"].as_array().unwrap().iter().take(20) {
            let cells: Vec<String> = r.as_array().unwrap().iter().map(|c| match c { Value::String(s) => s.clone(), Value::Null => "-".into(), x => x.to_string() }).collect();
            println!("  {}", cells.join(" | "));
        }
    }
    println!("\n{}\n\nSaved {}", out["summary"].as_str().unwrap_or(""), file_for(spec).display());
    Ok(())
}

/// `qbot inspect TICKER [--date D]`: the point-in-time view of one stock.
pub fn inspect(ticker: &str, date: Option<&str>) -> Result<()> {
    let ctx = Context::load()?;
    let p = &ctx.panel;
    let c = p.col(&ticker.to_uppercase()).ok_or_else(|| anyhow!("{ticker} isn't in the price data"))?;
    let t = match date { Some(d) => p.dates.partition_point(|x| *x <= d.parse::<NaiveDate>().unwrap_or(NaiveDate::MAX)).saturating_sub(1), None => p.t() - 1 };
    let sctx = SignalCtx::new(p);
    println!("{} on {} (close {:.2}, in the investable universe: {})", p.tickers[c], p.dates[t], p.raw_close.get(t, c), sctx.in_universe(c, t));
    match sctx.fund(c, t) {
        None => println!("  no fundamentals filed by then"),
        Some(s) => {
            let b = |x: f64| if x.is_finite() { format!("{:.2}B", x / 1e9) } else { "-".into() };
            println!("  SIC {} | latest filing usable from {} | balance sheet {:?} | TTM through {:?}", sctx.sic(c), s.avail, s.bs_end, s.ttm_end);
            println!("  assets {} (a year earlier {}), liabilities {}, equity {}", b(s.assets), b(s.assets_1y), b(s.liabilities), b(s.equity));
            println!("  TTM revenue {}, gross profit {}, net income {}, operating cash flow {}", b(s.revenue_ttm), b(s.gross_profit_ttm), b(s.net_income_ttm), b(s.cfo_ttm));
            println!("  shares {:.0}M on {:?}; market value {}", s.shares / 1e6, s.shares_date, b(sctx.market_cap(c, t, &s)));
        }
    }
    println!("  signal scores (rank among scored stocks):");
    for s in signals::SIGNALS {
        let x = (s.f)(&sctx, t);
        let pr = rank_pct(&x);
        let n = x.iter().filter(|v| v.is_finite()).count();
        if x[c].is_finite() { println!("    {:<20} {:>9.4}  top {:.0}% of {n}", s.id, x[c], (1.0 - pr[c]) * 100.0 + 0.5); }
        else { println!("    {:<20} {:>9}", s.id, "-"); }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    //! The lab's measurement core on synthetic panels with known answers: a planted edge must
    //! show up, no edge must not, and nothing known only after the ranking close may count.
    use super::*;
    use qbot_core::mat::Mat;

    /// splitmix64: a fixed-seed generator, so every test is deterministic.
    struct Rng(u64);
    impl Rng {
        fn next(&mut self) -> u64 {
            self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
            let mut z = self.0;
            z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
            z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
            z ^ (z >> 31)
        }
        /// Uniform on (0, 1).
        fn unif(&mut self) -> f64 { ((self.next() >> 11) as f64 + 0.5) / (1u64 << 53) as f64 }
        fn normal(&mut self) -> f64 { (-2.0 * self.unif().ln()).sqrt() * (std::f64::consts::TAU * self.unif()).cos() }
    }

    /// Weekday calendar from 2010-01-04.
    fn weekdays(t: usize) -> Vec<NaiveDate> {
        let mut d = NaiveDate::from_ymd_opt(2010, 1, 4).unwrap();
        let mut out = Vec::with_capacity(t);
        while out.len() < t {
            if d.weekday().number_from_monday() <= 5 { out.push(d); }
            d = d.succ_opt().unwrap();
        }
        out
    }

    /// Synthetic panel: `px[c][row]` is every price field (NaN = no data); liquid, rf = 0,
    /// no splits or dividends, every stock an index member.
    fn panel(px: &[Vec<f64>]) -> Panel {
        let (n, t) = (px.len(), px[0].len());
        let mut m = Mat::nan(t, n);
        for (c, col) in px.iter().enumerate() { m.col_mut(c).copy_from_slice(col); }
        let volume = m.map(|p| if p.is_finite() { 1e7 } else { f64::NAN });
        let tickers: Vec<String> = (0..n).map(|c| format!("T{c}")).collect();
        Panel {
            dates: weekdays(t), index: tickers.iter().enumerate().map(|(i, s)| (s.clone(), i)).collect(), tickers,
            open: m.clone(), close: m.clone(), tr: m.clone(), raw_open: m.clone(), raw_close: m,
            raw_div: Mat::new(t, n, 0.0), split: Mat::new(t, n, 1.0), volume, rf: vec![0.0; t], next_session: None, fund: Default::default(),
            market: Default::default(), periods_per_year: 252.0, foreign_ccy: vec![false; n], final_bars: Vec::new(), linked: None, signals: Default::default(),
            eligible: vec![vec![true; t]; n], is_etf: vec![false; n], coverage: vec![1.0; t],
        }
    }

    /// Month ends from row 260 on, as `run` picks them.
    fn months_of(p: &Panel) -> Vec<usize> { period_ends(p, Freq::Month).into_iter().filter(|&t| t >= 260).collect() }

    /// Price paths (start 100) whose return from `months[m]` to `months[m + 1]` is exactly
    /// `r[m][c]`, compounded evenly over the days in between; flat before and after.
    fn paths(t: usize, months: &[usize], r: &[Vec<f64>], n: usize) -> Vec<Vec<f64>> {
        (0..n).map(|c| {
            let mut px = vec![100.0; t];
            let mut level = 100.0;
            for (m, w) in months.windows(2).enumerate() {
                let g = (1.0 + r[m][c]).powf(1.0 / (w[1] - w[0]) as f64);
                for row in w[0] + 1..=w[1] { level *= g; px[row] = level; }
            }
            for x in px.iter_mut().skip(*months.last().unwrap() + 1) { *x = level; }
            px
        }).collect()
    }

    /// A panel of `n` stocks over about `n_months` ranking months, with monthly returns from `ret`.
    fn monthly_panel(n: usize, n_months: usize, mut ret: impl FnMut(usize, usize) -> f64) -> (Panel, Vec<usize>, Vec<Vec<f64>>) {
        let t = 262 + n_months * 23;
        let months = months_of(&panel(&[vec![100.0; t]]));
        let r: Vec<Vec<f64>> = (0..months.len()).map(|m| (0..n).map(|c| ret(m, c)).collect()).collect();
        (panel(&paths(t, &months, &r, n)), months, r)
    }

    fn run_study(p: &Panel, months: &[usize], score: impl Fn(usize) -> Vec<f64>) -> Study {
        let sctx = SignalCtx::new(p);
        let scored = score_months(months, |k, _| Ok(score(k))).unwrap();
        study(p, &|c, t| sctx.in_universe(c, t), months, &scored)
    }

    #[test]
    fn synthetic_panel_is_what_it_claims() {
        let (p, months, r) = monthly_panel(60, 30, |m, c| 0.01 * ((m * 7 + c) % 11) as f64 - 0.05);
        let sctx = SignalCtx::new(&p);
        for &t in &months { assert!((0..p.n()).all(|c| sctx.in_universe(c, t)), "everyone liquid and listed at {t}"); }
        for m in 0..months.len() - 1 {
            for c in 0..p.n() { assert!((fwd(&p, c, months[m], months[m + 1]) - r[m][c]).abs() < 1e-12); }
        }
    }

    /// Next month's return is an increasing function of a score known at the ranking date:
    /// the quintiles must line up, with a large spread t-statistic and an IC near 1, and the
    /// IC must vanish at longer horizons, where the scores carry no information by design.
    #[test]
    fn planted_edge_is_found() {
        let mut rng = Rng(7);
        let (n, n_months) = (100, 48);
        let n_m = months_of(&panel(&[vec![100.0; 262 + n_months * 23]])).len();
        let s: Vec<Vec<f64>> = (0..n_m).map(|_| (0..n).map(|_| rng.unif()).collect()).collect();
        let noise: Vec<Vec<f64>> = (0..n_m).map(|_| (0..n).map(|_| 0.005 * rng.normal()).collect()).collect();
        let (p, months, _) = monthly_panel(n, n_months, |m, c| 0.10 * (s[m][c] - 0.5) + noise[m][c]);
        let st = run_study(&p, &months, |k| s[k].clone());

        assert_eq!(st.dates.len(), months.len() - 1);
        let qm: Vec<f64> = st.q_ret.iter().map(|q| mean(q)).collect();
        assert!(qm.windows(2).all(|w| w[0] < w[1]), "quintile means rise bottom to top: {qm:?}");
        // top fifth has scores near 0.9 and the bottom near 0.1: 0.10 * 0.8 = 8% a month apart
        assert!((st.ls_m - 0.08).abs() < 0.005, "spread {}", st.ls_m);
        assert!(st.ls_t > 20.0, "spread t {}", st.ls_t);
        assert!(st.tmu_m > 0.03 && st.tmu_t > 10.0, "top minus universe {} (t {})", st.tmu_m, st.tmu_t);
        assert!(st.alpha_m > 0.03 && st.alpha_t > 10.0, "alpha {} (t {})", st.alpha_m, st.alpha_t);
        assert!(st.ic_mean > 0.95 && st.ic_hit == 1.0, "IC {} hit {}", st.ic_mean, st.ic_hit);
        assert!(st.ic_t > 20.0);
        assert!(st.turnover.iter().all(|x| (0.0..=1.0).contains(x)));
        assert!(st.cover.iter().all(|x| *x == 1.0));
        // the score at t says nothing about months 2+ after it
        for (h_i, h) in HORIZONS.iter().enumerate().skip(1) {
            let m = mean(&st.ic_h[h_i]);
            assert!(m.abs() < 0.05, "IC {h} months ahead should be ~0, got {m}");
            assert_eq!(st.ic_h[h_i].len(), months.len() - h);
        }
    }

    /// The forward window is (ranking close, next month-end close]: a jump at the ranking
    /// day's close is already in the price the portfolio is formed at, a jump the next day is not.
    #[test]
    fn forward_return_starts_after_the_ranking_close() {
        let t = 262 + 5 * 23;
        let months = months_of(&panel(&[vec![100.0; t]]));
        let (t0, t1) = (months[0], months[1]);
        let n = 100;
        let px: Vec<Vec<f64>> = (0..n).map(|c| (0..t).map(|row| {
            let jump = match c {
                0..=19 => row >= t0,       // top quintile: doubles at the ranking close
                80..=99 => row > t0,       // bottom quintile: doubles the next day
                40 => row >= t1,           // doubles at the next month-end close: in month 0
                41 => row > t1,            // doubles the day after it: in month 1, not month 0
                _ => false,
            };
            if jump { 200.0 } else { 100.0 }
        }).collect()).collect();
        let mut p = panel(&px);
        p.rf[t0] = 0.01;      // the ranking day's interest is not earned over the month
        p.rf[t0 + 1] = 0.002;
        p.rf[t1] = 0.003;     // the month end's is
        p.rf[t1 + 1] = 0.05;  // and the next day's is not

        assert_eq!(fwd(&p, 0, t0, t1), 0.0);
        assert_eq!(fwd(&p, 99, t0, t1), 1.0);
        assert_eq!(fwd(&p, 40, t0, t1), 1.0);
        assert_eq!(fwd(&p, 41, t0, t1), 0.0);
        assert_eq!(fwd(&p, 41, t1, months[2]), 1.0);

        let st = run_study(&p, &months, |_| (0..n).map(|c| (n - c) as f64).collect());
        assert_eq!(st.dates[0], p.dates[t1]);
        assert_eq!(st.q_ret[4][0], 0.0, "the ranking-close jump must not be credited");
        assert_eq!(st.q_ret[0][0], 1.0, "the next-day jump must be");
        assert_eq!(st.q_ret[2][0], 1.0 / 20.0, "stock 40 doubled at the month-end close");
        assert!((st.rf_m[0] - (1.002 * 1.003 - 1.0)).abs() < 1e-15, "rf over (t0, t1]: {}", st.rf_m[0]);
        assert_eq!(st.q_ret[2][1], 1.0 / 20.0, "stock 41's jump lands in the second month");
    }

    /// A score equal to next month's return is look-ahead by construction, and the lab gives
    /// it an IC of 1; the same numbers one month earlier (last month's return, which is known
    /// at the ranking date) get nothing on i.i.d. returns. If the forward window were shifted
    /// by a month, these two would trade places.
    #[test]
    fn cheating_score_is_credited_to_its_own_month_only() {
        let mut rng = Rng(11);
        let (p, months, r) = monthly_panel(100, 36, |_, _| 0.06 * rng.normal());
        let nan = vec![f64::NAN; 100];
        let peek = run_study(&p, &months, |k| r[k].clone());
        let past = run_study(&p, &months, |k| if k == 0 { nan.clone() } else { r[k - 1].clone() });
        assert!(peek.ic_mean > 0.999 && peek.ic_hit == 1.0, "peeking IC {}", peek.ic_mean);
        assert!(past.ic_mean.abs() < 0.05, "last month's return on i.i.d. returns: IC {}", past.ic_mean);
        assert!(past.ls_t.abs() < 2.0, "t {}", past.ls_t);
        // and the peeking score's edge is gone a month later
        assert!(mean(&peek.ic_h[1]).abs() < 0.05);
    }

    /// Random scores, independent of i.i.d. returns: no edge to find.
    #[test]
    fn random_scores_show_no_edge() {
        let mut rng = Rng(2024);
        let (n, n_months) = (200, 120);
        let (p, months, _) = monthly_panel(n, n_months, |_, _| 0.01 + 0.07 * rng.normal());
        let s: Vec<Vec<f64>> = (0..months.len()).map(|_| (0..n).map(|_| rng.unif()).collect()).collect();
        let st = run_study(&p, &months, |k| s[k].clone());
        eprintln!("seed 2024: spread t {:.3}, IC mean {:.4} (t {:.3}), alpha t {:.3}", st.ls_t, st.ic_mean, st.ic_t, st.alpha_t);
        assert!(st.dates.len() >= 115);
        // Under no edge each t is roughly standard normal, so any one seed crosses 2 about 5% of
        // the time. This seed gives spread t -0.96, IC t -1.66 and alpha t -0.03: all below the
        // lab's own significance bar of 2, which is what "no edge" has to mean here.
        assert!(st.ls_t.abs() < 2.0 && st.ic_t.abs() < 2.0 && st.alpha_t.abs() < 2.0, "{} {} {}", st.ls_t, st.ic_t, st.alpha_t);
        // monthly IC has sd ~1/sqrt(199) = 0.07, so its 119-month mean has sd ~0.0065: 3 sd
        assert!(st.ic_mean.abs() < 0.02, "IC {}", st.ic_mean);
        // random top quintiles are replaced at the random rate (80% of names a month)
        assert!((mean(&st.turnover) - 0.8).abs() < 0.03, "turnover {}", mean(&st.turnover));
    }

    /// Across many seeds, the share of no-edge signals that clear the lab's |t| >= 2 bar
    /// should be near the 5% a t-test promises; Newey-West on 5 years of months runs a little hot.
    #[test]
    fn spread_t_is_calibrated_under_no_edge() {
        let (mut hits, runs) = (0, 40);
        for seed in 0..runs {
            let mut rng = Rng(1000 + seed);
            let (n, n_months) = (60, 60);
            let (p, months, _) = monthly_panel(n, n_months, |_, _| 0.07 * rng.normal());
            let s: Vec<Vec<f64>> = (0..months.len()).map(|_| (0..n).map(|_| rng.unif()).collect()).collect();
            let st = run_study(&p, &months, |k| s[k].clone());
            if st.ls_t.abs() >= 2.0 { hits += 1; }
        }
        eprintln!("{hits} of {runs} no-edge runs had |spread t| >= 2");
        assert!(hits <= 6, "{hits} of {runs} false positives");
    }

    /// A month the signal can't score (fewer than 50 names) is skipped as a ranking date, but
    /// the months around it are still measured over exactly one month each.
    #[test]
    fn unscored_month_does_not_stretch_the_previous_window() {
        let mut rng = Rng(5);
        let (p, months, r) = monthly_panel(100, 24, |_, _| 0.06 * rng.normal());
        let gap = 5;
        let st = run_study(&p, &months, |k| if k == gap { let mut v = vec![f64::NAN; 100]; v[..10].copy_from_slice(&r[k][..10]); v } else { r[k].clone() });
        let want: Vec<NaiveDate> = (0..months.len() - 1).filter(|&k| k != gap).map(|k| p.dates[months[k + 1]]).collect();
        assert_eq!(st.dates, want, "each ranking month is measured to the next month end");
        assert!(st.ic_h[0].iter().all(|x| *x > 0.999), "a one-month cheat is credited in full every month: {:?}", st.ic_h[0]);
        assert_eq!(st.turnover.len(), months.len() - 1 - 1 - 2, "turnover only between consecutive months");
    }

    /// A delisted name keeps its last price: its return runs to the last close it had.
    #[test]
    fn delisted_name_keeps_its_last_price() {
        let t = 262 + 4 * 23;
        let months = months_of(&panel(&[vec![100.0; t]]));
        let (t0, t1) = (months[0], months[1]);
        let mut px = vec![vec![100.0; t]; 2];
        for row in t0 + 1..t { px[0][row] = if row <= t0 + 5 { 90.0 } else { f64::NAN }; }
        for x in px[1].iter_mut().skip(t0 + 1) { *x = f64::NAN; }
        let p = panel(&px);
        assert!((fwd(&p, 0, t0, t1) + 0.10).abs() < 1e-12, "falls 10% then delists: {}", fwd(&p, 0, t0, t1));
        assert_eq!(fwd(&p, 1, t0, t1), 0.0, "last price is the ranking close: 0%, not dropped");
        assert!(fwd(&p, 1, t1, months[2]).is_nan(), "no price at the start: not measurable");
    }
}
