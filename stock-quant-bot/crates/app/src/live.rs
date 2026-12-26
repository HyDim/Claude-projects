//! Live paper trading as a journaled forward test.
//!
//! After each close (plus 20 minutes for Yahoo to settle) the runner refreshes prices, then for
//! every active session computes the strategy's targets on data up to that close and writes them
//! to the SQLite journal. A session's account is never stored: it is rebuilt by replaying the
//! journaled targets through the same backtest engine, filled at the real next-day opens with
//! the session's broker costs. So backtest and paper trading share one code path, restarts are
//! safe, and nothing can be "re-optimised" after the fact (journal rows are never overwritten).
//! During market hours the runner marks every session to market from delayed quotes.
//!
//! Each market (`qbot_core::market`) runs on its own calendar (see `calendar.rs`): a session
//! belongs to the market in its config (old journal rows default to US). The runner keeps one
//! loaded data snapshot per market and refreshes it when that market's latest bar settles:
//! US 20 minutes after the NYSE close, EU after the US close that EU signals read (orders at
//! the next Xetra open), crypto at 00:05 UTC (orders at that day's bar open). EU and crypto
//! are only loaded once their data has been downloaded (`qbot download --market eu|crypto`).
//!
//! The mixed account (crypto plus the S&P 500 fund, paper only) works from the clock, not from
//! the last SXR8 bar, because Yahoo sometimes skips one: at 00:05 UTC on a Xetra day T its
//! targets are computed from the crypto bars dated T-1 and journaled under the session before T;
//! they fill at T's close and are booked after midnight UTC, when both prices for T are final.
//! Nothing is journaled without both coins' bars, or once T's close has passed.
use anyhow::{anyhow, Result};
use chrono::{DateTime, Duration, NaiveDate, Utc};
use chrono_tz::America::New_York;
use qbot_core::data::yahoo;
use qbot_core::engine::{residual_orders, run_backtest, BacktestConfig, BacktestResult, Targets};
use qbot_core::data::panel::Panel;
use qbot_core::market::Market;
use qbot_core::strategies::{crypto_over_fund, portfolio::SleeveCache};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU32, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, RwLock};

use crate::calendar as cal;
use crate::journal::{Journal, Session};
use crate::report::{self, f, BacktestRequest, Context};

/// One loaded data snapshot plus the sleeve cache that belongs to it.
pub struct Engine {
    pub ctx: Context,
    pub cache: Mutex<SleeveCache>,
    pub loaded_at: DateTime<Utc>,
}

impl Engine {
    pub fn load(end: Option<NaiveDate>) -> Result<Self> {
        let mut ctx = Context::load_until(end)?;
        // The live panel stops at the latest close: tell the strategies when the next session
        // is, so a mid-week close isn't taken for a week end (and taxes aren't settled mid-year).
        let last = *ctx.panel.dates.last().ok_or_else(|| anyhow!("no price data loaded"))?;
        ctx.panel.next_session = Some(cal::next_trading_day(last));
        Ok(Self::from_context(ctx))
    }
    fn from_context(ctx: Context) -> Self { Engine { ctx, cache: Mutex::new(SleeveCache::default()), loaded_at: Utc::now() } }
    /// Load any market's data up to `end` (US: exactly [`Engine::load`]).
    pub fn load_market(m: Market, end: Option<NaiveDate>) -> Result<Self> {
        if m == Market::Us { return Self::load(end); }
        let mut ctx = Context::load_market(m, end)?;
        let last = *ctx.panel.dates.last().ok_or_else(|| anyhow!("no {m} price data loaded"))?;
        // mixed: the session after `end`, even if the fund's latest bars are missing
        let through = if m == Market::Mixed { end.map_or(last, |e| e.max(last)) } else { last };
        ctx.panel.next_session = Some(cal::m_next_session(m, through));
        Ok(Self::from_context(ctx))
    }
    pub fn market(&self) -> Market { self.ctx.market }
    pub fn last_date(&self) -> NaiveDate { *self.ctx.panel.dates.last().expect("non-empty panel") }

    /// Mixed only: the last date on which every coin has its final bar.
    fn crypto_through(&self) -> Option<NaiveDate> {
        let c = self.ctx.panel.linked.as_ref()?;
        c.dates.iter().rev().find(|d| c.missing_on(**d).is_empty()).copied()
    }
    /// Whether bar `d` is still missing at `now`; mixed also needs every coin's last settled day.
    fn behind(&self, d: NaiveDate, now: DateTime<Utc>) -> bool {
        self.last_date() < d
            || (self.market() == Market::Mixed && self.crypto_through() < Some(cal::m_last_settled(Market::Crypto, now)))
    }
    /// Mixed only: the session the current targets trade on, once the crypto bars before it are in.
    fn mixed_trade_day(&self) -> Option<NaiveDate> {
        let day = self.ctx.panel.next_session?;
        (self.crypto_through()? >= day - Duration::days(1)).then_some(day)
    }

    /// ETFs and current index members that traded the day before the last date but have no bar
    /// on it: usually a download that failed or lagged, occasionally a real delisting.
    /// Outside the US: any instrument (counted as `etfs`), and for EU the SPY close the last
    /// row's signal reads.
    pub fn missing_last_bar(&self) -> Missing {
        let p = &self.ctx.panel;
        let mut m = Missing::default();
        if p.t() < 2 { return m; }
        let (last, prev) = (p.t() - 1, p.t() - 2);
        if self.market() != Market::Us {
            for c in 0..p.n() {
                if qbot_core::market::FALLBACK_ONLY.contains(&p.tickers[c].as_str()) { continue; }
                if p.close.get(prev, c).is_finite() && !p.close.get(last, c).is_finite() {
                    m.etfs += 1;
                    if m.examples.len() < 5 { m.examples.push(p.tickers[c].clone()); }
                }
            }
            if self.market() == Market::Eu {
                if let Some(u) = cal::eu_signal_day(p.dates[last]) {
                    if p.signal("SPY").and_then(|s| s.dates.last()).is_none_or(|d| *d < u) {
                        m.etfs += 1;
                        m.examples.push(format!("SPY {u} (signal)"));
                    }
                }
            }
            return m;
        }
        for c in 0..p.n() {
            if !(p.is_etf[c] || p.eligible[c][last]) { continue; }
            if p.close.get(prev, c).is_finite() && !p.close.get(last, c).is_finite() {
                if p.is_etf[c] { m.etfs += 1 } else { m.stocks += 1 }
                if m.examples.len() < 5 { m.examples.push(p.tickers[c].clone()); }
            }
        }
        m
    }
}

#[derive(Default)]
pub struct Missing { pub stocks: usize, pub etfs: usize, pub examples: Vec<String> }

impl Missing {
    /// A couple of stocks can be genuine delistings; a missing ETF or more stocks means the
    /// download is incomplete and the targets would be computed from holes.
    fn acceptable(&self) -> bool { self.etfs == 0 && self.stocks <= 2 }
}

/// Refreshes (10 minutes apart) to wait for missing bars before trading without them.
const MAX_INCOMPLETE_TRIES: u32 = 6;

/// One market's loaded data and its refresh state.
struct Slot {
    engine: RwLock<Option<Arc<Engine>>>,
    /// False while the latest bars are incomplete; no new targets are journaled until it's true.
    data_ok: AtomicBool,
    incomplete_tries: AtomicU32,
    /// (bar date, refreshes so far) while the source hasn't published a settled bar.
    unpublished: Mutex<Option<(NaiveDate, u32)>>,
}

impl Slot {
    fn new(engine: Option<Engine>) -> Self {
        let ok = engine.as_ref().is_none_or(|e| e.missing_last_bar().acceptable());
        Slot { engine: RwLock::new(engine.map(Arc::new)), data_ok: AtomicBool::new(ok), incomplete_tries: AtomicU32::new(0),
               unpublished: Mutex::new(None) }
    }
    /// Count one more refresh that didn't bring bar `d`; returns the count for `d`.
    fn note_unpublished(&self, d: NaiveDate) -> u32 {
        let mut u = lock(&self.unpublished);
        let n = match *u { Some((x, n)) if x == d => n + 1, _ => 1 };
        *u = Some((d, n));
        n
    }
    /// Minutes between refreshes: 10, or 60 once bar `d` has been missing for a while (a
    /// source that skips a session, e.g. Yahoo's Xetra bars, would otherwise be polled all day).
    fn retry_minutes(&self, d: NaiveDate) -> i64 {
        if matches!(*lock(&self.unpublished), Some((x, n)) if x == d && n >= MAX_INCOMPLETE_TRIES) { 60 } else { 10 }
    }
    fn get(&self) -> Option<Arc<Engine>> { self.engine.read().unwrap_or_else(|e| e.into_inner()).clone() }
    fn set(&self, e: Engine) { *self.engine.write().unwrap_or_else(|e| e.into_inner()) = Some(Arc::new(e)); }
}

pub struct Live {
    /// One slot per market; US is loaded at start, EU and crypto on first use.
    slots: BTreeMap<Market, Slot>,
    journal: Mutex<Journal>,
    heartbeat: AtomicI64,
    runner_enabled: bool,
    signal_lock: Mutex<()>,
    load_lock: Mutex<()>,
}

/// Journal key for a per-market value (US keys keep their original names).
fn key(m: Market, k: &str) -> String { if m == Market::Us { k.to_string() } else { format!("{k}:{m}") } }

pub fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> { m.lock().unwrap_or_else(|e| e.into_inner()) }

/// One estimated order for the next open.
struct Order { col: usize, shares: f64, price: f64 }

/// A session rebuilt from its journal.
struct Replay {
    cfg: BacktestConfig,
    /// Panel index of the first journaled signal.
    first_idx: Option<usize>,
    /// (strategy, market benchmark, first execution index) once the first fill exists.
    run: Option<(BacktestResult, BacktestResult, usize)>,
    /// Targets journaled at the last close in the panel (orders for the next open), if any.
    last_row: Option<Vec<f64>>,
    shares: Vec<f64>,
    cash: f64,
    equity: f64,
}

