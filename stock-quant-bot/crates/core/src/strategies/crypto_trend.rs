//! `crypto_trend_v1`: volatility-capped trend ensemble on BTC-EUR and ETH-EUR.
//!
//! Pre-registered in research/07 §8 (variant VT-TS-ENS). Nothing here may be tuned: a change
//! to any constant below is a new trial and needs a new id.
//!
//! Per coin, on the daily 00:00 UTC EUR close P (365 bars a year):
//!   slow votes: sign(P/P[-28]-1), sign(P/P[-91]-1), sign(P/P[-182]-1), sign(P/P[-365]-1), sign(P/SMA200-1)
//!   fast votes: sign(P/P[-7]-1),  sign(P/P[-14]-1), sign(P/P[-28]-1),  sign(P/P[-56]-1),  sign(P/SMA50-1)
//!   score_x  = mean(max(vote, 0)) over a set's five votes, in [0, 1]
//!   score    = (score_slow + score_fast) / 2
//!   sigma    = sqrt(EWMA(r^2, halflife 20 bars)) * sqrt(365), r = close-to-close return
//!   w_coin   = 0.5 * score * min(1, 0.50 / sigma)        (scales down only, never levers)
//! Long-only, the rest in EUR cash; a row every bar once a coin's slow votes are defined. The no-trade band max(5%, EUR 5 / NAV) is
//! the engine's `rebalance_band` 0.05 plus the bitvavo preset's EUR 5 minimum order (see
//! [`HINTS`]); fills are all taker, as the spec's backtest assumes.
//!
//! Implementation details that follow the research code (research/07 §5, `tslib.py`), which
//! produced the reproduction targets:
//!   - a vote set with any undefined vote (not enough history) scores 0, so a coin with 56 to
//!     364 days of history trades on its fast score alone, at half weight;
//!   - sigma needs 30 returns; until then the coin's weight is 0;
//!   - the EWMA is pandas' default "adjusted" form: sum((1-a)^k r_{t-k}^2) / sum((1-a)^k).
use super::registry::{EngineHints, StrategyCtx};
use crate::data::panel::Panel;
use crate::engine::Targets;
use anyhow::{anyhow, Result};

pub const COINS: [(&str, f64); 2] = [("BTC-EUR", 0.5), ("ETH-EUR", 0.5)];
pub const SLOW: ([usize; 4], usize) = ([28, 91, 182, 365], 200);
pub const FAST: ([usize; 4], usize) = ([7, 14, 28, 56], 50);
pub const VOL_HALFLIFE: f64 = 20.0;
pub const VOL_MIN_OBS: usize = 30;
pub const VOL_TARGET: f64 = 0.50;

/// Engine settings fixed by the spec: 5% absolute band, no relative band, fully invested
/// (no cash buffer), every fill a taker fill.
pub const HINTS: EngineHints = EngineHints {
    rebalance_band: Some(0.05), rebalance_band_rel: Some(0.0), cash_buffer: Some(0.0), maker_fraction: Some(0.0),
    ..EngineHints::NONE
};

pub fn build(p: &Panel, _ctx: &StrategyCtx) -> Result<Targets> {
    let cols: Vec<(usize, f64)> = COINS.iter()
        .map(|(t, w)| p.col(t).map(|c| (c, *w)).ok_or_else(|| anyhow!("{t} has no price data in the {} panel", p.market)))
        .collect::<Result<_>>()?;
    let ann = p.periods_per_year.sqrt();
    let weights: Vec<(usize, Vec<f64>)> = cols.iter().map(|&(c, sleeve)| {
        let px = p.close.col(c);
        let score = coin_score(px);
        let vol = ewma_vol(px, VOL_HALFLIFE, VOL_MIN_OBS);
        let w = (0..px.len()).map(|i| {
            let scale = (VOL_TARGET / (vol[i] * ann)).min(1.0);
            if scale.is_finite() { sleeve * score[i] * scale } else { 0.0 }
        }).collect();
        (c, w)
    }).collect();
    // The track record starts once one coin's full (slow) vote set is defined; before that the
    // strategy is warming up, and rows there would start the backtest in cash while the
    // benchmark is invested. (Research's 2017-07 window starts after this point.)
    let start = cols.iter()
        .filter_map(|&(c, _)| vote_score(p.close.col(c), &SLOW.0, SLOW.1).iter().position(Option::is_some))
        .min()
        .unwrap_or(p.t());
    let mut out = Targets::new(p.n());
    for i in start..p.t() {
        let mut row = vec![0.0; p.n()];
        for (c, w) in &weights { row[*c] = w[i]; }
        out.set(i, row);
    }
    Ok(out)
}

