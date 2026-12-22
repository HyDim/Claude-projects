//! Event-driven daily account simulator that behaves like a real brokerage account.
//!
//! For each trading day i:
//! 1. open: splits adjust share counts; ex-dividend cash goes to whoever held at the
//!    previous close (minus withholding); positions whose data ended are sold at
//!    their last price.
//! 2. trade: targets decided at the close of day i-1 fill at the open of day i
//!    (`Execution::Open`, a market-on-open order) or at the close of day i
//!    (`Execution::Close`, market-on-close). A signal never sees its fill price.
//! 3. close: mark to market; margin interest, cash interest and short-borrow fees
//!    accrue; month-end fixed fees; year-end taxes.
//!
//! The account holds real share counts at as-traded prices, so starting capital matters:
//! whole-share rounding, per-order minimum commissions and fixed fees bite small accounts.
//!
//! Markets: daily interest and fees accrue over `panel.periods_per_year` bars (252 for NYSE
//! and Xetra sessions, 365 for 7-day crypto bars). Trades in an instrument quoted in another
//! currency than the account pay the preset's FX fee.
//!
//! Contributions (`monthly_contribution`): cash is paid in at the open of the first session
//! of each calendar month after the start day, before that day's orders fill, and recorded in
//! `DayRow::contribution`. Performance must not count deposits as gains, so
//! [`BacktestResult::returns`] is time-weighted, `r_i = E_i / (E_{i-1} + F_i) - 1` (the flow
//! F_i arrives at the start of day i and earns that day's return), and
//! [`BacktestResult::nav`] chains those returns into a unit-value series starting at the
//! first day's equity. CAGR, Sharpe, drawdowns etc. are computed from `nav()`, never from raw
//! equity; final equity, total contributed and the money-weighted return are reported
//! separately. With no contributions `nav()` is exactly `equity()`.

use crate::costs::CostModel;
use crate::data::panel::Panel;
use crate::mat::{rolling_std, Mat};
use crate::tax::{TaxLedger, TaxModel};
use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// Sparse target weights: date index -> weight per panel column (NaN = leave as is).
#[derive(Clone, Debug, Default)]
pub struct Targets {
    pub n: usize,
    pub rows: BTreeMap<usize, Vec<f64>>,
}

