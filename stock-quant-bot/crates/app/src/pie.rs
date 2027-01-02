//! The `pie` block of a pie backtest result (strategy `pie`, see `qbot_core::strategies::pie`).
//!
//! * holdings: normalised weight, first price date, money gained and share of the gain;
//! * concentration: share of the gain from the top 1 and top 3 holdings;
//! * comparison: the pie, SPY and QQQ (Nasdaq-100) over the same dates with the same costs,
//!   for the full run and, when it starts earlier, from 2022-01-01 (the 2022 tech fall);
//! * calendar-year returns of all three;
//! * the hindsight warning.
//!
//! Gain per holding (money): its final value, minus what was paid for it, plus what its sales
//! brought in (fees and spread included, so each holding carries its own trading costs), plus
//! the dividends it paid while held (after withholding). The rest of the account's gain (cash
//! interest, fixed fees, taxes) is reported as `other`.
use anyhow::Result;
use chrono::{Datelike, NaiveDate};
use qbot_core::engine::{run_backtest, BacktestResult, Targets};
use qbot_core::strategies::{pie, portfolio::SleeveCache, registry};
use qbot_stats::metrics;
use serde_json::{json, Value};
use std::collections::BTreeMap;

use crate::report::{f, perf, simulate, BacktestRequest, Context, Raw};

pub const HINDSIGHT_TEXT: &str = "Hindsight warning: a pie built today from stocks that have done well, then tested over the years in which they did well, looks better than anything an investor could have picked at the time. Read this result as a record of what these stocks did, not as evidence that the pie will beat the index from here. The run from 2022, which includes the 2022 tech fall, is a fairer test, and even it is flattered by knowing which companies came out on top.";

const SPLIT_YEAR: (i32, u32, u32) = (2022, 1, 1);

