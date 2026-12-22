//! Leverage rotation (LRS) on the EU panel: a trend-gated 2x S&P 500 fund, research/05 §8.
//!
//! Regime (on SPY's US adjusted close, its own sessions):
//!   sma = SMA(adjclose, 200)
//!   risk-on  after 2 consecutive closes > 1.01 * sma
//!   risk-off after 2 consecutive closes < 0.99 * sma
//!   otherwise keep the previous state; the initial state is risk-off.
//! A target at Xetra row i reads the regime at the latest SPY bar that closed before the next
//! Xetra open ([`Panel::visible`]): normally the same day's US close (22:00 CET, after Xetra's
//! 17:30 close), and fills at that next open.
//!
//! `lrs2x`: risk-on 100% DBPG.DE (Xtrackers S&P 500 2x daily, fallback XS2L.MI, the same fund
//! in Milan, when Xetra has no DBPG price); risk-off 100% XEON.DE (EUR overnight rate).
//! The 1.5x dial of the spec (50% SXR8 + 50% DBPG when risk-on) was built and dropped: its
//! costed backtest trailed SXR8 buy-and-hold (12.8% vs 14.7% CAGR, 2011-2026; NOTES.md).
//!
//! Execution caveat (NOTES.md "Phase 3 strategies: built"): the spec fills at the Xetra open
//! after the signal, but research/05's 17.9% CAGR assumed a fill at that day's Xetra close.
//! With open fills the engine makes 15.8% (2011-06..2026-12); with close fills 17.6%. On the 35
//! switch days the 2x fund moved against the switch between open and close by 0.7% on average.
//!
//! Rows: on every change of the wanted holding and at each month end (so contributions are
//! invested, as in `eu_buy_hold`).
//! The registry runs these targets as they are: the US portfolio's `index_filter` and
//! `vol_target` overlays never touch registry strategies (they live in `portfolio.rs`).
//!
//! Kill switches implemented as data checks (research/05 §8):
//!   - stale signal: the latest visible SPY bar is more than [`STALE_DAYS`] calendar days older
//!     than the Xetra row -> no new row (hold whatever is held);
//!   - data error: |daily log return| > 0.5 on a fund the row would hold, or on the SPY bar
//!     itself -> no new row that day; an SPY bar that fails the check is also skipped by the
//!     regime machine (it neither confirms nor breaks a 2-close run).
//!
//! The tracking-break and fund-termination checks need data the bot doesn't have (intraday
//! iNAV, issuer notices); they stay manual.
use super::common::{period_ends, Freq};
use super::registry::{EngineHints, StrategyCtx};
use crate::data::panel::{Panel, SignalSeries};
use crate::engine::Targets;
use anyhow::{anyhow, Result};
use std::collections::BTreeSet;

pub const SIGNAL: &str = "SPY";
pub const SMA_DAYS: usize = 200;
pub const BAND_UP: f64 = 1.01;
pub const BAND_DOWN: f64 = 0.99;
pub const CONFIRM: usize = 2;
pub const LEVERED: &str = "DBPG.DE";
pub const LEVERED_FALLBACK: &str = "XS2L.MI";
pub const CASH: &str = "XEON.DE";
/// A visible SPY bar older than this (calendar days) is stale. Five days covers a weekend plus
/// the longest joint US holiday run (Good Friday + Easter Monday is 4 days on Xetra's side).
pub const STALE_DAYS: i64 = 5;
/// |daily log return| above this is a data error, not a market move.
pub const MAX_ABS_LOG_RET: f64 = 0.5;

/// One fund at a time, no band needed (research/05 §8), fully invested.
pub const HINTS: EngineHints = EngineHints { rebalance_band: None, rebalance_band_rel: None, cash_buffer: Some(0.0), maker_fraction: None };

/// Regime per bar of `close`: true = risk-on. `ok[k] = false` marks a bar to skip (data
/// error): it neither confirms nor breaks a 2-close run, and the SMA uses the last good close
/// in its place.
pub fn regime(close: &[f64], ok: &[bool]) -> Vec<bool> {
    let mut clean = close.to_vec();
    for k in 0..clean.len() {
        if !ok[k] { clean[k] = if k > 0 { clean[k - 1] } else { f64::NAN }; }
    }
    let sma = crate::mat::rolling_mean(&clean, SMA_DAYS, SMA_DAYS);
    let mut state = false;
    let (mut ups, mut downs) = (0usize, 0usize);
    close.iter().enumerate().map(|(k, &c)| {
        if ok[k] && sma[k].is_finite() && c.is_finite() {
            if c > BAND_UP * sma[k] { ups += 1; downs = 0; }
            else if c < BAND_DOWN * sma[k] { downs += 1; ups = 0; }
            else { ups = 0; downs = 0; }
            if ups >= CONFIRM { state = true; }
            if downs >= CONFIRM { state = false; }
        }
        state
    }).collect()
}

