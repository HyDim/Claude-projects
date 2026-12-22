//! A user-defined fixed-weight basket ("pie", as Trading 212 calls them), US market.
//!
//! Params (request `params`): `{"holdings": {"NVDA": 0.2, "MSFT": 0.15, ...}, "rebalance": "drift"}`.
//! Weights are normalised to sum to 1; empty, zero, negative or non-numeric weights and
//! malformed tickers are refused.
//!
//! The pie holds exactly what the user chose: no index membership, price or liquidity filter,
//! and no overlays (registry strategies never pass through `portfolio::build_targets`).
//!
//! Rebalancing (`rebalance`):
//!   * `drift` (default, how a Trading 212 pie behaves when you never press "rebalance"): buy the
//!     target weights once, then let them drift. Every month end the targets are re-issued with
//!     an effectively infinite relative no-trade band ([`hints`]), so nothing is sold; the
//!     engine's cash-deployment rule then spends idle cash (monthly contributions, dividends)
//!     on the holdings that are below target, in proportion to how far below they are. Trading
//!     212 sends deposits to the most underweight slices first; the pro-rata split is an
//!     approximation of that.
//!   * `monthly`: back to the target weights at every month end (no band).
//!   * `none`: buy once and never trade again; contributions and dividends stay in cash.
//!
//! Late listings: on a day a holding has no price yet (PLTR before 2020-09-30, say) its weight
//! goes to the others pro rata. On the first day it has a close, a target row is issued and
//! the pie buys it at the next open, funded by trimming the other holdings in proportion to
//! how far they are above their new targets (in every mode: this is the moment the slice is
//! added to the pie). A row at bar i depends only on which holdings have a close at bar i
//! and on the calendar, never on later prices.
use super::common::{period_ends, Freq};
use super::registry::{EngineHints, StrategyCtx};
use crate::data::panel::Panel;
use crate::engine::Targets;
use anyhow::{anyhow, Result};
use chrono::NaiveDate;
use serde_json::Value;

/// Most holdings in one pie (Trading 212 allows 50 slices).
pub const MAX_HOLDINGS: usize = 50;
/// Relative no-trade band used to mean "never sell to rebalance".
const NO_REBALANCE_BAND: f64 = 1e6;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Rebalance { Drift, Monthly, None }

impl Rebalance {
    pub fn id(self) -> &'static str {
        match self { Rebalance::Drift => "drift", Rebalance::Monthly => "monthly", Rebalance::None => "none" }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct PieSpec {
    /// (ticker, weight) in the order given, weights summing to 1.
    pub holdings: Vec<(String, f64)>,
    pub rebalance: Rebalance,
}

/// Check and normalise one ticker: 1-10 characters, letters, digits, '.' and '-', starting with
/// a letter or digit (so nothing like `../x` or `..` can reach Yahoo or the file system).
/// Returned upper-case.
pub fn valid_ticker(s: &str) -> Result<String> {
    let t = s.trim().to_ascii_uppercase();
    if t.is_empty() { return Err(anyhow!("a ticker is empty")); }
    if t.len() > 10 { return Err(anyhow!("ticker '{}' is longer than 10 characters", short(&t))); }
    if !t.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-') {
        return Err(anyhow!("ticker '{}' may only contain letters, digits, '.' and '-'", short(&t)));
    }
    if !t.chars().next().is_some_and(|c| c.is_ascii_alphanumeric()) {
        return Err(anyhow!("ticker '{t}' must start with a letter or digit"));
    }
    Ok(t)
}

fn short(s: &str) -> String { s.chars().take(16).collect() }

