//! Turn a backtest request into the full result the dashboard shows (API contract in NOTES.md).
//!
//! Markets: a request carries `market` (us by default). US requests without `strategy` run the
//! sleeve portfolio exactly as before; any other request runs a strategy from
//! `strategies::registry` on that market's panel, against the market's benchmark (SPY,
//! SXR8.DE, BTC-EUR) bought on day one with the same costs. Statistics are annualised with the
//! panel's periods per year. With `monthly_contribution`, CAGR/Sharpe/drawdowns come from the
//! time-weighted unit-value series (`BacktestResult::nav`); `final_equity` is the real account
//! value and `contributions` / `money_weighted_return` are reported next to them.
use anyhow::{anyhow, Result};
use chrono::{Datelike, NaiveDate};
use qbot_core::costs;
use qbot_core::data::{data_dir, panel::{load_market_panel, Panel}};
use qbot_core::engine::{liquidity, run_backtest, BacktestConfig, BacktestResult, Execution, Liquidity, Targets};
use qbot_core::market::Market;
use qbot_core::strategies::{benchmarks, common::paper_returns, crypto_over_fund, portfolio::{self, SleeveCache, StrategyConfig}, registry};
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
    /// us (default), eu, crypto or mixed.
    pub market: Market,
    /// Strategy id from `strategies::registry`. None: the US sleeve portfolio, or the market's
    /// default strategy elsewhere.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub strategy: Option<String>,
    /// Free-form strategy parameters (variants count as new trials).
    #[serde(skip_serializing_if = "Value::is_null")]
    pub params: Value,
    /// Cash paid in on the first session of each month (account currency).
    pub monthly_contribution: f64,
    /// Overrides of the engine's no-trade band (absolute, relative to the target weight).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rebalance_band: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rebalance_band_rel: Option<f64>,
    /// Fraction of fills charged the maker fee (default: the strategy's, else 0 = all taker).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub maker_fraction: Option<f64>,
}

impl Default for BacktestRequest {
    fn default() -> Self {
        let s = StrategyConfig::default();
        BacktestRequest {
            capital: 10_000.0, start: NaiveDate::from_ymd_opt(2010, 1, 1).unwrap(), end: None, broker: "alpaca".into(),
            execution: Execution::Open, taxes: Taxes::default(), monthly_fixed: 0.0, dividend_withholding: 0.0,
            sleeves: s.sleeves, overlays: s.overlays, max_leverage: 1.0, capitals: None,
            market: Market::Us, strategy: None, params: Value::Null, monthly_contribution: 0.0,
            rebalance_band: None, rebalance_band_rel: None, maker_fraction: None,
        }
    }
}

