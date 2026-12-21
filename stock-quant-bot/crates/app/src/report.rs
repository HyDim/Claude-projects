//! Turn a backtest request into the full result the dashboard shows (API contract in NOTES.md).
use anyhow::{anyhow, Result};
use chrono::{Datelike, NaiveDate};
use qbot_core::costs;
use qbot_core::data::{data_dir, panel::{load_full_panel, Panel}};
use qbot_core::engine::{liquidity, run_backtest, BacktestConfig, BacktestResult, Execution, Liquidity, Targets};
use qbot_core::strategies::{benchmarks, portfolio::{self, SleeveCache, StrategyConfig}};
use qbot_core::tax::TaxModel;
use qbot_stats::{metrics, validation};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Taxes {
    pub enabled: bool,
    pub short_term_rate: f64,
    pub long_term_rate: f64,
    pub dividend_rate: f64,
}
impl Default for Taxes {
    fn default() -> Self { let t = TaxModel::default(); Taxes { enabled: false, short_term_rate: t.short_term_rate, long_term_rate: t.long_term_rate, dividend_rate: t.dividend_rate } }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct BacktestRequest {
    pub capital: f64,
    pub start: NaiveDate,
    pub end: Option<NaiveDate>,
    pub broker: String,
    pub execution: Execution,
    pub taxes: Taxes,
    pub monthly_fixed: f64,
    pub dividend_withholding: f64,
    pub sleeves: BTreeMap<String, bool>,
    pub overlays: BTreeMap<String, bool>,
    pub max_leverage: f64,
    pub capitals: Option<Vec<f64>>,
}

impl Default for BacktestRequest {
    fn default() -> Self {
        let s = StrategyConfig::default();
        BacktestRequest {
            capital: 10_000.0, start: NaiveDate::from_ymd_opt(2010, 1, 1).unwrap(), end: None, broker: "alpaca".into(),
            execution: Execution::Open, taxes: Taxes::default(), monthly_fixed: 0.0, dividend_withholding: 0.0,
            sleeves: s.sleeves, overlays: s.overlays, max_leverage: 1.0, capitals: None,
        }
    }
}

impl BacktestRequest {
    pub fn strategy(&self) -> StrategyConfig {
        let mut s = StrategyConfig::default();
        for (k, v) in &self.sleeves { s.sleeves.insert(k.clone(), *v); }
        for (k, v) in &self.overlays { s.overlays.insert(k.clone(), *v); }
        let cm = costs::preset(&self.broker).unwrap_or_default();
        // whole-share brokers need bigger positions to keep rounding error small
        s.min_position_value = if cm.fractional_shares { 250.0 } else { 1000.0 };
        s
    }
    pub fn engine_config(&self) -> Result<BacktestConfig> {
        let mut cm = costs::preset(&self.broker).ok_or_else(|| anyhow!("unknown broker preset '{}'", self.broker))?;
        cm.monthly_fixed = self.monthly_fixed.max(0.0);
        cm.dividend_withholding = self.dividend_withholding.clamp(0.0, 1.0);
        Ok(BacktestConfig {
            initial_capital: self.capital.max(1.0), costs: cm,
            tax: TaxModel { enabled: self.taxes.enabled, short_term_rate: self.taxes.short_term_rate,
                            long_term_rate: self.taxes.long_term_rate, dividend_rate: self.taxes.dividend_rate, ..TaxModel::default() },
            execution: self.execution, max_leverage: self.max_leverage.clamp(0.0, 2.0), ..BacktestConfig::default()
        })
    }
}

/// Loaded once per process: the full panel and liquidity inputs.
pub struct Context {
    pub panel: Panel,
    pub liq: Liquidity,
    pub spy_targets: Targets,
}

impl Context {
    pub fn load() -> Result<Self> { Self::load_until(None) }
    /// Load prices up to `end` (inclusive): the live runner passes the last completed session
    /// so a partial intraday bar never enters the panel.
    pub fn load_until(end: Option<NaiveDate>) -> Result<Self> {
        let panel = load_full_panel(&data_dir(), NaiveDate::from_ymd_opt(2003, 1, 1), end)?;
        let liq = liquidity(&panel);
        let spy_targets = benchmarks::spy(&panel);
        Ok(Context { panel, liq, spy_targets })
    }
}

#[derive(Serialize)]
pub struct Output {
    pub request: BacktestRequest,
    pub metrics: Value,
    pub benchmark_metrics: Value,
    pub series: Value,
    pub annual: Vec<Value>,
    pub costs: Value,
    pub sleeves: Vec<Value>,
    pub positions: Vec<Value>,
    pub trades: Vec<Value>,
    pub notes: Vec<String>,
}

pub struct Raw {
    pub result: BacktestResult,
    pub bench: BacktestResult,
    pub bundle: portfolio::Bundle,
    pub start: usize,
    pub end: usize,
}

/// Run strategy + SPY benchmark through the same engine and costs.
pub fn simulate(ctx: &Context, req: &BacktestRequest, cache: &mut SleeveCache) -> Result<Raw> {
    simulate_with(ctx, req, cache, &|_| {})
}

/// Like [`simulate`], with a hook to adjust the engine config (used by the cost stress tests).
pub fn simulate_with(ctx: &Context, req: &BacktestRequest, cache: &mut SleeveCache, adjust: &dyn Fn(&mut BacktestConfig)) -> Result<Raw> {
    let p = &ctx.panel;
    let mut cfg = req.engine_config()?;
    cfg.cash_like_col = p.col(qbot_core::data::universe::CASH_PROXY);
    adjust(&mut cfg);
    let strat = req.strategy();
    let mut bundle = portfolio::build_targets(p, &strat, req.capital, cache)?;
    let earliest = bundle.first_index + 1;
    let start = p.first_on_or_after(req.start).max(earliest);
    let end = req.end.map(|e| p.dates.partition_point(|d| *d <= e).saturating_sub(1)).unwrap_or(p.t() - 1);
    if start >= p.t() || end <= start + 20 {
        return Err(anyhow!("date range too short (need about a month of data after the start date)"));
    }
    // invest on day one: the latest weekly target before the start executes at the first open
    if let Some(w) = bundle.targets.ffill_at(start - 1).cloned() { bundle.targets.set(start - 1, w); }
    let result = run_backtest(p, &ctx.liq, &bundle.targets, &cfg, start, end, false);
    // benchmark: buy SPY on day one, reinvest dividends monthly, same broker & taxes
    let mut spy = Targets::new(p.n());
    for (i, w) in ctx.spy_targets.rows.iter() { if *i >= start.saturating_sub(1) { spy.set(*i, w.clone()); } }
    spy.set(start - 1, ctx.spy_targets.rows.values().next().cloned().unwrap_or_else(|| vec![0.0; p.n()]));
    let bench = run_backtest(p, &ctx.liq, &spy, &cfg, start, end, false);
    Ok(Raw { result, bench, bundle, start, end })
}

fn years(dates: &[NaiveDate]) -> Vec<i32> { dates.iter().map(|d| d.year()).collect() }

pub fn perf(res: &BacktestResult, rf: &[f64], bench: Option<&BacktestResult>) -> metrics::PerfMetrics {
    let eq = res.equity();
    let traded: Vec<f64> = res.days.iter().map(|d| d.traded).collect();
    let costs: Vec<f64> = res.days.iter().map(|d| d.costs.trading_costs() + d.costs.margin_interest + d.costs.borrow_fee + d.costs.fixed_fees).collect();
    let yrs = years(&res.dates());
    let beq = bench.map(|b| b.equity());
    metrics::perf_metrics(&eq, Some(rf), beq.as_deref(), Some(&traded), Some(&costs), Some(&yrs))
}

pub fn metrics_json(m: &metrics::PerfMetrics) -> Value {
    json!({
        "final_equity": f(m.final_equity), "total_return": f(m.total_return), "cagr": f(m.cagr), "vol": f(m.vol),
        "sharpe": f(m.sharpe), "sortino": f(m.sortino), "max_drawdown": f(m.max_drawdown), "max_dd_days": f(m.max_dd_days),
        "calmar": f(m.calmar), "ulcer": f(m.ulcer), "turnover_annual": f(m.turnover_annual), "cost_drag_annual": f(m.cost_drag_annual),
        "hit_rate": f(m.hit_rate), "beta": f(m.beta), "alpha_annual": f(m.alpha_annual), "alpha_t": f(m.alpha_t),
        "best_year": f(m.best_year), "worst_year": f(m.worst_year),
    })
}

/// JSON-safe float (NaN/inf -> null).
pub fn f(x: f64) -> Value { if x.is_finite() { json!(x) } else { Value::Null } }

/// Number of strategy variants evaluated in the research run (for the deflated Sharpe ratio).
pub fn trial_sharpes() -> Vec<f64> {
    let path = std::path::Path::new("reports").join("trials.json");
    std::fs::read_to_string(path).ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v["daily_sharpes"].as_array().map(|a| a.iter().filter_map(|x| x.as_f64()).collect()))
        .unwrap_or_default()
}

