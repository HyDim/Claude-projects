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
use anyhow::{anyhow, Result};
use chrono::{DateTime, Duration, NaiveDate, Utc};
use chrono_tz::America::New_York;
use qbot_core::data::yahoo;
use qbot_core::engine::{run_backtest, BacktestConfig, BacktestResult, Targets};
use qbot_core::market::Market;
use qbot_core::strategies::portfolio::SleeveCache;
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
        Ok(Engine { ctx, cache: Mutex::new(SleeveCache::default()), loaded_at: Utc::now() })
    }
    /// Load any market's data up to `end` (US: exactly [`Engine::load`]).
    pub fn load_market(m: Market, end: Option<NaiveDate>) -> Result<Self> {
        if m == Market::Us { return Self::load(end); }
        let mut ctx = Context::load_market(m, end)?;
        let last = *ctx.panel.dates.last().ok_or_else(|| anyhow!("no {m} price data loaded"))?;
        ctx.panel.next_session = Some(cal::m_next_session(m, last));
        Ok(Engine { ctx, cache: Mutex::new(SleeveCache::default()), loaded_at: Utc::now() })
    }
    pub fn market(&self) -> Market { self.ctx.market }
    pub fn last_date(&self) -> NaiveDate { *self.ctx.panel.dates.last().expect("non-empty panel") }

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
        for m in [Market::Eu, Market::Crypto] { slots.insert(m, Slot::new(None)); }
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
                    let stale = eng.last_date() < d || !self.slot(m).data_ok.load(Ordering::Relaxed);
                    if stale && due {
                        last_refresh_try.insert(m, Utc::now());
                        self.refresh_market(m, d)?;
                    }
                    self.compute_signals_for(m)?;
                    if cal::m_is_open(m, now) && last_mark.get(&m).is_none_or(|t| Utc::now() - *t >= Duration::minutes(5)) {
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
        let end = self.slot(m).get().map_or(through, |e| e.last_date().min(through));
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
        if got < through {
            let src = if m == Market::Crypto { "Coinbase" } else { "Yahoo" };
            let n = slot.note_unpublished(through);
            if n < MAX_INCOMPLETE_TRIES {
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
    pub fn compute_signals_for(&self, m: Market) -> Result<()> {
        let _g = lock(&self.signal_lock);
        if !self.slot(m).data_ok.load(Ordering::Relaxed) { return Ok(()); }
        let Some(eng) = self.slot(m).get() else { return Ok(()) };
        let p = &eng.ctx.panel;
        let i = p.t() - 1;
        let d = p.dates[i];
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
            if last.is_some_and(|l| p.dates[ri] <= l) { continue; }
            let weights: BTreeMap<String, f64> = w.iter().enumerate()
                .filter(|(_, x)| x.is_finite() && x.abs() > 1e-9)
                .map(|(c, x)| (p.tickers[c].clone(), (x * 1e8).round() / 1e8)).collect();
            if self.journal().record_targets(&s.id, d, &weights)? {
                self.journal().set(&key(m, "last_signal_date"), &d.to_string())?;
                self.msg("info", &format!("{}: new targets from the {} close ({} holdings); orders go in at the next open.",
                                          s.name, d, weights.len()));
            }
        }
        Ok(())
    }

    // ---- replay ----------------------------------------------------------------------
    fn replay(&self, eng: &Engine, s: &Session) -> Result<Replay> {
        let p = &eng.ctx.panel;
        let n = p.n();
        let last = p.t() - 1;
        let m = eng.market();
        if s.config.market != m { return Err(anyhow!("session is for the {} market", s.config.market)); }
        let mut cfg = s.config.engine_config()?;
        cfg.initial_capital = s.capital;
        cfg.cash_like_col = m.cash_proxy().and_then(|t| p.col(t));
        cfg.settle_at_end = false;
        let mut targets = Targets::new(n);
        for (d, w) in self.journal().targets(&s.id)? {
            // a signal date missing from the panel means the data was revised; skip it
            let Some(i) = p.date_index(d) else { continue };
            let mut row = vec![0.0; n];
            for (t, x) in &w { if let Some(c) = p.col(t) { row[c] = *x; } }
            targets.set(i, row);
        }
        let first_idx = targets.rows.keys().next().copied();
        let last_row = targets.rows.get(&last).cloned();
        let mut rep = Replay { cfg, first_idx, run: None, last_row, shares: vec![0.0; n], cash: s.capital, equity: s.capital };
        if let Some(fi) = first_idx {
            let start = fi + 1;
            if start <= last {
                let res = run_backtest(p, &eng.ctx.liq, &targets, &rep.cfg, start, last, false);
                let mut spy = Targets::new(n);
                if let Some(c) = p.col(m.benchmark()) {
                    let mut row = vec![0.0; n];
                    row[c] = 1.0;
                    spy.set(fi, row);
                }
                let bench = run_backtest(p, &eng.ctx.liq, &spy, &rep.cfg, start, last, false);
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
        let first_open = if m == Market::Us { cal::next_open(cal::now_ny()).date_naive() }
                         else { cal::m_next_open(m, Utc::now()).with_timezone(&cal::tz(m)).date_naive() };
        let broker = cfg.broker.clone();
        let s = Session {
            id: new_id(), name: name.to_string(), capital, broker, config: cfg, created: Utc::now(),
            first_signal: cal::m_prev_session(m, first_open), status: "active".into(),
        };
        self.journal().insert_session(&s)?;
        let what = if m == Market::Us { String::new() } else { format!(" ({})", m.name()) };
        self.msg("info", &format!("Paper session \"{}\"{what} created with {sym}{}; it trades from the {} open.", s.name, thousands(capital), first_open));
        Ok(s)
    }

    pub fn delete_session(&self, id: &str) -> Result<bool> {
        let ok = self.journal().delete_session(id)?;
        if ok { self.msg("info", "A paper session was deleted."); }
        Ok(ok)
    }

    /// Summary row for the session list, or the full detail view.
    pub fn view(&self, s: &Session, detail: bool) -> Result<Value> {
        let m = s.config.market;
        let tz = cal::tz(m);
        let eng = self.engine_for(m)?;
        let p = &eng.ctx.panel;
        let rep = self.replay(&eng, s)?;
        let now = Utc::now();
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
        let exec_day = cal::m_next_session(m, last_d);
        let filled_today = Utc::now() >= cal::m_open(m, exec_day);
        let when = if filled_today { format!("{exec_day} open (booked after the close)") } else { format!("{exec_day} open") };
        let orders = self.pending(&eng, &rep);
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
                if e.last_date() < d && self.runner_alive() {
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
mod tests {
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
}
