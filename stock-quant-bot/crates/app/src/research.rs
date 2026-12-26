//! `qbot research`: the validation study behind REPORT.md.
//!
//! Writes reports/research_results.json (shown on the dashboard's Research tab) and
//! reports/trials.json (every configuration evaluated, so the deflated Sharpe ratio of any
//! later backtest accounts for all of them). The default configuration was fixed from the
//! literature before any of these runs; nothing here feeds back into it.
use anyhow::{anyhow, Result};
use chrono::{Datelike, NaiveDate, Utc};
use qbot_core::data::universe;
use qbot_core::engine::{run_backtest, BacktestConfig, BacktestResult, Execution, Targets};
use qbot_core::strategies::common::{paper_returns, period_ends, Freq};
use qbot_core::strategies::portfolio::{build_targets, SleeveCache, SLEEVES};
use qbot_core::strategies::benchmarks;
use qbot_stats::metrics::{self, PerfMetrics};
use qbot_stats::validation::{self as v, HaircutMethod};
use serde_json::{json, Value};
use std::time::Instant;

use crate::report::{self, perf, BacktestRequest, Context};

/// A named change to the cost model for the stress table.
type Stress = Box<dyn Fn(&mut BacktestConfig)>;

pub(crate) fn pct(x: f64) -> Value { if x.is_finite() { json!(format!("{:.1}%", x * 100.0)) } else { Value::Null } }
fn pct2(x: f64) -> Value { if x.is_finite() { json!(format!("{:.2}%", x * 100.0)) } else { Value::Null } }
pub(crate) fn n2(x: f64) -> Value { if x.is_finite() { json!((x * 100.0).round() / 100.0) } else { Value::Null } }
fn money(x: f64) -> Value {
    if !x.is_finite() { return Value::Null; }
    let s = format!("{:.0}", x.abs());
    let mut out = String::new();
    for (i, ch) in s.chars().enumerate() {
        if i > 0 && (s.len() - i) % 3 == 0 { out.push(','); }
        out.push(ch);
    }
    json!(if x < 0.0 { format!("-{out}") } else { out })
}
pub(crate) fn table(title: &str, columns: &[&str], rows: Vec<Vec<Value>>) -> Value { json!({"title": title, "columns": columns, "rows": rows}) }

fn with(base: &BacktestRequest, f: impl FnOnce(&mut BacktestRequest)) -> BacktestRequest { let mut r = base.clone(); f(&mut r); r }

/// Run fixed benchmark targets through the same engine and costs as the strategy.
fn run_targets(ctx: &Context, req: &BacktestRequest, t: &Targets, start: usize, end: usize) -> Result<BacktestResult> {
    let p = &ctx.panel;
    let mut cfg = req.engine_config()?;
    cfg.cash_like_col = p.col(universe::CASH_PROXY);
    let mut t = t.clone();
    if let Some(w) = t.ffill_at(start - 1).cloned() { t.set(start - 1, w); }
    Ok(run_backtest(p, &ctx.liq, &t, &cfg, start, end, false))
}

pub(crate) const PERF_COLS: &[&str] = &["", "CAGR", "Volatility", "Sharpe", "Max drawdown", "Calmar", "Worst year", "Turnover / yr", "Cost drag / yr"];
pub(crate) fn perf_row(name: &str, m: &PerfMetrics) -> Vec<Value> {
    vec![json!(name), pct(m.cagr), pct(m.vol), n2(m.sharpe), pct(m.max_drawdown), n2(m.calmar), pct(m.worst_year),
         n2(m.turnover_annual), pct2(m.cost_drag_annual)]
}

pub(crate) fn excess(r: &[f64], rf: &[f64]) -> Vec<f64> { r.iter().zip(rf).map(|(a, b)| a - b).collect() }