impl BacktestRequest {
    /// Defaults for a market: its default cost preset and strategy, data from its start.
    pub fn for_market(m: Market) -> Self {
        let mut r = BacktestRequest { market: m, ..Default::default() };
        if m != Market::Us {
            r.broker = m.default_cost_preset().into();
            r.strategy = registry::default_for(m).map(String::from);
            r.capital = 1_000.0;
            r.start = NaiveDate::from_ymd_opt(2000, 1, 1).unwrap();
        }
        if m == Market::Mixed {
            r.capital = 300.0;
            r.start = NaiveDate::from_ymd_opt(2018, 1, 2).unwrap(); // the period research/16 tested
            r.params = json!({"crypto_cap": crypto_over_fund::DEFAULT_CAP});
        }
        r
    }
    /// Fill in market defaults: a non-US request that kept the US default broker ("alpaca")
    /// gets the market's default preset, and a missing strategy the market's default.
    pub fn normalize(&mut self) {
        if self.market != Market::Us {
            if self.broker == "alpaca" { self.broker = self.market.default_cost_preset().into(); }
            if self.strategy.is_none() { self.strategy = registry::default_for(self.market).map(String::from); }
        }
        // write the cap down, so a saved session keeps it whatever the default becomes
        if self.market == Market::Mixed && self.params.is_null() { self.params = json!({"crypto_cap": crypto_over_fund::DEFAULT_CAP}); }
        // a strategy that fixes its fill time wins over the request, so the echo is right too
        if let Ok(Some(def)) = self.strategy_def() { if let Some(x) = def.hints.execution { self.execution = x; } }
    }
    /// The registry strategy this request runs (None = US sleeve portfolio).
    pub fn strategy_def(&self) -> Result<Option<&'static registry::StrategyDef>> {
        match &self.strategy {
            Some(id) => registry::resolve(id, self.market).map(Some),
            None if self.market == Market::Us => Ok(None),
            None => Err(anyhow!("name a strategy for the {} market", self.market)),
        }
    }
    /// Check the market, broker and strategy fit together.
    pub fn check_market(&self) -> Result<()> {
        let cm = costs::preset(&self.broker).ok_or_else(|| anyhow!("unknown broker preset '{}'", self.broker))?;
        if !cm.supports(self.market) {
            return Err(anyhow!("broker preset '{}' is not for the {} market (use one of: {})", self.broker, self.market,
                costs::presets_for(self.market).iter().map(|c| c.id.clone()).collect::<Vec<_>>().join(", ")));
        }
        if let Some(def) = self.strategy_def()? {
            if let Some(ph) = def.param_hints { ph(&self.params).map_err(|e| anyhow!("{}: {e}", def.name))?; }
        }
        if !(self.monthly_contribution.is_finite() && self.monthly_contribution >= 0.0) { return Err(anyhow!("the monthly contribution can't be negative")); }
        for (name, x) in [("rebalance_band", self.rebalance_band), ("rebalance_band_rel", self.rebalance_band_rel), ("maker_fraction", self.maker_fraction)] {
            if let Some(v) = x { if !(v.is_finite() && (0.0..=1.0).contains(&v)) { return Err(anyhow!("{name} must be between 0 and 1")); } }
        }
        Ok(())
    }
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
        let mut cfg = BacktestConfig {
            initial_capital: self.capital.max(1.0), costs: cm,
            tax: TaxModel { enabled: self.taxes.enabled, short_term_rate: self.taxes.short_term_rate,
                            long_term_rate: self.taxes.long_term_rate, dividend_rate: self.taxes.dividend_rate, ..TaxModel::default() },
            execution: self.execution, max_leverage: self.max_leverage.clamp(0.0, 2.0), ..BacktestConfig::default()
        };
        // engine settings: the strategy's spec, then explicit request overrides
        if let Ok(Some(def)) = self.strategy_def() {
            let of_params = def.param_hints.and_then(|ph| ph(&self.params).ok());
            for h in [Some(def.hints), of_params].into_iter().flatten() {
                if let Some(x) = h.rebalance_band { cfg.rebalance_band = x; }
                if let Some(x) = h.rebalance_band_rel { cfg.rebalance_band_rel = x; }
                if let Some(x) = h.cash_buffer { cfg.cash_buffer = x; }
                if let Some(x) = h.maker_fraction { cfg.maker_fraction = x; }
                if let Some(x) = h.execution { cfg.execution = x; }
                if h.residual.is_some() { cfg.residual = h.residual; }
            }
        }
        if let Some(x) = self.rebalance_band { cfg.rebalance_band = x.max(0.0); }
        if let Some(x) = self.rebalance_band_rel { cfg.rebalance_band_rel = x.max(0.0); }
        if let Some(x) = self.maker_fraction { cfg.maker_fraction = x.clamp(0.0, 1.0); }
        cfg.monthly_contribution = self.monthly_contribution.max(0.0);
        // taxes: the US model only (switch it off for other markets until a local one exists)
        Ok(cfg)
    }
}

/// Loaded once per process and market: the panel and liquidity inputs.
pub struct Context {
    pub market: Market,
    pub panel: Panel,
    pub liq: Liquidity,
    /// The market benchmark held from day one, re-issued monthly (SPY / SXR8.DE / BTC-EUR).
    pub spy_targets: Targets,
}