impl Live {
    pub fn new(runner_enabled: bool) -> Result<Arc<Self>> {
        let journal = Journal::open(&qbot_core::data::data_dir().join("live.sqlite"))?;
        let end = cal::last_completed_session(cal::now_ny());
        let engine = match Engine::load(Some(end)) {
            Ok(e) => e,
            Err(e) => {
                tracing::warn!("no usable price data ({e}); downloading it now, which takes a few minutes the first time");
                crate::download::run(false, false)?;
                Engine::load(Some(end))?
            }
        };
        tracing::info!("data loaded: {} tickers through {}", engine.ctx.panel.n(), engine.last_date());
        Ok(Arc::new(Self::from_parts(engine, journal, runner_enabled)))
    }

    fn from_parts(us: Engine, journal: Journal, runner_enabled: bool) -> Self {
        let mut slots = BTreeMap::new();
        slots.insert(Market::Us, Slot::new(Some(us)));
        for m in [Market::Eu, Market::Crypto, Market::Mixed] { slots.insert(m, Slot::new(None)); }
        Live { slots, journal: Mutex::new(journal), heartbeat: AtomicI64::new(0), runner_enabled,
               signal_lock: Mutex::new(()), load_lock: Mutex::new(()) }
    }

    fn slot(&self, m: Market) -> &Slot { &self.slots[&m] }
    /// The US engine (always loaded).
    pub fn engine(&self) -> Arc<Engine> { self.slot(Market::Us).get().expect("US data loaded at start") }
    /// The engine of market `m`, loading its data on first use.
    pub fn engine_for(&self, m: Market) -> Result<Arc<Engine>> {
        if let Some(e) = self.slot(m).get() { return Ok(e); }
        let _g = lock(&self.load_lock);
        if let Some(e) = self.slot(m).get() { return Ok(e); }
        if !crate::download::has_data(m) {
            return Err(anyhow!("no {} data yet: run `qbot download --market {}`, then try again", m.name(), m.id()));
        }
        let eng = Engine::load_market(m, Some(cal::m_last_settled(m, Utc::now())))?;
        tracing::info!("{m} data loaded: {} instruments through {}", eng.ctx.panel.n(), eng.last_date());
        let ok = eng.missing_last_bar().acceptable();
        self.slot(m).set(eng);
        self.slot(m).data_ok.store(ok, Ordering::Relaxed);
        Ok(self.slot(m).get().expect("just loaded"))
    }
    /// Markets the runner looks after: US, plus any market whose data has been downloaded.
    fn active_markets(&self) -> Vec<Market> {
        Market::ALL.into_iter().filter(|m| *m == Market::Us || self.slot(*m).get().is_some() || crate::download::has_data(*m)).collect()
    }
    pub fn journal(&self) -> MutexGuard<'_, Journal> { lock(&self.journal) }

    fn msg(&self, level: &str, text: &str) {
        match level { "error" => tracing::error!("{text}"), "warning" => tracing::warn!("{text}"), _ => tracing::info!("{text}") }
        let _ = self.journal().message(level, text);
    }

    // ---- runner -----------------------------------------------------------------------
    pub fn spawn_runner(self: &Arc<Self>) {
        let me = self.clone();
        std::thread::Builder::new().name("runner".into()).spawn(move || me.runner_loop()).expect("spawn runner");
    }