pub fn run(ctx: &Context, req: &BacktestRequest, cache: &mut SleeveCache, progress: &dyn Fn(f64)) -> Result<Output> {
    progress(0.05);
    let raw = simulate(ctx, req, cache)?;
    progress(0.6);
    let p = &ctx.panel;
    let rf = &p.rf[raw.start..=raw.end];
    let m = perf(&raw.result, rf, Some(&raw.bench));
    let bm = perf(&raw.bench, rf, None);
    let rets = raw.result.returns();
    let r = &rets[1..];
    let mut mj = metrics_json(&m);
    // statistical confidence
    let trials = trial_sharpes();
    let excess: Vec<f64> = r.iter().zip(&rf[1..]).map(|(a, b)| a - b).collect();
    let psr = validation::psr(&excess, 0.0);
    let dsr = validation::dsr(&excess, &trials);
    let block = validation::optimal_block_length(r).max(5.0);
    let ci = |stat: &dyn Fn(&[f64]) -> f64| validation::bootstrap_ci(r, stat, 1000, 0.05, Some(block), 7);
    let (s_lo, s_hi) = ci(&validation::stat_sharpe_annual);
    let (c_lo, c_hi) = ci(&validation::stat_cagr);
    let (d_lo, d_hi) = validation::bootstrap_ci(r, &validation::stat_max_drawdown, 1000, 0.05, Some(block.max(20.0)), 7);
    let live = validation::expected_live(m.sharpe);
    let obj = mj.as_object_mut().unwrap();
    obj.insert("psr".into(), f(psr));
    obj.insert("dsr".into(), f(dsr.dsr));
    obj.insert("dsr_trials".into(), json!(dsr.n_trials));
    obj.insert("sharpe_ci".into(), json!([f(s_lo), f(s_hi)]));
    obj.insert("cagr_ci".into(), json!([f(c_lo), f(c_hi)]));
    obj.insert("maxdd_ci".into(), json!([f(d_lo), f(d_hi)]));
    obj.insert("expected_live_sharpe".into(), json!({"realistic": f(live.realistic), "pessimistic": f(live.pessimistic)}));
    let exposure: Vec<f64> = raw.result.days.iter().map(|d| if d.equity > 0.0 { (d.long_value - d.cash_like - d.short_value.min(0.0)) / d.equity } else { 0.0 }).collect();
    obj.insert("exposure".into(), f(exposure.iter().sum::<f64>() / exposure.len().max(1) as f64));
    progress(0.85);

    // series (downsampled to <= 1500 points)
    let eq = raw.result.equity();
    let beq = raw.bench.equity();
    let dd = metrics::drawdown_series(&eq);
    let dates = raw.result.dates();
    let step = (eq.len() / 1500).max(1);
    let idx: Vec<usize> = (0..eq.len()).step_by(step).chain(std::iter::once(eq.len() - 1)).collect::<std::collections::BTreeSet<_>>().into_iter().collect();
    let series = json!({
        "dates": idx.iter().map(|&i| dates[i].to_string()).collect::<Vec<_>>(),
        "equity": idx.iter().map(|&i| round2(eq[i])).collect::<Vec<_>>(),
        "benchmark": idx.iter().map(|&i| round2(beq[i])).collect::<Vec<_>>(),
        "drawdown": idx.iter().map(|&i| (dd[i] * 1e4).round() / 1e4).collect::<Vec<_>>(),
        "exposure": idx.iter().map(|&i| (exposure[i] * 1e3).round() / 1e3).collect::<Vec<_>>(),
    });
    let yrs = years(&dates);
    let ya = metrics::annual_returns(&yrs, &eq);
    let yb: BTreeMap<i32, f64> = metrics::annual_returns(&yrs, &beq).into_iter().collect();
    let annual = ya.iter().map(|(y, v)| json!({"year": y, "strategy": f(*v), "benchmark": f(*yb.get(y).unwrap_or(&f64::NAN))})).collect();

    let t = &raw.result.totals;
    let total = t.total_costs();
    let costs = json!({
        "commission": t.commission, "sec_fee": t.sec_fee, "finra_taf": t.finra_taf, "spread": t.spread, "impact": t.impact,
        "margin_interest": t.margin_interest, "borrow_fee": t.borrow_fee, "fixed_fees": t.fixed_fees,
        "dividend_withholding": t.dividend_withholding, "taxes": t.taxes, "dividends": t.dividends, "cash_interest": t.cash_interest,
        "total_costs": total, "costs_pct_of_capital": total / req.capital,
        "unrealized_gain": raw.result.end.unrealized_gain, "deferred_tax_estimate": raw.result.end.deferred_tax_estimate,
        "wash_sale_disallowed": raw.result.end.wash_sale_disallowed,
        "benchmark_total_costs": raw.bench.totals.total_costs(),
    });

    // sleeves: average capital share and frictionless performance over the window
    let sleeves = raw.bundle.sleeve_ids.iter().enumerate().map(|(j, id)| {
        let shares: Vec<f64> = raw.bundle.alloc.range(raw.start..=raw.end).map(|(_, a)| a[j]).collect();
        let sr = &raw.bundle.sleeve_returns[j][raw.start..=raw.end];
        let mut e = vec![1.0];
        for x in sr { e.push(e.last().unwrap() * (1.0 + x)); }
        let pm = metrics::perf_metrics(&e, None, None, None, None, None);
        let info = portfolio::SLEEVES.iter().find(|s| s.id == id).unwrap();
        json!({"id": id, "name": info.name, "weight_avg": f(shares.iter().sum::<f64>() / shares.len().max(1) as f64),
               "cagr": f(pm.cagr), "sharpe": f(pm.sharpe), "max_drawdown": f(pm.max_drawdown)})
    }).collect();
    let last_eq = *eq.last().unwrap_or(&0.0);
    let positions = raw.result.positions.iter().map(|pp| json!({
        "ticker": pp.ticker, "shares": pp.shares, "price": pp.price, "value": round2(pp.value),
        "weight": if last_eq > 0.0 { pp.value / last_eq } else { 0.0 },
    })).collect();
    let trades = raw.result.trades.iter().rev().take(200).map(|tr| json!({
        "date": tr.date.to_string(), "ticker": tr.ticker, "shares": tr.shares, "price": tr.price, "notional": round2(tr.notional),
        "commission": tr.commission, "fees": tr.fees, "slippage": tr.slippage, "reason": tr.reason,
    })).collect();
    let mut notes = Vec::new();
    let cov = p.coverage[raw.start];
    if cov.is_finite() && cov < 0.9 {
        notes.push(format!("Only {:.0}% of the S&P 500 members on {} have price data (delisted companies are missing), so stock-sleeve results are biased upward; see REPORT.md for the measured size of this bias.", cov * 100.0, p.dates[raw.start]));
    }
    if raw.result.days.len() < 252 * 3 { notes.push("Less than three years of data: treat every statistic as very noisy.".into()); }
    progress(1.0);
    Ok(Output { request: req.clone(), metrics: mj, benchmark_metrics: metrics_json(&bm), series, annual, costs, sleeves, positions, trades, notes })
}