impl Context {
    pub fn load() -> Result<Self> { Self::load_until(None) }
    /// Load prices up to `end` (inclusive): the live runner passes the last completed session
    /// so a partial intraday bar never enters the panel.
    pub fn load_until(end: Option<NaiveDate>) -> Result<Self> { Self::load_market(Market::Us, end) }
    pub fn load_market(market: Market, end: Option<NaiveDate>) -> Result<Self> {
        let start = (market == Market::Us).then(|| NaiveDate::from_ymd_opt(2003, 1, 1).unwrap());
        let panel = load_market_panel(&data_dir(), market, start, end)?;
        let liq = liquidity(&panel);
        let spy_targets = if market == Market::Us { benchmarks::spy(&panel) } else { registry::hold_fixed(&panel, &[(market.benchmark(), 1.0)])? };
        Ok(Context { market, panel, liq, spy_targets })
    }
}

#[derive(Serialize)]
pub struct Output {
    pub request: BacktestRequest,
    /// {id, currency, benchmark, periods_per_year}
    pub market: Value,
    pub metrics: Value,
    pub benchmark_metrics: Value,
    pub series: Value,
    pub annual: Vec<Value>,
    pub costs: Value,
    pub sleeves: Vec<Value>,
    pub positions: Vec<Value>,
    pub trades: Vec<Value>,
    pub notes: Vec<String>,
    /// Pie strategy only: holdings, contributions, concentration, SPY/QQQ comparison.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pie: Option<Value>,
}

pub struct Raw {
    pub result: BacktestResult,
    pub bench: BacktestResult,
    /// The sleeve bundle (US portfolio) or a one-sleeve bundle for a registry strategy.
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
    simulate_opts(ctx, req, cache, adjust, false)
}

/// [`simulate_with`], optionally recording each day's value per holding (`result.holdings`).
pub fn simulate_opts(ctx: &Context, req: &BacktestRequest, cache: &mut SleeveCache, adjust: &dyn Fn(&mut BacktestConfig),
                     record_holdings: bool) -> Result<Raw> {
    let p = &ctx.panel;
    if req.market != ctx.market { return Err(anyhow!("this request is for the {} market but the {} data is loaded", req.market, ctx.market)); }
    req.check_market()?;
    let mut cfg = req.engine_config()?;
    cfg.cash_like_col = ctx.market.cash_proxy().and_then(|t| p.col(t));
    adjust(&mut cfg);
    let mut bundle = bundle_for(p, req, req.capital, cache)?;
    let earliest = bundle.first_index + 1;
    let start = p.first_on_or_after(req.start).max(earliest);
    let end = req.end.map(|e| p.dates.partition_point(|d| *d <= e).saturating_sub(1)).unwrap_or(p.t() - 1);
    if start >= p.t() || end <= start + 20 {
        return Err(anyhow!("date range too short (need about a month of data after the start date)"));
    }
    // invest on day one: the latest weekly target before the start executes at the first open
    if let Some(w) = bundle.targets.ffill_at(start - 1).cloned() { bundle.targets.set(start - 1, w); }
    let result = run_backtest(p, &ctx.liq, &bundle.targets, &cfg, start, end, record_holdings);
    // benchmark: buy SPY on day one, reinvest dividends monthly, same broker & taxes
    let mut spy = Targets::new(p.n());
    for (i, w) in ctx.spy_targets.rows.iter() { if *i >= start.saturating_sub(1) { spy.set(*i, w.clone()); } }
    spy.set(start - 1, ctx.spy_targets.rows.values().next().cloned().unwrap_or_else(|| vec![0.0; p.n()]));
    let bench = run_backtest(p, &ctx.liq, &spy, &cfg, start, end, false);
    Ok(Raw { result, bench, bundle, start, end })
}

/// The targets a request trades: the US sleeve portfolio, or its registry strategy.
pub fn bundle_for(p: &Panel, req: &BacktestRequest, capital: f64, cache: &mut SleeveCache) -> Result<portfolio::Bundle> {
    match req.strategy_def()? {
        None => portfolio::build_targets(p, &req.strategy(), capital, cache),
        Some(def) => strategy_bundle(p, def, &BacktestRequest { capital, ..req.clone() }),
    }
}