/// Parse and validate the request's params.
pub fn parse(params: &Value) -> Result<PieSpec> {
    let obj = params.get("holdings").ok_or_else(|| anyhow!("a pie needs holdings: give params.holdings as {{\"TICKER\": weight, ...}}"))?;
    let map = obj.as_object().ok_or_else(|| anyhow!("params.holdings must be an object like {{\"NVDA\": 0.2, \"MSFT\": 0.15}}"))?;
    if map.is_empty() { return Err(anyhow!("the pie is empty: add at least one holding")); }
    if map.len() > MAX_HOLDINGS { return Err(anyhow!("a pie can hold at most {MAX_HOLDINGS} stocks ({} given)", map.len())); }
    let mut holdings: Vec<(String, f64)> = Vec::with_capacity(map.len());
    for (k, v) in map {
        let t = valid_ticker(k)?;
        let w = v.as_f64().ok_or_else(|| anyhow!("the weight of {t} must be a number"))?;
        if !w.is_finite() || w < 0.0 { return Err(anyhow!("the weight of {t} can't be negative")); }
        if w == 0.0 { return Err(anyhow!("the weight of {t} is zero: remove it or give it a weight")); }
        if holdings.iter().any(|(x, _)| *x == t) { return Err(anyhow!("{t} appears twice in the pie")); }
        holdings.push((t, w));
    }
    let total: f64 = holdings.iter().map(|h| h.1).sum();
    if !(total.is_finite() && total > 0.0) { return Err(anyhow!("the weights must add up to more than zero")); }
    for h in holdings.iter_mut() { h.1 /= total; }
    let rebalance = match params.get("rebalance").map(|v| v.as_str()) {
        None | Some(Some("drift")) => Rebalance::Drift,
        Some(Some("monthly")) => Rebalance::Monthly,
        Some(Some("none")) => Rebalance::None,
        _ => return Err(anyhow!("rebalance must be \"drift\", \"monthly\" or \"none\"")),
    };
    Ok(PieSpec { holdings, rebalance })
}

/// Tickers of the pie that have no column (no price file) in the panel.
pub fn missing(p: &Panel, spec: &PieSpec) -> Vec<String> {
    spec.holdings.iter().filter(|(t, _)| p.col(t).is_none()).map(|(t, _)| t.clone()).collect()
}

/// The error a backtest gives when price files are missing (the API and dashboard look for
/// the "missing price data for:" prefix).
pub fn missing_error(miss: &[String]) -> anyhow::Error {
    anyhow!("missing price data for: {}. Fetch them with `qbot download --tickers {}` (or the dashboard's \"Fetch missing prices\" button), then run again.",
            miss.join(", "), miss.join(","))
}

/// First and last panel row with a close, per holding (None = no prices at all).
pub fn listing_span(p: &Panel, c: usize) -> Option<(usize, usize)> {
    let col = p.close.col(c);
    let f = col.iter().position(|v| v.is_finite())?;
    let l = col.iter().rposition(|v| v.is_finite())?;
    Some((f, l))
}

/// Each holding's first date with a price in the panel.
pub fn first_dates(p: &Panel, spec: &PieSpec) -> Vec<(String, Option<NaiveDate>)> {
    spec.holdings.iter().map(|(t, _)| (t.clone(), p.col(t).and_then(|c| listing_span(p, c)).map(|(f, _)| p.dates[f]))).collect()
}

/// Target weights at row `i`: the pie's weights over the holdings that have listed by `i`
/// (`first[k]` is holding k's first row with a price). A holding that has listed but has no
/// close at `i` (a gap, or a bar not published yet) gets NaN, which the engine reads as
/// "leave as is", so a drift pie never sells a holding because one bar is missing. Holdings
/// not listed yet get 0 and their weight goes to the others.
pub fn weights_at(p: &Panel, cols: &[(usize, f64)], first: &[Option<usize>], i: usize) -> Vec<f64> {
    let listed: Vec<(usize, f64)> = cols.iter().zip(first).filter(|(_, f)| f.is_some_and(|f| f <= i)).map(|(c, _)| *c).collect();
    let total: f64 = listed.iter().map(|x| x.1).sum();
    let mut row = vec![0.0; p.n()];
    if total > 0.0 {
        for (c, w) in listed { row[c] = if p.close.get(i, c).is_finite() { w / total } else { f64::NAN }; }
    }
    row
}