/// Data errors: bars whose |log return| against the last good bar exceeds
/// [`MAX_ABS_LOG_RET`]. A one-day bad print flags only itself; a level that never comes back
/// (an unadjusted split, a wrong feed) keeps flagging, so trading stays halted until the data
/// is fixed.
pub fn bad_returns(x: &[f64]) -> Vec<bool> {
    let mut last = f64::NAN;
    x.iter().map(|&v| {
        if !(v.is_finite() && v > 0.0) { return false; }
        let bad = last.is_finite() && (v / last).ln().abs() > MAX_ABS_LOG_RET;
        if !bad { last = v; }
        bad
    }).collect()
}

/// The SPY regime as each Xetra row sees it: (risk-on, data usable) per row; `None` before
/// the signal series starts.
pub fn regime_by_row(p: &Panel, s: &SignalSeries) -> Vec<Option<(bool, bool)>> {
    let bad = bad_returns(&s.adjclose);
    let ok: Vec<bool> = bad.iter().map(|b| !b).collect();
    let state = regime(&s.adjclose, &ok);
    (0..p.t()).map(|i| {
        let k = p.visible(s, i)?;
        let fresh = (p.dates[i] - s.dates[k]).num_days() <= STALE_DAYS;
        Some((state[k], fresh && ok[k]))
    }).collect()
}