/// Targets of a registry strategy wrapped as a one-sleeve bundle (frictionless paper returns
/// for the sleeve table).
pub fn strategy_bundle(p: &Panel, def: &registry::StrategyDef, req: &BacktestRequest) -> Result<portfolio::Bundle> {
    let targets = (def.build)(p, &registry::StrategyCtx { capital: req.capital, params: req.params.clone() })?;
    let first_index = *targets.rows.keys().next().ok_or_else(|| anyhow!("strategy '{}' produced no targets on this data", def.id))?;
    // a target that fills at the next close starts earning one bar later
    let rets = if def.hints.execution == Some(Execution::Close) {
        let mut later = Targets::new(p.n());
        for (i, w) in targets.rows.range(..p.t() - 1) { later.set(i + 1, w.clone()); }
        paper_returns(p, &p.returns(), &later)
    } else { paper_returns(p, &p.returns(), &targets) };
    let alloc = (0..p.t()).map(|i| (i, vec![if i >= first_index { 1.0 } else { 0.0 }])).collect();
    Ok(portfolio::Bundle { targets, sleeve_ids: vec![def.id.to_string()], alloc, sleeve_returns: vec![rets], first_index })
}

fn years(dates: &[NaiveDate]) -> Vec<i32> { dates.iter().map(|d| d.year()).collect() }