pub fn build(p: &Panel, ctx: &StrategyCtx) -> Result<Targets> {
    let spec = parse(&ctx.params)?;
    let miss = missing(p, &spec);
    if !miss.is_empty() { return Err(missing_error(&miss)); }
    let cols: Vec<(usize, f64)> = spec.holdings.iter().map(|(t, w)| (p.col(t).expect("checked above"), *w)).collect();
    let spans: Vec<Option<(usize, usize)>> = cols.iter().map(|(c, _)| listing_span(p, *c)).collect();
    let first = spans.iter().flatten().map(|s| s.0).min()
        .ok_or_else(|| anyhow!("none of {} has any price data", spec.holdings.iter().map(|h| h.0.as_str()).collect::<Vec<_>>().join(", ")))?;
    let mut events: Vec<usize> = vec![first];
    events.extend(spans.iter().flatten().map(|s| s.0));
    if spec.rebalance != Rebalance::None { events.extend(period_ends(p, Freq::Month)); }
    events.retain(|&i| i >= first);
    events.sort_unstable();
    events.dedup();
    let mut out = Targets::new(p.n());
    for i in events {
        let first: Vec<Option<usize>> = spans.iter().map(|s| s.map(|s| s.0)).collect();
        let row = weights_at(p, &cols, &first, i);
        if row.iter().any(|w| *w > 0.0) { out.set(i, row); }
    }
    Ok(out)
}

/// Engine settings for the chosen rebalance mode; also validates the params.
pub fn hints(params: &Value) -> Result<EngineHints> {
    let spec = parse(params)?;
    let rel = match spec.rebalance { Rebalance::Monthly => 0.0, Rebalance::Drift | Rebalance::None => NO_REBALANCE_BAND };
    Ok(EngineHints { rebalance_band: Some(0.0), rebalance_band_rel: Some(rel), cash_buffer: Some(0.0), maker_fraction: None })
}

/// A pie the dashboard offers as a starting point.
pub struct PiePreset {
    pub id: &'static str,
    pub name: &'static str,
    pub note: &'static str,
    /// (ticker, weight); normalised by [`preset_params`].
    pub holdings: &'static [(&'static str, f64)],
}