    fn runner_loop(&self) {
        self.msg("info", "Runner started.");
        let mut last_refresh_try: BTreeMap<Market, DateTime<Utc>> = BTreeMap::new();
        let mut last_mark: BTreeMap<Market, DateTime<Utc>> = BTreeMap::new();
        loop {
            self.heartbeat.store(Utc::now().timestamp(), Ordering::Relaxed);
            for m in self.active_markets() {
                let step = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| -> Result<()> {
                    let now = Utc::now();
                    // the latest bar that is final (US: close + 20 minutes, as before)
                    let d = cal::m_last_settled(m, now);
                    let wait = Duration::minutes(self.slot(m).retry_minutes(d));
                    let due = last_refresh_try.get(&m).is_none_or(|t| Utc::now() - *t > wait);
                    let eng = self.engine_for(m)?;
                    let stale = eng.behind(d, now) || !self.slot(m).data_ok.load(Ordering::Relaxed);
                    if stale && due {
                        last_refresh_try.insert(m, Utc::now());
                        self.refresh_market(m, d)?;
                    }
                    self.compute_signals_for(m)?;
                    // the mixed account is valued once a day, when both of its prices are final
                    if m != Market::Mixed && cal::m_is_open(m, now) && last_mark.get(&m).is_none_or(|t| Utc::now() - *t >= Duration::minutes(5)) {
                        last_mark.insert(m, Utc::now());
                        self.mark_market(m)?;
                    }
                    Ok(())
                }));
                let tag = if m == Market::Us { String::new() } else { format!(" ({m})") };
                match step {
                    Ok(Ok(())) => {}
                    Ok(Err(e)) => self.msg("error", &format!("Runner step failed{tag}: {e:#}")),
                    Err(_) => self.msg("error", &format!("Runner step panicked{tag}; it will retry.")),
                }
            }
            std::thread::sleep(std::time::Duration::from_secs(30));
        }
    }

    pub fn runner_alive(&self) -> bool {
        self.runner_enabled && Utc::now().timestamp() - self.heartbeat.load(Ordering::Relaxed) < 120
    }

    /// Reload market `m`'s data from disk (e.g. after `POST /api/download-tickers` added price
    /// files) without downloading anything else.
    pub fn reload_market(&self, m: Market) -> Result<()> {
        let _g = lock(&self.load_lock);
        let through = cal::m_last_settled(m, Utc::now());
        // never move the snapshot forward past what the runner has checked: keep its last date
        let end = if m == Market::Mixed { through } else { self.slot(m).get().map_or(through, |e| e.last_date().min(through)) };
        let eng = Engine::load_market(m, Some(end))?;
        tracing::info!("{m} data reloaded: {} instruments through {}", eng.ctx.panel.n(), eng.last_date());
        self.slot(m).set(eng);
        Ok(())
    }

    /// Download fresh prices for market `m` and swap in a new engine.
    pub fn refresh_market(&self, m: Market, through: NaiveDate) -> Result<()> {
        let tag = if m == Market::Us { String::new() } else { format!("{} ", m.name()) };
        self.msg("info", &format!("Refreshing {tag}prices for the {} close...", through));
        let (ok, failed) = crate::download::refresh_market(m)?;
        // same lock as reload_market, so a dashboard reload can't swap an older snapshot back in
        let load_guard = lock(&self.load_lock);
        let eng = Engine::load_market(m, Some(through))?;
        let got = eng.last_date();
        let behind = eng.behind(through, Utc::now());
        let missing = eng.missing_last_bar();
        let slot = self.slot(m);
        slot.set(eng);
        drop(load_guard);
        if missing.acceptable() {
            slot.incomplete_tries.store(0, Ordering::Relaxed);
            slot.data_ok.store(true, Ordering::Relaxed);
        } else {
            let tries = slot.incomplete_tries.fetch_add(1, Ordering::Relaxed) + 1;
            let what = if m == Market::Us {
                format!("{} ETFs and {} stocks have no {got} bar yet (for example {})", missing.etfs, missing.stocks, missing.examples.join(", "))
            } else {
                format!("{}: {} series have no bar for {got} yet ({})", m.name(), missing.etfs, missing.examples.join(", "))
            };
            if tries < MAX_INCOMPLETE_TRIES {
                slot.data_ok.store(false, Ordering::Relaxed);
                self.msg("warning", &format!("{what}. Holding new targets and retrying in 10 minutes."));
            } else {
                slot.data_ok.store(true, Ordering::Relaxed);
                self.msg("warning", &format!("{what} after {tries} tries; going ahead without them."));
            }
        }
        let j = self.journal();
        j.set(&key(m, "last_data_refresh"), &Utc::now().to_rfc3339())?;
        j.set(&key(m, "last_data_date"), &got.to_string())?;
        drop(j);
        if behind {
            let src = if m == Market::Crypto { "Coinbase" } else { "Yahoo" };
            let n = slot.note_unpublished(through);
            if m == Market::Mixed {
                // the same files as the EU and crypto markets, which already say so
                tracing::info!("not every {tag}price for {through} is final yet (complete through {got}, try {n})");
            } else if n < MAX_INCOMPLETE_TRIES {
                self.msg("warning", &format!("{src} hasn't published the {tag}{through} bars yet (have {got}); retrying in 10 minutes."));
            } else if n == MAX_INCOMPLETE_TRIES {
                self.msg("warning", &format!("{src} still has no {tag}{through} bars after {n} tries (have {got}); retrying hourly until the next session."));
            } else {
                tracing::info!("{src} still has no {tag}{through} bars (try {n})");
            }
        } else {
            self.msg("info", &format!("{}rices updated through {got} ({ok} tickers, {failed} unavailable).", if tag.is_empty() { "P".to_string() } else { format!("{tag}p") }));
        }
        Ok(())
    }

    /// Journal new targets for every active session whose strategy issued a new row at or
    /// before the latest close. Idempotent: safe to call any number of times.
    pub fn compute_signals(&self) -> Result<()> {
        for m in Market::ALL {
            if self.slot(m).get().is_some() { self.compute_signals_for(m)?; }
        }
        Ok(())
    }

    /// [`Live::compute_signals`] for the sessions of one market.
    pub fn compute_signals_for(&self, m: Market) -> Result<()> { self.compute_signals_at(m, Utc::now()) }

    fn compute_signals_at(&self, m: Market, now: DateTime<Utc>) -> Result<()> {
        let _g = lock(&self.signal_lock);
        if !self.slot(m).data_ok.load(Ordering::Relaxed) { return Ok(()); }
        let Some(eng) = self.slot(m).get() else { return Ok(()) };
        let p = &eng.ctx.panel;
        let i = p.t() - 1;
        let d = if m == Market::Mixed {
            let Some(day) = eng.mixed_trade_day() else { return Ok(()) };
            if now >= cal::m_trade_time(m, day) { return Ok(()); }
            cal::m_prev_session(m, day)
        } else { p.dates[i] };
        let sessions = self.journal().sessions()?;
        for s in sessions.iter().filter(|s| s.status == "active" && s.config.market == m && d >= s.first_signal) {
            let last = self.journal().last_signal(&s.id)?;
            if last.is_some_and(|l| l >= d) { continue; }
            let bundle = {
                let mut cache = lock(&eng.cache);
                report::bundle_for(p, &s.config, s.capital, &mut cache)
            };
            let bundle = match bundle {
                Ok(b) => b,
                Err(e) => { self.msg("error", &format!("{}: couldn't compute targets: {e}", s.name)); continue; }
            };
            let Some((&ri, w)) = bundle.targets.rows.range(..=i).next_back() else { continue };
            // strategies rebalance weekly or monthly; only journal a row we haven't acted on yet
            // (mixed: a row a day, and the fund's last bar can be older than the signal date)
            let old = if m == Market::Mixed { ri != i } else { last.is_some_and(|l| p.dates[ri] <= l) };
            if old { continue; }
            let weights: BTreeMap<String, f64> = w.iter().enumerate()
                .filter(|(_, x)| x.is_finite() && x.abs() > 1e-9)
                .map(|(c, x)| (p.tickers[c].clone(), (x * 1e8).round() / 1e8)).collect();
            if self.journal().record_targets(&s.id, d, &weights)? {
                self.journal().set(&key(m, "last_signal_date"), &d.to_string())?;
                let text = if m == Market::Mixed {
                    let day = cal::m_next_session(m, d);
                    format!("{}: targets for {day} are in; they trade at that day's Xetra close.", s.name)
                } else {
                    format!("{}: new targets from the {} close ({} holdings); orders go in at the next open.", s.name, d, weights.len())
                };
                self.msg("info", &text);
            }
        }
        Ok(())
    }

    // ---- replay ----------------------------------------------------------------------
    fn replay(&self, eng: &Engine, s: &Session) -> Result<Replay> {
        let Context { panel: p, liq, .. } = &eng.ctx;
        let n = p.n();
        let last = p.t() - 1;
        let m = eng.market();
        if s.config.market != m { return Err(anyhow!("session is for the {} market", s.config.market)); }
        let mut cfg = s.config.engine_config()?;
        cfg.initial_capital = s.capital;
        cfg.cash_like_col = m.cash_proxy().and_then(|t| p.col(t));
        cfg.settle_at_end = false;
        let mut targets = Targets::new(n);
        // mixed: the journal key of the targets still to be traded
        let due = p.next_session.filter(|_| m == Market::Mixed).map(|day| cal::m_prev_session(m, day));
        let mut due_row = None;
        for (d, w) in self.journal().targets(&s.id)? {
            let mut row = vec![0.0; n];
            for (t, x) in &w { if let Some(c) = p.col(t) { row[c] = *x; } }
            if due == Some(d) { due_row = Some(row.clone()); }
            // a signal date missing from the panel means the data was revised; skip it. Mixed: the
            // orders are for the session after `d` only, and lapse if it has no row (a price is missing)
            let i = if m == Market::Mixed { p.date_index(cal::m_next_session(m, d)).and_then(|i| i.checked_sub(1)) } else { p.date_index(d) };
            if let Some(i) = i { targets.set(i, row); }
        }
        let first_idx = targets.rows.keys().next().copied();
        let last_row = if m == Market::Mixed { due_row } else { targets.rows.get(&last).cloned() };
        let mut rep = Replay { cfg, first_idx, run: None, last_row, shares: vec![0.0; n], cash: s.capital, equity: s.capital };
        if let Some(fi) = first_idx {
            let start = fi + 1;
            if start <= last {
                let res = run_backtest(p, liq, &targets, &rep.cfg, start, last, false);
                let mut spy = Targets::new(n);
                if let Some(c) = p.col(m.benchmark()) {
                    let mut row = vec![0.0; n];
                    row[c] = 1.0;
                    spy.set(fi, row);
                }
                let bench = run_backtest(p, liq, &spy, &rep.cfg, start, last, false);
                for pos in &res.positions { if let Some(c) = p.col(&pos.ticker) { rep.shares[c] = pos.shares; } }
                let day = res.days.last().expect("at least one day");
                rep.cash = day.cash;
                rep.equity = day.equity;
                rep.run = Some((res, bench, start));
            }
        }
        Ok(rep)
    }

    /// Orders the engine would send at the next open for the targets journaled at the last close
    /// (same no-trade band and share rounding as the engine; priced at the last close).
    fn pending(&self, eng: &Engine, rep: &Replay) -> Vec<Order> {
        let Some(w) = &rep.last_row else { return Vec::new() };
        let p = &eng.ctx.panel;
        let last = p.t() - 1;
        let cfg = &rep.cfg;
        if eng.market() == Market::Mixed { return mixed_orders(p, rep, w, &mixed_prices(p, None)); }
        let investable = rep.equity.max(0.0) * (1.0 - cfg.cash_buffer);
        let gross: f64 = w.iter().map(|x| x.abs()).sum();
        let scale = if gross > cfg.max_leverage && cfg.max_leverage > 0.0 { cfg.max_leverage / gross } else { 1.0 };
        let mut out = Vec::new();
        for c in 0..p.n() {
            let wt = w[c] * scale;
            if wt == 0.0 && rep.shares[c] == 0.0 { continue; }
            let px = p.raw_close.get(last, c);
            if !(px.is_finite() && px > 0.0) { continue; }
            let cur = rep.shares[c] * px;
            let tgt = wt * investable;
            let exiting = tgt == 0.0 && rep.shares[c] != 0.0;
            let band = cfg.rebalance_band.max(cfg.rebalance_band_rel * wt.abs()) * rep.equity.max(1e-9);
            if !exiting && rep.shares[c] != 0.0 && (tgt - cur).abs() < band { continue; }
            let new_sh = if exiting { 0.0 } else if cfg.costs.fractional_shares { cfg.costs.round_qty(tgt / px) } else { (tgt / px).trunc() };
            let q = new_sh - rep.shares[c];
            if q == 0.0 || (!exiting && (q * px).abs() < cfg.costs.min_order_notional) { continue; }
            out.push(Order { col: c, shares: q, price: px });
        }
        out.sort_by(|a, b| (b.shares * b.price).abs().partial_cmp(&(a.shares * a.price).abs()).unwrap_or(std::cmp::Ordering::Equal));
        out
    }

    /// Mixed only: the trading days since the last booked one that are over but not booked, because
    /// the fund or a coin has no final price for them, with those prices and the day's orders. They
    /// are booked if the price still comes; they never carry over to a later day.
    fn unbooked(&self, eng: &Engine, s: &Session, rep: &Replay, now: DateTime<Utc>) -> Result<Vec<Value>> {
        let m = Market::Mixed;
        let p = &eng.ctx.panel;
        let targets: BTreeMap<NaiveDate, BTreeMap<String, f64>> = self.journal().targets(&s.id)?.into_iter().collect();
        let through = cal::m_last_settled(m, now);
        let mut out = Vec::new();
        let mut day = eng.last_date().max(s.first_signal);
        loop {
            day = cal::m_next_session(m, day);
            if day > through { return Ok(out); }
            let missing: Vec<&str> = p.missing_on(day).into_iter().map(|c| p.tickers[c].as_str()).collect();
            if missing.is_empty() { continue; } // every price is there, only not loaded yet
            let orders = targets.get(&cal::m_prev_session(m, day)).map(|w| {
                let w: Vec<f64> = p.tickers.iter().map(|t| w.get(t).copied().unwrap_or(0.0)).collect();
                mixed_orders(p, rep, &w, &mixed_prices(p, Some(day)))
            }).unwrap_or_default();
            out.push(json!({
                "day": day.to_string(), "missing": missing,
                "orders": orders.iter().map(|o| json!({
                    "ticker": p.tickers[o.col], "side": if o.shares > 0.0 { "buy" } else { "sell" }, "amount": round2((o.shares * o.price).abs()),
                })).collect::<Vec<_>>(),
            }));
        }
    }

    // ---- intraday marks ----------------------------------------------------------------
    /// Mark every active session of market `m` to market. Orders queued at the last close are assumed
    /// filled at today's open (booked properly once today's bar is downloaded).
    pub fn mark_market(&self, m: Market) -> Result<()> {
        let Some(eng) = self.slot(m).get() else { return Ok(()) };
        let p = &eng.ctx.panel;
        let sessions: Vec<Session> = self.journal().sessions()?.into_iter().filter(|s| s.status == "active" && s.config.market == m).collect();
        let mut books = Vec::new();
        let mut tickers = std::collections::BTreeSet::new();
        for s in &sessions {
            let rep = self.replay(&eng, s)?;
            if rep.first_idx.is_none() { continue; }
            let (shares, cash) = after_pending(&rep, &self.pending(&eng, &rep));
            for (c, q) in shares.iter().enumerate() { if *q != 0.0 { tickers.insert(p.tickers[c].clone()); } }
            books.push((s.id.clone(), shares, cash));
        }
        if books.is_empty() { return Ok(()); }
        let quotes = yahoo::latest_quotes(&yahoo::client(), &tickers.into_iter().collect::<Vec<_>>());
        let last = p.t() - 1;
        let now = Utc::now();
        let j = self.journal();
        for (id, shares, cash) in books {
            let mut eq = cash;
            for (c, q) in shares.iter().enumerate() {
                if *q == 0.0 { continue; }
                let px = quotes.get(&p.tickers[c]).map(|q| q.price).filter(|x| x.is_finite() && *x > 0.0)
                    .unwrap_or_else(|| p.raw_close.get(last, c));
                if px.is_finite() { eq += q * px; }
            }
            j.add_mark(&id, now, eq)?;
        }
        j.prune_marks(now - Duration::days(7))?;
        Ok(())
    }

    // ---- sessions ----------------------------------------------------------------------
    pub fn create_session(&self, name: &str, capital: f64, broker: &str, config: Option<BacktestRequest>) -> Result<Session> {
        let name = name.trim();
        if name.is_empty() || name.chars().count() > 80 { return Err(anyhow!("give the session a name (up to 80 characters)")); }
        let mut cfg = config.unwrap_or_default();
        let m = cfg.market;
        let sym = m.currency_symbol();
        if !(capital.is_finite() && (100.0..=1e9).contains(&capital)) { return Err(anyhow!("starting sum must be between {sym}100 and {sym}1,000,000,000")); }
        cfg.capital = capital;
        cfg.broker = broker.to_string();
        cfg.capitals = None;
        cfg.normalize(); // outside the US the default broker is the market's
        cfg.check_market()?;
        cfg.engine_config()?; // validates the broker preset
        if cfg.strategy_def()?.is_none() && !cfg.strategy().sleeves.values().any(|v| *v) { return Err(anyhow!("turn on at least one strategy sleeve")); }
        if m != Market::Us { self.engine_for(m)?; }
        // first trade at the next regular open; its signal is the close before that open
        let first_open = if m == Market::Mixed { cal::m_next_trade_day(m, Utc::now()) }
                         else if m == Market::Us { cal::next_open(cal::now_ny()).date_naive() }
                         else { cal::m_next_open(m, Utc::now()).with_timezone(&cal::tz(m)).date_naive() };
        let broker = cfg.broker.clone();
        let s = Session {
            id: new_id(), name: name.to_string(), capital, broker, config: cfg, created: Utc::now(),
            first_signal: cal::m_prev_session(m, first_open), status: "active".into(),
        };
        self.journal().insert_session(&s)?;
        let what = if m == Market::Us { String::new() } else { format!(" ({})", m.name()) };
        self.msg("info", &format!("Paper session \"{}\"{what} created with {sym}{}; it trades from the {} {}.", s.name, thousands(capital), first_open,
                                  if m == Market::Mixed { "Xetra close" } else { "open" }));
        Ok(s)
    }

    pub fn delete_session(&self, id: &str) -> Result<bool> {
        let ok = self.journal().delete_session(id)?;
        if ok { self.msg("info", "A paper session was deleted."); }
        Ok(ok)
    }

    /// [`Live::view`], or what is left of a session that can't be shown, so the dashboard can
    /// still name it, say why and delete it.
    pub fn view_or_error(&self, s: &Session, detail: bool) -> Value {
        self.view(s, detail).unwrap_or_else(|e| json!({
            "id": s.id, "name": s.name, "capital": s.capital, "broker": s.broker,
            // unreadable settings: the market is unknown, not the default one
            "market": (s.status != "error").then(|| s.config.market.id()),
            "created": s.created.with_timezone(&cal::tz(s.config.market)).date_naive().to_string(),
            "status": "error", "error": format!("{e:#}"),
        }))
    }

    /// Summary row for the session list, or the full detail view.
    pub fn view(&self, s: &Session, detail: bool) -> Result<Value> { self.view_at(s, detail, Utc::now()) }

    fn view_at(&self, s: &Session, detail: bool, now: DateTime<Utc>) -> Result<Value> {
        if s.status == "error" { return Err(anyhow!("this session's saved settings can't be read, so it is paused")); }
        let m = s.config.market;
        let tz = cal::tz(m);
        let eng = self.engine_for(m)?;
        let p = &eng.ctx.panel;
        let rep = self.replay(&eng, s)?;
        let today = cal::m_today(m, now);
        let today_open = cal::m_open(m, today);
        let marks = self.journal().marks_since(&s.id, today_open)?;
        // marks cover today until today's bar is downloaded and booked
        let live_day = cal::m_is_session(m, today) && now >= today_open && p.dates[p.t() - 1] < today;
        let marks: Vec<(DateTime<Utc>, f64)> = if live_day { marks } else { Vec::new() };
        let eq_series = rep.run.as_ref().map(|(r, _, _)| r.equity()).unwrap_or_default();
        let close_eq = rep.equity;
        let prev_close = if eq_series.len() >= 2 { eq_series[eq_series.len() - 2] } else { s.capital };
        let (equity, day_pct) = match marks.last() {
            Some((_, e)) => (*e, e / close_eq - 1.0),
            None => (close_eq, if eq_series.len() >= 2 { close_eq / prev_close - 1.0 } else { 0.0 }),
        };
        let status = match s.status.as_str() {
            "active" if rep.run.is_none() => "waiting",
            st => st,
        };
        let mut v = json!({
            "id": s.id, "name": s.name, "capital": s.capital, "broker": s.broker,
            "created": s.created.with_timezone(&tz).date_naive().to_string(),
            "created_at": s.created.with_timezone(&tz).to_rfc3339(),
            "first_trade_date": p.dates.get(rep.first_idx.map(|i| i + 1).unwrap_or(usize::MAX)).map(|d| d.to_string())
                .unwrap_or_else(|| cal::m_next_session(m, s.first_signal).to_string()),
            "equity": round2(equity), "return_pct": f(equity / s.capital - 1.0), "day_pct": f(day_pct), "status": status,
            "data_through": p.dates[p.t() - 1].to_string(),
        });
        if m != Market::Us {
            let o = v.as_object_mut().unwrap();
            o.insert("market".into(), json!(m.id()));
            o.insert("currency".into(), json!(m.currency()));
        }
        if !detail { return Ok(v); }
        let o = v.as_object_mut().unwrap();
        o.insert("config".into(), serde_json::to_value(&s.config)?);
        // daily series and stats
        if let Some((res, bench, start)) = &rep.run {
            let dates = res.dates();
            let beq = bench.equity();
            o.insert("series".into(), json!({
                "dates": dates.iter().map(|d| d.to_string()).collect::<Vec<_>>(),
                "equity": eq_series.iter().map(|x| round2(*x)).collect::<Vec<_>>(),
                "benchmark": beq.iter().map(|x| round2(*x)).collect::<Vec<_>>(),
            }));
            let dd = qbot_stats::metrics::drawdown_series(&eq_series);
            let last_day = res.days.last().unwrap();
            o.insert("metrics".into(), json!({
                "total_return": f(close_eq / s.capital - 1.0),
                "benchmark_return": f(beq.last().copied().unwrap_or(s.capital) / s.capital - 1.0),
                "max_drawdown": f(dd.iter().cloned().fold(0.0, f64::min)),
                "days_live": dates.len(), "trades": res.trades.len(),
                "exposure": f(if last_day.equity > 0.0 { (last_day.long_value - last_day.cash_like) / last_day.equity } else { 0.0 }),
                "first_fill": p.dates[*start].to_string(),
            }));
            let t = &res.totals;
            o.insert("costs".into(), json!({
                "commission": t.commission, "sec_fee": t.sec_fee, "finra_taf": t.finra_taf, "spread": t.spread, "impact": t.impact,
                "margin_interest": t.margin_interest, "borrow_fee": t.borrow_fee, "fixed_fees": t.fixed_fees,
                "dividend_withholding": t.dividend_withholding, "taxes": t.taxes, "dividends": t.dividends, "cash_interest": t.cash_interest,
                "total_costs": t.total_costs(), "costs_pct_of_capital": t.total_costs() / s.capital,
            }));
            if m != Market::Us {
                let c = o.get_mut("costs").and_then(Value::as_object_mut).unwrap();
                c.insert("fx_fee".into(), json!(t.fx_fee));
                if m == Market::Mixed { c.insert("holding_fee".into(), json!(t.holding_fee)); }
                if res.contributions() != 0.0 { c.insert("contributions".into(), json!(res.contributions())); }
            }
            o.insert("positions".into(), Value::Array(res.positions.iter().map(|pp| json!({
                "ticker": pp.ticker, "shares": pp.shares, "price": pp.price, "value": round2(pp.value),
                "weight": if close_eq > 0.0 { pp.value / close_eq } else { 0.0 },
            })).collect()));
            o.insert("trades".into(), Value::Array(res.trades.iter().rev().take(500).map(|tr| json!({
                "date": tr.date.to_string(), "ticker": tr.ticker, "shares": tr.shares, "price": tr.price, "notional": round2(tr.notional),
                "commission": tr.commission, "fees": tr.fees, "slippage": tr.slippage, "reason": tr.reason,
            })).collect()));
        } else {
            o.insert("series".into(), json!({"dates": [], "equity": [], "benchmark": []}));
            o.insert("positions".into(), json!([]));
            o.insert("trades".into(), json!([]));
            o.insert("costs".into(), json!({}));
            o.insert("metrics".into(), json!({}));
        }
        // orders for the next open (or this morning's, until today's bar is booked)
        let last_d = p.dates[p.t() - 1];
        let exec_day = if m == Market::Mixed { p.next_session.unwrap_or(last_d) } else { cal::m_next_session(m, last_d) };
        let filled_today = now >= cal::m_trade_time(m, exec_day);
        let when = match (m == Market::Mixed, filled_today) {
            (true, true) => format!("{exec_day} Xetra close (booked after midnight UTC)"),
            (true, false) => format!("{exec_day} Xetra close"),
            (_, true) => format!("{exec_day} open (booked after the close)"),
            _ => format!("{exec_day} open"),
        };
        let orders = self.pending(&eng, &rep);
        if m == Market::Mixed {
            let mut plan = mixed_plan(&eng, s, &rep, &orders, now)?;
            plan["unbooked"] = Value::Array(self.unbooked(&eng, s, &rep, now)?);
            o.insert("plan".into(), plan);
        }
        o.insert("pending_orders".into(), Value::Array(orders.iter().map(|od| json!({
            "ticker": p.tickers[od.col], "side": if od.shares > 0.0 { "buy" } else { "sell" },
            "shares": (od.shares.abs() * 1e6).round() / 1e6, "est_price": round2(od.price),
            "est_notional": round2(od.shares.abs() * od.price), "when": when,
        })).collect()));
        o.insert("intraday".into(), json!({
            "times": marks.iter().map(|(t, _)| t.with_timezone(&tz).to_rfc3339()).collect::<Vec<_>>(),
            "equity": marks.iter().map(|(_, e)| round2(*e)).collect::<Vec<_>>(),
            "prev_close": round2(close_eq),
        }));
        Ok(v)
    }

    pub fn status(&self) -> Result<Value> {
        let now = cal::now_ny();
        let eng = self.engine();
        let j = self.journal();
        let mut msgs: Vec<Value> = j.recent_messages(6)?.into_iter()
            .filter(|m| Utc::now() - m.ts < Duration::days(3))
            .map(|m| json!({"level": m.level, "text": m.text, "ts": m.ts.with_timezone(&New_York).to_rfc3339()})).collect();
        let d = cal::last_completed_session(now);
        if eng.last_date() < d && now >= cal::close_dt(d) + Duration::minutes(20) {
            msgs.insert(0, json!({"level": "warning", "text": format!("Price data ends {}; the {} close hasn't been downloaded yet.", eng.last_date(), d)}));
        }
        let refreshed = j.get("last_data_refresh")?.unwrap_or_else(|| eng.loaded_at.to_rfc3339());
        let refreshed = DateTime::parse_from_rfc3339(&refreshed).map(|t| t.with_timezone(&New_York).to_rfc3339()).unwrap_or(refreshed);
        // the other markets: one entry each once their data is downloaded
        let mut markets = Vec::new();
        for m in self.active_markets().into_iter().filter(|m| *m != Market::Us) {
            let unow = Utc::now();
            let tz = cal::tz(m);
            let loaded = self.slot(m).get();
            let d = cal::m_last_settled(m, unow);
            if let Some(e) = &loaded {
                // (mixed reads the EU and crypto files, whose own warnings cover it)
                if e.last_date() < d && m != Market::Mixed && self.runner_alive() {
                    msgs.insert(0, json!({"level": "warning", "text": format!("{} price data ends {}; the {} bar hasn't been downloaded yet.", m.name(), e.last_date(), d)}));
                }
            }
            markets.push(json!({
                "id": m.id(), "name": m.name(), "currency": m.currency(),
                "market_open": cal::m_is_open(m, unow),
                "next_open": cal::m_next_open(m, unow).with_timezone(&tz).to_rfc3339(),
                "data_through": loaded.as_ref().map(|e| e.last_date().to_string()),
                "last_data_refresh": j.get(&key(m, "last_data_refresh"))?,
                "last_signal_date": j.get(&key(m, "last_signal_date"))?,
            }));
        }
        Ok(json!({
            "market_open": cal::is_open(now),
            "now_et": now.to_rfc3339(),
            "next_open": cal::next_open(now).to_rfc3339(),
            "next_close": cal::next_close(now).to_rfc3339(),
            "last_data_refresh": refreshed,
            "data_through": eng.last_date().to_string(),
            "last_signal_date": j.get("last_signal_date")?,
            "runner_alive": self.runner_alive(),
            "messages": msgs,
            "markets": markets,
        }))
    }
}

