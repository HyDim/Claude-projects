//! `crypto_over_sp500`: `crypto_trend_v1` on part of the account, the S&P 500 fund on the rest
//! (research/16). **It failed the project's own pass bar and is for paper testing only.**
//!
//! The signal is [`super::crypto_trend`]'s, untouched: that strategy runs on the 7-day crypto
//! panel linked to the mixed panel, and each coin's weight is multiplied by the cap. The fund
//! gets the rest.
//!
//! Timing: the target on row i uses the last crypto bar dated before the next Xetra session, i.e.
//! the 00:00 UTC close that morning, and fills at that session's close. A crypto price "at the
//! Xetra close" is the close of the crypto bar with the same date (00:00 UTC that night), as in
//! the research. A coin trades only when its target is over 5% of the account away from the
//! holding or drops to zero; the fund takes what is left (`engine::residual_orders`).
//!
//! The caps are the two that research/16 tested. Any other number is a new trial.
use super::crypto_trend;
use super::registry::{EngineHints, StrategyCtx};
use crate::data::panel::Panel;
use crate::engine::{Execution, Targets};
use anyhow::{anyhow, Result};
use serde_json::Value;

pub const FUND: &str = "SXR8.DE";
pub const DEFAULT_CAP: f64 = 0.30;
pub const CAPS: [f64; 2] = [0.30, 0.50];

/// Shown wherever the strategy is offered or followed.
pub const VERDICT: &str = "This strategy failed our own test. From 2018 to 2026 the main version (up to 50% crypto) beat the S&P 500 fund in only 2 of 4 periods, and most of its lead came from 2020 and 2021. Use it for paper testing, not for real money.";

pub const HINTS: EngineHints = EngineHints { execution: Some(Execution::Close), residual: Some(FUND), ..crypto_trend::HINTS };

/// The crypto cap in `params` (`{"crypto_cap": 0.3}`), 30% when absent.
pub fn cap(params: &Value) -> Result<f64> {
    let v = match params {
        Value::Null => return Ok(DEFAULT_CAP),
        Value::Object(o) => match o.get("crypto_cap") { None => return Ok(DEFAULT_CAP), Some(v) => v },
        _ => return Err(anyhow!("params must be an object like {{\"crypto_cap\": 0.3}}")),
    };
    v.as_f64().and_then(|x| CAPS.into_iter().find(|c| (c - x).abs() < 1e-9))
        .ok_or_else(|| anyhow!("the crypto cap can be 0.3 or 0.5 (the two that were tested), not {v}"))
}

pub fn check_params(params: &Value) -> Result<EngineHints> { cap(params).map(|_| EngineHints::NONE) }