/// Performance statistics of a run, annualised with its market's periods per year. With
/// contributions the return statistics use the time-weighted NAV, while final equity,
/// turnover and cost drag use the real account value.
pub fn perf(res: &BacktestResult, rf: &[f64], bench: Option<&BacktestResult>) -> metrics::PerfMetrics {
    let eq = res.nav();
    let traded: Vec<f64> = res.days.iter().map(|d| d.traded).collect();
    let costs: Vec<f64> = res.days.iter().map(|d| d.costs.trading_costs() + d.costs.margin_interest + d.costs.borrow_fee + d.costs.fixed_fees + d.costs.holding_fee).collect();
    let yrs = years(&res.dates());
    let beq = bench.map(|b| b.nav());
    let ppy = res.periods_per_year;
    let mut m = metrics::perf_metrics_ppy(&eq, Some(rf), beq.as_deref(), Some(&traded), Some(&costs), Some(&yrs), ppy);
    if res.contributions() > 0.0 {
        let real = metrics::perf_metrics_ppy(&res.equity(), Some(rf), None, Some(&traded), Some(&costs), None, ppy);
        m.final_equity = real.final_equity;
        m.turnover_annual = real.turnover_annual;
        m.cost_drag_annual = real.cost_drag_annual;
    }
    m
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

/// Logged daily Sharpe ratios of the variants tried in a market: US `reports/trials.json`,
/// others `reports/<market>/trials.json` (written by their research runs, if any).
pub fn trial_sharpes_for(m: Market) -> Vec<f64> {
    let path = if m == Market::Us { std::path::Path::new("reports").join("trials.json") }
               else { std::path::Path::new("reports").join(m.id()).join("trials.json") };
    std::fs::read_to_string(path).ok()
        .and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .and_then(|v| v["daily_sharpes"].as_array().map(|a| a.iter().filter_map(|x| x.as_f64()).collect()))
        .unwrap_or_default()
}

pub fn run(ctx: &Context, req: &BacktestRequest, cache: &mut SleeveCache, progress: &dyn Fn(f64)) -> Result<Output> {
    progress(0.05);
    let is_pie = req.strategy.as_deref() == Some("pie");
    let is_mixed = ctx.market == Market::Mixed;
    let raw = simulate_opts(ctx, req, cache, &|_| {}, is_pie || is_mixed)?;
    progress(0.6);
    let p = &ctx.panel;
    let ppy = p.periods_per_year;
    let rf = &p.rf[raw.start..=raw.end];
    let m = perf(&raw.result, rf, Some(&raw.bench));
    let bm = perf(&raw.bench, rf, None);
    let rets = raw.result.returns();
    let r = &rets[1..];
    let mut mj = metrics_json(&m);
    // statistical confidence
    let trials = trial_sharpes_for(ctx.market);
    let excess: Vec<f64> = r.iter().zip(&rf[1..]).map(|(a, b)| a - b).collect();
    let psr = validation::psr(&excess, 0.0);
    let dsr = validation::dsr(&excess, &trials);
    let block = validation::optimal_block_length(r).max(5.0);
    let ci = |stat: &dyn Fn(&[f64]) -> f64| validation::bootstrap_ci(r, stat, 1000, 0.05, Some(block), 7);
    let (s_lo, s_hi) = ci(&|x| validation::stat_sharpe_annual_ppy(x, ppy));
    let (c_lo, c_hi) = ci(&|x| validation::stat_cagr_ppy(x, ppy));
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
    if is_mixed {
        let fund = p.col(ctx.market.benchmark());
        let share: f64 = raw.result.holdings.iter().flatten().zip(&raw.result.days)
            .map(|(h, d)| h.iter().filter(|x| Some(x.0) != fund).map(|x| x.1).sum::<f64>() / d.equity).sum();
        obj.insert("crypto_share_avg".into(), f(share / raw.result.days.len() as f64));
        // no trial log for this market: a "deflated" figure that counts none would flatter it
        if trials.is_empty() { obj.remove("dsr"); obj.remove("dsr_trials"); }
    }
    if raw.result.contributions() > 0.0 {
        obj.insert("contributions".into(), f(raw.result.contributions()));
        obj.insert("money_weighted_return".into(), f(raw.result.money_weighted_return(req.capital, ppy)));
        obj.insert("returns_basis".into(), json!("time-weighted (unit value); final_equity includes contributions"));
    }
    progress(0.85);

    // series (downsampled to <= 1500 points); drawdowns from the time-weighted NAV
    let eq = raw.result.equity();
    let beq = raw.bench.equity();
    let dd = metrics::drawdown_series(&raw.result.nav());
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
    let ya = metrics::annual_returns(&yrs, &raw.result.nav());
    let yb: BTreeMap<i32, f64> = metrics::annual_returns(&yrs, &raw.bench.nav()).into_iter().collect();
    let annual = ya.iter().map(|(y, v)| json!({"year": y, "strategy": f(*v), "benchmark": f(*yb.get(y).unwrap_or(&f64::NAN))})).collect();

    let t = &raw.result.totals;
    let total = t.total_costs();
    let mut costs = json!({
        "commission": t.commission, "sec_fee": t.sec_fee, "finra_taf": t.finra_taf, "spread": t.spread, "impact": t.impact,
        "margin_interest": t.margin_interest, "borrow_fee": t.borrow_fee, "fixed_fees": t.fixed_fees,
        "dividend_withholding": t.dividend_withholding, "taxes": t.taxes, "dividends": t.dividends, "cash_interest": t.cash_interest,
        "fx_fee": t.fx_fee, "total_costs": total, "costs_pct_of_capital": total / req.capital,
        "unrealized_gain": raw.result.end.unrealized_gain, "deferred_tax_estimate": raw.result.end.deferred_tax_estimate,
        "wash_sale_disallowed": raw.result.end.wash_sale_disallowed,
        "benchmark_total_costs": raw.bench.totals.total_costs(),
    });
    if is_mixed { costs["holding_fee"] = json!(t.holding_fee); }

    // sleeves: average capital share and frictionless performance over the window
    let sleeves = raw.bundle.sleeve_ids.iter().enumerate().map(|(j, id)| {
        let shares: Vec<f64> = raw.bundle.alloc.range(raw.start..=raw.end).map(|(_, a)| a[j]).collect();
        let sr = &raw.bundle.sleeve_returns[j][raw.start..=raw.end];
        let mut e = vec![1.0];
        for x in sr { e.push(e.last().unwrap() * (1.0 + x)); }
        let pm = metrics::perf_metrics_ppy(&e, None, None, None, None, None, ppy);
        let name = registry::get(id).map_or_else(|| portfolio::sleeve_name(id), |d| d.name.to_string());
        json!({"id": id, "name": name, "weight_avg": f(shares.iter().sum::<f64>() / shares.len().max(1) as f64),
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
    if cov.is_finite() && cov < 0.9 && !is_pie {
        notes.push(format!("Only {:.0}% of the S&P 500 members on {} have price data (delisted companies are missing), so stock-sleeve results are biased upward; see REPORT.md for the measured size of this bias.", cov * 100.0, p.dates[raw.start]));
    }
    if (raw.result.days.len() as f64) < ppy * 3.0 { notes.push("Less than three years of data: treat every statistic as very noisy.".into()); }
    if ctx.market != Market::Us && req.taxes.enabled {
        notes.push("Taxes use the US model (FIFO lots, wash sales, short/long-term rates); for an EU account treat them as illustrative only.".into());
    }
    if is_mixed {
        notes.push(crypto_over_fund::VERDICT.into());
        notes.push("Crypto is priced at the BTC-EUR and ETH-EUR closes, not at the quotes of a listed product, whose price can differ.".into());
    }
    let pie = if is_pie {
        progress(0.9);
        let (block, pie_notes) = crate::pie::block(ctx, req, &raw, cache)?;
        notes.extend(pie_notes);
        Some(block)
    } else { None };
    progress(1.0);
    let market = json!({"id": ctx.market.id(), "currency": ctx.market.currency(), "benchmark": ctx.market.benchmark(),
                        "periods_per_year": ppy});
    Ok(Output { request: req.clone(), market, metrics: mj, benchmark_metrics: metrics_json(&bm), series, annual, costs, sleeves, positions, trades, notes, pie })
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
                sd * ctx.panel.periods_per_year.sqrt()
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

#[cfg(test)]
mod tests {
    use super::*;

    fn mixed(cap: f64) -> BacktestRequest {
        let mut r = BacktestRequest::for_market(Market::Mixed);
        r.end = NaiveDate::from_ymd_opt(2026, 12, 17);
        r.params = json!({"crypto_cap": cap});
        r
    }

    /// research/16's table, from its own reference script: CAGR, Sharpe, worst drop, average
    /// crypto share and trades. Skipped where the price files aren't downloaded.
    #[test]
    fn mixed_backtest_reproduces_research_16() {
        if std::env::var("QBOT_DATA").is_err() && std::path::Path::new("../../data/prices").exists() {
            std::env::set_var("QBOT_DATA", "../../data");
        }
        if !crate::download::has_data(Market::Mixed) { eprintln!("skipped: no price data"); return; }
        let ctx = Context::load_market(Market::Mixed, None).unwrap();
        for (cap, cagr, sharpe, dd, share, trades) in [(0.3, 0.194, 1.04, -0.358, 0.12, 175), (0.5, 0.231, 1.05, -0.376, 0.20, 409)] {
            let raw = simulate_opts(&ctx, &mixed(cap), &mut Default::default(), &|_| {}, true).unwrap();
            let rf = &ctx.panel.rf[raw.start..=raw.end];
            let (m, b) = (perf(&raw.result, rf, None), perf(&raw.bench, rf, None));
            let fund = ctx.panel.col("SXR8.DE").unwrap();
            let crypto_trades = raw.result.trades.iter().filter(|t| t.ticker != "SXR8.DE").count();
            let avg = raw.result.holdings.as_ref().unwrap().iter().zip(&raw.result.days)
                .map(|(h, d)| h.iter().filter(|x| x.0 != fund).map(|x| x.1).sum::<f64>() / d.equity).sum::<f64>() / raw.result.days.len() as f64;
            println!("cap {cap}: cagr {:.4} sharpe {:.3} max drop {:.4} crypto {avg:.3} crypto trades {crypto_trades}; SXR8 {:.4} {:.3} {:.4}; {} .. {}",
                     m.cagr, m.sharpe, m.max_drawdown, b.cagr, b.sharpe, b.max_drawdown, ctx.panel.dates[raw.start], ctx.panel.dates[raw.end]);
            assert_eq!((ctx.panel.dates[raw.start].to_string(), ctx.panel.dates[raw.end].to_string()), ("2018-01-02".into(), "2026-12-17".into()));
            assert!((m.cagr - cagr).abs() < 0.0015, "cap {cap}: CAGR {}", m.cagr);
            assert!((m.sharpe - sharpe).abs() < 0.015, "cap {cap}: Sharpe {}", m.sharpe);
            assert!((m.max_drawdown - dd).abs() < 0.0015, "cap {cap}: worst drop {}", m.max_drawdown);
            assert!((avg - share).abs() < 0.006, "cap {cap}: crypto share {avg}");
            assert!((crypto_trades as i64 - trades).abs() <= 3, "cap {cap}: {crypto_trades} trades");
            assert!((b.cagr - 0.145).abs() < 0.0015 && (b.sharpe - 0.89).abs() < 0.015 && (b.max_drawdown + 0.338).abs() < 0.0015);
        }
    }
}