/// Mixed: every holding's latest close, or its latest before `before`. The crypto closes are
/// newer than the fund's last bar.
fn mixed_prices(p: &Panel, before: Option<NaiveDate>) -> Vec<f64> {
    let latest = |q: &Panel, k: usize| (0..q.t()).rev().filter(|&i| before.is_none_or(|b| q.dates[i] < b))
        .map(|i| q.raw_close.get(i, k)).find(|x| x.is_finite()).unwrap_or(f64::NAN);
    (0..p.n()).map(|c| match p.linked.as_ref().and_then(|l| Some((l, l.col(&p.tickers[c])?))) {
        Some((l, k)) => latest(l, k),
        None => latest(p, c),
    }).collect()
}

/// Mixed: the orders that take the replayed account to the weights `w` at the prices `px`.
fn mixed_orders(p: &Panel, rep: &Replay, w: &[f64], px: &[f64]) -> Vec<Order> {
    let Some(r) = rep.cfg.residual.and_then(|t| p.col(t)) else { return Vec::new() };
    residual_orders(w, &rep.shares, rep.cash, px, r, &p.tickers, &rep.cfg).into_iter().enumerate()
        .filter(|(_, q)| *q != 0.0).map(|(col, shares)| Order { col, shares, price: px[col] }).collect()
}