/// (slow + fast) / 2 per bar; an undefined vote set counts as 0.
pub fn coin_score(px: &[f64]) -> Vec<f64> {
    let slow = vote_score(px, &SLOW.0, SLOW.1);
    let fast = vote_score(px, &FAST.0, FAST.1);
    slow.iter().zip(&fast).map(|(s, f)| (s.unwrap_or(0.0) + f.unwrap_or(0.0)) / 2.0).collect()
}

/// Share of positive votes among sign(P/P[-L]-1) for each lookback L and sign(P/SMA(n)-1);
/// `None` where any vote is undefined.
pub fn vote_score(px: &[f64], looks: &[usize], sma_n: usize) -> Vec<Option<f64>> {
    let sma = crate::mat::rolling_mean(px, sma_n, sma_n);
    (0..px.len()).map(|i| {
        let p = px[i];
        if !(p.is_finite() && p > 0.0) || !sma[i].is_finite() { return None; }
        let mut pos = 0usize;
        for &l in looks {
            let q = *px.get(i.checked_sub(l)?)?;
            if !(q.is_finite() && q > 0.0) { return None; }
            if p / q - 1.0 > 0.0 { pos += 1; }
        }
        if p / sma[i] - 1.0 > 0.0 { pos += 1; }
        Some(pos as f64 / (looks.len() + 1) as f64)
    }).collect()
}