pub fn run() -> Result<()> {
    let t0 = Instant::now();
    println!("Loading data...");
    let ctx = Context::load()?;
    let p = &ctx.panel;
    let mut cache = SleeveCache::default();
    let base = BacktestRequest { capital: 100_000.0, ..Default::default() };
    let mut tables = Vec::new();
    let mut notes: Vec<String> = Vec::new();
    let mut key = serde_json::Map::new();

    // ---- 1. trials: the default plus every ablation we evaluated ----------------------
    println!("[1/9] Default configuration and ablations...");
    let sl = |r: &mut BacktestRequest, id: &str, on: bool| { r.sleeves.insert(id.into(), on); };
    let ov = |r: &mut BacktestRequest, id: &str, on: bool| { r.overlays.insert(id.into(), on); };
    let only = |id: &'static str| move |r: &mut BacktestRequest| { for s in SLEEVES { r.sleeves.insert(s.id.into(), s.id == id); } };
    let trial_defs: Vec<(&str, BacktestRequest)> = vec![
        ("Default (pre-registered)", base.clone()),
        ("Trend sleeve only", with(&base, only("trend_etf"))),
        ("Momentum sleeve only", with(&base, only("momentum"))),
        ("Low-vol sleeve only", with(&base, only("lowvol"))),
        ("Without trend", with(&base, |r| sl(r, "trend_etf", false))),
        ("Without momentum", with(&base, |r| sl(r, "momentum", false))),
        ("Without low-vol", with(&base, |r| sl(r, "lowvol", false))),
        ("Plus sector momentum", with(&base, |r| sl(r, "sector", true))),
        ("No overlays", with(&base, |r| { ov(r, "index_filter", false); ov(r, "vol_target", false); ov(r, "drawdown_control", false); })),
        ("No market trend filter", with(&base, |r| ov(r, "index_filter", false))),
        ("No volatility cap", with(&base, |r| ov(r, "vol_target", false))),
        ("Plus drawdown brake", with(&base, |r| ov(r, "drawdown_control", true))),
        ("Market-on-close fills", with(&base, |r| r.execution = Execution::Close)),
    ];
    let mut trials: Vec<(String, report::Raw)> = Vec::new();
    for (name, req) in &trial_defs {
        let raw = report::simulate(&ctx, req, &mut cache)?;
        println!("    {name}: {:.1}s", t0.elapsed().as_secs_f64());
        trials.push((name.to_string(), raw));
    }
    let main = &trials[0].1;
    let (start, end) = (main.start, main.end);
    if trials.iter().any(|(_, r)| r.start != start || r.end != end) { return Err(anyhow!("trials don't share a date range")); }
    let rf = &p.rf[start..=end];
    let years_span = format!("{}-{}", p.dates[start].year(), p.dates[end].year());
    let rets: Vec<Vec<f64>> = trials.iter().map(|(_, r)| r.result.returns()).collect();
    let spy_r = main.bench.returns();
    let daily_sharpes: Vec<f64> = rets.iter().map(|r| v::sharpe_daily(r, Some(rf))).collect();
    std::fs::create_dir_all("reports")?;
    std::fs::write("reports/trials.json", serde_json::to_string_pretty(&json!({
        "note": "Every configuration evaluated in `qbot research` (net of Alpaca costs, $100k, from 2010). Used for the deflated Sharpe ratio.",
        "names": trials.iter().map(|(n, _)| n.clone()).collect::<Vec<_>>(),
        "daily_sharpes": daily_sharpes, "n_trials": trials.len(),
    }))?)?;

    // ---- 2. headline vs benchmarks -------------------------------------------------------
    println!("[2/9] Benchmarks...");
    let m_main = perf(&main.result, rf, Some(&main.bench));
    let m_spy = perf(&main.bench, rf, None);
    let mut rows = vec![perf_row("This strategy", &m_main), perf_row("SPY buy and hold", &m_spy)];
    let mut bench_ms = vec![("spy".to_string(), m_spy)];
    for (id, name) in benchmarks::BENCHMARKS.iter().filter(|(id, _)| *id != "spy") {
        let res = run_targets(&ctx, &base, &benchmarks::benchmark(p, id), start, end)?;
        let m = perf(&res, rf, None);
        rows.push(perf_row(name, &m));
        bench_ms.push((id.to_string(), m));
    }
    let sect = run_targets(&ctx, &base, &benchmarks::sector_momentum(p), start, end)?;
    rows.push(perf_row("Sector momentum alone", &perf(&sect, rf, None)));
    tables.push(table(&format!("Headline: {} with $100,000 at Alpaca costs, every strategy through the same engine", years_span), PERF_COLS, rows));
    key.insert("main".into(), report::metrics_json(&m_main));
    key.insert("spy".into(), report::metrics_json(&m_spy));

    // ---- 3. statistical confidence -----------------------------------------------------
    println!("[3/9] Statistical confidence...");
    let r = &rets[0];
    let ppy = ctx.panel.periods_per_year;
    let ex = excess(r, rf);
    let psr = v::psr(&ex, 0.0);
    let dsr = v::dsr(&ex, &daily_sharpes);
    let spy_daily_sr = v::sharpe_daily(&spy_r, Some(rf));
    let psr_vs_spy = v::psr(&ex, spy_daily_sr);
    let mintrl = v::min_trl(&ex, 0.0, 0.05) / ppy;
    let block = v::optimal_block_length(r).max(5.0);
    let (s_lo, s_hi) = v::bootstrap_ci(r, &|x| v::stat_sharpe_annual_ppy(x, ppy), 2000, 0.05, Some(block), 7);
    let (c_lo, c_hi) = v::bootstrap_ci(r, &|x| v::stat_cagr_ppy(x, ppy), 2000, 0.05, Some(block), 7);
    let (d_lo, d_hi) = v::bootstrap_ci(r, &v::stat_max_drawdown, 2000, 0.05, Some(block.max(20.0)), 7);
    let mc1 = v::monte_carlo_drawdowns(r, 2000, Some(ppy as usize), None, 11);
    let others: Vec<f64> = daily_sharpes[1..].iter().map(|s| s * ppy.sqrt()).collect();
    let hl = v::harvey_liu_haircut_with_trials_ppy(m_main.sharpe, r.len(), &others, HaircutMethod::Bhy, ppy);
    let live = v::expected_live(m_main.sharpe);
    let ex_vs_spy: Vec<Vec<f64>> = rets.iter().map(|x| x.iter().zip(&spy_r).map(|(a, b)| a - b).collect()).collect();
    let (white_p, spa_p) = v::reality_check(&ex_vs_spy, 2000, None, 5);
    let ex_vs_cash: Vec<Vec<f64>> = rets.iter().map(|x| excess(x, rf)).collect();
    let (white_cash, spa_cash) = v::reality_check(&ex_vs_cash, 2000, None, 5);
    tables.push(table("How sure can we be? (default configuration)", &["Test", "Result", "What it means"], vec![
        vec![json!("Sharpe ratio (net of costs)"), n2(m_main.sharpe), json!(format!("95% bootstrap range {:.2} to {:.2} (stationary bootstrap, {:.0}-day blocks).", s_lo, s_hi, block))],
        vec![json!("CAGR"), pct(m_main.cagr), json!(format!("95% range {:.1}% to {:.1}% a year.", c_lo * 100.0, c_hi * 100.0))],
        vec![json!("Max drawdown"), pct(m_main.max_drawdown), json!(format!("95% range {:.1}% to {:.1}% for a path of the same length.", d_lo * 100.0, d_hi * 100.0))],
        vec![json!("Probabilistic Sharpe ratio vs 0"), n2(psr), json!("Probability the true Sharpe is above zero, allowing for fat tails and skew.")],
        vec![json!("Probabilistic Sharpe ratio vs SPY's"), n2(psr_vs_spy), json!(format!("Probability the true Sharpe beats SPY's {:.2}. Near 0.5 means no evidence either way.", m_spy.sharpe))],
        vec![json!("Deflated Sharpe ratio"), n2(dsr.dsr), json!(format!("PSR after allowing for the {} configurations tried here.", dsr.n_trials))],
        vec![json!("Minimum track record"), json!(format!("{:.1} years", mintrl)), json!("Years of data needed to be 95% sure the Sharpe is above zero. We have more than that if this is smaller than the window.")],
        vec![json!("Harvey-Liu haircut (BHY)"), n2(hl.haircut_sharpe), json!(format!("Sharpe after a multiple-testing adjustment ({:.0}% haircut).", hl.haircut_pct * 100.0))],
        vec![json!("Expected live Sharpe"), json!(format!("{:.2} / {:.2}", live.realistic, live.pessimistic)), json!("Realistic and pessimistic guesses for live trading, using published decay of backtested Sharpe ratios.")],
        vec![json!("Alpha vs SPY (Newey-West)"), pct(m_main.alpha_annual), json!(format!("t-stat {:.2}, beta {:.2}. A t-stat under 2 means the alpha could be luck.", m_main.alpha_t, m_main.beta))],
        vec![json!("White reality check / Hansen SPA vs SPY"), json!(format!("p = {:.2} / {:.2}", white_p, spa_p)), json!("Does the best of the configurations beat SPY's daily return after data snooping? Small p (< 0.05) would mean yes.")],
        vec![json!("Same, vs cash"), json!(format!("p = {:.2} / {:.2}", white_cash, spa_cash)), json!("Does the best configuration beat T-bills after data snooping?")],
        vec![json!("One-year drawdown, Monte Carlo"), json!(format!("{:.1}% / {:.1}% / {:.1}%", mc1.p50 * 100.0, mc1.p95 * 100.0, mc1.p99 * 100.0)), json!("Median, 1-in-20 and 1-in-100 worst peak-to-trough loss within a year.")],
    ]));
    key.insert("confidence".into(), json!({
        "psr": psr, "psr_vs_spy": psr_vs_spy, "dsr": dsr.dsr, "n_trials": dsr.n_trials, "min_trl_years": mintrl,
        "sharpe_ci": [s_lo, s_hi], "cagr_ci": [c_lo, c_hi], "maxdd_ci": [d_lo, d_hi], "block": block,
        "mc_1y_dd": [mc1.p50, mc1.p95, mc1.p99], "haircut_sharpe": hl.haircut_sharpe, "haircut_pct": hl.haircut_pct,
        "expected_live": [live.realistic, live.pessimistic], "white_p_vs_spy": white_p, "spa_p_vs_spy": spa_p,
        "white_p_vs_cash": white_cash, "spa_p_vs_cash": spa_cash,
    }));

    // ---- 4. ablations, PBO, walk-forward selection --------------------------------------
    println!("[4/9] Ablations, overfitting and walk-forward...");
    let mut rows = Vec::new();
    for (k, (name, raw)) in trials.iter().enumerate() {
        let m = if k == 0 { m_main } else { perf(&raw.result, rf, Some(&raw.bench)) };
        rows.push(perf_row(name, &m));
    }
    tables.push(table(&format!("Every configuration tried ({}, $100,000, Alpaca costs)", years_span), PERF_COLS, rows));
    let pbo = v::pbo_cscv(&rets, 16);
    // walk-forward: each January, switch to the configuration with the best Sharpe over the
    // previous three calendar years, and hold it for the year
    let dates = &p.dates[start..=end];
    let first_year = dates[0].year();
    let last_year = dates[dates.len() - 1].year();
    let mut chain = Vec::new();
    let mut def_chain = Vec::new();
    let mut wf_rows = Vec::new();
    for y in (first_year + 3)..=last_year {
        let train: Vec<usize> = (0..dates.len()).filter(|&i| dates[i].year() >= y - 3 && dates[i].year() < y).collect();
        let test: Vec<usize> = (0..dates.len()).filter(|&i| dates[i].year() == y).collect();
        if test.is_empty() { continue; }
        let best = (0..rets.len()).max_by(|&a, &b| {
            let sa = v::sharpe_daily(&train.iter().map(|&i| rets[a][i] - rf[i]).collect::<Vec<_>>(), None);
            let sb = v::sharpe_daily(&train.iter().map(|&i| rets[b][i] - rf[i]).collect::<Vec<_>>(), None);
            sa.partial_cmp(&sb).unwrap_or(std::cmp::Ordering::Equal)
        }).unwrap();
        let yr = |k: usize| test.iter().fold(1.0, |acc, &i| acc * (1.0 + rets[k][i])) - 1.0;
        chain.extend(test.iter().map(|&i| rets[best][i]));
        def_chain.extend(test.iter().map(|&i| rets[0][i]));
        wf_rows.push(vec![json!(y), json!(trials[best].0.clone()), pct(yr(best)), pct(yr(0)),
                          pct(test.iter().fold(1.0, |acc, &i| acc * (1.0 + spy_r[i])) - 1.0)]);
    }
    let wf_sr = v::stat_sharpe_annual_ppy(&chain, ppy);
    let def_sr = v::stat_sharpe_annual_ppy(&def_chain, ppy);
    wf_rows.push(vec![json!("Whole period"), json!("(chained picks)"), json!(format!("CAGR {:.1}%, Sharpe {:.2}", v::stat_cagr_ppy(&chain, ppy) * 100.0, wf_sr)),
                      json!(format!("CAGR {:.1}%, Sharpe {:.2}", v::stat_cagr_ppy(&def_chain, ppy) * 100.0, def_sr)), Value::Null]);
    tables.push(table("Walk-forward: pick the best configuration on the past 3 years, hold it for the next", &["Year", "Picked", "Picked config's return", "Default's return", "SPY"], wf_rows));
    tables.push(table("Overfitting checks", &["Check", "Value", "What it means"], vec![
        vec![json!("Probability of backtest overfitting (CSCV, 16 blocks)"), n2(pbo.pbo), json!("Share of in-sample/out-of-sample splits where the in-sample winner lands in the bottom half out of sample. Under 0.2 is reassuring; 0.5 is a coin flip.")],
        vec![json!("Chance the in-sample winner loses money out of sample"), n2(pbo.prob_oos_loss), json!("Across the same splits.")],
        vec![json!("Performance degradation slope"), n2(pbo.degradation_slope), json!("Out-of-sample Sharpe vs in-sample Sharpe of the winner. Negative means the best-looking configurations disappoint most.")],
        vec![json!("Walk-forward selection vs just keeping the default"), json!(format!("{:.2} vs {:.2}", wf_sr, def_sr)), json!("Sharpe of re-picking the best recent configuration each year vs never changing anything.")],
    ]));
    key.insert("pbo".into(), json!({"pbo": pbo.pbo, "prob_oos_loss": pbo.prob_oos_loss, "slope": pbo.degradation_slope, "wf_sharpe": wf_sr, "default_sharpe_same_years": def_sr}));

    // ---- 5. costs: brokers, account size, stress ----------------------------------------
    println!("[5/9] Cost sensitivity...");
    let mut rows = Vec::new();
    for cap in [10_000.0, 100_000.0] {
        for b in ["alpaca", "ibkr_pro_tiered", "ibkr_pro_fixed", "ibkr_lite", "schwab", "zero_cost"] {
            let req = with(&base, |r| { r.capital = cap; r.broker = b.into(); });
            let raw = report::simulate(&ctx, &req, &mut cache)?;
            let m = perf(&raw.result, rf, None);
            let t = &raw.result.totals;
            rows.push(vec![money(cap), json!(qbot_core::costs::preset(b).map(|c| c.name).unwrap_or_default()), pct(m.cagr), n2(m.sharpe),
                           pct2(m.cost_drag_annual), money(t.total_costs()), money(t.commission), money(t.spread + t.impact), money(t.sec_fee + t.finra_taf)]);
        }
    }
    tables.push(table("Broker cost presets", &["Start $", "Broker", "CAGR", "Sharpe", "Cost drag / yr", "Total costs $", "Commission $", "Spread + impact $", "SEC + FINRA $"], rows));
    let stresses: Vec<(&str, Stress)> = vec![
        ("As modelled (Alpaca)", Box::new(|_| {})),
        ("Spreads doubled", Box::new(|c| for t in c.costs.half_spread_bps_tiers.iter_mut() { t.1 *= 2.0; })),
        ("Market impact doubled", Box::new(|c| c.costs.impact_coef *= 2.0)),
        ("Extra 5 bps slippage per trade", Box::new(|c| c.costs.extra_slippage_bps += 5.0)),
        ("Extra 10 bps slippage per trade", Box::new(|c| c.costs.extra_slippage_bps += 10.0)),
        ("All of the above (spreads, impact x2, +10 bps)", Box::new(|c| {
            for t in c.costs.half_spread_bps_tiers.iter_mut() { t.1 *= 2.0; }
            c.costs.impact_coef *= 2.0;
            c.costs.extra_slippage_bps += 10.0;
        })),
    ];
    let mut rows = Vec::new();
    for (name, adj) in &stresses {
        let raw = report::simulate_with(&ctx, &base, &mut cache, adj.as_ref())?;
        let m = perf(&raw.result, rf, None);
        rows.push(vec![json!(name), pct(m.cagr), n2(m.sharpe), pct2(m.cost_drag_annual)]);
    }
    tables.push(table("Cost stress test ($100,000)", &["Scenario", "CAGR", "Sharpe", "Cost drag / yr"], rows));

    // ---- 6. taxes ----------------------------------------------------------------------
    println!("[6/9] Taxes...");
    let taxed = with(&base, |r| r.taxes.enabled = true);
    let raw_t = report::simulate(&ctx, &taxed, &mut cache)?;
    let yrs = (end - start) as f64 / ctx.panel.periods_per_year;
    let liq_cagr = |res: &BacktestResult| -> f64 {
        let fe = res.days.last().unwrap().equity - res.end.deferred_tax_estimate;
        (fe / base.capital).powf(1.0 / yrs) - 1.0
    };
    let m_st = perf(&raw_t.result, rf, None);
    let m_bt = perf(&raw_t.bench, rf, None);
    tables.push(table("US taxes (35.8% short-term, 15% long-term and dividends, wash sales, loss carryforward)", &["", "CAGR before tax", "CAGR after tax paid each year", "CAGR if sold at the end", "Taxes paid $", "Tax still owed at end $"], vec![
        vec![json!("This strategy"), pct(m_main.cagr), pct(m_st.cagr), pct(liq_cagr(&raw_t.result)), money(raw_t.result.totals.taxes), money(raw_t.result.end.deferred_tax_estimate)],
        vec![json!("SPY buy and hold"), pct(m_spy.cagr), pct(m_bt.cagr), pct(liq_cagr(&raw_t.bench)), money(raw_t.bench.totals.taxes), money(raw_t.bench.end.deferred_tax_estimate)],
    ]));
    key.insert("taxes".into(), json!({"strategy_after_tax_cagr": m_st.cagr, "strategy_liquidated_cagr": liq_cagr(&raw_t.result),
                                     "spy_after_tax_cagr": m_bt.cagr, "spy_liquidated_cagr": liq_cagr(&raw_t.bench)}));

    // ---- 7. starting sum ---------------------------------------------------------------
    println!("[7/9] Starting-sum sweep...");
    let mut rows = Vec::new();
    for b in ["alpaca", "ibkr_pro_tiered"] {
        let caps = if b == "alpaca" { vec![500.0, 1_000.0, 2_000.0, 5_000.0, 10_000.0, 25_000.0, 100_000.0, 1_000_000.0] } else { vec![2_000.0, 10_000.0, 100_000.0, 1_000_000.0] };
        let req = with(&base, |r| { r.broker = b.into(); r.capitals = Some(caps); });
        let sw = report::capital_sweep(&ctx, &req, &mut cache, &|_| {})?;
        for row in sw["rows"].as_array().unwrap() {
            let g = |k: &str| row[k].as_f64().unwrap_or(f64::NAN);
            rows.push(vec![json!(if b == "alpaca" { "Alpaca" } else { "IBKR Pro tiered" }), money(g("capital")), pct(g("cagr")), n2(g("sharpe")),
                           pct(g("max_drawdown")), pct2(g("cost_drag_annual")), pct(g("avg_cash")), json!(row["n_positions"]), pct(g("tracking_error_vs_large"))]);
        }
    }
    tables.push(table("Does the starting sum matter?", &["Broker", "Start $", "CAGR", "Sharpe", "Max drawdown", "Cost drag / yr", "Average cash", "Holdings at end", "Tracking error vs largest"], rows));

    // ---- 8. survivorship bias ------------------------------------------------------------
    println!("[8/9] Survivorship bias...");
    let all_r = p.returns();
    let mut ew = Targets::new(p.n());
    for t in period_ends(p, Freq::Month) {
        let cols: Vec<usize> = (0..p.n()).filter(|&c| p.eligible[c][t] && p.tr.get(t, c).is_finite()).collect();
        if cols.len() < 50 { continue; }
        let mut row = vec![0.0; p.n()];
        for &c in &cols { row[c] = 1.0 / cols.len() as f64; }
        ew.set(t, row);
    }
    let ew_r = paper_returns(p, &all_r, &ew);
    let rsp_r = p.col("RSP").map(|c| {
        let mut t = Targets::new(p.n());
        let mut row = vec![0.0; p.n()];
        row[c] = 1.0;
        t.set(0, row);
        paper_returns(p, &all_r, &t)
    });
    let mut rows = Vec::new();
    let mut bias_main = f64::NAN;
    if let Some(rsp) = &rsp_r {
        for (a, b) in [(2005, 2009), (2010, 2014), (2015, 2019), (2020, last_year), (2010, last_year)] {
            let idx: Vec<usize> = (0..p.t()).filter(|&i| (a..=b).contains(&p.dates[i].year()) && ew.ffill_at(i.saturating_sub(1)).is_some()
                && rsp[i].is_finite() && p.tr.get(i, p.col("RSP").unwrap()).is_finite()).collect();
            if idx.len() < 200 { continue; }
            let c1 = v::stat_cagr_ppy(&idx.iter().map(|&i| ew_r[i]).collect::<Vec<_>>(), ppy);
            let c2 = v::stat_cagr_ppy(&idx.iter().map(|&i| rsp[i]).collect::<Vec<_>>(), ppy);
            let cov = p.coverage[idx[0]];
            if (a, b) == (2010, last_year) { bias_main = c1 - c2; }
            rows.push(vec![json!(format!("{a}-{b}")), pct(cov), pct(c1), pct(c2), pct(c1 - c2)]);
        }
    }
    tables.push(table("Survivorship bias: equal-weight of the S&P 500 members we have data for vs the real equal-weight ETF (RSP)",
                      &["Years", "Members with data (at start)", "Our equal-weight CAGR", "RSP CAGR", "Upward bias"], rows));
    key.insert("survivorship_bias_2010".into(), json!(bias_main));

    // ---- 9. year by year, crises, today --------------------------------------------------
    println!("[9/9] Years, crises and today's holdings...");
    let eq = main.result.equity();
    let beq = main.bench.equity();
    let yy = metrics::annual_returns(&dates.iter().map(|d| d.year()).collect::<Vec<_>>(), &eq);
    let yb: std::collections::BTreeMap<i32, f64> = metrics::annual_returns(&dates.iter().map(|d| d.year()).collect::<Vec<_>>(), &beq).into_iter().collect();
    let beat = yy.iter().filter(|(y, s)| yb.get(y).is_some_and(|b| s > b)).count();
    tables.push(table("Year by year", &["Year", "Strategy", "SPY", "Difference"], yy.iter().map(|(y, s)| {
        let b = yb.get(y).copied().unwrap_or(f64::NAN);
        vec![json!(y), pct(*s), pct(b), pct(s - b)]
    }).collect()));
    let d = |y, m, dd| NaiveDate::from_ymd_opt(y, m, dd).unwrap();
    let crises = [
        ("2011 US downgrade", d(2011, 7, 22), d(2011, 10, 3)), ("2015-16 China and oil", d(2015, 8, 10), d(2016, 2, 11)),
        ("2018 Q4 sell-off", d(2018, 9, 20), d(2018, 12, 24)), ("COVID crash", d(2020, 2, 19), d(2020, 3, 23)),
        ("COVID rebound", d(2020, 3, 23), d(2020, 8, 31)), ("2022 bear market", d(2022, 1, 3), d(2022, 10, 12)),
        ("2023 rally", d(2022, 10, 12), d(2023, 12, 29)), ("2025 tariff shock", d(2025, 2, 19), d(2025, 4, 8)),
        ("Last 12 months", dates[dates.len().saturating_sub(253)], dates[dates.len() - 1]),
    ];
    let mut rows = Vec::new();
    for (name, a, b) in crises {
        let ia = dates.partition_point(|x| *x < a);
        let ib = dates.partition_point(|x| *x <= b).saturating_sub(1);
        if ia >= ib || ib >= eq.len() { continue; }
        let dd = |e: &[f64]| metrics::drawdown_series(&e[ia..=ib]).iter().cloned().fold(0.0, f64::min);
        rows.push(vec![json!(name), json!(format!("{} to {}", dates[ia], dates[ib])), pct(eq[ib] / eq[ia] - 1.0), pct(beq[ib] / beq[ia] - 1.0), pct(dd(&eq)), pct(dd(&beq))]);
    }
    tables.push(table("Stress periods", &["Period", "Dates", "Strategy", "SPY", "Strategy worst dip", "SPY worst dip"], rows));
    let bundle = build_targets(p, &base.strategy(), base.capital, &mut cache)?;
    let last = p.t() - 1;
    let w = bundle.targets.ffill_at(last).cloned().unwrap_or_default();
    let mut hold: Vec<(usize, f64)> = w.iter().cloned().enumerate().filter(|(_, x)| *x > 1e-6).collect();
    hold.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap());
    let n_hold = hold.len();
    let stock_w: f64 = hold.iter().filter(|(c, _)| !p.is_etf[*c]).map(|(_, x)| x).sum();
    let rows = hold.iter().take(20).map(|(c, x)| {
        let t = &p.tickers[*c];
        let desc = if p.is_etf[*c] { universe::etf_description(t).to_string() } else { "S&P 500 stock".into() };
        vec![json!(t), json!(desc), pct(*x)]
    }).collect();
    tables.push(table(&format!("What it would hold after the {} close ($100,000; {} holdings, {:.0}% in single stocks; top 20 shown)", p.dates[last], n_hold, stock_w * 100.0),
                      &["Ticker", "What it is", "Weight"], rows));
    if let Some(a) = bundle.alloc.values().last() {
        key.insert("sleeve_allocation_now".into(), json!(bundle.sleeve_ids.iter().zip(a).map(|(id, x)| (id.clone(), *x)).collect::<std::collections::BTreeMap<_, _>>()));
    }

    // ---- summary -------------------------------------------------------------------------
    // Every verdict below is derived from the numbers, so a rerun on new data can't contradict itself.
    let vs_spy = if psr_vs_spy >= 0.95 { "It beat SPY on risk-adjusted terms" }
        else if psr_vs_spy <= 0.05 { "It trailed SPY on risk-adjusted terms" }
        else { "Its risk-adjusted return is statistically indistinguishable from SPY's" };
    let vs_cash = if dsr.dsr >= 0.95 { "Its edge over cash is statistically solid" }
        else if psr >= 0.90 { "Its edge over cash is likely but not certain once the configurations tried are counted" }
        else { "Its edge over cash is not statistically established" };
    let pbo_text = if pbo.pbo > 0.5 { "the variants are too similar to rank reliably, so picking the best-looking one would not help" }
        else { "low enough that the ranking of variants carries some information, though the bot still avoids picking by backtest" };
    let summary = format!(
        "From {} to {}, with $100,000 at Alpaca's costs, the default configuration returned {:.1}% a year with {:.1}% volatility (Sharpe {:.2}) and a worst loss of {:.1}%. \
SPY returned {:.1}% a year with {:.1}% volatility (Sharpe {:.2}) and a worst loss of {:.1}%. So the strategy earned {:.0}% of SPY's yearly return with {:.0}% of its volatility, and beat SPY in {} of {} calendar years. \
{vs_spy}: the probability that its true Sharpe is above SPY's is {:.2}.\n\n\
{vs_cash}. The probabilistic Sharpe ratio vs zero is {:.2}, and {:.2} after deflating for the {} configurations tried. The overfitting probability (PBO) across those configurations is {:.2}: {pbo_text}, and the bot keeps the pre-registered default. \
Expect a live Sharpe nearer {:.2} than {:.2}: published strategies lose a third to two thirds of their backtested edge. Our stock data misses most delisted companies, which flatters the stock sleeves by an estimated {:.1} percentage points a year since 2010. \
Costs took {:.2}% a year at Alpaca; US taxes in a taxable account come on top (see the tax table).",
        p.dates[start], p.dates[end], m_main.cagr * 100.0, m_main.vol * 100.0, m_main.sharpe, m_main.max_drawdown * 100.0,
        m_spy.cagr * 100.0, m_spy.vol * 100.0, m_spy.sharpe, m_spy.max_drawdown * 100.0,
        100.0 * m_main.cagr / m_spy.cagr, 100.0 * m_main.vol / m_spy.vol, beat, yy.len(), psr_vs_spy,
        psr, dsr.dsr, dsr.n_trials, pbo.pbo, live.realistic, m_main.sharpe, bias_main * 100.0, m_main.cost_drag_annual * 100.0);
    notes.push("The default configuration was fixed from the published research before any backtest ran. The ablations above are the only other configurations evaluated, and every one counts toward the deflated Sharpe ratio.".into());
    notes.push("All results are net of commissions, SEC/FINRA/CAT fees, half-spreads by liquidity tier, square-root market impact and cash interest, with trades at the next day's open after each signal.".into());
    notes.push("Stock data comes from Yahoo, which lacks most companies that left the S&P 500, so results before about 2014 rely on a partial universe. The survivorship table measures the size of that bias.".into());
    notes.push("Excluded techniques (short-term reversal, pre-FOMC drift, overnight returns, PEAD, calendar effects, pairs trading, leveraged ETFs, day trading and others) are listed with reasons in REPORT.md.".into());
    let out = json!({
        "title": "Validation study", "generated_at": Utc::now().format("%Y-%m-%d %H:%M UTC").to_string(),
        "summary": summary, "tables": tables, "notes": notes, "key_numbers": Value::Object(key),
    });
    std::fs::write("reports/research_results.json", serde_json::to_string_pretty(&out)?)?;
    println!("\n{summary}\n\nWrote reports/research_results.json and reports/trials.json in {:.0}s.", t0.elapsed().as_secs_f64());
    Ok(())
}