pub const PRESETS: &[PiePreset] = &[
    PiePreset {
        id: "ai_powerhouse", name: "AI Powerhouse-Quality-Strength (Trading 212 social pie, weights as of Dec 2026)",
        note: "Weights as the Trading 212 app showed them on 2026-12-22, rounded to whole percent. They are today's weights: the pie's past weights may have been different. GOOG is the class C share; TSM and ASML are US-listed ADR / New York shares.",
        holdings: &[("MSFT", 8.0), ("GOOG", 8.0), ("AMZN", 8.0), ("AAPL", 8.0), ("META", 8.0), ("NVDA", 8.0), ("AMD", 7.0),
                    ("TSM", 7.0), ("AVGO", 7.0), ("CSCO", 7.0), ("MU", 6.0), ("MPWR", 6.0), ("ANET", 6.0), ("ASML", 6.0)],
    },
    PiePreset {
        id: "ai_infra_rules_2027", name: "AI infrastructure, rules-based (January 2027 picks)",
        note: "From research/13: 11 layers of the AI supply chain with fixed weights, top 2 names per layer by 12-1 month momentum, picked with data to 2026-12-21. INTC fails the profitability screen (losses in 2026), so the foundry layer is all TSM. Re-pick every January; the evidence is for the rule, not these names. A backtest of this exact list over past years is hindsight.",
        holdings: &[("AMD", 5.0), ("MRVL", 4.0), ("TSM", 9.0), ("ENTG", 5.0), ("AMAT", 4.0), ("CDNS", 5.0), ("SNPS", 4.0),
                    ("MU", 5.0), ("STX", 4.0), ("TXN", 5.0), ("MPWR", 4.0), ("LITE", 5.0), ("ANET", 4.0), ("DELL", 5.0),
                    ("HPE", 4.0), ("POWL", 5.0), ("PWR", 4.0), ("TLN", 5.0), ("VST", 4.0), ("EQIX", 5.0), ("DLR", 5.0)],
    },
    PiePreset {
        id: "semis_utilities_etf", name: "Semiconductor ETF + utilities ETF (70/30)",
        note: "The simple baseline from research/13: 70% SMH, 30% XLU, rebalanced each January. 2012-2026 it matched the stock-picking pies on risk-adjusted return. EU accounts usually can't buy US ETFs: use UCITS versions (e.g. VanEck Semiconductor UCITS, IE00BMC38736, plus a UCITS utilities sector fund).",
        holdings: &[("SMH", 70.0), ("XLU", 30.0)],
    },
    PiePreset {
        id: "mag7_equal", name: "Magnificent 7 (equal weight)",
        note: "Example only: the seven largest US tech-led companies, equal weights.",
        holdings: &[("AAPL", 1.0), ("MSFT", 1.0), ("NVDA", 1.0), ("GOOGL", 1.0), ("AMZN", 1.0), ("META", 1.0), ("TSLA", 1.0)],
    },
    PiePreset {
        id: "ai_megacaps", name: "AI megacaps (example)",
        note: "Example only, equal weights: illustrative, not the weights of any real social pie. TSM and ASML are US-listed ADR / New York shares.",
        holdings: &[("MSFT", 1.0), ("GOOGL", 1.0), ("AMZN", 1.0), ("AAPL", 1.0), ("META", 1.0), ("NVDA", 1.0), ("AVGO", 1.0),
                    ("TSM", 1.0), ("ASML", 1.0), ("AMD", 1.0)],
    },
];

