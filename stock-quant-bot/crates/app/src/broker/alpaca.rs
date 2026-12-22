//! Minimal Alpaca Trading API v2 client (account, positions, orders) and the rebalance command.
use anyhow::{anyhow, bail, Context as _, Result};
use chrono::NaiveTime;
use qbot_core::data::{data_dir, yahoo};
use qbot_core::engine::BacktestConfig;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;

use crate::calendar as cal;
use crate::journal::{Journal, Session};

const PAPER_URL: &str = "https://paper-api.alpaca.markets";
const LIVE_URL: &str = "https://api.alpaca.markets";

pub struct Alpaca {
    base: &'static str,
    key: String,
    secret: String,
    http: reqwest::blocking::Client,
}

#[derive(Debug, Deserialize)]
pub struct Account {
    pub equity: String,
    pub cash: String,
    #[serde(default)]
    pub buying_power: String,
    #[serde(default)]
    pub trading_blocked: bool,
    #[serde(default)]
    pub account_blocked: bool,
    pub status: String,
}

#[derive(Debug, Deserialize)]
pub struct AlpacaPosition {
    pub symbol: String,
    pub qty: String,
    pub current_price: Option<String>,
}

/// A paper session that may be mirrored to a broker. [`Alpaca::from_env`] needs one, and
/// [`BrokerSession::new`] is the only way to make one, so no combination of flags or environment
/// variables gets a session of another market, or of a paper-only strategy, near an account.
pub struct BrokerSession<'a>(&'a Session);

impl<'a> BrokerSession<'a> {
    pub fn new(s: &'a Session) -> Result<Self> {
        let m = s.config.market;
        if m.paper_only() {
            bail!("session {} is for paper testing only: its strategy failed this project's own test, so it can't be sent to a broker", s.name);
        }
        if m != qbot_core::market::Market::Us {
            bail!("session {} trades the {} market; Alpaca only handles US stocks and ETFs, so there is no live broker for it yet (keep it as a paper session)",
                  s.name, m.id());
        }
        if s.status != "active" { bail!("session {} is not active (status {}), so nothing can be sent for it", s.name, s.status); }
        Ok(BrokerSession(s))
    }
}

fn num(s: &str) -> f64 { s.parse().unwrap_or(f64::NAN) }

impl Alpaca {
    pub fn from_env(_allowed: &BrokerSession, live: bool) -> Result<Self> {
        let key = std::env::var("APCA_API_KEY_ID").map_err(|_| anyhow!("set APCA_API_KEY_ID and APCA_API_SECRET_KEY (see DEPLOYMENT_GUIDE.md)"))?;
        let secret = std::env::var("APCA_API_SECRET_KEY").map_err(|_| anyhow!("set APCA_API_SECRET_KEY"))?;
        let http = reqwest::blocking::Client::builder().timeout(std::time::Duration::from_secs(20)).build()?;
        Ok(Alpaca { base: if live { LIVE_URL } else { PAPER_URL }, key, secret, http })
    }

    fn get(&self, path: &str) -> Result<reqwest::blocking::Response> {
        let r = self.http.get(format!("{}{path}", self.base))
            .header("APCA-API-KEY-ID", &self.key).header("APCA-API-SECRET-KEY", &self.secret).send()?;
        if !r.status().is_success() { bail!("GET {path}: HTTP {} {}", r.status(), r.text().unwrap_or_default()); }
        Ok(r)
    }

    pub fn account(&self) -> Result<Account> { Ok(self.get("/v2/account")?.json()?) }
    pub fn positions(&self) -> Result<Vec<AlpacaPosition>> { Ok(self.get("/v2/positions")?.json()?) }

    pub fn submit(&self, order: &Value) -> Result<Value> {
        let r = self.http.post(format!("{}/v2/orders", self.base))
            .header("APCA-API-KEY-ID", &self.key).header("APCA-API-SECRET-KEY", &self.secret).json(order).send()?;
        let status = r.status();
        let body: Value = r.json().unwrap_or(Value::Null);
        if !status.is_success() { bail!("HTTP {status}: {body}"); }
        Ok(body)
    }
}

pub struct Options {
    pub session: String,
    pub submit: bool,
    pub live: bool,
    pub fractional: bool,
    pub force: bool,
    pub max_order_frac: f64,
}