/// Build the block and the notes to add to the result.
pub fn block(ctx: &Context, req: &BacktestRequest, raw: &Raw, cache: &mut SleeveCache) -> Result<(Value, Vec<String>)> {
    let p = &ctx.panel;
    let spec = pie::parse(&req.params)?;
    let mut notes = Vec::new();
    let (start, end) = (raw.start, raw.end);
    let firsts = pie::first_dates(p, &spec);
    let all_from = firsts.iter().map(|(_, d)| *d).collect::<Option<Vec<_>>>().and_then(|v| v.into_iter().max());

    // ---- gain per holding
    let res = &raw.result;
    let gains = holding_gains(ctx, res, start, req.dividend_withholding.clamp(0.0, 1.0));
    let paid_in = req.capital + res.contributions();
    let final_eq = res.days.last().map_or(0.0, |d| d.equity);
    let total_gain = final_eq - paid_in;
    let sum_gain: f64 = spec.holdings.iter().map(|(t, _)| gains.get(t).map_or(0.0, |g| g.gain)).sum();
    let final_total: f64 = res.positions.iter().map(|x| x.value).sum();
    let mut holdings: Vec<Value> = spec.holdings.iter().zip(&firsts).map(|((t, w), (_, first))| {
        let g = gains.get(t).cloned().unwrap_or_default();
        let fv = res.positions.iter().find(|x| &x.ticker == t).map_or(0.0, |x| x.value);
        let late = first.is_some_and(|d| d > p.dates[start]);
        json!({
            "ticker": t, "weight": f(*w), "first_date": first.map(|d| d.to_string()),
            "listed_after_start": late,
            "gain": f(g.gain), "contribution": f(g.gain / paid_in),
            "share_of_gain": if sum_gain > 0.0 { f(g.gain / sum_gain) } else { Value::Null },
            "dividends": f(g.dividends), "costs": f(g.costs),
            "final_value": f(fv), "final_weight": if final_total > 0.0 { f(fv / final_total) } else { Value::Null },
        })
    }).collect();
    holdings.sort_by(|a, b| b["gain"].as_f64().unwrap_or(f64::MIN).total_cmp(&a["gain"].as_f64().unwrap_or(f64::MIN)));
    let top = |k: usize| -> Value {
        let tickers: Vec<&str> = holdings.iter().take(k).filter_map(|h| h["ticker"].as_str()).collect();
        let g: f64 = holdings.iter().take(k).filter_map(|h| h["gain"].as_f64()).sum();
        json!({"tickers": tickers, "gain": f(g), "share": if sum_gain > 0.0 { f(g / sum_gain) } else { Value::Null }})
    };
    let concentration = json!({
        "top1": top(1), "top3": top(3), "holdings_gain": f(sum_gain), "total_gain": f(total_gain),
        "other": f(total_gain - sum_gain),
        "basis": if sum_gain > 0.0 { "share of the gain made by all holdings together" } else { "the holdings lost money in total, so shares of the gain are not defined" },
    });

    // ---- comparisons
    let rf = &p.rf[start..=end];
    let qqq = hold_run(ctx, req, "QQQ", start, end)?;
    if qqq.is_none() { notes.push("QQQ.csv is missing, so the Nasdaq-100 comparison is left out (run `qbot download --tickers QQQ`).".into()); }
    let full = json!({
        "start": p.dates[start].to_string(), "end": p.dates[end].to_string(),
        "pie": stats(res, rf), "spy": stats(&raw.bench, rf), "qqq": qqq.as_ref().map(|q| stats(q, rf)),
    });
    let split = NaiveDate::from_ymd_opt(SPLIT_YEAR.0, SPLIT_YEAR.1, SPLIT_YEAR.2).unwrap();
    let since_2022 = if p.dates[start] < split && p.dates[end] > split + chrono::Duration::days(60) {
        let r2 = BacktestRequest { start: split, ..req.clone() };
        let raw2 = simulate(ctx, &r2, cache)?;
        let rf2 = &p.rf[raw2.start..=raw2.end];
        let q2 = hold_run(ctx, req, "QQQ", raw2.start, raw2.end)?;
        json!({
            "start": p.dates[raw2.start].to_string(), "end": p.dates[raw2.end].to_string(),
            "pie": stats(&raw2.result, rf2), "spy": stats(&raw2.bench, rf2), "qqq": q2.as_ref().map(|q| stats(q, rf2)),
        })
    } else { Value::Null };

    // ---- calendar years (first and last may be partial)
    let dates = res.dates();
    let yrs: Vec<i32> = dates.iter().map(|d| d.year()).collect();
    let ann = |r: &BacktestResult| -> BTreeMap<i32, f64> { metrics::annual_returns(&yrs, &r.nav()).into_iter().collect() };
    let (ap, asp) = (ann(res), ann(&raw.bench));
    let aq = qqq.as_ref().map(&ann);
    let (y0, y1) = (dates[0], *dates.last().unwrap());
    let annual: Vec<Value> = ap.iter().map(|(y, v)| json!({
        "year": y, "pie": f(*v), "spy": f(*asp.get(y).unwrap_or(&f64::NAN)),
        "qqq": aq.as_ref().map(|a| f(*a.get(y).unwrap_or(&f64::NAN))),
        "partial": (*y == y0.year() && (y0.month(), y0.day()) > (1, 7)) || (*y == y1.year() && (y1.month(), y1.day()) < (12, 20)),
    })).collect();

    // ---- notes
    notes.insert(0, HINDSIGHT_TEXT.to_string());
    let late: Vec<String> = firsts.iter().filter(|(_, d)| d.is_some_and(|d| d > p.dates[start])).map(|(t, d)| format!("{t} ({})", d.unwrap())).collect();
    if !late.is_empty() {
        notes.push(format!("Not every holding existed at the start: {}. Until each one has a price its weight goes to the others; it is bought at the first open after it lists. All holdings exist from {}.",
                           late.join(", "), all_from.map_or("n/a".into(), |d| d.to_string())));
    }
    if spec.rebalance == pie::Rebalance::Drift && req.monthly_contribution > 0.0 {
        notes.push("Deposits go to the holdings below their target weight, split in proportion to how far below they are (Trading 212 fills the most underweight slices first; this is an approximation).".into());
    }
    if let Some(q) = &qqq {
        let (mp, mq) = (perf(res, rf, None), perf(q, rf, None));
        notes.push(format!("Over the same dates QQQ (Nasdaq-100) made {:.1}% a year against the pie's {:.1}%: a tech-heavy pie should be judged against tech, not only against the S&P 500.", mq.cagr * 100.0, mp.cagr * 100.0));
    }
    let block = json!({
        "rebalance": spec.rebalance.id(),
        "holdings": holdings,
        "all_listed_from": all_from.map(|d| d.to_string()),
        "concentration": concentration,
        "comparison": {"full": full, "since_2022": since_2022},
        "annual": annual,
        "hindsight_warning": true,
        "hindsight_text": HINDSIGHT_TEXT,
        "costs_modelled": costs_text(&req.broker),
    });
    Ok((block, notes))
}

fn costs_text(broker: &str) -> String {
    if broker == "trading212_usd" {
        "Trading 212, EUR account: no commission, 0.15% currency conversion on every buy and sell, half the bid-ask spread by liquidity plus 2 bp slippage, SEC and FINRA fees on sales, fractional shares. Results are in US dollars; EUR/USD moves are not included.".into()
    } else {
        format!("Broker preset {broker}: see the cost table.")
    }
}

#[derive(Clone, Default)]
struct Gain { gain: f64, dividends: f64, costs: f64 }