/// Daily (not annualised) EWMA volatility of close-to-close returns: sqrt of the adjusted EWMA
/// of r^2 with the given half-life; NaN until `min_obs` returns have been seen.
pub fn ewma_vol(px: &[f64], halflife: f64, min_obs: usize) -> Vec<f64> {
    let decay = 0.5f64.powf(1.0 / halflife); // 1 - alpha
    let (mut num, mut den, mut seen) = (0.0, 0.0, 0usize);
    let mut out = vec![f64::NAN; px.len()];
    for i in 1..px.len() {
        let r = px[i] / px[i - 1] - 1.0;
        if r.is_finite() {
            num = num * decay + r * r;
            den = den * decay + 1.0;
            seen += 1;
        } else if seen > 0 {
            // pandas (ignore_na=False) keeps decaying across a gap
            num *= decay;
            den *= decay;
        }
        if seen >= min_obs { out[i] = (num / den).sqrt(); }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::market::Market;
    use crate::mat::Mat;
    use chrono::NaiveDate;

    fn panel(t: usize) -> Panel {
        let d0 = NaiveDate::from_ymd_opt(2020, 1, 1).unwrap();
        let dates: Vec<NaiveDate> = (0..t).map(|k| d0 + chrono::Days::new(k as u64)).collect();
        let mut px = Mat::nan(t, 2);
        for k in 0..t {
            let x = k as f64;
            px.set(k, 0, 10_000.0 * (1.0 + 0.002 * x + 0.25 * (x * 0.031).sin() + 0.05 * (x * 0.7).sin()));
            // ETH lists 100 days later
            if k >= 100 { px.set(k, 1, 300.0 * (1.0 + 0.001 * x + 0.35 * (x * 0.017 + 1.0).cos() + 0.08 * (x * 1.3).sin())); }
        }
        Panel::from_prices(Market::Crypto, dates, vec!["BTC-EUR".into(), "ETH-EUR".into()], px)
    }

    fn truncate(p: &Panel, rows: usize) -> Panel {
        let mut px = Mat::nan(rows, p.n());
        for c in 0..p.n() { for r in 0..rows { px.set(r, c, p.close.get(r, c)); } }
        Panel::from_prices(p.market, p.dates[..rows].to_vec(), p.tickers.clone(), px)
    }

    #[test]
    fn targets_at_bar_i_use_only_data_up_to_i() {
        let p = panel(900);
        let full = build(&p, &StrategyCtx::default()).unwrap();
        for i in [0, 40, 99, 160, 365, 366, 500, 700, 899] {
            let cut = build(&truncate(&p, i + 1), &StrategyCtx::default()).unwrap();
            let want: Vec<usize> = full.rows.keys().copied().filter(|&k| k <= i).collect();
            assert_eq!(cut.rows.keys().copied().collect::<Vec<_>>(), want, "rows present differ when the panel stops at {i}");
            for k in want {
                let (a, b) = (&full.rows[&k], &cut.rows[&k]);
                assert!(a.iter().zip(b).all(|(x, y)| (x - y).abs() < 1e-12), "bar {k} differs when the panel stops at {i}");
            }
        }
        // the panel moves the weights: something is held at some point, and both coins trade
        assert!(full.rows.values().any(|w| w[0] > 0.0) && full.rows.values().any(|w| w[1] > 0.0));
    }

    #[test]
    fn weights_follow_the_spec() {
        let p = panel(900);
        let tg = build(&p, &StrategyCtx::default()).unwrap();
        for (i, w) in &tg.rows {
            assert!(w.iter().all(|x| (0.0..=0.5 + 1e-12).contains(x)), "row {i}: {w:?}");
            assert!(w.iter().sum::<f64>() <= 1.0 + 1e-12);
        }
        // ETH (listed at bar 100) has no weight before its fast set is defined (56 bars) and
        // 30 returns of vol history
        assert!((0..156).all(|i| tg.rows.get(&i).is_none_or(|w| w[1] == 0.0)));
        // rows start once BTC's slow set is defined (365 bars), not during the warm-up
        assert_eq!(tg.rows.keys().next(), Some(&365));
        // a steady uptrend with tiny volatility gets the full sleeve weight
        let t = 400;
        let d0 = NaiveDate::from_ymd_opt(2020, 1, 1).unwrap();
        let dates: Vec<NaiveDate> = (0..t).map(|k| d0 + chrono::Days::new(k as u64)).collect();
        let mut px = Mat::nan(t, 2);
        for k in 0..t { px.set(k, 0, 100.0 * 1.001f64.powi(k as i32)); px.set(k, 1, 100.0 * 0.999f64.powi(k as i32)); }
        let q = Panel::from_prices(Market::Crypto, dates, vec!["BTC-EUR".into(), "ETH-EUR".into()], px);
        let tq = build(&q, &StrategyCtx::default()).unwrap();
        assert!((tq.rows[&399][0] - 0.5).abs() < 1e-12, "all ten votes up, vol 2%/yr -> 0.5");
        assert_eq!(tq.rows[&399][1], 0.0, "all votes down -> flat");
        // between 56 and 364 bars only the fast set counts, at half weight (that is how a coin
        // listed later, like ETH, enters); the strategy itself only emits rows from bar 365
        assert!((coin_score(q.close.col(0))[200] - 0.5).abs() < 1e-12);
        assert!(!tq.rows.contains_key(&200));
    }

    #[test]
    fn ewma_matches_pandas_adjusted_form() {
        // pandas: (pd.Series(r)**2).ewm(halflife=20, min_periods=3).mean() ** 0.5
        let px = [100.0, 101.0, 99.0, 102.0, 102.0, 100.0];
        let v = ewma_vol(&px, 20.0, 3);
        let a = 1.0 - 0.5f64.powf(1.0 / 20.0);
        let r: Vec<f64> = px.windows(2).map(|w| w[1] / w[0] - 1.0).collect();
        let manual = |n: usize| {
            let (mut num, mut den) = (0.0, 0.0);
            for k in 0..n { let wt = (1.0 - a).powi((n - 1 - k) as i32); num += wt * r[k] * r[k]; den += wt; }
            (num / den).sqrt()
        };
        assert!(v[1].is_nan() && v[2].is_nan());
        for (i, n) in [(3, 3), (4, 4), (5, 5)] { assert!((v[i] - manual(n)).abs() < 1e-15, "bar {i}"); }
    }
}