fn round2(x: f64) -> f64 { (x * 100.0).round() / 100.0 }

/// Capital sweep: same config across starting sums.
pub fn capital_sweep(ctx: &Context, req: &BacktestRequest, cache: &mut SleeveCache, progress: &dyn Fn(f64)) -> Result<Value> {
    let caps = req.capitals.clone().unwrap_or_else(|| vec![1_000.0, 5_000.0, 10_000.0, 25_000.0, 100_000.0, 1_000_000.0]);
    let mut rows = Vec::new();
    let mut ref_rets: Option<Vec<f64>> = None;
    let mut sorted = caps.clone();
    sorted.sort_by(|a, b| b.partial_cmp(a).unwrap());
    for (k, cap) in sorted.iter().enumerate() {
        let mut r = req.clone();
        r.capital = *cap;
        let raw = simulate(ctx, &r, cache)?;
        let rf = &ctx.panel.rf[raw.start..=raw.end];
        let m = perf(&raw.result, rf, None);
        let rets = raw.result.returns();
        let te = match &ref_rets {
            None => { ref_rets = Some(rets.clone()); 0.0 }
            Some(rr) => {
                let d: Vec<f64> = rets.iter().zip(rr).map(|(a, b)| a - b).collect();
                let (_, sd, _) = qbot_core::mat::mean_std(&d);
                sd * 252f64.sqrt()
            }
        };
        let tc = raw.result.totals.total_costs();
        let avg_cash: f64 = raw.result.days.iter().map(|d| if d.equity > 0.0 { d.cash / d.equity } else { 0.0 }).sum::<f64>() / raw.result.days.len() as f64;
        rows.push(json!({
            "capital": cap, "final_equity": f(m.final_equity), "cagr": f(m.cagr), "sharpe": f(m.sharpe),
            "max_drawdown": f(m.max_drawdown), "cost_drag_annual": f(m.cost_drag_annual), "costs_pct": f(tc / cap),
            "tracking_error_vs_large": f(te), "avg_cash": f(avg_cash), "n_positions": raw.result.positions.len(),
        }));
        progress((k + 1) as f64 / sorted.len() as f64);
    }
    rows.sort_by(|a, b| a["capital"].as_f64().partial_cmp(&b["capital"].as_f64()).unwrap());
    Ok(json!({ "rows": rows }))
}