/// Money gained per ticker over the run (needs `result.holdings`).
fn holding_gains(ctx: &Context, res: &BacktestResult, start: usize, wh: f64) -> BTreeMap<String, Gain> {
    let p = &ctx.panel;
    let mut out: BTreeMap<String, Gain> = BTreeMap::new();
    for tr in &res.trades {
        let g = out.entry(tr.ticker.clone()).or_default();
        g.gain += -tr.notional - tr.commission - tr.fees;
        g.costs += tr.commission + tr.fees + tr.slippage;
    }
    for pos in &res.positions { out.entry(pos.ticker.clone()).or_default().gain += pos.value; }
    if let Some(hold) = &res.holdings {
        for k in 1..hold.len() {
            let i = start + k;
            for &(c, v) in &hold[k - 1] {
                let px = p.raw_close.get(i - 1, c);
                let dv = p.raw_div.get(i, c);
                if !(px > 0.0 && dv > 0.0 && v > 0.0) { continue; }
                let sp = p.split.get(i, c);
                let sh = v / px * if sp.is_finite() && sp > 0.0 { sp } else { 1.0 };
                let d = sh * dv * (1.0 - wh);
                let g = out.entry(p.tickers[c].clone()).or_default();
                g.gain += d;
                g.dividends += d;
            }
        }
    }
    out
}

/// Holding `ticker` from `start` to `end` with the request's costs, re-issued monthly like the
/// SPY benchmark (None if the ticker has no data).
fn hold_run(ctx: &Context, req: &BacktestRequest, ticker: &str, start: usize, end: usize) -> Result<Option<BacktestResult>> {
    let p = &ctx.panel;
    if p.col(ticker).is_none() { return Ok(None); }
    let Ok(all) = registry::hold_fixed(p, &[(ticker, 1.0)]) else { return Ok(None) };
    let mut cfg = req.engine_config()?;
    cfg.cash_like_col = ctx.market.cash_proxy().and_then(|t| p.col(t));
    let mut tg = Targets::new(p.n());
    for (i, w) in all.rows.iter() { if *i >= start.saturating_sub(1) { tg.set(*i, w.clone()); } }
    let Some(first) = all.rows.values().next().cloned() else { return Ok(None) };
    if *all.rows.keys().next().unwrap() >= start { return Ok(None); } // not listed for the whole run
    tg.set(start - 1, first);
    Ok(Some(run_backtest(p, &ctx.liq, &tg, &cfg, start, end, false)))
}

fn stats(r: &BacktestResult, rf: &[f64]) -> Value {
    let m = perf(r, rf, None);
    json!({"cagr": f(m.cagr), "sharpe": f(m.sharpe), "max_drawdown": f(m.max_drawdown), "worst_year": f(m.worst_year),
           "best_year": f(m.best_year), "total_return": f(m.total_return), "vol": f(m.vol), "final_equity": f(m.final_equity)})
}

#[cfg(test)]
mod tests {
    use super::*;
    use qbot_core::market::Market;

    /// On the real data: gains per holding add up to the account's gain, PLTR's late listing
    /// is reported, and SPY, QQQ and the from-2022 run are there.
    #[test]
    fn pie_result_block() {
        if std::env::var("QBOT_DATA").is_err() && std::path::Path::new("../../data/prices").exists() {
            std::env::set_var("QBOT_DATA", "../../data");
        }
        let Ok(ctx) = Context::load_market(Market::Us, None) else { eprintln!("no data; skipped"); return };
        if ctx.panel.col("PLTR").is_none() { eprintln!("no PLTR; skipped"); return; }
        let req = BacktestRequest {
            strategy: Some("pie".into()), broker: "trading212_usd".into(), capital: 10_000.0, monthly_contribution: 100.0,
            start: NaiveDate::from_ymd_opt(2019, 1, 1).unwrap(),
            params: json!({"holdings": {"MSFT": 0.5, "PLTR": 0.25, "SPY": 0.25}}), ..Default::default()
        };
        let out = crate::report::run(&ctx, &req, &mut Default::default(), &|_| {}).unwrap();
        let pie = out.pie.expect("pie block");
        assert_eq!(pie["hindsight_warning"], true);
        let c = &pie["concentration"];
        let total = c["total_gain"].as_f64().unwrap();
        assert!(c["other"].as_f64().unwrap().abs() < 1e-6 * total.abs().max(1.0) + 1.0, "gains reconcile: {c}");
        let pltr = pie["holdings"].as_array().unwrap().iter().find(|h| h["ticker"] == "PLTR").unwrap();
        assert_eq!(pltr["listed_after_start"], true);
        assert_eq!(pie["all_listed_from"], pltr["first_date"]);
        assert!(pie["comparison"]["full"]["qqq"]["cagr"].is_number() || ctx.panel.col("QQQ").is_none());
        assert_eq!(pie["comparison"]["since_2022"]["start"].as_str().map(|s| &s[..4]), Some("2022"));
        assert!(out.notes.iter().any(|n| n.starts_with("Hindsight warning")));
        assert!(out.costs["fx_fee"].as_f64().unwrap() > 0.0);
    }
}