pub fn build(p: &Panel, _ctx: &StrategyCtx) -> Result<Targets> {
    let s = p.signal(SIGNAL).ok_or_else(|| anyhow!("{SIGNAL} signal series missing - run `qbot download --market eu`"))?;
    let need = |t: &str| p.col(t).ok_or_else(|| anyhow!("{t} has no price data in the {} panel - run `qbot download --market eu`", p.market));
    let cash = need(CASH)?;
    let lev = p.col(LEVERED);
    let fallback = p.col(LEVERED_FALLBACK);
    if lev.is_none() && fallback.is_none() { return Err(anyhow!("neither {LEVERED} nor {LEVERED_FALLBACK} has price data")); }
    let has = |c: Option<usize>, i: usize| c.filter(|&c| p.close.get(i, c).is_finite());
    let bad: Vec<Vec<bool>> = (0..p.n()).map(|c| bad_returns(p.close.col(c))).collect();
    let regime = regime_by_row(p, s);
    let month_ends: BTreeSet<usize> = period_ends(p, Freq::Month).into_iter().collect();

    let mut out = Targets::new(p.n());
    let mut last: Option<Vec<f64>> = None;
    for i in 0..p.t() {
        let Some((on, usable)) = regime[i] else { continue };
        if !usable { continue; }
        let mut row = vec![0.0; p.n()];
        if on {
            let Some(l) = has(lev, i).or_else(|| has(fallback, i)) else { continue };
            row[l] = 1.0;
        } else {
            if has(Some(cash), i).is_none() { continue; }
            row[cash] = 1.0;
        }
        // data check on everything the row holds
        if (0..p.n()).any(|c| row[c] > 0.0 && bad[c][i]) { continue; }
        if last.as_ref() != Some(&row) || month_ends.contains(&i) {
            out.set(i, row.clone());
            last = Some(row);
        }
    }
    if out.rows.is_empty() { return Err(anyhow!("lrs produced no targets: no row with both a {SIGNAL} bar and fund prices")); }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::market::Market;
    use crate::mat::Mat;
    use chrono::{Datelike, NaiveDate, Weekday};
    use std::collections::BTreeMap;
    use std::sync::Arc;

    fn ok(n: usize) -> Vec<bool> { vec![true; n] }

    /// 200 bars at 100 (SMA = 100 from bar 199), then the given path.
    fn path(tail: &[f64]) -> Vec<f64> { let mut v = vec![100.0; SMA_DAYS]; v.extend_from_slice(tail); v }

    #[test]
    fn starts_risk_off_and_needs_two_closes_beyond_the_band() {
        // before the SMA exists, and on a flat series, the state is the initial risk-off
        let flat = path(&[100.0; 10]);
        assert!(regime(&flat, &ok(flat.len())).iter().all(|s| !s));
        // one close above the upper band is not enough; two in a row are
        let x = path(&[103.0, 100.0, 103.0, 103.5, 100.5, 100.0]);
        let r = regime(&x, &ok(x.len()));
        let b = SMA_DAYS;
        assert_eq!(&r[b..], &[false, false, false, true, true, true]);
        // inside the band (0.99..1.01 x SMA) nothing changes
        assert!(r[b + 4] && r[b + 5]);
    }

    #[test]
    fn band_edges_and_switch_back() {
        // two closes just inside the upper band (1.009 x SMA) don't switch on
        let x = path(&[100.9, 100.9, 100.9]);
        assert!(regime(&x, &ok(x.len())).iter().all(|s| !s));
        // risk-on, then two closes below 0.99 x SMA switch it off; one is not enough
        let y = path(&[105.0, 105.0, 95.0, 105.0, 95.0, 94.0, 100.0]);
        let r = regime(&y, &ok(y.len()));
        let b = SMA_DAYS;
        assert_eq!(&r[b..], &[false, true, true, true, true, false, false]);
        // two closes just inside the lower band (0.991 x SMA) keep it on
        let z = path(&[105.0, 105.0, 99.2, 99.2, 99.2]);
        assert!(regime(&z, &ok(z.len()))[SMA_DAYS + 4]);
    }

    #[test]
    fn data_error_bars_neither_confirm_nor_break() {
        let x = path(&[103.0, 103.0]);
        let mut good = ok(x.len());
        good[SMA_DAYS + 1] = false;
        let r = regime(&x, &good);
        assert!(!r[SMA_DAYS + 1], "the flagged second close does not confirm");
        let y = path(&[103.0, 500.0, 103.0]);
        let mut good = ok(y.len());
        good[SMA_DAYS + 1] = false;
        assert!(regime(&y, &good)[SMA_DAYS + 2], "a skipped bar does not break the run");
        assert_eq!(bad_returns(&[100.0, 170.0, 100.0]), vec![false, true, false], "a one-day print flags itself only");
        assert_eq!(bad_returns(&[100.0, 170.0, 171.0]), vec![false, true, true], "a level that stays off keeps flagging");
        assert_eq!(bad_returns(&[100.0, 160.0]), vec![false, false], "ln 1.6 = 0.47 < 0.5");
    }

    fn d(y: i32, m: u32, dd: u32) -> NaiveDate { NaiveDate::from_ymd_opt(y, m, dd).unwrap() }

    fn weekdays(from: NaiveDate, to: NaiveDate, off: &[NaiveDate]) -> Vec<NaiveDate> {
        let mut out = Vec::new();
        let mut x = from;
        while x <= to {
            if !matches!(x.weekday(), Weekday::Sat | Weekday::Sun) && !off.contains(&x) { out.push(x); }
            x = x.succ_opt().unwrap();
        }
        out
    }

    /// Xetra panel (SXR8, DBPG, XEON) and a US SPY series whose path crosses its SMA up and
    /// down several times. US and Xetra holidays differ (Good Friday/Easter Monday, July 4,
    /// Thanksgiving, Christmas Eve/Boxing Day) so the alignment matters.
    fn eu_panel() -> (Panel, SignalSeries) {
        let (from, to) = (d(2022, 1, 3), d(2024, 12, 31));
        let us_off = [d(2022, 7, 4), d(2022, 11, 24), d(2022, 12, 26), d(2023, 4, 7), d(2023, 7, 4), d(2023, 11, 23),
                      d(2023, 12, 25), d(2024, 3, 29), d(2024, 7, 4), d(2024, 11, 28), d(2024, 12, 25)];
        let xetra_off = [d(2022, 4, 15), d(2022, 4, 18), d(2022, 12, 26), d(2023, 4, 7), d(2023, 4, 10), d(2023, 5, 1),
                         d(2023, 12, 25), d(2023, 12, 26), d(2024, 3, 29), d(2024, 4, 1), d(2024, 12, 24),
                         d(2024, 12, 25), d(2024, 12, 26), d(2024, 12, 31)];
        let ud = weekdays(from, to, &us_off);
        let xd = weekdays(from, to, &xetra_off);
        let spy: Vec<f64> = (0..ud.len()).map(|k| { let x = k as f64; 400.0 * (1.0 + 0.0003 * x + 0.12 * (x * 0.021).sin() + 0.01 * (x * 0.9).sin()) }).collect();
        let mut px = Mat::nan(xd.len(), 3);
        for k in 0..xd.len() {
            let x = k as f64;
            px.set(k, 0, 100.0 + 0.05 * x);
            px.set(k, 1, 50.0 + 0.04 * x + (x * 0.05).sin());
            px.set(k, 2, 140.0 + 0.001 * x);
        }
        let mut p = Panel::from_prices(Market::Eu, xd, vec!["SXR8.DE".into(), LEVERED.into(), CASH.into()], px);
        let s = SignalSeries { ticker: SIGNAL.into(), dates: ud, close: spy.clone(), adjclose: spy };
        p.signals = Arc::new(BTreeMap::from([(SIGNAL.to_string(), s.clone())]));
        (p, s)
    }

    fn with_signal(p: &Panel, s: SignalSeries) -> Panel {
        let mut q = p.clone();
        q.signals = Arc::new(BTreeMap::from([(SIGNAL.to_string(), s)]));
        q
    }

    #[test]
    fn never_uses_a_spy_bar_after_the_xetra_decision_time() {
        let (p, s) = eu_panel();
        let ctx = StrategyCtx::default();
        let full = build(&p, &ctx).unwrap();
        let held = |t: &Targets, i: usize| t.ffill_at(i).cloned();
        // both regimes occur, so the check below has something to bite on
        assert!(full.rows.values().any(|w| w[1] > 0.0) && full.rows.values().any(|w| w[2] > 0.0));
        for i in 0..p.t() - 1 {
            // cut SPY at the decision time of row i: drop every bar dated on or after the
            // next Xetra session, and scramble those that remain after it so any leak shows
            let next = p.dates[i + 1];
            let keep = s.dates.partition_point(|x| *x < next);
            let mut cut = s.clone();
            cut.dates.truncate(keep); cut.close.truncate(keep); cut.adjclose.truncate(keep);
            let t = build(&with_signal(&p, cut), &ctx).unwrap();
            assert_eq!(held(&full, i), held(&t, i), "row {} changes when later SPY bars are removed", p.dates[i]);
            let mut scrambled = s.clone();
            for k in keep..scrambled.adjclose.len() { scrambled.adjclose[k] = if k % 2 == 0 { 1.0 } else { 1e6 }; }
            let t2 = build(&with_signal(&p, scrambled), &ctx).unwrap();
            assert_eq!(held(&full, i), held(&t2, i), "row {} reacts to future SPY bars", p.dates[i]);
        }
        // the row before a Xetra holiday sees the US close of the holiday (it is before the next
        // Xetra open), never the US close of the session it trades in
        let i = p.date_index(d(2023, 4, 6)).unwrap(); // Thursday before Good Friday + Easter Monday
        assert_eq!(p.dates[i + 1], d(2023, 4, 11));
        assert_eq!(s.dates[p.visible(&s, i).unwrap()], d(2023, 4, 10), "US Easter Monday close, before Tuesday's Xetra open");
    }

    #[test]
    fn holdings_and_switch_rows() {
        let (p, s) = eu_panel();
        let reg = regime_by_row(&p, &s);
        let t2 = build(&p, &StrategyCtx::default()).unwrap();
        for i in 0..p.t() {
            let (on, _) = reg[i].unwrap();
            let w = t2.ffill_at(i).unwrap();
            assert_eq!(w, &if on { vec![0.0, 1.0, 0.0] } else { vec![0.0, 0.0, 1.0] }, "row {i}");
        }
        // rows only on switches and month ends
        let switches = (1..p.t()).filter(|&i| reg[i].unwrap().0 != reg[i - 1].unwrap().0).count();
        assert!(switches >= 2);
        assert!(t2.rows.len() <= switches + period_ends(&p, Freq::Month).len() + 1, "{} rows", t2.rows.len());
        // the first row is risk-off: the state starts risk-off and the SMA needs 200 bars
        assert_eq!(t2.rows.values().next().unwrap(), &vec![0.0, 0.0, 1.0]);
    }

    #[test]
    fn kill_switches_hold() {
        let (p, s) = eu_panel();
        let base = build(&p, &StrategyCtx::default()).unwrap();
        // a stale signal: SPY stops 30 sessions before the panel ends -> no rows after it goes stale
        let mut cut = s.clone();
        let keep = cut.dates.len() - 30;
        cut.dates.truncate(keep); cut.close.truncate(keep); cut.adjclose.truncate(keep);
        let last_spy = *cut.dates.last().unwrap();
        let t = build(&with_signal(&p, cut), &StrategyCtx::default()).unwrap();
        let last_row = *t.rows.keys().last().unwrap();
        assert!((p.dates[last_row] - last_spy).num_days() <= STALE_DAYS);
        assert!(base.rows.keys().last().unwrap() > &last_row);
        // a bad print in the held fund on a month-end row: that row is skipped
        let me = *period_ends(&p, Freq::Month).iter().find(|&&i| base.rows.get(&i).is_some_and(|w| w[2] == 1.0)).unwrap();
        let mut q = p.clone();
        let v = q.close.get(me, 2);
        q.close.set(me, 2, v * 3.0);
        let t = build(&q, &StrategyCtx::default()).unwrap();
        assert!(!t.rows.contains_key(&me), "row with a >0.5 log-return print is held");
        assert!(t.rows.range(me + 1..).next().is_some(), "trading resumes after the bad print");
    }

    #[test]
    fn falls_back_to_milan_listing_without_dbpg() {
        let (p, _) = eu_panel();
        let mut q = p.clone();
        q.tickers[1] = LEVERED_FALLBACK.into();
        q.index = q.tickers.iter().enumerate().map(|(i, s)| (s.clone(), i)).collect();
        let t = build(&q, &StrategyCtx::default()).unwrap();
        assert!(t.rows.values().any(|w| w[1] == 1.0), "risk-on holds XS2L.MI");
    }
}