/// What to do today in the mixed account: the trading day, whether its targets are in, and per
/// holding the target, what is held now and the order in euros.
fn mixed_plan(eng: &Engine, s: &Session, rep: &Replay, orders: &[Order], now: DateTime<Utc>) -> Result<Value> {
    let m = Market::Mixed;
    let p = &eng.ctx.panel;
    let tz = cal::tz(m);
    // the clock decides the day, so a runner that is behind can't show yesterday's plan as today's
    let day = cal::m_next_session(m, cal::m_last_settled(m, now));
    let signal_at = cal::m_settled_at(Market::Crypto, day - Duration::days(1));
    let (key, closes) = (cal::m_prev_session(m, day), cal::m_trade_time(m, day));
    let target = rep.last_row.as_ref().filter(|_| p.next_session == Some(day));
    let starts_later = key < s.first_signal;
    let state = match target {
        Some(_) if now < closes => "trade",
        Some(_) => "closed",
        None if now < signal_at => "waiting",
        None if starts_later => "not_started",
        None if now < closes => "no_signal",
        None => "missed",
    };
    let px = mixed_prices(p, None);
    let equity = rep.cash + (0..p.n()).filter(|c| rep.shares[*c] != 0.0).map(|c| rep.shares[c] * px[c]).sum::<f64>();
    let row = |c: usize| {
        let held = if rep.shares[c] != 0.0 { rep.shares[c] * px[c] } else { 0.0 };
        let order = orders.iter().find(|o| o.col == c).filter(|_| target.is_some()).map_or(0.0, |o| o.shares * o.price);
        let w = target.map(|w| w[c]);
        json!({
            "ticker": p.tickers[c], "weight": w, "target_value": w.map(|w| round2(w * equity)), "now_value": round2(held),
            "now_weight": if equity > 0.0 { held / equity } else { 0.0 },
            "action": if order > 0.0 { "buy" } else if order < 0.0 { "sell" } else { "keep" }, "amount": round2(order.abs()),
        })
    };
    let next = cal::m_next_session(m, day);
    Ok(json!({
        "trade_day": day.to_string(), "trade_at": closes.with_timezone(&tz).to_rfc3339(), "state": state,
        "early_close": cal::xetra_early_close(day),
        "signal_at": signal_at.with_timezone(&tz).to_rfc3339(),
        "next_trade_day": next.to_string(),
        "next_signal_at": cal::m_settled_at(Market::Crypto, next - Duration::days(1)).with_timezone(&tz).to_rfc3339(),
        "cap": crypto_over_fund::cap(&s.config.params)?, "band": rep.cfg.rebalance_band,
        "equity": round2(equity), "cash": round2(rep.cash),
        "priced": {"fund": eng.last_date().to_string(), "crypto": eng.crypto_through().map(|d| d.to_string())},
        "targets": (0..p.n()).map(row).collect::<Vec<_>>(),
        "paper_only": true, "verdict": crypto_over_fund::VERDICT,
    }))
}

/// Holdings and cash after the queued orders fill at the last close price (estimate).
fn after_pending(rep: &Replay, orders: &[Order]) -> (Vec<f64>, f64) {
    let mut shares = rep.shares.clone();
    let mut cash = rep.cash;
    for o in orders { shares[o.col] += o.shares; cash -= o.shares * o.price; }
    (shares, cash)
}

fn round2(x: f64) -> f64 { (x * 100.0).round() / 100.0 }

fn thousands(x: f64) -> String {
    let s = format!("{:.0}", x.abs());
    let mut out = String::new();
    for (i, ch) in s.chars().enumerate() {
        if i > 0 && (s.len() - i) % 3 == 0 { out.push(','); }
        out.push(ch);
    }
    out
}

fn new_id() -> String {
    use rand_like::next;
    format!("s{:x}{:04x}", Utc::now().timestamp_millis(), next() & 0xffff)
}