pub fn build(p: &Panel, ctx: &StrategyCtx) -> Result<Targets> {
    let cap = cap(&ctx.params)?;
    let crypto = p.linked.as_deref().ok_or_else(|| anyhow!("no crypto prices next to the {} panel", p.market))?;
    let fund = p.col(FUND).ok_or_else(|| anyhow!("{FUND} has no price data - run `qbot download --market eu`"))?;
    let signal = crypto_trend::build(crypto, ctx)?;
    let cols: Vec<Option<usize>> = crypto.tickers.iter().map(|t| p.col(t)).collect();
    let mut out = Targets::new(p.n());
    for i in 0..p.t() {
        let Some(w) = p.visible_in(&crypto.dates, i).and_then(|k| signal.rows.get(&k)) else { continue };
        let mut row = vec![0.0; p.n()];
        for (c, x) in cols.iter().zip(w) { if let Some(c) = c { row[*c] = cap * x; } }
        row[fund] = 1.0 - row.iter().sum::<f64>();
        out.set(i, row);
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::market::Market;
    use crate::mat::Mat;
    use chrono::{Datelike, Days, NaiveDate};
    use serde_json::json;

    /// `days` calendar days of crypto, and the fund on the weekdays up to `last`.
    fn panel(days: usize, last: NaiveDate, next: NaiveDate) -> Panel {
        let d0 = NaiveDate::from_ymd_opt(2020, 1, 1).unwrap();
        let all: Vec<NaiveDate> = (0..days).map(|k| d0 + Days::new(k as u64)).collect();
        let mut px = Mat::nan(days, 2);
        for k in 0..days {
            let x = k as f64;
            px.set(k, 0, 10_000.0 * (1.0 + 0.002 * x + 0.25 * (x * 0.031).sin() + 0.05 * (x * 0.7).sin()));
            px.set(k, 1, 300.0 * (1.0 + 0.001 * x + 0.35 * (x * 0.017 + 1.0).cos() + 0.08 * (x * 1.3).sin()));
        }
        let crypto = Panel::from_prices(Market::Crypto, all.clone(), vec!["BTC-EUR".into(), "ETH-EUR".into()], px);
        let xetra: Vec<NaiveDate> = all.into_iter().filter(|d| d.weekday().number_from_monday() <= 5 && *d <= last).collect();
        let n = xetra.len();
        let mut p = Panel::from_prices(Market::Mixed, xetra, vec![FUND.into()], Mat::new(n, 1, 100.0)).link(crypto);
        p.next_session = Some(next);
        p
    }
    fn d(s: &str) -> NaiveDate { s.parse().unwrap() }

    /// Each row is crypto_trend_v1's own row for the crypto bar dated the day before the next
    /// session (Sunday's for a Monday), times the cap; the fund has the rest.
    #[test]
    fn rows_are_the_capped_crypto_signal_of_the_day_before() {
        let p = panel(800, d("2022-03-04"), d("2022-03-07")); // Friday, then Monday
        let crypto = p.linked.clone().unwrap();
        let signal = crypto_trend::build(&crypto, &StrategyCtx::default()).unwrap();
        for cap in CAPS {
            let ctx = StrategyCtx { params: json!({"crypto_cap": cap}), ..Default::default() };
            let out = build(&p, &ctx).unwrap();
            assert!(out.rows.len() > 250);
            let mut held = 0;
            for (&i, w) in &out.rows {
                let next = p.dates.get(i + 1).copied().unwrap_or(d("2022-03-07"));
                let want = &signal.rows[&crypto.date_index(next - Days::new(1)).unwrap()];
                assert!((w[1] - cap * want[0]).abs() < 1e-12 && (w[2] - cap * want[1]).abs() < 1e-12, "row {i}");
                assert!((w.iter().sum::<f64>() - 1.0).abs() < 1e-12 && w[0] >= 1.0 - cap - 1e-12);
                held += (w[1] + w[2] > 0.0) as usize;
            }
            assert!(held > 50, "the test path should hold crypto at times");
        }
    }

    /// Later crypto bars (the panel links all of them) never change a row.
    #[test]
    fn later_crypto_bars_do_not_change_the_targets() {
        let (last, next) = (d("2022-03-04"), d("2022-03-07"));
        let known = (next - d("2020-01-01")).num_days() as usize; // bars dated up to Sunday
        let (a, b) = (build(&panel(known, last, next), &StrategyCtx::default()).unwrap(),
                      build(&panel(known + 60, last, next), &StrategyCtx::default()).unwrap());
        assert_eq!(a.rows, b.rows);
    }

    #[test]
    fn only_the_two_tested_caps_are_accepted() {
        assert_eq!(cap(&Value::Null).unwrap(), 0.3);
        assert_eq!(cap(&json!({})).unwrap(), 0.3);
        assert_eq!(cap(&json!({"crypto_cap": 0.5})).unwrap(), 0.5);
        for bad in [json!({"crypto_cap": 0.4}), json!({"crypto_cap": 1.0}), json!({"crypto_cap": "0.3"}), json!({"crypto_cap": null}), json!(0.3)] {
            assert!(check_params(&bad).is_err(), "{bad}");
        }
    }
}