#[derive(Debug)]
pub struct PlannedOrder { pub symbol: String, pub qty: f64, pub price: f64 }

/// Same sizing as the paper session's engine: the session's leverage cap, cash buffer and
/// no-trade band (skip changes smaller than max(0.5% of equity, 25% of the position's target
/// weight), except full exits). Sells come first.
pub fn plan(weights: &BTreeMap<String, f64>, held: &BTreeMap<String, f64>, prices: &BTreeMap<String, f64>,
            equity: f64, fractional: bool, cfg: &BacktestConfig) -> Vec<PlannedOrder> {
    let gross: f64 = weights.values().filter(|x| x.is_finite()).map(|x| x.max(0.0)).sum();
    let scale = if gross > cfg.max_leverage && cfg.max_leverage > 0.0 { cfg.max_leverage / gross } else { 1.0 };
    let investable = equity * (1.0 - cfg.cash_buffer);
    let mut names: Vec<&String> = weights.keys().chain(held.keys()).collect();
    names.sort();
    names.dedup();
    let mut out = Vec::new();
    for s in names {
        let w = weights.get(s).copied().unwrap_or(0.0).max(0.0) * scale;
        let q0 = held.get(s).copied().unwrap_or(0.0);
        let Some(&px) = prices.get(s) else { continue };
        if !(px > 0.0) { continue; }
        let tgt = w * investable;
        let exiting = w == 0.0 && q0 != 0.0;
        let band = cfg.rebalance_band.max(cfg.rebalance_band_rel * w) * equity;
        if !exiting && q0 != 0.0 && (tgt - q0 * px).abs() < band { continue; }
        let q1 = if exiting { 0.0 } else if fractional { (tgt / px * 1e6).floor() / 1e6 } else { (tgt / px).floor() };
        let dq = q1 - q0;
        let dq = if fractional { (dq * 1e6).round() / 1e6 } else { dq.trunc() };
        if dq == 0.0 || (!exiting && (dq * px).abs() < 1.0) { continue; }
        out.push(PlannedOrder { symbol: s.clone(), qty: dq, price: px });
    }
    out.sort_by(|a, b| a.qty.signum().partial_cmp(&b.qty.signum()).unwrap());
    out
}

pub fn run(o: Options) -> Result<()> {
    if data_dir().join("KILL").exists() { bail!("kill switch is on (data/KILL exists); delete that file to trade again"); }
    if o.live && std::env::var("QBOT_ALLOW_LIVE").as_deref() != Ok("yes") {
        bail!("--live trades real money; set QBOT_ALLOW_LIVE=yes as well if you really mean it");
    }
    run_with(o, &Journal::open(&data_dir().join("live.sqlite"))?, Alpaca::from_env)
}