impl Targets {
    pub fn new(n: usize) -> Self { Targets { n, rows: BTreeMap::new() } }
    pub fn set(&mut self, i: usize, w: Vec<f64>) { debug_assert_eq!(w.len(), self.n); self.rows.insert(i, w); }
    /// Weight path held between rebalances (for frictionless paper returns).
    pub fn ffill_at(&self, i: usize) -> Option<&Vec<f64>> { self.rows.range(..=i).next_back().map(|(_, w)| w) }
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Execution { Open, Close }

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct BacktestConfig {
    pub initial_capital: f64,
    pub costs: CostModel,
    pub tax: TaxModel,
    pub execution: Execution,
    /// Skip trades smaller than this fraction of equity...
    pub rebalance_band: f64,
    /// ...or smaller than this fraction of the target weight (Garleanu-Pedersen style band).
    pub rebalance_band_rel: f64,
    pub cash_buffer: f64,
    pub max_leverage: f64,
    pub allow_short: bool,
    /// Panel column treated as cash-like for the exposure statistic (the T-bill ETF).
    #[serde(skip)]
    pub cash_like_col: Option<usize>,
    /// Settle monthly fees and the year's tax on the last day, as if the sample ended there.
    /// Live replay turns this off and settles only when the panel's next session starts a new
    /// month or year.
    #[serde(skip)]
    pub settle_at_end: bool,
    /// Cash paid in at the open of the first session of every month after the start.
    pub monthly_contribution: f64,
    /// Fraction of each fill charged the maker commission (0 = every order is a taker order,
    /// the conservative default for market and next-open orders). A strategy that works
    /// resting limit orders can set it, e.g. research/07's post-only-then-cross execution.
    pub maker_fraction: f64,
    /// Holding that absorbs what the others leave (see [`residual_orders`]). None = every
    /// holding is sized and banded on its own.
    #[serde(skip)]
    pub residual: Option<&'static str>,
}

impl Default for BacktestConfig {
    fn default() -> Self {
        BacktestConfig {
            initial_capital: 100_000.0, costs: crate::costs::preset("alpaca").unwrap(), tax: TaxModel::default(),
            execution: Execution::Open, rebalance_band: 0.005, rebalance_band_rel: 0.25, cash_buffer: 0.005,
            max_leverage: 1.0, allow_short: false, cash_like_col: None, settle_at_end: true,
            monthly_contribution: 0.0, maker_fraction: 0.0, residual: None,
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct CostTotals {
    pub commission: f64,
    pub sec_fee: f64,
    pub finra_taf: f64,
    pub spread: f64,
    pub impact: f64,
    pub margin_interest: f64,
    pub borrow_fee: f64,
    pub fixed_fees: f64,
    pub dividend_withholding: f64,
    pub taxes: f64,
    pub dividends: f64,
    pub cash_interest: f64,
    /// Currency conversion fees (EUR account trading non-EUR lines).
    pub fx_fee: f64,
    /// Yearly fees taken inside the held products (exchange-traded crypto).
    pub holding_fee: f64,
}

impl CostTotals {
    /// Everything paid away (taxes included).
    pub fn total_costs(&self) -> f64 {
        self.commission + self.sec_fee + self.finra_taf + self.spread + self.impact + self.margin_interest
            + self.borrow_fee + self.fixed_fees + self.dividend_withholding + self.taxes + self.fx_fee + self.holding_fee
    }
    /// Trading costs only (fees + spread + impact).
    pub fn trading_costs(&self) -> f64 {
        self.commission + self.sec_fee + self.finra_taf + self.spread + self.impact + self.fx_fee
    }
    fn add(&mut self, o: &CostTotals) {
        self.commission += o.commission; self.sec_fee += o.sec_fee; self.finra_taf += o.finra_taf;
        self.spread += o.spread; self.impact += o.impact; self.margin_interest += o.margin_interest;
        self.borrow_fee += o.borrow_fee; self.fixed_fees += o.fixed_fees;
        self.dividend_withholding += o.dividend_withholding; self.taxes += o.taxes;
        self.dividends += o.dividends; self.cash_interest += o.cash_interest; self.fx_fee += o.fx_fee;
        self.holding_fee += o.holding_fee;
    }
}

#[derive(Clone, Debug, Serialize)]
pub struct DayRow {
    pub date: NaiveDate,
    pub equity: f64,
    pub cash: f64,
    pub long_value: f64,
    pub short_value: f64,
    /// Value held in the cash-like column (T-bill ETF).
    pub cash_like: f64,
    pub traded: f64,
    pub costs: CostTotals,
    /// Cash paid in at today's open (monthly contributions).
    pub contribution: f64,
}

#[derive(Clone, Debug, Serialize)]
pub struct Trade {
    pub date: NaiveDate,
    pub ticker: String,
    pub shares: f64,
    pub price: f64,
    pub notional: f64,
    pub commission: f64,
    pub fees: f64,
    pub slippage: f64,
    pub reason: &'static str,
}

#[derive(Clone, Debug, Serialize)]
pub struct Position {
    pub ticker: String,
    pub shares: f64,
    pub price: f64,
    pub value: f64,
}

#[derive(Clone, Debug, Default, Serialize)]
pub struct EndState {
    pub unrealized_gain: f64,
    pub deferred_tax_estimate: f64,
    pub wash_sale_disallowed: f64,
    pub loss_carryforward: f64,
}

pub struct BacktestResult {
    pub days: Vec<DayRow>,
    pub trades: Vec<Trade>,
    pub totals: CostTotals,
    pub positions: Vec<Position>,
    pub end: EndState,
    /// Per-day value held in each panel column (only computed if requested).
    pub holdings: Option<Vec<Vec<(usize, f64)>>>,
    /// Bars per year of the panel this ran on (for annualising its statistics).
    pub periods_per_year: f64,
}

impl BacktestResult {
    pub fn equity(&self) -> Vec<f64> { self.days.iter().map(|d| d.equity).collect() }
    pub fn dates(&self) -> Vec<NaiveDate> { self.days.iter().map(|d| d.date).collect() }
    /// Time-weighted daily returns `E_i / (E_{i-1} + F_i) - 1` (F = contribution paid in at
    /// the open of day i; with no contributions this is plain `E_i / E_{i-1} - 1`).
    pub fn returns(&self) -> Vec<f64> {
        let e = self.equity();
        (0..e.len()).map(|i| {
            let base = if i == 0 { 0.0 } else { e[i - 1] + self.days[i].contribution };
            if i == 0 || base <= 0.0 { 0.0 } else { e[i] / base - 1.0 }
        }).collect()
    }
    /// Cash paid in after the start (excludes the initial capital).
    pub fn contributions(&self) -> f64 { self.days.iter().map(|d| d.contribution).sum() }
    /// Unit-value (NAV) series for performance statistics: equity itself when nothing was paid
    /// in, else the time-weighted returns chained from the first day's equity.
    pub fn nav(&self) -> Vec<f64> {
        if self.days.iter().all(|d| d.contribution == 0.0) { return self.equity(); }
        let r = self.returns();
        let mut out = Vec::with_capacity(r.len());
        for (i, x) in r.iter().enumerate() {
            out.push(if i == 0 { self.days[0].equity } else { out[i - 1] * (1.0 + x) });
        }
        out
    }
    /// Annualised money-weighted return (IRR) of the initial capital plus contributions against
    /// the final equity, with `ppy` bars per year. NaN if it can't be bracketed.
    pub fn money_weighted_return(&self, initial: f64, ppy: f64) -> f64 {
        let n = self.days.len();
        if n < 2 { return f64::NAN; }
        let end = self.days[n - 1].equity;
        // flows at bar k (years = k / ppy); the initial capital sits at bar 0
        let npv = |rate: f64| -> f64 {
            let g = (1.0 + rate).ln() / ppy;
            let mut v = -initial;
            for (k, d) in self.days.iter().enumerate() { if d.contribution != 0.0 { v -= d.contribution * (-g * k as f64).exp(); } }
            v + end * (-g * (n - 1) as f64).exp()
        };
        let (mut lo, mut hi) = (-0.99, 10.0);
        if npv(lo).signum() == npv(hi).signum() { return f64::NAN; }
        for _ in 0..200 {
            let mid = 0.5 * (lo + hi);
            if npv(mid).signum() == npv(lo).signum() { lo = mid } else { hi = mid }
        }
        0.5 * (lo + hi)
    }
}

/// Liquidity inputs known before trading on day i (prior-day values; warm-up back-filled).
pub struct Liquidity {
    pub adv: Mat,
    pub dvol: Mat,
}

pub fn liquidity(panel: &Panel) -> Liquidity {
    let adv = panel.dollar_volume(20);
    let rets = panel.returns();
    let dvol = rets.map_cols(|x| rolling_std(x, 20, 5));
    let lag = |m: &Mat| m.map_cols(|x| {
        let mut out = vec![f64::NAN; x.len()];
        if x.len() > 1 { out[1..].copy_from_slice(&x[..x.len() - 1]); }
        // back-fill the warm-up so the first trades are not priced as illiquid
        if let Some(first) = out.iter().position(|v| v.is_finite()) {
            for t in 0..first.min(25) { out[t] = out[first]; }
        }
        out
    });
    Liquidity { adv: lag(&adv), dvol: lag(&dvol) }
}

/// Simulate trading `targets` from date index `start` to `end` (inclusive).
pub fn run_backtest(panel: &Panel, liq: &Liquidity, targets: &Targets, cfg: &BacktestConfig,
                    start: usize, end: usize, record_holdings: bool) -> BacktestResult {
    let cm = &cfg.costs;
    let n = panel.n();
    let ppy = panel.periods_per_year;
    let end = end.min(panel.t() - 1);
    let mut shares = vec![0.0f64; n];
    let mut cash = cfg.initial_capital;
    let mut last_px = vec![f64::NAN; n];
    let mut ledger = TaxLedger::new(cfg.tax.clone());
    // a target issued at the close before `start` executes on day one
    let mut pending: Option<Vec<f64>> = if start > 0 { targets.rows.get(&(start - 1)).cloned() } else { None };
    let mut totals = CostTotals::default();
    let mut days = Vec::with_capacity(end + 1 - start);
    let mut trades: Vec<Trade> = Vec::new();
    let mut holdings: Vec<Vec<(usize, f64)>> = Vec::new();
    let residual = cfg.residual.and_then(|t| panel.col(t));
    let holding_fee: Vec<f64> = panel.tickers.iter().map(|t| cm.holding_fee_by_ticker.get(t).copied().unwrap_or(0.0)).collect();
    let auction = true; // both modes model auction (MOO / MOC) orders
    // positions held before `start` don't exist; prime last prices
    if start > 0 {
        for c in 0..n { last_px[c] = panel.raw_close.get(start - 1, c); }
    }

    for i in start..=end {
        let d = panel.dates[i];
        let mut day = CostTotals::default();
        let mut traded = 0.0;
        // ---- 0. contribution at the open of the first session of a new month -------------
        let mut contribution = 0.0;
        if cfg.monthly_contribution > 0.0 && i > start && panel.dates[i - 1].month() != d.month() {
            contribution = cfg.monthly_contribution;
            cash += contribution;
        }

        // ---- 1. corporate actions at the open ----------------------------------------
        for c in 0..n {
            if shares[c] == 0.0 { continue; }
            if holding_fee[c] > 0.0 {
                // the product sells a sliver of what backs each unit: same cost basis, less of it
                let days = (d - panel.dates[i - 1]).num_days() as f64;
                let keep = (1.0 - holding_fee[c]).powf(days / 365.0);
                let px = panel.raw_close.get(i, c);
                day.holding_fee += shares[c] * (1.0 - keep) * if px.is_finite() { px } else { last_px[c] };
                shares[c] *= keep;
                ledger.split(c, keep);
            }
            let sp = panel.split.get(i, c);
            if sp.is_finite() && sp > 0.0 && sp != 1.0 {
                shares[c] *= sp;
                ledger.split(c, sp);
                last_px[c] /= sp;
            }
            let dv = panel.raw_div.get(i, c);
            if dv > 0.0 {
                let amt = shares[c] * dv;
                if amt > 0.0 {
                    let wh = amt * cm.dividend_withholding;
                    cash += amt - wh;
                    day.dividends += amt;
                    day.dividend_withholding += wh;
                    if cm.dividend_withholding == 0.0 { ledger.dividend(amt); }
                } else {
                    cash += amt; // short pays the dividend
                    day.dividends += amt;
                }
            }
        }
        let px_today: Vec<f64> = (0..n).map(|c| match cfg.execution {
            Execution::Open => panel.raw_open.get(i, c),
            Execution::Close => panel.raw_close.get(i, c),
        }).collect();
        for c in 0..n {
            if shares[c] != 0.0 && !px_today[c].is_finite() && !panel.raw_close.get(i, c).is_finite() {
                let p = last_px[c];
                if p.is_finite() {
                    let q = shares[c];
                    cash += q * p;
                    if q > 0.0 { ledger.sell(c, q, p, d) } else { ledger.buy(c, -q, p, d) }
                    trades.push(Trade { date: d, ticker: panel.tickers[c].clone(), shares: -q, price: p, notional: -q * p,
                                        commission: 0.0, fees: 0.0, slippage: 0.0, reason: "delisted" });
                }
                shares[c] = 0.0;
            }
        }

        // ---- 2. execute pending targets ----------------------------------------------
        if let (Some(r), Some(w)) = (residual, residual.and_then(|_| pending.take())) {
            let equity = cash + (0..n).filter(|c| shares[*c] != 0.0).map(|c| shares[c] * px_today[c]).sum::<f64>();
            let dq = residual_orders(&w, &shares, cash, &px_today, r, &panel.tickers, cfg);
            if dq.iter().any(|x| *x != 0.0) {
                cash = execute(&dq, &px_today, liq, i, cm, cfg, &mut shares, cash, equity, &mut ledger, d, panel,
                               &mut trades, &mut day, &mut traded, auction);
            }
        }
        if let Some(w_in) = pending.take() {
            let ok: Vec<bool> = px_today.iter().map(|p| p.is_finite() && *p > 0.0).collect();
            let mark: Vec<f64> = (0..n).map(|c| if ok[c] { px_today[c] } else { last_px[c] }).collect();
            let equity = cash + (0..n).map(|c| if shares[c] != 0.0 && mark[c].is_finite() { shares[c] * mark[c] } else { 0.0 }).sum::<f64>();
            // NaN = leave as is; f64::max(NaN, 0.0) would turn it into 0.0 (a full exit)
            let mut w: Vec<f64> = w_in.iter().map(|x| if cfg.allow_short || x.is_nan() { *x } else { x.max(0.0) }).collect();
            let gross: f64 = w.iter().filter(|x| x.is_finite()).map(|x| x.abs()).sum();
            if gross > cfg.max_leverage && cfg.max_leverage > 0.0 {
                for x in w.iter_mut() { *x *= cfg.max_leverage / gross; }
            }
            let investable = equity.max(0.0) * (1.0 - cfg.cash_buffer);
            let cur_val: Vec<f64> = (0..n).map(|c| if mark[c].is_finite() { shares[c] * mark[c] } else { 0.0 }).collect();
            let mut tgt_val = vec![0.0; n];
            let mut delta = vec![0.0; n];
            let mut skipped = vec![0.0; n];
            let mut exiting = vec![false; n];
            for c in 0..n {
                let keep = !w[c].is_finite() || !ok[c];
                tgt_val[c] = if keep { cur_val[c] } else { w[c] * investable };
                let full = tgt_val[c] - cur_val[c];
                exiting[c] = tgt_val[c] == 0.0 && shares[c] != 0.0;
                let wt = if w[c].is_finite() { w[c].abs() } else { 0.0 };
                let band = cfg.rebalance_band.max(cfg.rebalance_band_rel * wt) * equity.max(1e-9);
                let small = full.abs() < band && shares[c] != 0.0 && !exiting[c];
                delta[c] = if small || !ok[c] { 0.0 } else { full };
                skipped[c] = if ok[c] { full - delta[c] } else { 0.0 };
            }
            // The band must not strand cash: deploy (or raise) any gap beyond the band.
            let target_cash = equity - tgt_val.iter().sum::<f64>();
            let gap = (cash - delta.iter().sum::<f64>()) - target_cash;
            let tol = cfg.rebalance_band * equity.max(1e-9);
            if gap > tol {
                let adds: f64 = skipped.iter().filter(|x| **x > 0.0).sum();
                if adds > 0.0 {
                    let f = (gap / adds).min(1.0);
                    for c in 0..n { if skipped[c] > 0.0 { delta[c] += skipped[c] * f; } }
                }
            } else if gap < -tol {
                let trims: f64 = skipped.iter().filter(|x| **x < 0.0).map(|x| -x).sum();
                if trims > 0.0 {
                    let f = (-gap / trims).min(1.0);
                    for c in 0..n { if skipped[c] < 0.0 { delta[c] += skipped[c] * f; } }
                }
            }
            let mut dq = vec![0.0; n];
            for c in 0..n {
                if !ok[c] || delta[c] == 0.0 { continue; }
                let target_val = cur_val[c] + delta[c];
                let mut new_sh = if cm.fractional_shares { cm.round_qty(target_val / px_today[c]) }
                                 else { (target_val / px_today[c]).trunc() };
                if exiting[c] { new_sh = 0.0; }
                let q = new_sh - shares[c];
                if (q * px_today[c]).abs() >= cm.min_order_notional.max(1e-9) || exiting[c] && q != 0.0 { dq[c] = q; }
            }
            if dq.iter().any(|x| *x != 0.0) {
                cash = execute(&dq, &px_today, liq, i, cm, cfg, &mut shares, cash, equity, &mut ledger, d, panel,
                               &mut trades, &mut day, &mut traded, auction);
            }
        }
        for c in 0..n {
            let p = panel.raw_close.get(i, c);
            if p.is_finite() { last_px[c] = p; }
        }

        // ---- 3. close: mark, financing, fixed fees, taxes ------------------------------
        let mut long_val = 0.0;
        let mut short_val = 0.0;
        for c in 0..n {
            if shares[c] == 0.0 || !last_px[c].is_finite() { continue; }
            let v = shares[c] * last_px[c];
            if v > 0.0 { long_val += v } else { short_val -= v }
        }
        let rf_ann = panel.rf[i] * ppy;
        if cash > 0.0 {
            let bal = (cash - cm.cash_interest_min_balance).max(0.0);
            let ci = bal * (rf_ann - cm.cash_rate_spread).max(0.0) / ppy;
            cash += ci;
            day.cash_interest += ci;
        } else if cash < 0.0 {
            let mi = -cash * (rf_ann + cm.margin_rate_spread) / ppy;
            cash -= mi;
            day.margin_interest += mi;
        }
        if short_val > 0.0 {
            let bf = short_val * cm.borrow_fee_annual / ppy;
            cash -= bf;
            day.borrow_fee += bf;
        }
        // `None` settles month-end fees and year-end tax. A backtest settles on its last day;
        // live replay settles only when the real next session is in a new month or year.
        let next: Option<NaiveDate> = if i < end { Some(panel.dates[i + 1]) } else if cfg.settle_at_end { None } else { panel.next_session };
        if cm.monthly_fixed > 0.0 && next.is_none_or(|nx| nx.month() != d.month()) {
            cash -= cm.monthly_fixed;
            day.fixed_fees += cm.monthly_fixed;
        }
        if next.is_none_or(|nx| nx.year() != d.year()) {
            let tax = ledger.year_end_tax();
            cash -= tax;
            day.taxes += tax;
        }
        let equity = cash + long_val - short_val;
        let cash_like = cfg.cash_like_col.map_or(0.0, |c| if last_px[c].is_finite() { shares[c] * last_px[c] } else { 0.0 });
        totals.add(&day);
        days.push(DayRow { date: d, equity, cash, long_value: long_val, short_value: short_val, cash_like, traded, costs: day, contribution });
        if record_holdings {
            holdings.push((0..n).filter(|c| shares[*c] != 0.0).map(|c| (c, shares[c] * last_px[c])).collect());
        }

        // A target set at today's close executes tomorrow.
        pending = targets.rows.get(&i).cloned();

        if equity <= 0.0 {
            for k in (i + 1)..=end {
                days.push(DayRow { date: panel.dates[k], equity: 0.0, cash: 0.0, long_value: 0.0, short_value: 0.0,
                                   cash_like: 0.0, traded: 0.0, costs: CostTotals::default(), contribution: 0.0 });
            }
            break;
        }
    }

    let positions: Vec<Position> = (0..n).filter(|c| shares[*c] != 0.0).map(|c| Position {
        ticker: panel.tickers[c].clone(), shares: shares[c], price: last_px[c], value: shares[c] * last_px[c],
    }).collect();
    let unreal = ledger.unrealized(&last_px);
    let end_state = EndState {
        unrealized_gain: unreal,
        deferred_tax_estimate: if cfg.tax.enabled { unreal.max(0.0) * cfg.tax.long_term_rate } else { 0.0 },
        wash_sale_disallowed: ledger.wash_disallowed,
        loss_carryforward: ledger.carry,
    };
    BacktestResult { days, trades, totals, positions, end: end_state, holdings: record_holdings.then_some(holdings), periods_per_year: ppy }
}

/// Orders (signed quantities per column) that move an account to `w` when column `r` takes
/// whatever the other holdings leave (research/16's rule). Another holding trades only when its
/// target is more than `rebalance_band` of the account away from what is held, or when the target
/// is zero; `r` then absorbs the difference and every order's cost, and otherwise stays put,
/// except to invest new cash (the first day, a deposit) or to cover a bill (fixed costs). Nothing trades unless everything held has a
/// price. The simulator and the paper view's "what to do today" both use this function.
pub fn residual_orders(w: &[f64], shares: &[f64], cash: f64, px: &[f64], r: usize, tickers: &[String], cfg: &BacktestConfig) -> Vec<f64> {
    let cm = &cfg.costs;
    let n = shares.len();
    let mut dq = vec![0.0; n];
    let ok = |c: usize| px[c].is_finite() && px[c] > 0.0;
    if !ok(r) || (0..n).any(|c| shares[c] != 0.0 && !ok(c)) { return dq; }
    let equity = cash + (0..n).filter(|c| shares[*c] != 0.0).map(|c| shares[c] * px[c]).sum::<f64>();
    if equity.is_nan() || equity <= 0.0 { return dq; }
    let band = cfg.rebalance_band * equity;
    let cost = |c: usize, notional: f64| notional.abs() * cm.spread_frac_for(&tickers[c], f64::NAN, true)
        + cm.commission.cost_mixed(notional / px[c], notional, cfg.maker_fraction);
    let mut free = cash;
    for c in (0..n).filter(|c| *c != r && ok(*c) && w[*c].is_finite()) {
        let (held, target) = (shares[c] * px[c], w[c].max(0.0) * equity);
        let exit = target == 0.0 && shares[c] != 0.0;
        if !exit && (target - held).abs() <= band { continue; }
        let q = if exit { -shares[c] } else { cm.round_qty(target / px[c]) - shares[c] };
        if q == 0.0 || (!exit && (q * px[c]).abs() < cm.min_order_notional) { continue; }
        dq[c] = q;
        free -= q * px[c] + cost(c, q * px[c]);
    }
    let traded = dq.iter().any(|q| *q != 0.0);
    if !(traded || free.abs() >= cm.min_order_notional) { return dq; }
    // size the last order so that, after its own cost, cash ends at zero (never below)
    let mut notional = free;
    for _ in 0..4 { notional = free - cost(r, notional); }
    if notional >= cm.min_order_notional {
        dq[r] = cm.floor_qty(notional * (1.0 - 1e-9) / px[r]);
    } else if notional < 0.0 {
        let step = 10f64.powi(-(cm.qty_decimals as i32));
        dq[r] = -(cm.floor_qty(-notional * (1.0 + 1e-9) / px[r]) + step).min(shares[r]);
    }
    dq
}

/// Fill orders: sells first (raise cash), then buys scaled to available buying power.
#[allow(clippy::too_many_arguments)]
fn execute(dq: &[f64], px: &[f64], liq: &Liquidity, i: usize, cm: &CostModel, cfg: &BacktestConfig,
           shares: &mut [f64], mut cash: f64, equity: f64, ledger: &mut TaxLedger, d: NaiveDate, panel: &Panel,
           trades: &mut Vec<Trade>, day: &mut CostTotals, traded: &mut f64, auction: bool) -> f64 {
    let n = dq.len();
    for side in [-1.0f64, 1.0] {
        let idxs: Vec<usize> = (0..n).filter(|c| dq[*c] * side > 0.0).collect();
        if idxs.is_empty() { continue; }
        let mut q: Vec<f64> = idxs.iter().map(|&c| {
            let adv = liq.adv.get(i, c);
            let cap = cm.participation_cap(adv, px[c]).unwrap_or(f64::INFINITY);
            let x = dq[c].signum() * dq[c].abs().min(cap);
            if cm.fractional_shares { x } else { x.trunc() }
        }).collect();
        if side > 0.0 {
            let bp = cash + equity.max(0.0) * (cfg.max_leverage - 1.0).max(0.0);
            let need: f64 = idxs.iter().zip(&q).map(|(&c, &qq)| {
                let notional = qq * px[c];
                let slip = cm.spread_frac_for(&panel.tickers[c], liq.adv.get(i, c), auction) + cm.impact_frac(notional, liq.adv.get(i, c), liq.dvol.get(i, c));
                notional * (1.0 + slip) + cm.commission.cost_mixed(qq, notional, cfg.maker_fraction) + cm.fx_fee(notional, panel.foreign_ccy[c])
            }).sum();
            if bp <= 0.0 { continue; }
            if need > bp {
                let s = bp / need * 0.999;
                for x in q.iter_mut() {
                    *x *= s;
                    if !cm.fractional_shares { *x = x.floor(); }
                    // crypto venues reject quantities beyond their precision (the US presets keep
                    // their historical unrounded scaling so past results don't move)
                    else if cm.qty_decimals > 6 { *x = cm.floor_qty(*x); }
                }
            }
        }
        for (k, &c) in idxs.iter().enumerate() {
            let qq = q[k];
            if qq == 0.0 { continue; }
            let notional = qq * px[c];
            let adv = liq.adv.get(i, c);
            let spread_f = cm.spread_frac_for(&panel.tickers[c], adv, auction);
            let impact_f = cm.impact_frac(notional, adv, liq.dvol.get(i, c));
            let slip = spread_f + impact_f;
            let fill = px[c] * (1.0 + qq.signum() * slip);
            let comm = cm.commission.cost_mixed(qq, notional, cfg.maker_fraction);
            let (sec, taf) = cm.regulatory(qq, notional);
            let fx = cm.fx_fee(notional, panel.foreign_ccy[c]);
            cash -= qq * fill + comm + sec + taf + fx;
            day.commission += comm;
            day.sec_fee += sec;
            day.finra_taf += taf;
            day.fx_fee += fx;
            day.spread += notional.abs() * spread_f;
            day.impact += notional.abs() * impact_f;
            *traded += notional.abs();
            let fee_ps = (comm + sec + taf + fx) / qq.abs();
            if qq > 0.0 { ledger.buy(c, qq, fill + fee_ps, d) } else { ledger.sell(c, -qq, fill - fee_ps, d) }
            shares[c] += qq;
            if shares[c].abs() < 1e-9 { shares[c] = 0.0; }
            trades.push(Trade { date: d, ticker: panel.tickers[c].clone(), shares: qq, price: fill, notional: qq * fill,
                                commission: comm, fees: sec + taf + fx, slippage: notional.abs() * slip,
                                reason: if qq > 0.0 { "buy" } else { "sell" } });
        }
    }
    cash
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::costs::preset;

    const T: usize = 120;

    /// Weekday calendar starting 2023-01-02.
    fn dates(t: usize) -> Vec<NaiveDate> {
        let mut out = Vec::with_capacity(t);
        let mut d = NaiveDate::from_ymd_opt(2023, 1, 2).unwrap();
        while out.len() < t {
            if d.weekday().number_from_monday() <= 5 { out.push(d); }
            d = d.succ_opt().unwrap();
        }
        out
    }

    /// Deterministic wiggly price path.
    fn path(t: usize, p0: f64, phase: f64) -> Vec<f64> {
        (0..t).map(|k| p0 * (1.0 + 0.002 * k as f64 + 0.03 * (k as f64 * 0.37 + phase).sin())).collect()
    }

    /// Synthetic panel: `px[c][t]` is used for open and close, adjusted and as-traded alike
    /// (NaN = no data). Deep liquidity (1e7 shares/day), rf = 0, no splits or dividends.
    fn panel(px: &[Vec<f64>]) -> Panel {
        let (n, t) = (px.len(), px[0].len());
        let mut m = Mat::nan(t, n);
        for (c, col) in px.iter().enumerate() { m.col_mut(c).copy_from_slice(col); }
        let volume = m.map(|p| if p.is_finite() { 1e7 } else { f64::NAN });
        let tickers: Vec<String> = (0..n).map(|c| format!("T{c}")).collect();
        Panel {
            dates: dates(t), index: tickers.iter().enumerate().map(|(i, s)| (s.clone(), i)).collect(), tickers,
            open: m.clone(), close: m.clone(), tr: m.clone(), raw_open: m.clone(), raw_close: m,
            raw_div: Mat::new(t, n, 0.0), split: Mat::new(t, n, 1.0), volume, rf: vec![0.0; t], next_session: None, fund: Default::default(),
            market: Default::default(), periods_per_year: 252.0, foreign_ccy: vec![false; n], signals: Default::default(), final_bars: Vec::new(), linked: None,
            eligible: vec![vec![true; t]; n], is_etf: vec![false; n], coverage: vec![1.0; t],
        }
    }

    fn cfg(costs: &str, capital: f64) -> BacktestConfig {
        BacktestConfig { initial_capital: capital, costs: preset(costs).unwrap(), cash_buffer: 0.0, ..Default::default() }
    }

    fn targets(n: usize, rows: &[(usize, Vec<f64>)]) -> Targets {
        let mut tg = Targets::new(n);
        for (i, w) in rows { tg.set(*i, w.clone()); }
        tg
    }

    fn run(p: &Panel, tg: &Targets, cfg: &BacktestConfig, start: usize) -> BacktestResult {
        run_backtest(p, &liquidity(p), tg, cfg, start, p.t() - 1, false)
    }

    fn close(a: f64, b: f64, tol: f64) -> bool { (a - b).abs() <= tol * (1.0 + a.abs().max(b.abs())) }

    /// The residual rule: only the fund is without a band, and cash never goes negative.
    #[test]
    fn residual_holding_takes_what_the_others_leave() {
        let tickers: Vec<String> = ["SXR8.DE", "BTC-EUR", "ETH-EUR"].map(String::from).into();
        let cfg = BacktestConfig { rebalance_band: 0.05, residual: Some("SXR8.DE"), ..cfg("etp_xetra", 300.0) };
        let px = [600.0, 60_000.0, 2_000.0];
        let orders = |w: [f64; 3], held: [f64; 3], cash: f64| residual_orders(&w, &held, cash, &px, 0, &tickers, &cfg);
        let euros = |dq: &[f64]| -> Vec<f64> { dq.iter().zip(&px).map(|(q, p)| q * p).collect() };
        // day one: 20% BTC, nothing in ETH, the rest (less 0.20% and 0.05%) in the fund
        let e = euros(&orders([0.8, 0.2, 0.0], [0.0; 3], 300.0));
        assert!((e[1] - 60.0).abs() < 0.01 && e[2] == 0.0, "{e:?}");
        assert!((e[0] * 1.0005 + 60.0 * 1.002 - 300.0).abs() < 0.01, "{e:?}");
        // an entry of exactly the band or less is skipped: all of it goes to the fund
        let e = euros(&orders([0.96, 0.04, 0.0], [0.0; 3], 300.0));
        assert!(e[1] == 0.0 && (e[0] - 299.85).abs() < 0.01, "{e:?}");
        // 20% held, target 24%: inside the band, so nothing trades, the fund included
        let held = [240.0 / 600.0, 60.0 / 60_000.0, 0.0];
        assert_eq!(orders([0.76, 0.24, 0.0], held, 0.0), vec![0.0; 3]);
        // target 0 always sells everything, and the fund buys with the proceeds
        let small = [297.0 / 600.0, 3.0 / 60_000.0, 0.0];
        let dq = orders([1.0, 0.0, 0.0], small, 0.0);
        assert_eq!(dq[1], -small[1]);
        assert!((dq[0] * 600.0 - 3.0 * 0.998 / 1.0005).abs() < 0.001, "{dq:?}");
        // buying crypto sells just enough of the fund to pay for it and both costs
        let e = euros(&orders([0.7, 0.3, 0.0], held, 0.0));
        let left = -e[0] * 0.9995 - e[1] * 1.002;
        assert!((e[1] - 30.0).abs() < 0.01 && (0.0..0.001).contains(&left), "{e:?} leaves {left}");
        // no price for something held: wait
        assert_eq!(residual_orders(&[1.0, 0.0, 0.0], &held, 0.0, &[600.0, f64::NAN, 1.0], 0, &tickers, &cfg), vec![0.0; 3]);
        // a deposit is invested without waiting for a crypto trade
        assert!(orders([0.8, 0.2, 0.0], held, 10.0)[0] > 0.0);
        // and a bill is paid from the fund
        assert!(orders([0.8, 0.2, 0.0], held, -5.0)[0] < 0.0);
    }

    #[test]
    fn holding_fee_accrues_on_the_calendar() {
        let mut p = panel(&[vec![100.0; T]]);
        p.tickers[0] = "BTC-EUR".into();
        p.index = [("BTC-EUR".to_string(), 0)].into();
        let mut c = cfg("zero_cost", 1_000.0);
        c.costs.holding_fee_by_ticker = [("BTC-EUR".to_string(), 0.015)].into();
        let r = run(&p, &targets(1, &[(0, vec![1.0])]), &c, 1);
        let days = (p.dates[T - 1] - p.dates[1]).num_days() as f64;
        let want = 1_000.0 * 0.985f64.powf(days / 365.0);
        let end = r.days.last().unwrap().equity;
        assert!((end - want).abs() < 1e-6, "{end} vs {want}");
        assert!((r.totals.holding_fee - (1_000.0 - want)).abs() < 0.01, "{}", r.totals.holding_fee);
        assert!((r.totals.total_costs() - r.totals.holding_fee).abs() < 1e-9);
    }

    #[test]
    fn buy_and_hold_zero_cost_tracks_price() {
        let p = panel(&[path(T, 100.0, 0.0)]);
        let start = 10;
        let r = run(&p, &targets(1, &[(start - 1, vec![1.0])]), &cfg("zero_cost", 100_000.0), start);
        assert_eq!(r.days.len(), T - start);
        assert_eq!(r.days[0].date, p.dates[start]);
        assert_eq!(r.trades.len(), 1);
        let tr = &r.trades[0];
        assert_eq!(tr.date, p.dates[start], "row at start-1 fills on day `start`");
        assert_eq!(tr.price, p.raw_open.get(start, 0));
        assert!(tr.shares * tr.price > 0.998 * 100_000.0, "fully invested on day one: {}", tr.shares * tr.price);
        assert_eq!(tr.commission + tr.fees + tr.slippage, 0.0);
        let cash = r.days[0].cash;
        assert!(close(cash, 100_000.0 - tr.shares * tr.price, 1e-12));
        for (k, day) in r.days.iter().enumerate() {
            let want = cash + tr.shares * p.raw_close.get(start + k, 0);
            assert!((day.equity - want).abs() < 1e-6, "day {k}: {} vs {want}", day.equity);
            assert_eq!(day.cash, cash);
        }
        assert_eq!(r.totals.total_costs(), 0.0);
    }

    #[test]
    fn row_on_start_day_fills_next_open() {
        let p = panel(&[path(T, 100.0, 0.0)]);
        let r = run(&p, &targets(1, &[(10, vec![1.0])]), &cfg("zero_cost", 100_000.0), 10);
        assert_eq!(r.trades[0].date, p.dates[11]);
        assert_eq!(r.days[0].equity, 100_000.0);
    }

    #[test]
    fn split_doubles_shares_and_keeps_equity_continuous() {
        let mut p = panel(&[path(T, 100.0, 0.5)]);
        let (ex, start) = (60, 10);
        p.split.set(ex, 0, 2.0);
        for t in ex..T {
            p.raw_open.set(t, 0, p.raw_open.get(t, 0) / 2.0);
            p.raw_close.set(t, 0, p.raw_close.get(t, 0) / 2.0);
        }
        let r = run(&p, &targets(1, &[(start - 1, vec![1.0])]), &cfg("zero_cost", 100_000.0), start);
        let sh0 = r.trades[0].shares;
        assert_eq!(r.trades.len(), 1, "a split is not a trade");
        assert!(close(r.positions[0].shares, 2.0 * sh0, 1e-12));
        for (k, day) in r.days.iter().enumerate() {
            // adjusted close is continuous; equity must follow it with no jump at the ex-date
            let want = day.cash + sh0 * p.close.get(start + k, 0);
            assert_eq!(day.cash, r.days[0].cash);
            assert!((day.equity - want).abs() < 1e-6, "day {}: {} vs {want}", start + k, day.equity);
        }
        // tax lots were split too: gain = pre-split shares x (adjusted price move)
        let want_gain = sh0 * (p.close.get(T - 1, 0) - p.raw_open.get(start, 0));
        assert!((r.end.unrealized_gain - want_gain).abs() < 1e-3, "{} vs {want_gain}", r.end.unrealized_gain);
    }

    fn div_run(withholding: f64, buy_row: usize) -> (Panel, BacktestResult) {
        let mut p = panel(&[vec![100.0; T]]);
        p.raw_div.set(40, 0, 1.5);
        let mut c = cfg("zero_cost", 100_000.0);
        c.costs.dividend_withholding = withholding;
        let r = run(&p, &targets(1, &[(buy_row, vec![1.0])]), &c, 10);
        (p, r)
    }

    #[test]
    fn dividend_credits_cash_on_ex_date() {
        let (_, r) = div_run(0.0, 9);
        let sh = r.trades[0].shares;
        let k = 40 - 10;
        assert!(close(r.days[k].cash - r.days[k - 1].cash, sh * 1.5, 1e-9));
        assert!(close(r.days[k].equity - r.days[k - 1].equity, sh * 1.5, 1e-9));
        assert!(close(r.totals.dividends, sh * 1.5, 1e-12));
        assert_eq!(r.totals.dividend_withholding, 0.0);
    }

    #[test]
    fn dividend_withholding_is_recorded() {
        let (_, r) = div_run(0.3, 9);
        let amt = r.trades[0].shares * 1.5;
        let k = 40 - 10;
        assert!(close(r.days[k].cash - r.days[k - 1].cash, 0.7 * amt, 1e-9));
        assert!(close(r.totals.dividends, amt, 1e-12));
        assert!(close(r.totals.dividend_withholding, 0.3 * amt, 1e-12));
        assert!(close(r.totals.total_costs(), 0.3 * amt, 1e-12));
    }

    #[test]
    fn buying_on_ex_date_gets_no_dividend() {
        let (_, r) = div_run(0.0, 39); // fills at the open of the ex-date
        assert_eq!(r.trades[0].date, dates(T)[40]);
        assert_eq!(r.totals.dividends, 0.0);
    }

    #[test]
    fn short_pays_dividend() {
        let mut p = panel(&[vec![100.0; T]]);
        p.raw_div.set(40, 0, 2.0);
        let c = BacktestConfig { allow_short: true, ..cfg("zero_cost", 100_000.0) };
        let r = run(&p, &targets(1, &[(9, vec![-0.5])]), &c, 10);
        let sh = r.trades[0].shares;
        assert!(sh < 0.0);
        assert!(close(r.days[30].cash - r.days[29].cash, sh * 2.0, 1e-9));
        assert!(close(r.days[30].equity, 100_000.0 + sh * 2.0, 1e-9));
    }

    #[test]
    fn delisted_position_is_sold_at_last_price() {
        let mut px = vec![path(T, 100.0, 0.0), path(T, 40.0, 1.0)];
        let gone = 80;
        for v in px[1][gone..].iter_mut() { *v = f64::NAN; }
        let p = panel(&px);
        let start = 10;
        let r = run(&p, &targets(2, &[(start - 1, vec![0.5, 0.5])]), &cfg("zero_cost", 100_000.0), start);
        let held: f64 = r.trades.iter().filter(|t| t.ticker == "T1" && t.reason == "buy").map(|t| t.shares).sum();
        let dl: Vec<&Trade> = r.trades.iter().filter(|t| t.reason == "delisted").collect();
        assert_eq!(dl.len(), 1);
        let last = p.raw_close.get(gone - 1, 1);
        assert_eq!((dl[0].date, dl[0].ticker.as_str(), dl[0].price), (p.dates[gone], "T1", last));
        assert!(close(dl[0].shares, -held, 1e-12));
        let k = gone - start;
        assert!(close(r.days[k].cash - r.days[k - 1].cash, held * last, 1e-9));
        assert_eq!(r.positions.len(), 1);
        assert_eq!(r.positions[0].ticker, "T0");
        // equity only moves with the surviving stock
        let sh0 = r.positions[0].shares;
        let move0 = sh0 * (p.raw_close.get(gone, 0) - p.raw_close.get(gone - 1, 0));
        assert!(close(r.days[k].equity - r.days[k - 1].equity, move0, 1e-9));
    }

    /// Constant as-traded price so the account's P&L is exactly minus its costs; the
    /// total-return series wiggles so the impact model sees non-zero volatility.
    fn flat_panel(n: usize, price: f64) -> Panel {
        let mut p = panel(&vec![vec![price; T]; n]);
        for c in 0..n { p.tr.col_mut(c).copy_from_slice(&path(T, price, c as f64)); }
        p
    }

    #[test]
    fn alpaca_costs_reconcile() {
        let p = flat_panel(1, 50.0);
        let c = BacktestConfig { cash_buffer: 0.005, ..cfg("alpaca", 100_000.0) };
        let cm = &c.costs;
        let r = run(&p, &targets(1, &[(9, vec![1.0]), (59, vec![0.0])]), &c, 10);
        assert_eq!(r.trades.len(), 2);
        let (buy, sell) = (&r.trades[0], &r.trades[1]);
        assert!(buy.shares > 0.0 && sell.shares < 0.0);
        assert!(close(buy.shares, -sell.shares, 1e-12), "full exit");
        assert!(r.positions.is_empty());
        // buy: no SEC fee, no TAF, only the CAT fee
        let bd = &r.days[0].costs;
        assert_eq!(bd.sec_fee, 0.0);
        assert!(close(bd.finra_taf, buy.shares * cm.cat_fee_per_share, 1e-12));
        assert_eq!(bd.commission, 0.0);
        assert!(bd.spread > 0.0 && bd.impact > 0.0);
        // sell: SEC on proceeds and TAF per share, both rounded up to the cent
        let sd = &r.days[50].costs;
        let q = -sell.shares;
        let sec = ((q * 50.0 * cm.sec_fee_per_million / 1e6) * 100.0).ceil() / 100.0;
        let taf = ((q * cm.finra_taf_per_share) * 100.0).ceil() / 100.0 + q * cm.cat_fee_per_share;
        assert!(close(sd.sec_fee, sec, 1e-9), "{} vs {sec}", sd.sec_fee);
        assert!(close(sd.finra_taf, taf, 1e-9), "{} vs {taf}", sd.finra_taf);
        // per-trade costs, per-day costs and totals agree
        let per_trade: f64 = r.trades.iter().map(|t| t.commission + t.fees + t.slippage).sum();
        assert!(close(per_trade, r.totals.trading_costs(), 1e-9));
        let per_day: f64 = r.days.iter().map(|d| d.costs.total_costs()).sum();
        assert!(close(per_day, r.totals.total_costs(), 1e-12));
        assert!(close(r.totals.total_costs(), r.totals.trading_costs(), 1e-12));
        // flat price: every dollar lost is a recorded cost
        let last = r.days.last().unwrap();
        assert!(close(last.equity, 100_000.0 - r.totals.total_costs(), 1e-9), "{} vs {}", last.equity, r.totals.total_costs());
        assert!(close(last.cash, last.equity, 1e-12));
    }

    #[test]
    fn ibkr_commission_minimum_and_whole_shares() {
        let p = flat_panel(1, 50.0);
        let c = cfg("ibkr_pro_tiered", 1_000.0);
        let r = run(&p, &targets(1, &[(9, vec![1.0]), (59, vec![0.0])]), &c, 10);
        assert_eq!(r.trades.len(), 2);
        for t in &r.trades {
            assert_eq!(t.shares.fract(), 0.0);
            assert!(t.shares.abs() <= 20.0);
            let want = 0.35 + t.shares.abs() * 0.0015;
            assert!(t.commission >= 0.35, "{}", t.commission);
            assert!(close(t.commission, want, 1e-12), "{} vs {want}", t.commission);
        }
        assert!(r.days.iter().all(|d| d.cash >= 0.0), "min cash {}", r.days.iter().map(|d| d.cash).fold(f64::INFINITY, f64::min));
        // a large order pays the per-share rate
        let r = run(&p, &targets(1, &[(9, vec![1.0])]), &cfg("ibkr_pro_tiered", 1_000_000.0), 10);
        let q = r.trades[0].shares;
        assert!(close(r.trades[0].commission, q * (0.0035 + 0.0015), 1e-12));
    }

    #[test]
    fn no_trade_band_skips_small_changes_but_not_exits() {
        // flat prices so weights do not drift between rebalances
        let p = panel(&[vec![100.0; T], vec![30.0; T]]);
        let tg = targets(2, &[(9, vec![0.5, 0.004]), (30, vec![0.502, 0.0]), (50, vec![0.0, 0.0])]);
        let r = run(&p, &tg, &cfg("zero_cost", 100_000.0), 10);
        let on = |i: usize| r.trades.iter().filter(|t| t.date == p.dates[i]).collect::<Vec<_>>();
        assert_eq!(on(10).len(), 2, "new positions always trade, however small");
        let d31 = on(31);
        assert_eq!(d31.len(), 1, "0.5 -> 0.502 is inside the band; the tiny exit is not");
        assert_eq!(d31[0].ticker, "T1");
        assert!(d31[0].shares < 0.0);
        assert_eq!(on(51).len(), 1);
        assert!(r.positions.is_empty());
    }

    #[test]
    fn whole_share_broker_keeps_integer_shares_and_cash_non_negative() {
        let px: Vec<Vec<f64>> = vec![path(250, 37.0, 0.0), path(250, 412.0, 1.3), path(250, 9.5, 2.1)];
        let p = panel(&px);
        let ws = [vec![0.5, 0.3, 0.2], vec![0.2, 0.5, 0.3], vec![0.34, 0.33, 0.33], vec![0.0, 0.9, 0.1], vec![1.0, 0.0, 0.0]];
        let rows: Vec<(usize, Vec<f64>)> = (0..24).map(|k| (9 + 10 * k, ws[k % ws.len()].clone())).collect();
        let c = cfg("ibkr_pro_tiered", 7_000.0);
        let r = run(&p, &targets(3, &rows), &c, 10);
        assert!(r.trades.len() > 20);
        for t in &r.trades { assert_eq!(t.shares.fract(), 0.0, "{t:?}"); }
        for pos in &r.positions { assert_eq!(pos.shares.fract(), 0.0); }
        let min_cash = r.days.iter().map(|d| d.cash).fold(f64::INFINITY, f64::min);
        assert!(min_cash > -0.01, "cash went negative: {min_cash}");
        assert_eq!(r.totals.margin_interest, 0.0);
    }

    #[test]
    fn close_execution_fills_at_next_close() {
        let mut p = panel(&[path(T, 100.0, 0.0)]);
        for t in 0..T { p.raw_open.set(t, 0, p.raw_close.get(t, 0) * 0.98); }
        let tg = targets(1, &[(9, vec![1.0])]);
        let c = BacktestConfig { execution: Execution::Close, ..cfg("zero_cost", 100_000.0) };
        let r = run(&p, &tg, &c, 10);
        assert_eq!(r.trades[0].date, p.dates[10]);
        assert_eq!(r.trades[0].price, p.raw_close.get(10, 0));
        assert!(close(r.days[0].equity, 100_000.0, 1e-9), "no P&L on the fill day");
        let o = run(&p, &tg, &cfg("zero_cost", 100_000.0), 10);
        assert_eq!(o.trades[0].price, p.raw_open.get(10, 0));
        assert!(o.days[0].equity > 100_000.0, "bought at the open, marked at the higher close");
    }

    #[test]
    fn idle_cash_earns_interest() {
        let mut p = panel(&[path(60, 100.0, 0.0)]);
        p.rf = vec![0.0002; 60];
        let none = Targets::new(1);
        let r = run(&p, &none, &cfg("zero_cost", 100_000.0), 0);
        let want = 100_000.0 * 1.0002f64.powi(60);
        assert!(close(r.days.last().unwrap().equity, want, 1e-9));
        assert!(close(r.totals.cash_interest, want - 100_000.0, 1e-9));
        // Alpaca pays nothing; IBKR pays on the balance above $10k, T-bill minus 0.5%
        let a = run(&p, &none, &cfg("alpaca", 100_000.0), 0);
        assert_eq!(a.days.last().unwrap().equity, 100_000.0);
        let small = run(&p, &none, &cfg("ibkr_pro_tiered", 9_000.0), 0);
        assert_eq!(small.totals.cash_interest, 0.0);
        let ib = run(&p, &none, &cfg("ibkr_pro_tiered", 20_000.0), 0);
        let first = 10_000.0 * (0.0002 * 252.0 - 0.005) / 252.0;
        assert!(close(ib.days[0].costs.cash_interest, first, 1e-9));
    }

    #[test]
    fn leverage_cap_scales_weights() {
        let p = panel(&[vec![100.0; T], vec![25.0; T]]);
        let r = run(&p, &targets(2, &[(9, vec![0.8, 0.8])]), &cfg("zero_cost", 100_000.0), 10);
        for pos in &r.positions { assert!(close(pos.value, 50_000.0, 1e-6), "{pos:?}"); }
        assert!(r.days.iter().all(|d| d.cash.abs() < 1e-3));
    }

    #[test]
    fn buying_power_scaling_keeps_cash_non_negative() {
        // full investment with no buffer: costs push the order past the cash on hand
        let p = flat_panel(2, 50.0);
        let r = run(&p, &targets(2, &[(9, vec![0.5, 0.5])]), &cfg("alpaca", 100_000.0), 10);
        let d = &r.days[0];
        assert!(d.cash >= 0.0 && d.cash < 0.002 * 100_000.0, "cash {}", d.cash);
        assert_eq!(r.totals.margin_interest, 0.0);
    }

    #[test]
    fn participation_cap_limits_order_size() {
        let mut p = panel(&[vec![100.0; T]]);
        p.volume = Mat::new(T, 1, 1_000.0); // ADV $100k -> 1% = 10 shares/day
        let r = run(&p, &targets(1, &[(9, vec![1.0])]), &cfg("zero_cost", 100_000.0), 10);
        assert_eq!(r.trades.len(), 1);
        assert!(close(r.trades[0].shares, 10.0, 1e-12), "{}", r.trades[0].shares);
    }

    #[test]
    fn nan_weight_leaves_position_alone() {
        let p = panel(&[path(T, 100.0, 0.0), path(T, 30.0, 2.0)]);
        let tg = targets(2, &[(9, vec![0.6, 0.4]), (30, vec![f64::NAN, 0.1])]);
        let r = run(&p, &tg, &cfg("zero_cost", 100_000.0), 10);
        let t0: Vec<&Trade> = r.trades.iter().filter(|t| t.ticker == "T0").collect();
        assert_eq!(t0.len(), 1, "NaN must mean 'leave as is', not 'sell': {t0:?}");
        assert!(r.positions.iter().any(|p| p.ticker == "T0"));
    }

    #[test]
    fn live_panel_settles_tax_and_fees_only_at_real_period_ends() {
        // a gain realized mid-sample; the panel ends mid-month (2023-06-16, a Friday)
        let px: Vec<f64> = (0..T).map(|i| 100.0 + i as f64).collect();
        let mut p = panel(&[px]);
        let mut c = cfg("zero_cost", 10_000.0);
        c.tax = TaxModel { enabled: true, ..TaxModel::default() };
        c.costs.monthly_fixed = 10.0;
        let tg = targets(1, &[(9, vec![1.0]), (59, vec![0.0])]);
        let last = |r: &BacktestResult| r.days.last().unwrap().costs.clone();

        // backtest: the last day ends the sample, so the year's tax and the month's fee are due
        let r = run(&p, &tg, &c, 10);
        assert!(last(&r).taxes > 0.0 && last(&r).fixed_fees == 10.0);

        // live replay: the next session is the following Monday, same month and year
        p.next_session = Some(p.dates[T - 1] + chrono::Duration::days(3));
        c.settle_at_end = false;
        let r = run(&p, &tg, &c, 10);
        assert_eq!(last(&r).taxes, 0.0);
        assert_eq!(last(&r).fixed_fees, 0.0);
        assert_eq!(r.totals.taxes, 0.0);

        // ... and when the next session is in a new year, it settles
        p.next_session = Some(NaiveDate::from_ymd_opt(2024, 1, 2).unwrap());
        let r = run(&p, &tg, &c, 10);
        assert!(last(&r).taxes > 0.0);
    }

    #[test]
    fn last_day_is_a_period_end_only_when_the_next_session_starts_one() {
        use crate::strategies::common::{period_ends, Freq};
        let mut p = flat_panel(1, 10.0);
        let t = p.t();
        assert_eq!(*period_ends(&p, Freq::Week).last().unwrap(), t - 1, "backtest: sample end");
        // last date is Friday 2023-06-16: Monday starts a new week but not a new month
        assert_eq!(p.dates[t - 1].weekday(), chrono::Weekday::Fri);
        p.next_session = Some(p.dates[t - 1] + chrono::Duration::days(3));
        assert_eq!(*period_ends(&p, Freq::Week).last().unwrap(), t - 1);
        assert_ne!(*period_ends(&p, Freq::Month).last().unwrap(), t - 1);
        // pretend today is Thursday with Friday still to come: no week end yet
        p.dates.pop();
        let t = p.t();
        p.next_session = Some(p.dates[t - 1] + chrono::Duration::days(1));
        assert!(*period_ends(&p, Freq::Week).last().unwrap() < t - 1);
    }

    // ---- markets -----------------------------------------------------------------------

    fn crypto_panel(px: Vec<f64>) -> Panel {
        let t = px.len();
        let mut d = NaiveDate::from_ymd_opt(2024, 1, 1).unwrap();
        let mut dates = Vec::new();
        for _ in 0..t { dates.push(d); d = d.succ_opt().unwrap(); }
        let mut m = Mat::nan(t, 1);
        m.col_mut(0).copy_from_slice(&px);
        Panel::from_prices(crate::market::Market::Crypto, dates, vec!["BTC-EUR".into()], m)
    }

    #[test]
    fn contributions_do_not_inflate_returns() {
        // flat price: deposits are the only thing that changes equity
        let p = flat_panel(1, 50.0);
        let mut c = cfg("zero_cost", 10_000.0);
        c.monthly_contribution = 100.0;
        let mut rows: Vec<(usize, Vec<f64>)> = vec![(9, vec![1.0])];
        for t in crate::strategies::common::period_ends(&p, crate::strategies::common::Freq::Month) { if t > 9 { rows.push((t, vec![1.0])); } }
        let r = run(&p, &targets(1, &rows), &c, 10);
        let months = (11..p.t()).filter(|&i| p.dates[i].month() != p.dates[i - 1].month()).count();
        assert!(months >= 4);
        assert!(close(r.contributions(), 100.0 * months as f64, 1e-12));
        assert!(close(r.days.last().unwrap().equity, 10_000.0 + r.contributions(), 1e-9));
        // paid in at the open of the month's first session and invested the same day
        let first = (11..p.t()).find(|&i| p.dates[i].month() != p.dates[i - 1].month()).unwrap();
        assert_eq!(r.days[first - 10].contribution, 100.0);
        assert!(r.days[first - 10].cash < 1.0, "deployed by the month-end target");
        // time-weighted: no return at all
        assert!(r.returns().iter().all(|x| x.abs() < 1e-12));
        let nav = r.nav();
        assert!(close(*nav.last().unwrap(), nav[0], 1e-12));
        // rising price: NAV tracks the price, equity grows faster because of the deposits
        let px = path(T, 100.0, 0.0);
        let p = panel(std::slice::from_ref(&px));
        let r = run(&p, &targets(1, &rows), &c, 10);
        let nav = r.nav();
        let price_ret = px[T - 1] / px[10] - 1.0;
        let nav_ret = nav[nav.len() - 1] / nav[0] - 1.0;
        assert!((nav_ret - price_ret).abs() < 1e-3, "nav {nav_ret} vs price {price_ret}");
        let eq = r.equity();
        assert!(eq[eq.len() - 1] / eq[0] - 1.0 > price_ret + 0.03, "raw equity is inflated by deposits");
        // money-weighted return is finite and sensible
        assert!(r.money_weighted_return(10_000.0, 252.0).is_finite());
        // without contributions nav() is exactly equity()
        let r0 = run(&p, &targets(1, &rows), &cfg("zero_cost", 10_000.0), 10);
        assert_eq!(r0.nav(), r0.equity());
    }

    #[test]
    fn crypto_fills_fees_and_365_day_accrual() {
        let p = crypto_panel(vec![30_000.0; 60]);
        let mut c = cfg("bitvavo", 1_000.0);
        let r = run(&p, &targets(1, &[(9, vec![1.0])]), &c, 10);
        let tr = &r.trades[0];
        // fractional to 8 decimals (scaled down so price + fees fit the cash); taker 0.25% + 2 bp slippage
        assert!(((tr.shares * 1e8).round() - tr.shares * 1e8).abs() < 1e-6, "8 decimals: {}", tr.shares);
        assert!(tr.shares * 30_000.0 * (1.0 + 0.0027) <= 1_000.0 && tr.shares * 30_000.0 > 990.0);
        assert!(r.days[0].cash >= 0.0);
        assert!(close(tr.commission, 0.0025 * tr.shares * 30_000.0, 1e-12));
        assert!(close(tr.slippage, 2e-4 * tr.shares * 30_000.0, 1e-12));
        assert_eq!(tr.fees, 0.0, "no SEC/FINRA/CAT fees on crypto");
        // a maker fill pays 0.15%
        c.maker_fraction = 1.0;
        let r = run(&p, &targets(1, &[(9, vec![1.0])]), &c, 10);
        assert!(close(r.trades[0].commission, 0.0015 * r.trades[0].shares * 30_000.0, 1e-12));
        // EUR 5 minimum order: a EUR 3 rebalance is skipped
        let c = BacktestConfig { rebalance_band: 0.0, rebalance_band_rel: 0.0, ..cfg("bitvavo", 1_000.0) };
        let r = run(&p, &targets(1, &[(9, vec![0.5]), (20, vec![0.503])]), &c, 10);
        assert_eq!(r.trades.len(), 1);
        // margin interest accrues over 365 bars a year on a 7-day panel
        let c = BacktestConfig { max_leverage: 2.0, ..cfg("bitvavo", 1_000.0) };
        let r = run(&p, &targets(1, &[(9, vec![1.5])]), &c, 10);
        let day = &r.days[5];
        let prev_cash = r.days[4].cash;
        assert!(prev_cash < 0.0);
        assert!(close(day.costs.margin_interest, -prev_cash * c.costs.margin_rate_spread / 365.0, 1e-9));
    }

    #[test]
    fn fx_fee_only_on_foreign_lines() {
        let mut p = flat_panel(2, 50.0);
        p.foreign_ccy = vec![false, true];
        let c = cfg("trading212_eur", 10_000.0);
        let r = run(&p, &targets(2, &[(9, vec![0.5, 0.5])]), &c, 10);
        assert_eq!(r.trades.len(), 2);
        let fx = r.totals.fx_fee;
        let foreign = r.trades.iter().find(|t| t.ticker == "T1").unwrap();
        assert!(close(fx, foreign.shares * 50.0 * 15e-4, 1e-12), "15 bp on the foreign line only: {fx}");
        assert_eq!(r.trades.iter().find(|t| t.ticker == "T0").unwrap().fees, 0.0);
        assert!(close(foreign.fees, fx, 1e-12));
        assert!(r.totals.total_costs() >= fx);
    }

    #[test]
    fn trading212_usd_pays_fx_on_every_buy_and_sell() {
        // US panel (nothing flagged foreign): a EUR account still converts on both sides
        let p = flat_panel(1, 50.0);
        assert!(p.foreign_ccy.iter().all(|f| !f));
        let c = BacktestConfig { rebalance_band: 0.0, rebalance_band_rel: 0.0, ..cfg("trading212_usd", 10_000.0) };
        let r = run(&p, &targets(1, &[(9, vec![1.0]), (30, vec![0.0])]), &c, 10);
        assert_eq!(r.trades.len(), 2);
        let (buy, sell) = (&r.trades[0], &r.trades[1]);
        assert!(buy.shares > 0.0 && sell.shares < 0.0);
        assert!(buy.shares.fract() != 0.0, "fractional shares: no whole-share rounding");
        let want = (buy.shares.abs() + sell.shares.abs()) * 50.0 * 15e-4;
        assert!(close(r.totals.fx_fee, want, 1e-9), "15 bp on both sides: {} vs {want}", r.totals.fx_fee);
        assert!((buy.fees - buy.shares * 50.0 * 15e-4).abs() < 0.01, "buy fees are the FX fee (plus a tiny CAT fee)");
        assert!(sell.fees > sell.shares.abs() * 50.0 * 15e-4, "sell: FX plus SEC/FINRA");
        assert_eq!(r.totals.commission, 0.0);
    }

    #[test]
    fn zero_band_trades_every_change() {
        let p = flat_panel(1, 50.0);
        let c = BacktestConfig { rebalance_band: 0.0, rebalance_band_rel: 0.0, ..cfg("zero_cost", 10_000.0) };
        let r = run(&p, &targets(1, &[(9, vec![1.0]), (20, vec![0.99]), (30, vec![1.0])]), &c, 10);
        assert_eq!(r.trades.len(), 3, "a 1% change trades with a zero band");
    }
}