/// Tiny id-salt source (no extra dependency): hashes time and a counter.
mod rand_like {
    use std::hash::{BuildHasher, Hasher};
    use std::sync::atomic::{AtomicU64, Ordering};
    static N: AtomicU64 = AtomicU64::new(0);
    pub fn next() -> u64 {
        let mut h = std::collections::hash_map::RandomState::new().build_hasher();
        h.write_u64(N.fetch_add(1, Ordering::Relaxed));
        h.finish()
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// The paper path (journal -> replay) must reproduce a direct backtest of the same targets.
    #[test]
    fn replay_matches_backtest() {
        if std::env::var("QBOT_DATA").is_err() && std::path::Path::new("../../data/prices").exists() {
            std::env::set_var("QBOT_DATA", "../../data");
        }
        let Ok(eng) = Engine::load(None) else { eprintln!("no data; skipped"); return };
        let p = &eng.ctx.panel;
        let live = Live::from_parts(Engine::load(None).unwrap(), Journal::in_memory().unwrap(), false);
        let first = NaiveDate::from_ymd_opt(2026, 10, 1).unwrap();
        let fi = p.first_on_or_after(first);
        let s = Session { id: "t".into(), name: "t".into(), capital: 10_000.0, broker: "alpaca".into(), config: BacktestRequest::default(),
                          created: Utc::now(), first_signal: p.dates[fi], status: "active".into() };
        let bundle = qbot_core::strategies::portfolio::build_targets(p, &s.config.strategy(), s.capital, &mut lock(&eng.cache)).unwrap();
        // journal exactly what the runner would: the latest row at the first signal, then each new row
        let mut direct = Targets::new(p.n());
        let w0 = bundle.targets.ffill_at(fi).unwrap().clone();
        let to_map = |w: &Vec<f64>| -> BTreeMap<String, f64> { w.iter().enumerate().filter(|(_, x)| x.abs() > 1e-9).map(|(c, x)| (p.tickers[c].clone(), *x)).collect() };
        live.journal().record_targets("t", p.dates[fi], &to_map(&w0)).unwrap();
        direct.set(fi, w0);
        for (&i, w) in bundle.targets.rows.range(fi + 1..) {
            live.journal().record_targets("t", p.dates[i], &to_map(w)).unwrap();
            direct.set(i, w.clone());
        }
        let rep = live.replay(&live.engine(), &s).unwrap();
        let (res, bench, start) = rep.run.as_ref().expect("fills exist");
        assert_eq!(*start, fi + 1);
        let mut cfg = s.config.engine_config().unwrap();
        cfg.cash_like_col = p.col(qbot_core::data::universe::CASH_PROXY);
        let want = run_backtest(p, &eng.ctx.liq, &direct, &cfg, fi + 1, p.t() - 1, false);
        let (a, b) = (res.equity(), want.equity());
        assert_eq!(a.len(), b.len());
        for (x, y) in a.iter().zip(&b) { assert!((x / y - 1.0).abs() < 1e-9, "{x} vs {y}"); }
        // invested from the first open, and the SPY benchmark too
        assert!(res.days[0].long_value > 0.9 * s.capital, "first-day exposure {}", res.days[0].long_value);
        assert!(bench.days[0].long_value > 0.9 * s.capital);
        // after replay, the estimated pending orders are exactly the ones for the last journaled row (if any)
        let orders = live.pending(&live.engine(), &rep);
        if rep.last_row.is_none() { assert!(orders.is_empty()); }
    }

    /// A crypto session (registry strategy, EUR, 7-day calendar) replays exactly like a
    /// backtest of its journaled targets, and its view carries the market.
    #[test]
    fn crypto_session_replays_like_a_backtest() {
        if std::env::var("QBOT_DATA").is_err() && std::path::Path::new("../../data/prices").exists() {
            std::env::set_var("QBOT_DATA", "../../data");
        }
        let Ok(us) = Engine::load(None) else { eprintln!("no data; skipped"); return };
        if !crate::download::has_data(Market::Crypto) { eprintln!("no crypto data; skipped"); return; }
        let live = Live::from_parts(us, Journal::in_memory().unwrap(), false);
        let eng = live.engine_for(Market::Crypto).unwrap();
        let p = &eng.ctx.panel;
        assert_eq!(p.periods_per_year, 365.0);
        let mut cfg = BacktestRequest::for_market(Market::Crypto);
        cfg.capital = 1_000.0;
        // fixed 50/50 weights keep the expected targets simple (the crypto default is now the
        // trend strategy, whose weights depend on the data)
        cfg.strategy = Some("crypto_buy_hold_5050".into());
        let fi = p.first_on_or_after(NaiveDate::from_ymd_opt(2026, 9, 1).unwrap());
        let s = Session { id: "c".into(), name: "c".into(), capital: 1_000.0, broker: cfg.broker.clone(), config: cfg,
                          created: Utc::now(), first_signal: p.dates[fi], status: "active".into() };
        live.journal().insert_session(&s).unwrap();
        let bundle = report::bundle_for(p, &s.config, s.capital, &mut lock(&eng.cache)).unwrap();
        let mut direct = Targets::new(p.n());
        let to_map = |w: &Vec<f64>| -> BTreeMap<String, f64> { w.iter().enumerate().filter(|(_, x)| x.abs() > 1e-9).map(|(c, x)| (p.tickers[c].clone(), *x)).collect() };
        let w0 = bundle.targets.ffill_at(fi).unwrap().clone();
        live.journal().record_targets("c", p.dates[fi], &to_map(&w0)).unwrap();
        direct.set(fi, w0);
        for (&i, w) in bundle.targets.rows.range(fi + 1..) {
            live.journal().record_targets("c", p.dates[i], &to_map(w)).unwrap();
            direct.set(i, w.clone());
        }
        let rep = live.replay(&eng, &s).unwrap();
        let (res, bench, start) = rep.run.as_ref().expect("fills exist");
        assert_eq!(*start, fi + 1);
        let want = run_backtest(p, &eng.ctx.liq, &direct, &s.config.engine_config().unwrap(), fi + 1, p.t() - 1, false);
        let (a, b) = (res.equity(), want.equity());
        assert_eq!(a.len(), b.len());
        for (x, y) in a.iter().zip(&b) { assert!((x / y - 1.0).abs() < 1e-9, "{x} vs {y}"); }
        // weekends are sessions, fees are Bitvavo's taker 0.25%, benchmark is BTC
        assert!(res.dates().windows(2).all(|w| (w[1] - w[0]).num_days() == 1));
        let t0 = &res.trades[0];
        // (commission is charged on the pre-spread value; notional includes the spread)
        assert!((t0.commission / t0.notional / 0.0025 - 1.0).abs() < 0.005, "{} on {}", t0.commission, t0.notional);
        assert!(bench.positions.iter().all(|x| x.ticker == "BTC-EUR"));
        // the runner journals a fresh session's targets at the latest settled bar
        let s2 = Session { id: "c2".into(), first_signal: p.dates[p.t() - 1], ..s.clone() };
        live.journal().insert_session(&s2).unwrap();
        live.compute_signals_for(Market::Crypto).unwrap();
        let rows = live.journal().targets("c2").unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].0, p.dates[p.t() - 1]);
        assert_eq!(rows[0].1.get("BTC-EUR"), Some(&0.5));
        assert_eq!(rows[0].1.get("ETH-EUR"), Some(&0.5));
        let v = live.view(&s, true).unwrap();
        assert_eq!(v["market"], "crypto");
        assert_eq!(v["currency"], "EUR");
    }

    /// A pie paper session: `config.params` survives the journal and reaches the live engine,
    /// whose targets are the pie's weights; the session replays with the pie's no-sell band.
    #[test]
    fn pie_session_uses_its_params_live() {
        if std::env::var("QBOT_DATA").is_err() && std::path::Path::new("../../data/prices").exists() {
            std::env::set_var("QBOT_DATA", "../../data");
        }
        let Ok(us) = Engine::load(None) else { eprintln!("no data; skipped"); return };
        let live = Live::from_parts(us, Journal::in_memory().unwrap(), false);
        let eng = live.engine();
        let p = &eng.ctx.panel;
        let params = serde_json::json!({"holdings": {"MSFT": 0.6, "AAPL": 0.4}, "rebalance": "drift"});
        let cfg = BacktestRequest { strategy: Some("pie".into()), broker: "trading212_usd".into(), params: params.clone(), ..Default::default() };
        let s = Session { id: "p".into(), name: "pie".into(), capital: 5_000.0, broker: cfg.broker.clone(), config: cfg,
                          created: Utc::now(), first_signal: p.dates[p.t() - 1], status: "active".into() };
        live.journal().insert_session(&s).unwrap();
        let back = live.journal().session("p").unwrap().unwrap();
        assert_eq!(back.config.params, params, "params stored with the session");
        live.compute_signals_for(Market::Us).unwrap();
        let rows = live.journal().targets("p").unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].1.get("MSFT"), Some(&0.6));
        assert_eq!(rows[0].1.get("AAPL"), Some(&0.4));
        assert_eq!(rows[0].1.len(), 2);
        let ec = back.config.engine_config().unwrap();
        assert!(ec.rebalance_band_rel > 1e3 && ec.cash_buffer == 0.0 && ec.costs.id == "trading212_usd");
    }

    // ---- the mixed account, on synthetic prices ---------------------------------------
    pub(crate) fn day(s: &str) -> NaiveDate { s.parse().unwrap() }
    fn utc(s: &str) -> DateTime<Utc> { format!("{s}:00Z").parse().unwrap() }

    /// A mixed engine as the runner would load it: the fund's bars on `xetra` dates (100 a
    /// share), crypto through `crypto_last`, data settled through `through`.
    pub(crate) fn mixed_engine(xetra: &[NaiveDate], crypto_last: NaiveDate, through: NaiveDate) -> Engine {
        mixed_engine_with(xetra, crypto_last, through, &[])
    }
    /// The same, without ether's bars on the `no_eth` days.
    fn mixed_engine_with(xetra: &[NaiveDate], crypto_last: NaiveDate, through: NaiveDate, no_eth: &[NaiveDate]) -> Engine {
        use qbot_core::mat::Mat;
        let d0 = day("2025-01-01");
        let days = (crypto_last - d0).num_days() as usize + 1;
        let mut px = Mat::nan(days, 2);
        for k in 0..days {
            let x = k as f64;
            px.set(k, 0, 50_000.0 * 1.002f64.powf(x) * (1.0 + 0.01 * (x * 0.9).sin()));
            px.set(k, 1, 2_000.0 * 1.001f64.powf(x) * (1.0 + 0.02 * (x * 0.8).sin()));
        }
        for d in no_eth { px.set((*d - d0).num_days() as usize, 1, f64::NAN); }
        let crypto = Panel::from_prices(Market::Crypto, (0..days).map(|k| d0 + Duration::days(k as i64)).collect(), vec!["BTC-EUR".into(), "ETH-EUR".into()], px);
        let mut panel = Panel::from_prices(Market::Mixed, xetra.to_vec(), vec!["SXR8.DE".into()], Mat::new(xetra.len(), 1, 100.0)).link(crypto);
        panel.next_session = Some(cal::m_next_session(Market::Mixed, through));
        let liq = qbot_core::engine::liquidity(&panel);
        let spy_targets = Targets::new(panel.n());
        Engine::from_context(Context { market: Market::Mixed, panel, liq, spy_targets })
    }
    pub(crate) fn sessions_until(last: NaiveDate) -> Vec<NaiveDate> {
        let mut out = vec![day("2026-06-01")];
        while *out.last().unwrap() < last { out.push(cal::m_next_session(Market::Mixed, *out.last().unwrap())); }
        out
    }
    #[test]
    fn a_late_coin_keeps_the_mixed_prices_behind() {
        let (fri, sat) = (day("2026-12-18"), day("2026-12-19"));
        let sunday = sat.and_hms_opt(12, 0, 0).unwrap().and_utc() + Duration::days(1);
        let ok = mixed_engine_with(&sessions_until(fri), sat, fri, &[]);
        assert!(!ok.behind(fri, sunday));
        // the fund is complete through Friday, but Saturday's ether bar is missing
        let late = mixed_engine_with(&sessions_until(fri), sat, fri, &[sat]);
        assert_eq!(late.last_date(), fri);
        assert!(late.behind(fri, sunday), "so the refresh counts as unfinished and backs off to hourly");
    }
    pub(crate) fn mixed_live(e: Engine, j: Journal) -> Live {
        let m = Panel::from_prices(Market::Us, vec![day("2026-06-01")], vec!["SPY".into()], qbot_core::mat::Mat::new(1, 1, 1.0));
        let us = Engine::from_context(Context { market: Market::Us, liq: qbot_core::engine::liquidity(&m), panel: m, spy_targets: Targets::new(1) });
        let live = Live::from_parts(us, j, false);
        live.slot(Market::Mixed).set(e);
        live
    }
    pub(crate) fn mixed_session(first_signal: NaiveDate, cap: f64) -> Session {
        let mut config = BacktestRequest::for_market(Market::Mixed);
        config.params = json!({"crypto_cap": cap});
        Session { id: "m".into(), name: "m".into(), capital: 300.0, broker: config.broker.clone(), config, created: Utc::now(), first_signal, status: "active".into() }
    }

    /// Two days of the mixed account across a restart: the signal waits for Sunday's crypto
    /// bar, is journaled once, fills at the Xetra close, and a server that starts again from the
    /// same file shows the same account.
    #[test]
    fn mixed_session_trades_at_the_close_and_survives_a_restart() {
        let path = std::env::temp_dir().join(format!("qbot-mixed-{}.sqlite", new_id()));
        let m = Market::Mixed;
        let (fri, mon, tue) = (day("2026-12-11"), day("2026-12-14"), day("2026-12-15"));
        let s = mixed_session(fri, 0.5);
        let before = {
            let live = mixed_live(mixed_engine(&sessions_until(fri), day("2026-12-12"), fri), Journal::open(&path).unwrap());
            live.journal().insert_session(&s).unwrap();
            // Sunday: Sunday's bar isn't there, so there is nothing to trade on yet
            live.compute_signals_at(m, utc("2026-12-13T12:00")).unwrap();
            assert!(live.journal().targets("m").unwrap().is_empty());
            // Monday 00:06 UTC: it is
            live.slot(m).set(mixed_engine(&sessions_until(fri), day("2026-12-13"), fri));
            live.compute_signals_at(m, utc("2026-12-14T00:06")).unwrap();
            live.compute_signals_at(m, utc("2026-12-14T09:00")).unwrap();
            let rows = live.journal().targets("m").unwrap();
            assert_eq!(rows.iter().map(|r| r.0).collect::<Vec<_>>(), vec![fri]);
            assert!(rows[0].1["BTC-EUR"] > 0.05, "{:?}", rows[0].1);
            assert!((rows[0].1.values().sum::<f64>() - 1.0).abs() < 1e-6);
            // today's plan: buy crypto and the fund for 300 euros in all, costs included
            let eng = live.engine_for(m).unwrap();
            let rep = live.replay(&eng, &s).unwrap();
            let orders = live.pending(&eng, &rep);
            let plan = mixed_plan(&eng, &s, &rep, &orders, utc("2026-12-14T09:00")).unwrap();
            assert_eq!((plan["trade_day"].as_str(), plan["state"].as_str()), (Some("2026-12-14"), Some("trade")));
            assert_eq!(plan["trade_at"], "2026-12-14T17:30:00+01:00");
            let spent: f64 = plan["targets"].as_array().unwrap().iter().map(|t| t["amount"].as_f64().unwrap()).sum();
            assert!((299.0..300.0).contains(&spent), "{plan}");
            assert_eq!(mixed_plan(&eng, &s, &rep, &orders, utc("2026-12-14T17:00")).unwrap()["state"], "closed");
            // booked on Tuesday: filled at Monday's fund close and Monday's crypto close
            live.slot(m).set(mixed_engine(&sessions_until(mon), mon, mon));
            live.compute_signals_at(m, utc("2026-12-15T00:06")).unwrap();
            live.view(&s, true).unwrap()
        };
        assert_eq!(before["series"]["dates"], json!(["2026-12-14"]));
        assert_eq!(before["trades"].as_array().unwrap().iter().map(|t| t["date"].as_str().unwrap()).collect::<std::collections::BTreeSet<_>>(), ["2026-12-14"].into());
        assert!((before["series"]["benchmark"][0].as_f64().unwrap() - 299.85).abs() < 0.011, "SXR8 alone pays one 0.05% trade");
        let coin = before["positions"].as_array().unwrap().iter().find(|p| p["ticker"] == "BTC-EUR").unwrap().clone();
        let eng = mixed_engine(&sessions_until(mon), mon, mon);
        let c = eng.ctx.panel.linked.clone().unwrap();
        assert_eq!(coin["price"].as_f64().unwrap(), c.close.get(c.date_index(mon).unwrap(), 0));

        // a new process: only the file is left
        let live = mixed_live(eng, Journal::open(&path).unwrap());
        let back = live.journal().session("m").unwrap().unwrap();
        assert_eq!(back.config.params, json!({"crypto_cap": 0.5}));
        let mut after = live.view(&back, true).unwrap();
        let mut want = before.clone();
        for v in [&mut after, &mut want] { v.as_object_mut().unwrap().remove("created_at"); }
        assert_eq!(after, want);
        // and it carries on: Tuesday's targets are in the journal once, whoever computes them
        live.compute_signals_at(m, utc("2026-12-15T08:00")).unwrap();
        assert_eq!(live.journal().targets("m").unwrap().iter().map(|r| r.0).collect::<Vec<_>>(), vec![fri, mon]);
        assert_eq!(live.engine_for(m).unwrap().mixed_trade_day(), Some(tue));
        drop(live);
        for ext in ["", "-wal", "-shm"] { let _ = std::fs::remove_file(format!("{}{ext}", path.display())); }
    }

    /// Yahoo skips fund bars at times. The day's targets still come out, and wait for the fund's
    /// next bar; a runner that starts after the close doesn't book a trade nobody could follow.
    #[test]
    fn mixed_session_copes_with_missing_fund_bars_and_late_starts() {
        let m = Market::Mixed;
        let (thu, fri, mon, tue) = (day("2026-12-17"), day("2026-12-18"), day("2026-12-21"), day("2026-12-22"));
        // settled through Monday, but the fund's last bar is Thursday's
        let live = mixed_live(mixed_engine(&sessions_until(thu), mon, mon), Journal::in_memory().unwrap());
        let s = mixed_session(mon, 0.3);
        live.journal().insert_session(&s).unwrap();
        live.compute_signals_at(m, utc("2026-12-22T17:00")).unwrap(); // 18:00 in Berlin: too late
        assert!(live.journal().targets("m").unwrap().is_empty());
        live.compute_signals_at(m, utc("2026-12-22T09:00")).unwrap();
        assert_eq!(live.journal().targets("m").unwrap()[0].0, mon);
        let eng = live.engine_for(m).unwrap();
        let rep = live.replay(&eng, &s).unwrap();
        assert!(rep.run.is_none() && !live.pending(&eng, &rep).is_empty(), "orders are known, nothing is booked");
        // Tuesday's bar arrives, with or without the missing ones: one fill, on Tuesday
        let mut gap = sessions_until(thu);
        gap.push(tue);
        for dates in [gap, sessions_until(tue)] {
            assert_eq!(dates.contains(&fri), dates.contains(&mon));
            live.slot(m).set(mixed_engine(&dates, tue, tue));
            let v = live.view(&s, true).unwrap();
            assert_eq!(v["series"]["dates"], json!(["2026-12-22"]));
            assert_eq!(v["first_trade_date"], "2026-12-22");
        }
    }

    /// The fund's bars of 18 and 21 December never came (as at Yahoo in 2026): the page doesn't
    /// call those days filled, and the next plan says which orders are still not booked.
    #[test]
    fn a_missing_fund_price_shows_as_not_booked() {
        let m = Market::Mixed;
        let (thu, fri, sun, mon, tue) = (day("2026-12-17"), day("2026-12-18"), day("2026-12-20"), day("2026-12-21"), day("2026-12-22"));
        let live = mixed_live(mixed_engine(&sessions_until(thu), thu, thu), Journal::in_memory().unwrap());
        let s = mixed_session(thu, 0.5);
        live.journal().insert_session(&s).unwrap();
        live.compute_signals_at(m, utc("2026-12-18T08:00")).unwrap();
        // Friday: the plan, and after the close nothing is overdue yet
        let friday = live.view_at(&s, true, utc("2026-12-18T09:00")).unwrap()["plan"].clone();
        assert_eq!((friday["state"].as_str(), &friday["unbooked"]), (Some("trade"), &json!([])));
        let evening = live.view_at(&s, true, utc("2026-12-18T20:00")).unwrap()["plan"].clone();
        assert_eq!((evening["state"].as_str(), &evening["unbooked"]), (Some("closed"), &json!([])));
        // Monday: Friday's fund bar is missing, so the plan repeats the purchase and says why
        live.slot(m).set(mixed_engine(&sessions_until(thu), sun, fri));
        live.compute_signals_at(m, utc("2026-12-21T08:00")).unwrap();
        let v = live.view_at(&s, true, utc("2026-12-21T09:00")).unwrap();
        assert_eq!((v["plan"]["trade_day"].as_str(), v["plan"]["state"].as_str()), (Some("2026-12-21"), Some("trade")));
        assert_eq!(v["trades"], json!([]));
        let late = v["plan"]["unbooked"].as_array().unwrap();
        assert_eq!((late.len(), &late[0]["day"], &late[0]["missing"]), (1, &json!("2026-12-18"), &json!(["SXR8.DE"])));
        // with exactly the orders Friday's plan showed
        let amounts = |v: &Value, side: &str| -> BTreeMap<String, String> {
            v.as_array().unwrap().iter().filter(|o| o[side] == "buy").map(|o| (o["ticker"].to_string(), o["amount"].to_string())).collect()
        };
        assert_eq!(amounts(&late[0]["orders"], "side"), amounts(&friday["targets"], "action"));
        assert!(amounts(&late[0]["orders"], "side").contains_key("\"SXR8.DE\""));
        // Tuesday: two days are waiting
        live.slot(m).set(mixed_engine(&sessions_until(thu), mon, mon));
        live.compute_signals_at(m, utc("2026-12-22T08:00")).unwrap();
        let v = live.view_at(&s, true, utc("2026-12-22T09:00")).unwrap();
        assert_eq!(v["plan"]["unbooked"].as_array().unwrap().iter().map(|u| u["day"].as_str().unwrap()).collect::<Vec<_>>(), ["2026-12-18", "2026-12-21"]);
        // Tuesday's bar comes: one booking, nothing left to warn about
        let mut dates = sessions_until(thu);
        dates.push(tue);
        live.slot(m).set(mixed_engine(&dates, tue, tue));
        let v = live.view_at(&s, true, utc("2026-12-23T09:00")).unwrap();
        assert_eq!((&v["series"]["dates"], &v["plan"]["unbooked"]), (&json!(["2026-12-22"]), &json!([])));
    }

    /// A session with half its money in the coins, whose first order is for Monday 14 December.
    fn half_in_coins() -> (Live, Session, BTreeMap<String, f64>) {
        let (fri, sun) = (day("2026-12-11"), day("2026-12-13"));
        let live = mixed_live(mixed_engine(&sessions_until(fri), sun, fri), Journal::in_memory().unwrap());
        let s = mixed_session(fri, 0.5);
        live.journal().insert_session(&s).unwrap();
        let w = BTreeMap::from([("BTC-EUR".to_string(), 0.25), ("ETH-EUR".to_string(), 0.25), ("SXR8.DE".to_string(), 0.5)]);
        live.journal().record_targets("m", fri, &w).unwrap();
        (live, s, w)
    }

    /// Both coins late: the day waits instead of being booked at the day before's prices.
    #[test]
    fn a_day_without_its_crypto_prices_is_not_booked() {
        let (sun, mon) = (day("2026-12-13"), day("2026-12-14"));
        let (live, s, _) = half_in_coins();
        live.slot(Market::Mixed).set(mixed_engine(&sessions_until(mon), sun, mon));
        let v = live.view_at(&s, true, utc("2026-12-15T09:00")).unwrap();
        assert_eq!((&v["trades"], &v["series"]["dates"]), (&json!([]), &json!([])));
        assert_eq!(v["plan"]["unbooked"][0]["missing"], json!(["BTC-EUR", "ETH-EUR"]));
        assert_eq!(v["plan"]["state"], "no_signal");
        // the bars arrive: booked at Monday's own prices
        let eng = mixed_engine(&sessions_until(mon), mon, mon);
        let btc = { let c = eng.ctx.panel.linked.as_ref().unwrap(); c.close.get(c.date_index(mon).unwrap(), 0) };
        live.slot(Market::Mixed).set(eng);
        let v = live.view_at(&s, true, utc("2026-12-15T09:00")).unwrap();
        assert_eq!((&v["series"]["dates"], &v["plan"]["unbooked"]), (&json!(["2026-12-14"]), &json!([])));
        assert_eq!(v["positions"].as_array().unwrap().iter().find(|p| p["ticker"] == "BTC-EUR").unwrap()["price"].as_f64(), Some(btc));
    }

    /// Only ether late: the held ether stays, nothing is sold as delisted.
    #[test]
    fn one_late_coin_is_not_sold_as_delisted() {
        let m = Market::Mixed;
        let (mon, tue, wed) = (day("2026-12-14"), day("2026-12-15"), day("2026-12-16"));
        let (live, s, w) = half_in_coins();
        live.journal().record_targets("m", mon, &w).unwrap();
        let sold = |v: &Value| v["trades"].as_array().unwrap().iter().any(|t| t["reason"] == "delisted");
        live.slot(m).set(mixed_engine_with(&sessions_until(tue), tue, tue, &[tue]));
        let v = live.view_at(&s, true, utc("2026-12-16T09:00")).unwrap();
        assert!(!sold(&v), "{}", v["trades"]);
        assert_eq!(v["series"]["dates"], json!(["2026-12-14"]));
        assert!(v["positions"].as_array().unwrap().iter().any(|p| p["ticker"] == "ETH-EUR"));
        assert_eq!((&v["plan"]["unbooked"][0]["day"], &v["plan"]["unbooked"][0]["missing"]), (&json!("2026-12-15"), &json!(["ETH-EUR"])));
        // a hole that stays (Wednesday is complete again) doesn't sell it either
        live.slot(m).set(mixed_engine_with(&sessions_until(wed), wed, wed, &[tue]));
        let v = live.view_at(&s, true, utc("2026-12-17T09:00")).unwrap();
        assert!(!sold(&v), "{}", v["trades"]);
        assert_eq!(v["series"]["dates"], json!(["2026-12-14", "2026-12-16"]));
        // once the bar is there, Tuesday is booked
        live.slot(m).set(mixed_engine(&sessions_until(tue), tue, tue));
        let v = live.view_at(&s, true, utc("2026-12-16T09:00")).unwrap();
        assert_eq!((&v["series"]["dates"], &v["plan"]["unbooked"]), (&json!(["2026-12-14", "2026-12-15"]), &json!([])));
    }

    /// Tuesday has no fund price, and the runner was off when Wednesday's targets were due. Tuesday's
    /// order lapses: it isn't filled on Wednesday, for which the page says nothing traded.
    #[test]
    fn orders_lapse_with_their_day() {
        let m = Market::Mixed;
        let (mon, tue, wed) = (day("2026-12-14"), day("2026-12-15"), day("2026-12-16"));
        let (live, s, _) = half_in_coins();
        live.journal().record_targets("m", mon, &BTreeMap::from([("SXR8.DE".to_string(), 1.0)])).unwrap();
        let dates: Vec<NaiveDate> = sessions_until(wed).into_iter().filter(|d| *d != tue).collect();
        live.slot(m).set(mixed_engine(&dates, wed, wed));
        let v = live.view_at(&s, true, utc("2026-12-17T09:00")).unwrap();
        assert_eq!((&v["series"]["dates"], &v["plan"]["unbooked"]), (&json!(["2026-12-14", "2026-12-16"]), &json!([])));
        assert!(v["trades"].as_array().unwrap().iter().all(|t| t["date"] == "2026-12-14"), "{}", v["trades"]);
        // Tuesday's price comes after all: the same day is booked, at its own close
        live.slot(m).set(mixed_engine(&sessions_until(wed), wed, wed));
        let v = live.view_at(&s, true, utc("2026-12-17T09:00")).unwrap();
        assert!(v["trades"].as_array().unwrap().iter().any(|t| t["date"] == "2026-12-15" && t["ticker"] == "ETH-EUR" && t["reason"] != "delisted"));
    }

    /// The runner was off, so nothing was journaled. The days have all their prices, so they
    /// aren't reported as waiting for one.
    #[test]
    fn a_day_with_every_price_is_never_waiting() {
        let (mon, tue) = (day("2026-12-14"), day("2026-12-15"));
        let live = mixed_live(mixed_engine(&sessions_until(tue), tue, tue), Journal::in_memory().unwrap());
        let s = mixed_session(mon, 0.5);
        let v = live.view_at(&s, true, utc("2026-12-16T09:00")).unwrap();
        assert_eq!((&v["plan"]["unbooked"], &v["trades"]), (&json!([]), &json!([])));
    }

    /// 30 December: the plan, its deadline and the runner's cut-off follow the 14:00 close.
    #[test]
    fn the_last_xetra_day_of_the_year_ends_at_14() {
        let m = Market::Mixed;
        let (mon, tue) = (day("2026-12-28"), day("2026-12-29"));
        let live = mixed_live(mixed_engine(&sessions_until(tue), tue, tue), Journal::in_memory().unwrap());
        let s = mixed_session(tue, 0.3);
        live.journal().insert_session(&s).unwrap();
        live.compute_signals_at(m, utc("2026-12-30T13:00")).unwrap(); // 14:00 in Frankfurt: too late
        assert!(live.journal().targets("m").unwrap().is_empty());
        live.compute_signals_at(m, utc("2026-12-30T12:59")).unwrap();
        assert_eq!(live.journal().targets("m").unwrap()[0].0, tue);
        let plan = |t: &str| live.view_at(&s, true, utc(t)).unwrap()["plan"].clone();
        let p = plan("2026-12-30T12:59");
        assert_eq!((&p["trade_at"], &p["early_close"], &p["state"]), (&json!("2026-12-30T14:00:00+01:00"), &json!(true), &json!("trade")));
        assert_eq!(p["next_trade_day"], "2027-01-04");
        assert_eq!(plan("2026-12-30T13:00")["state"], "closed");
        live.slot(m).set(mixed_engine(&sessions_until(mon), mon, mon));
        assert_eq!(plan("2026-12-29T09:00")["early_close"], false);
    }

    #[test]
    fn mixed_sessions_check_their_cap_and_start_at_a_close_still_ahead() {
        let live = mixed_live(mixed_engine(&sessions_until(day("2026-12-21")), day("2026-12-21"), day("2026-12-21")), Journal::in_memory().unwrap());
        let mut cfg = BacktestRequest::for_market(Market::Mixed);
        cfg.execution = qbot_core::engine::Execution::Open; // what the dashboard form sends elsewhere
        let s = live.create_session("Crypto", 300.0, "alpaca", Some(cfg.clone())).unwrap();
        assert_eq!((s.broker.as_str(), s.config.execution), ("etp_xetra", qbot_core::engine::Execution::Close));
        assert!(cal::m_trade_time(Market::Mixed, cal::m_next_session(Market::Mixed, s.first_signal)) > Utc::now());
        cfg.params = json!({"crypto_cap": 0.9});
        assert!(live.create_session("Crypto", 300.0, "alpaca", Some(cfg.clone())).is_err());
        cfg.params = json!({"crypto_cap": 0.5});
        assert!(live.create_session("Crypto", 300.0, "zero_cost", Some(cfg)).is_err(), "a cost preset without the product fees");
    }
}