/// `connect` makes the broker client ([`Alpaca::from_env`]); tests pass one that must not run.
fn run_with(o: Options, journal: &Journal, connect: impl Fn(&BrokerSession, bool) -> Result<Alpaca>) -> Result<()> {
    let session = journal.session(&o.session)?.ok_or_else(|| anyhow!("no paper session with id {}", o.session))?;
    let allowed = BrokerSession::new(&session)?;
    let session = allowed.0;
    let rows = journal.targets(&session.id)?;
    let (signal_date, weights) = rows.last().cloned().ok_or_else(|| anyhow!("this session has no targets yet; wait for the runner's first signal"))?;
    let now = cal::now_ny();
    let last_close = cal::last_completed_session(now);
    if signal_date < last_close && !o.force {
        println!("No new signal since {signal_date} (latest close {last_close}); the strategy only trades on new signals. Use --force to rebalance to the {signal_date} targets anyway.");
        return Ok(());
    }

    let api = connect(&allowed, o.live)?;
    let acct = api.account().context("reading the Alpaca account")?;
    if acct.trading_blocked || acct.account_blocked || acct.status != "ACTIVE" {
        bail!("Alpaca account isn't tradable (status {}, trading_blocked {}, account_blocked {})", acct.status, acct.trading_blocked, acct.account_blocked);
    }
    let equity = num(&acct.equity);
    if !(equity > 0.0) { bail!("account equity is {}", acct.equity); }
    let mut held = BTreeMap::new();
    let mut prices = BTreeMap::new();
    for p in api.positions()? {
        held.insert(p.symbol.clone(), num(&p.qty));
        if let Some(px) = p.current_price.as_deref().map(num) { prices.insert(p.symbol, px); }
    }
    let need: Vec<String> = weights.keys().filter(|s| !prices.contains_key(*s)).cloned().collect();
    for (s, q) in yahoo::latest_quotes(&yahoo::client(), &need) { prices.insert(s, q.price); }

    let cfg = session.config.engine_config()?;
    let mut orders = plan(&weights, &held, &prices, equity, o.fractional, &cfg);
    // Alpaca checks buying power when an order arrives, and money from sells that haven't
    // filled yet doesn't count. Shrink the buys to fit rather than have some rejected at random.
    let bp = num(&acct.buying_power);
    let buys: f64 = orders.iter().filter(|x| x.qty > 0.0).map(|x| x.qty * x.price).sum();
    if bp.is_finite() && buys > bp {
        let f = (bp * 0.98 / buys).max(0.0);
        println!("Buys of ${buys:.0} exceed buying power of ${bp:.0} (unfilled sells don't count), so they are scaled by {:.0}%. A margin account at 1x avoids this; see DEPLOYMENT_GUIDE.md.", f * 100.0);
        for x in orders.iter_mut().filter(|x| x.qty > 0.0) {
            x.qty = if o.fractional { (x.qty * f * 1e6).floor() / 1e6 } else { (x.qty * f).floor() };
        }
        orders.retain(|x| x.qty != 0.0 && (x.qty < 0.0 || x.qty * x.price >= 1.0));
    }
    let turnover: f64 = orders.iter().map(|x| (x.qty * x.price).abs()).sum();
    println!("Session \"{}\" | signal {} | Alpaca {} equity ${:.2} cash ${} | {} orders, ${:.0} turnover",
             session.name, signal_date, if o.live { "LIVE" } else { "paper" }, equity, acct.cash, orders.len(), turnover);
    for x in &orders {
        println!("  {:<4} {:>12.6} {:<6} ~${:>10.2} @ {:.2}", if x.qty > 0.0 { "BUY" } else { "SELL" }, x.qty.abs(), x.symbol, (x.qty * x.price).abs(), x.price);
    }
    let too_big: Vec<&PlannedOrder> = orders.iter().filter(|x| (x.qty * x.price).abs() > o.max_order_frac * equity && !(x.qty < 0.0 && held.contains_key(&x.symbol))).collect();
    if !too_big.is_empty() && !o.force {
        bail!("{} buy order(s) exceed {:.0}% of equity (first: {}); refusing without --force", too_big.len(), o.max_order_frac * 100.0, too_big[0].symbol);
    }
    if turnover > 2.0 * equity && !o.force { bail!("total turnover ${turnover:.0} is more than twice equity; refusing without --force"); }
    if !o.submit { println!("Dry run: nothing sent. Add --submit to send these orders."); return Ok(()); }

    // market-on-open orders are only accepted before 9:28 or after 19:00 New York time
    let t = now.time();
    let opg_window = !cal::is_trading_day(now.date_naive()) || t < NaiveTime::from_hms_opt(9, 28, 0).unwrap() || t >= NaiveTime::from_hms_opt(19, 0, 0).unwrap();
    let tif = if o.fractional { "day" } else { "opg" };
    if tif == "opg" && !opg_window { bail!("Alpaca rejects market-on-open orders between 9:28 and 19:00 New York time; run this after 7 pm"); }
    let mut sent = 0;
    let mut failed = Vec::new();
    for x in &orders {
        let mut cid = format!("qbot-{}-{}-{}", session.id, signal_date.format("%Y%m%d"), x.symbol);
        cid.truncate(48);
        let body = json!({
            "symbol": x.symbol, "qty": format!("{}", x.qty.abs()), "side": if x.qty > 0.0 { "buy" } else { "sell" },
            "type": "market", "time_in_force": tif, "client_order_id": cid,
        });
        match api.submit(&body) {
            Ok(r) => { sent += 1; println!("  sent {} {} -> {}", body["side"], x.symbol, r["status"].as_str().unwrap_or("?")); }
            Err(e) => { println!("  FAILED {}: {e}", x.symbol); failed.push(x.symbol.clone()); }
        }
    }
    let level = if failed.is_empty() { "info" } else { "error" };
    let _ = journal.message(level, &format!("Alpaca {}: sent {sent}/{} orders for \"{}\" (signal {signal_date}).",
                                            if o.live { "LIVE" } else { "paper" }, orders.len(), session.name));
    if !failed.is_empty() { bail!("{} order(s) failed: {}", failed.len(), failed.join(", ")); }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn plan_respects_band_and_exits() {
        let w: BTreeMap<String, f64> = [("AAA".into(), 0.5), ("BBB".into(), 0.3)].into();
        let held: BTreeMap<String, f64> = [("AAA".into(), 49.0), ("CCC".into(), 10.0)].into();
        let px: BTreeMap<String, f64> = [("AAA".into(), 100.0), ("BBB".into(), 50.0), ("CCC".into(), 20.0)].into();
        let orders = plan(&w, &held, &px, 10_000.0, false, &BacktestConfig::default());
        // AAA: target 0.5*9950 = 4975 vs 4900 held -> inside the band, no order
        assert!(orders.iter().all(|o| o.symbol != "AAA"));
        // CCC: full exit, sells come first
        assert_eq!(orders[0].symbol, "CCC");
        assert_eq!(orders[0].qty, -10.0);
        // BBB: whole shares, rounded down
        let b = orders.iter().find(|o| o.symbol == "BBB").unwrap();
        assert_eq!(b.qty, 59.0);
    }

    /// Real money is impossible for the crypto-plus-fund account: past the QBOT_ALLOW_LIVE check
    /// and with every override on, the command stops before it makes a broker client.
    #[test]
    fn mixed_sessions_never_reach_a_broker() {
        use crate::report::BacktestRequest;
        use qbot_core::market::Market;
        let j = Journal::in_memory().unwrap();
        let today = chrono::Utc::now().date_naive();
        for (id, cap) in [("m30", 0.3), ("m50", 0.5)] {
            let mut config = BacktestRequest::for_market(Market::Mixed);
            config.params = json!({"crypto_cap": cap});
            let s = Session { id: id.into(), name: id.into(), capital: 300.0, broker: config.broker.clone(), config,
                              created: chrono::Utc::now(), first_signal: today, status: "active".into() };
            assert!(BrokerSession::new(&s).is_err());
            j.insert_session(&s).unwrap();
            j.record_targets(id, today, &[("SXR8.DE".to_string(), 1.0)].into()).unwrap();
            for live in [true, false] {
                let o = Options { session: id.into(), submit: true, live, fractional: true, force: true, max_order_frac: 1.0 };
                let e = run_with(o, &j, |_, _| panic!("a broker client was made for {id}")).unwrap_err().to_string();
                assert!(e.contains("paper testing only"), "{e}");
            }
        }
        // the gate still opens for a US session, and only for an active one
        let us = Session { id: "u".into(), name: "u".into(), capital: 300.0, broker: "alpaca".into(), config: BacktestRequest::default(),
                           created: chrono::Utc::now(), first_signal: today, status: "active".into() };
        assert!(BrokerSession::new(&us).is_ok());
        // (and the check above means something: a US session does get as far as connecting)
        j.insert_session(&us).unwrap();
        j.record_targets("u", today, &[("SPY".to_string(), 1.0)].into()).unwrap();
        let o = Options { session: "u".into(), submit: false, live: true, fractional: true, force: true, max_order_frac: 1.0 };
        assert_eq!(run_with(o, &j, |_, live| Err(anyhow!("connect {live}"))).unwrap_err().to_string(), "connect true");
        assert!(BrokerSession::new(&Session { status: "error".into(), ..us }).is_err());
        assert!(Market::ALL.into_iter().filter(|m| m.paper_only()).eq([Market::Mixed]));
    }

    #[test]
    fn plan_applies_session_leverage_cap() {
        let w: BTreeMap<String, f64> = [("AAA".into(), 1.0)].into();
        let px: BTreeMap<String, f64> = [("AAA".into(), 100.0)].into();
        let cfg = BacktestConfig { max_leverage: 0.5, ..BacktestConfig::default() };
        let orders = plan(&w, &BTreeMap::new(), &px, 10_000.0, false, &cfg);
        // 0.5 * 9950 = 4975 -> 49 whole shares, not 99
        assert_eq!(orders[0].qty, 49.0);
    }
}