/// The params of a preset (weights normalised, drift rebalancing).
pub fn preset_params(pr: &PiePreset) -> Value {
    let total: f64 = pr.holdings.iter().map(|h| h.1).sum();
    let holdings: serde_json::Map<String, Value> = pr.holdings.iter().map(|(t, w)| (t.to_string(), serde_json::json!(w / total))).collect();
    serde_json::json!({"holdings": holdings, "rebalance": "drift"})
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::costs::preset;
    use crate::engine::{liquidity, run_backtest, BacktestConfig};
    use crate::market::Market;
    use crate::mat::Mat;
    use chrono::Datelike;
    use serde_json::json;

    fn weekdays(t: usize) -> Vec<NaiveDate> {
        let mut out = Vec::new();
        let mut d = NaiveDate::from_ymd_opt(2020, 1, 1).unwrap();
        while out.len() < t {
            if d.weekday().number_from_monday() <= 5 { out.push(d); }
            d = d.succ_opt().unwrap();
        }
        out
    }

    /// `cols[c][i]` prices (NaN = not listed).
    fn panel(cols: &[Vec<f64>]) -> Panel {
        let (n, t) = (cols.len(), cols[0].len());
        let mut m = Mat::nan(t, n);
        for (c, col) in cols.iter().enumerate() { m.col_mut(c).copy_from_slice(col); }
        Panel::from_prices(Market::Us, weekdays(t), (0..n).map(|c| format!("T{c}")).collect(), m)
    }

    #[test]
    fn weights_are_normalised_and_validated() {
        let s = parse(&json!({"holdings": {"nvda": 2.0, "MSFT": 1.0, "BRK.B": 1.0}})).unwrap();
        assert_eq!(s.rebalance, Rebalance::Drift);
        let w: f64 = s.holdings.iter().map(|h| h.1).sum();
        assert!((w - 1.0).abs() < 1e-12);
        assert_eq!(s.holdings.iter().find(|h| h.0 == "NVDA").unwrap().1, 0.5, "upper-cased and normalised");
        assert_eq!(parse(&json!({"holdings": {"A": 1}, "rebalance": "monthly"})).unwrap().rebalance, Rebalance::Monthly);
        for bad in [json!({}), json!({"holdings": {}}), json!({"holdings": []}), json!({"holdings": {"A": -0.1, "B": 1.1}}),
                    json!({"holdings": {"A": 0}}), json!({"holdings": {"A": "x"}}), json!({"holdings": {"A": 1}, "rebalance": "weekly"}),
                    json!({"holdings": {"A": 1, "a": 1}}), json!({"holdings": {"../x": 1}})] {
            assert!(parse(&bad).is_err(), "{bad} should be refused");
        }
        let many: serde_json::Map<String, Value> = (0..51).map(|k| (format!("T{k}"), json!(1))).collect();
        assert!(parse(&json!({"holdings": many})).is_err());
        assert!(parse(&json!({"holdings": {"A": -1}})).unwrap_err().to_string().contains("negative"));
    }

    #[test]
    fn ticker_validation() {
        assert_eq!(valid_ticker(" brk.b ").unwrap(), "BRK.B");
        assert_eq!(valid_ticker("BF-B").unwrap(), "BF-B");
        for bad in ["../x", "", "   ", "..", ".A", "-A", "ABCDEFGHIJK", "A/B", "A B", "A\\B", "A%2F", "ÄPPLE", "A;rm"] {
            assert!(valid_ticker(bad).is_err(), "{bad:?} should be refused");
        }
        assert!(valid_ticker(&"A".repeat(1000)).is_err());
    }

    #[test]
    fn late_listing_hands_its_weight_to_the_others() {
        let t = 60;
        let a: Vec<f64> = (0..t).map(|i| 100.0 + i as f64).collect();
        let b: Vec<f64> = (0..t).map(|i| if i < 30 { f64::NAN } else { 50.0 }).collect();
        let p = panel(&[a, b]);
        let ctx = StrategyCtx { capital: 1e4, params: json!({"holdings": {"T0": 0.6, "T1": 0.4}}) };
        let tg = build(&p, &ctx).unwrap();
        assert_eq!(*tg.rows.keys().next().unwrap(), 0);
        assert_eq!(tg.rows[&0], vec![1.0, 0.0], "T1 not listed yet: T0 holds everything");
        assert!(tg.rows.contains_key(&30), "a row on the listing day");
        assert!((tg.rows[&30][0] - 0.6).abs() < 1e-12 && (tg.rows[&30][1] - 0.4).abs() < 1e-12);
        for (i, w) in &tg.rows { if *i < 30 { assert_eq!(w[1], 0.0); } }
        assert_eq!(first_dates(&p, &parse(&ctx.params).unwrap())[1].1, Some(p.dates[30]));
        // the engine buys T1 at the open after listing, funded from T0
        let liq = liquidity(&p);
        let cfg = BacktestConfig { initial_capital: 10_000.0, costs: preset("zero_cost").unwrap(), cash_buffer: 0.0,
                                   rebalance_band: 0.0, rebalance_band_rel: NO_REBALANCE_BAND, ..Default::default() };
        let r = run_backtest(&p, &liq, &tg, &cfg, 1, t - 1, false);
        let buy = r.trades.iter().find(|x| x.ticker == "T1").expect("T1 bought");
        assert_eq!(buy.date, p.dates[31]);
        assert!(r.trades.iter().any(|x| x.ticker == "T0" && x.shares < 0.0 && x.date == p.dates[31]), "T0 trimmed to pay for it");
        assert!((buy.notional / r.days[30].equity - 0.4).abs() < 0.01);
    }

    #[test]
    fn a_missing_bar_after_listing_never_sells_the_holding() {
        // T1 lists at 0 but has no close on a month-end row: it must be left as is, not sold
        let t = 80;
        let a: Vec<f64> = (0..t).map(|i| 100.0 + i as f64).collect();
        let ends = period_ends(&panel(std::slice::from_ref(&a)), Freq::Month);
        let gap = *ends.iter().find(|&&i| i > 5 && i < t - 5).expect("a month end inside the run");
        let b: Vec<f64> = (0..t).map(|i| if i == gap { f64::NAN } else { 50.0 }).collect();
        let p = panel(&[a, b]);
        let ctx = StrategyCtx { capital: 1e4, params: json!({"holdings": {"T0": 0.5, "T1": 0.5}, "rebalance": "monthly"}) };
        let tg = build(&p, &ctx).unwrap();
        assert!(tg.rows[&gap][1].is_nan(), "listed holding with a gap gets NaN (leave as is): {:?}", tg.rows[&gap]);
        assert!((tg.rows[&gap][0] - 0.5).abs() < 1e-12, "the others keep their own target, not a share of the gap's weight");
        let liq = liquidity(&p);
        let cfg = BacktestConfig { initial_capital: 10_000.0, costs: preset("zero_cost").unwrap(), cash_buffer: 0.0,
                                   rebalance_band: 0.0, rebalance_band_rel: 0.0, ..Default::default() };
        let r = run_backtest(&p, &liq, &tg, &cfg, 1, t - 1, false);
        // monthly rebalancing trims T1 at other month ends; after the gap row it is left alone
        assert!(!r.trades.iter().any(|x| x.ticker == "T1" && x.date == p.dates[gap + 1]), "no T1 trade after its missing bar");
        assert!(r.days.iter().skip(2).all(|d| d.equity > 9_000.0), "never dumped to cash");
    }

    #[test]
    fn missing_tickers_are_named() {
        let p = panel(&[vec![1.0; 30]]);
        let ctx = StrategyCtx { capital: 1e4, params: json!({"holdings": {"T0": 1, "TSM": 1, "ASML": 1}}) };
        let e = build(&p, &ctx).unwrap_err().to_string();
        assert!(e.starts_with("missing price data for: TSM, ASML") || e.starts_with("missing price data for: ASML, TSM"), "{e}");
    }

    #[test]
    fn targets_at_bar_i_use_only_data_up_to_i() {
        let t = 120;
        let cols: Vec<Vec<f64>> = (0..3).map(|c| (0..t).map(|i| if c == 2 && i < 70 { f64::NAN } else { 10.0 + (i * (c + 1)) as f64 }).collect()).collect();
        let p = panel(&cols);
        for mode in ["drift", "monthly", "none"] {
            let ctx = StrategyCtx { capital: 1e4, params: json!({"holdings": {"T0": 1, "T1": 2, "T2": 3}, "rebalance": mode}) };
            let full = build(&p, &ctx).unwrap();
            for cut in [10, 45, 69, 70, 71, 100] {
                // erase everything after `cut`: rows up to `cut` must not change
                let mut q = p.clone();
                for c in 0..3 { for i in cut + 1..t { q.close.set(i, c, f64::NAN); } }
                let trunc = build(&q, &ctx).unwrap();
                for (i, w) in full.rows.range(..=cut) {
                    assert_eq!(trunc.rows.get(i), Some(w), "{mode}: row {i} changed when data after {cut} was removed");
                }
            }
        }
    }

    #[test]
    fn drift_lets_weights_run_monthly_resets_them() {
        // T0 doubles over the sample, T1 stays flat
        let t = 250;
        let a: Vec<f64> = (0..t).map(|i| 100.0 * 2f64.powf(i as f64 / (t - 1) as f64)).collect();
        let b = vec![100.0; t];
        let p = panel(&[a, b]);
        let liq = liquidity(&p);
        let run = |mode: &str, contrib: f64| {
            let params = json!({"holdings": {"T0": 0.5, "T1": 0.5}, "rebalance": mode});
            let tg = build(&p, &StrategyCtx { capital: 1e4, params: params.clone() }).unwrap();
            let h = hints(&params).unwrap();
            let cfg = BacktestConfig { initial_capital: 10_000.0, costs: preset("zero_cost").unwrap(),
                                       cash_buffer: h.cash_buffer.unwrap(), rebalance_band: h.rebalance_band.unwrap(),
                                       rebalance_band_rel: h.rebalance_band_rel.unwrap(), monthly_contribution: contrib, ..Default::default() };
            run_backtest(&p, &liq, &tg, &cfg, 1, t - 1, false)
        };
        let w0 = |r: &crate::engine::BacktestResult| {
            let v: f64 = r.positions.iter().map(|x| x.value).sum();
            r.positions.iter().find(|x| x.ticker == "T0").map_or(0.0, |x| x.value / v)
        };
        let drift = run("drift", 0.0);
        let monthly = run("monthly", 0.0);
        assert!(w0(&drift) > 0.64, "drift: T0 ran up to {}", w0(&drift));
        assert!(drift.trades.iter().all(|x| x.shares > 0.0), "drift never sells");
        assert!((w0(&monthly) - 0.5).abs() < 0.03, "monthly resets to 50/50: {}", w0(&monthly));
        assert!(monthly.trades.iter().any(|x| x.ticker == "T0" && x.shares < 0.0), "monthly sells the winner");
        // drift with deposits: each deposit is split by how far each holding is below its target
        // (after a deposit both can be below target, the laggard by far more), so most goes to T1
        let dc = run("drift", 1_000.0);
        let t1_buys: f64 = dc.trades.iter().filter(|x| x.ticker == "T1" && x.date > p.dates[2]).map(|x| x.notional).sum();
        let t0_buys: f64 = dc.trades.iter().filter(|x| x.ticker == "T0" && x.date > p.dates[2]).map(|x| x.notional).sum();
        assert!(t1_buys > 2.0 * t0_buys.max(1.0), "deposits to the underweight slice: T1 {t1_buys}, T0 {t0_buys}");
        assert!(dc.trades.iter().all(|x| x.shares > 0.0));
        assert!(w0(&dc) < w0(&drift) && w0(&dc) > 0.5, "deposits pull the drifted weights back toward target without selling");
        let cash_end = dc.days.last().unwrap().cash;
        assert!(cash_end < 0.01 * dc.days.last().unwrap().equity, "deposits invested, cash {cash_end}");
        // none: one buy per holding, deposits stay in cash
        let none = run("none", 1_000.0);
        assert_eq!(none.trades.len(), 2);
        assert!(none.days.last().unwrap().cash > 10_000.0);
    }

    #[test]
    fn presets_parse() {
        for pr in PRESETS {
            let s = parse(&preset_params(pr)).unwrap();
            assert_eq!(s.holdings.len(), pr.holdings.len());
            assert!((s.holdings.iter().map(|h| h.1).sum::<f64>() - 1.0).abs() < 1e-12);
        }
        let ai = &PRESETS[0];
        assert_eq!(ai.holdings.iter().map(|h| h.1).sum::<f64>(), 100.0, "the Trading 212 pie's weights add to 100%");
        assert!(ai.holdings.iter().any(|h| h.0 == "GOOG") && !ai.holdings.iter().any(|h| h.0 == "GOOGL"));
        for pr in PRESETS.iter().filter(|p| p.id == "mag7_equal" || p.id == "ai_megacaps") {
            assert!(pr.holdings.iter().all(|h| h.1 == 1.0), "the examples are equal weight");
        }
        for id in ["ai_infra_rules_2027", "semis_utilities_etf"] {
            let pr = PRESETS.iter().find(|p| p.id == id).expect("research/13 presets");
            assert_eq!(pr.holdings.iter().map(|h| h.1).sum::<f64>(), 100.0, "{id} adds to 100%");
            assert!(!pr.holdings.iter().any(|h| ["MSFT", "AMZN", "AAPL", "GOOG", "GOOGL", "META", "INTC"].contains(&h.0)), "{id}: no platforms, no INTC");
        }
    }
}
