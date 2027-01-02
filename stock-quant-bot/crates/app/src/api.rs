//! HTTP server: the dashboard (static files) and the JSON API described in NOTES.md.
//! Binds to 127.0.0.1 by default. There is no login, so don't expose it to a network you don't trust.
use anyhow::Result;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use qbot_core::costs;
use qbot_core::market::Market;
use qbot_core::strategies::portfolio::{all_sleeves, OVERLAYS};
use qbot_core::strategies::{crypto_over_fund, pie, registry};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tower_http::services::{ServeDir, ServeFile};

use crate::live::{lock, Live};
use crate::report::{self, BacktestRequest};

#[derive(Clone, Copy, PartialEq)]
enum Kind { Backtest, Sweep, Lab }

enum Work { Backtest(BacktestRequest), Sweep(BacktestRequest), Lab { spec: String, start: chrono::NaiveDate } }

struct Job {
    kind: Kind,
    created: DateTime<Utc>,
    progress: Arc<AtomicU64>,
    stage: Arc<Mutex<String>>,
    outcome: Option<std::result::Result<Arc<Value>, String>>,
}

#[derive(Clone)]
struct AppState {
    live: Arc<Live>,
    jobs: Arc<Mutex<HashMap<String, Job>>>,
}

/// Error responses are `{"detail": "..."}`, plus any extra fields (e.g. `missing_tickers`).
struct ApiError(StatusCode, String, Option<Value>);
impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let mut body = json!({"detail": self.1});
        if let (Some(Value::Object(extra)), Some(b)) = (self.2, body.as_object_mut()) { b.extend(extra); }
        (self.0, Json(body)).into_response()
    }
}
fn bad(msg: impl std::fmt::Display) -> ApiError { ApiError(StatusCode::BAD_REQUEST, msg.to_string(), None) }
fn internal(e: impl std::fmt::Display) -> ApiError { ApiError(StatusCode::INTERNAL_SERVER_ERROR, e.to_string(), None) }
fn not_found(what: &str) -> ApiError { ApiError(StatusCode::NOT_FOUND, format!("{what} not found"), None) }
type ApiResult = std::result::Result<Json<Value>, ApiError>;

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T> + Send + 'static) -> std::result::Result<T, ApiError> {
    tokio::task::spawn_blocking(f).await.map_err(internal)?.map_err(|e| bad(format!("{e:#}")))
}

pub fn dashboard_dir() -> std::path::PathBuf {
    if let Ok(d) = std::env::var("QBOT_DASHBOARD") { return d.into(); }
    let here = std::path::PathBuf::from("dashboard");
    if here.join("index.html").exists() { return here; }
    std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../dashboard")
}

pub fn router(live: Arc<Live>) -> Router {
    let state = AppState { live, jobs: Arc::new(Mutex::new(HashMap::new())) };
    let dir = dashboard_dir();
    let api = Router::new()
        .route("/api/meta", get(meta))
        .route("/api/status", get(status))
        .route("/api/backtest", post(start_backtest))
        .route("/api/backtest/{id}", get(job))
        .route("/api/capital-sweep", post(start_sweep))
        .route("/api/capital-sweep/{id}", get(job))
        .route("/api/jobs/{id}", get(job))
        .route("/api/paper", get(paper_list).post(paper_create))
        .route("/api/paper/{id}", get(paper_detail).delete(paper_delete))
        .route("/api/research", get(research))
        .route("/api/lab", get(lab_list).post(lab_start))
        .route("/api/lab/result/{spec}", get(lab_result))
        .route("/api/download-tickers", post(download_tickers))
        .fallback(|| async { ApiError(StatusCode::NOT_FOUND, "no such API route".into(), None) });
    Router::new()
        .merge(api)
        .fallback_service(ServeDir::new(&dir).fallback(ServeFile::new(dir.join("index.html"))))
        .with_state(state)
}

pub fn serve(host: &str, port: u16, runner: bool) -> Result<()> {
    let live = Live::new(runner)?;
    if runner { live.spawn_runner(); }
    let ip: std::net::IpAddr = host.parse()?;
    if !ip.is_loopback() {
        tracing::warn!("listening on {host}: the dashboard has no login, so anyone who can reach this address can use it");
    }
    let rt = tokio::runtime::Builder::new_multi_thread().enable_all().build()?;
    rt.block_on(async move {
        let listener = tokio::net::TcpListener::bind((ip, port)).await?;
        tracing::info!("dashboard on http://{}:{port}/ (static files from {})", host, dashboard_dir().display());
        axum::serve(listener, router(live)).with_graceful_shutdown(async { let _ = tokio::signal::ctrl_c().await; }).await?;
        Ok(())
    })
}

// ---- handlers -------------------------------------------------------------------------
async fn meta(State(st): State<AppState>) -> ApiResult {
    let eng = st.live.engine();
    let p = &eng.ctx.panel;
    let n_etfs = p.is_etf.iter().filter(|x| **x).count();
    Ok(Json(json!({
        "brokers": costs::presets().iter().map(|c| json!({"id": c.id, "name": c.name})).collect::<Vec<_>>(),
        "sleeves": all_sleeves().iter().map(|s| json!({"id": s.id, "name": s.name, "description": s.description, "default_on": s.default_on, "lab": s.lab})).collect::<Vec<_>>(),
        "overlays": OVERLAYS.iter().map(|s| json!({"id": s.id, "name": s.name, "description": s.description, "default_on": s.default_on})).collect::<Vec<_>>(),
        "data": {"first_date": p.dates[0].to_string(), "last_date": p.dates[p.t() - 1].to_string(),
                 "n_stocks": p.n() - n_etfs, "n_etfs": n_etfs},
        "defaults": BacktestRequest::default(),
        "markets": blocking(move || Ok(markets_meta(&st.live))).await?,
    })))
}

/// One entry per market for `/api/meta` (the top-level fields above stay the US ones).
/// `data` is null until the market's prices are downloaded.
fn markets_meta(live: &crate::live::Live) -> Vec<Value> {
    Market::ALL.iter().map(|&m| {
        let data = live.engine_for(m).ok().map(|e| {
            let p = &e.ctx.panel;
            json!({"first_date": p.dates[0].to_string(), "last_date": p.dates[p.t() - 1].to_string(), "n_instruments": p.n()})
        });
        json!({
            "id": m.id(), "name": m.name(), "currency": m.currency(), "currency_symbol": m.currency_symbol(),
            "benchmark": m.benchmark(), "periods_per_year": m.periods_per_year(), "cash_proxy": m.cash_proxy(),
            "default_broker": m.default_cost_preset(),
            "brokers": costs::presets_for(m).iter().map(|c| json!({"id": c.id, "name": c.name})).collect::<Vec<_>>(),
            "strategies": registry::for_market(m).iter().map(|s| {
                let mut v = json!({"id": s.id, "name": s.name, "description": s.description, "default_on": s.default_on});
                if s.id == "pie" { v["default_broker"] = json!("trading212_usd"); }
                if m == Market::Mixed {
                    v["paper_only"] = json!(true);
                    v["verdict"] = json!(crypto_over_fund::VERDICT);
                    v["crypto_caps"] = json!(crypto_over_fund::CAPS);
                }
                v
            }).collect::<Vec<_>>(),
            "pie_presets": if m == Market::Us { pie::PRESETS.iter().map(|pr| json!({
                "id": pr.id, "name": pr.name, "note": pr.note, "params": pie::preset_params(pr),
                "weights_pct": pr.holdings.iter().map(|(t, w)| json!([t, w / pr.holdings.iter().map(|h| h.1).sum::<f64>() * 100.0])).collect::<Vec<_>>(),
            })).collect::<Vec<_>>() } else { Vec::new() },
            "sleeve_portfolio": m == Market::Us,
            "defaults": BacktestRequest::for_market(m),
            "data": data,
        })
    }).collect()
}

async fn status(State(st): State<AppState>) -> ApiResult {
    let live = st.live.clone();
    Ok(Json(blocking(move || live.status()).await?))
}

/// Check a request (after [`BacktestRequest::normalize`]). Sleeves only matter for the US
/// sleeve portfolio; a registry strategy ignores them.
fn validate(req: &BacktestRequest) -> std::result::Result<(), ApiError> {
    let sym = req.market.currency_symbol();
    if !(req.capital.is_finite() && (100.0..=1e10).contains(&req.capital)) { return Err(bad(format!("starting sum must be between {sym}100 and {sym}10,000,000,000"))); }
    if costs::preset(&req.broker).is_none() { return Err(bad(format!("unknown broker preset '{}'", req.broker))); }
    if let Some(e) = req.end { if e <= req.start { return Err(bad("the end date must be after the start date")); } }
    req.check_market().map_err(bad)?;
    if let Some(c) = &req.capitals {
        if c.is_empty() || c.len() > 12 || c.iter().any(|x| !(x.is_finite() && (100.0..=1e10).contains(x))) {
            return Err(bad(format!("give 1 to 12 starting sums, each between {sym}100 and {sym}10,000,000,000")));
        }
    }
    if req.strategy.is_some() { return Ok(()); }
    if !req.sleeves.values().any(|v| *v) { return Err(bad("turn on at least one strategy sleeve")); }
    let known = all_sleeves();
    for (k, on) in &req.sleeves {
        if *on && !known.iter().any(|s| &s.id == k) {
            if let Err(e) = qbot_core::strategies::signals::parse(k) { return Err(bad(format!("sleeve '{k}': {e}"))); }
        }
    }
    Ok(())
}

/// Refuse sleeves built from company filings when none are loaded: such a sleeve has no
/// targets, and the run would fail later with a misleading "not enough history".
fn check_fundamentals(st: &AppState, req: &BacktestRequest) -> std::result::Result<(), ApiError> {
    if req.market != Market::Us || req.strategy.is_some() { return Ok(()); }
    let sleeves = &req.sleeves;
    if !st.live.engine().ctx.panel.fund.is_empty() { return Ok(()); }
    for (k, on) in sleeves {
        if *on && qbot_core::strategies::signals::needs_fundamentals(k) {
            return Err(bad(format!("sleeve '{k}' needs company fundamentals: run `qbot download --fundamentals`, then restart the server")));
        }
    }
    Ok(())
}

/// A pie whose tickers have no price file is refused up front, naming them, so the dashboard
/// can offer to fetch them (`missing_tickers`).
fn check_pie_data(st: &AppState, req: &BacktestRequest) -> std::result::Result<(), ApiError> {
    if req.market != Market::Us || req.strategy.as_deref() != Some("pie") { return Ok(()); }
    let spec = pie::parse(&req.params).map_err(bad)?;
    let miss = pie::missing(&st.live.engine().ctx.panel, &spec);
    if miss.is_empty() { return Ok(()); }
    Err(ApiError(StatusCode::BAD_REQUEST, pie::missing_error(&miss).to_string(), Some(json!({"missing_tickers": miss}))))
}

#[derive(Deserialize)]
struct DownloadTickers { tickers: Value }

/// `POST /api/download-tickers {"tickers": ["TSM", "ASML"]}` (or `"TSM,ASML"`): fetch them from
/// Yahoo into data/prices (checked names only, at most 40), then reload the US data so the next
/// backtest sees them. One download at a time.
async fn download_tickers(State(st): State<AppState>, Json(body): Json<DownloadTickers>) -> ApiResult {
    let items: Vec<String> = match &body.tickers {
        Value::String(s) => vec![s.clone()],
        Value::Array(a) => a.iter().map(|v| v.as_str().map(String::from).ok_or_else(|| bad("tickers must be strings"))).collect::<std::result::Result<_, _>>()?,
        _ => return Err(bad("give tickers as a list of strings or one comma-separated string")),
    };
    if items.len() > crate::download::MAX_TICKERS { return Err(bad(format!("at most {} tickers per request", crate::download::MAX_TICKERS))); }
    let list = crate::download::parse_tickers(&items).map_err(bad)?;
    static BUSY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    if BUSY.swap(true, Ordering::SeqCst) { return Err(ApiError(StatusCode::CONFLICT, "another download is running; try again in a minute".into(), None)); }
    let live = st.live.clone();
    let out = blocking(move || {
        let res = crate::download::tickers(&list);
        let res = res.and_then(|r| {
            let any = r.iter().any(|x| x["ok"].as_bool() == Some(true));
            if any { live.reload_market(Market::Us)?; }
            let eng = live.engine();
            Ok(json!({"results": r, "reloaded": any, "data": {"last_date": eng.last_date().to_string(), "n_instruments": eng.ctx.panel.n()}}))
        });
        BUSY.store(false, Ordering::SeqCst);
        res
    }).await;
    BUSY.store(false, Ordering::SeqCst);
    Ok(Json(out?))
}

fn spawn_job(st: &AppState, work: Work) -> String {
    let kind = match &work { Work::Backtest(_) => Kind::Backtest, Work::Sweep(_) => Kind::Sweep, Work::Lab { .. } => Kind::Lab };
    let id = format!("j{:x}", Utc::now().timestamp_nanos_opt().unwrap_or_default());
    let progress = Arc::new(AtomicU64::new(0f64.to_bits()));
    let stage = Arc::new(Mutex::new("Queued".to_string()));
    {
        let mut jobs = lock(&st.jobs);
        // keep the registry small: drop finished jobs older than an hour
        jobs.retain(|_, j| j.outcome.is_none() || Utc::now() - j.created < chrono::Duration::hours(1));
        jobs.insert(id.clone(), Job { kind, created: Utc::now(), progress: progress.clone(), stage: stage.clone(), outcome: None });
    }
    let (jobs, live, jid) = (st.jobs.clone(), st.live.clone(), id.clone());
    let market = match &work { Work::Backtest(r) | Work::Sweep(r) => r.market, Work::Lab { .. } => Market::Us };
    tokio::task::spawn_blocking(move || {
        *lock(&stage) = "Loading data".into();
        let eng = match live.engine_for(market) {
            Ok(e) => e,
            Err(e) => {
                if let Some(j) = lock(&jobs).get_mut(&jid) { j.outcome = Some(Err(format!("{e:#}"))); }
                return;
            }
        };
        *lock(&stage) = "Waiting for other runs to finish".into();
        let mut cache = lock(&eng.cache);
        *lock(&stage) = match kind { Kind::Sweep => "Running each starting sum", Kind::Lab => "Testing the signal", Kind::Backtest => "Simulating" }.into();
        let prog = |x: f64| progress.store(x.clamp(0.0, 1.0).to_bits(), Ordering::Relaxed);
        let lab_prog = |x: f64, s: &str| { prog(x); *lock(&stage) = s.to_string(); };
        let out = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| match &work {
            Work::Backtest(req) => report::run(&eng.ctx, req, &mut cache, &prog).and_then(|o| Ok(serde_json::to_value(o)?)),
            Work::Sweep(req) => report::capital_sweep(&eng.ctx, req, &mut cache, &prog),
            Work::Lab { spec, start } => crate::lab::run(&eng.ctx, spec, &crate::lab::Options { start: *start, ..Default::default() }, &mut cache, &lab_prog),
        }));
        drop(cache);
        let outcome = match out {
            Ok(Ok(v)) => Ok(Arc::new(v)),
            Ok(Err(e)) => Err(format!("{e:#}")),
            Err(_) => Err("the simulation crashed; see the server log".into()),
        };
        if let Some(j) = lock(&jobs).get_mut(&jid) { j.outcome = Some(outcome); }
    });
    id
}

/// `market` is optional (default us). Outside the US a request that kept the US default
/// broker gets the market's, and a missing `strategy` the market's default.
async fn start_backtest(State(st): State<AppState>, Json(mut req): Json<BacktestRequest>) -> ApiResult {
    req.normalize();
    validate(&req)?;
    check_fundamentals(&st, &req)?;
    check_pie_data(&st, &req)?;
    Ok(Json(json!({"job_id": spawn_job(&st, Work::Backtest(req))})))
}

async fn start_sweep(State(st): State<AppState>, Json(mut req): Json<BacktestRequest>) -> ApiResult {
    req.normalize();
    validate(&req)?;
    check_fundamentals(&st, &req)?;
    check_pie_data(&st, &req)?;
    Ok(Json(json!({"job_id": spawn_job(&st, Work::Sweep(req))})))
}

async fn job(State(st): State<AppState>, Path(id): Path<String>) -> ApiResult {
    let jobs = lock(&st.jobs);
    let j = jobs.get(&id).ok_or_else(|| not_found("job"))?;
    let progress = f64::from_bits(j.progress.load(Ordering::Relaxed));
    Ok(Json(match &j.outcome {
        None => json!({"status": "running", "progress": progress, "stage": *lock(&j.stage),
                       "kind": match j.kind { Kind::Sweep => "sweep", Kind::Lab => "lab", Kind::Backtest => "backtest" }}),
        Some(Ok(v)) => json!({"status": "done", "progress": 1.0, "result": **v}),
        Some(Err(e)) => json!({"status": "error", "progress": progress, "error": e}),
    }))
}

async fn paper_list(State(st): State<AppState>) -> ApiResult {
    let live = st.live.clone();
    Ok(Json(blocking(move || {
        let sessions = live.journal().sessions()?;
        let rows: Vec<Value> = sessions.iter().rev().map(|s| live.view_or_error(s, false)).collect();
        Ok(Value::Array(rows))
    }).await?))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)] // a misplaced "market" must not start a US session
struct NewSession {
    name: String,
    capital: f64,
    broker: Option<String>,
    config: Option<BacktestRequest>,
}

async fn paper_create(State(st): State<AppState>, Json(body): Json<Value>) -> ApiResult {
    let body: NewSession = serde_json::from_value(body).map_err(bad)?;
    if let Some(c) = &body.config { check_fundamentals(&st, c)?; check_pie_data(&st, c)?; }
    let live = st.live.clone();
    let v = blocking(move || {
        let broker = body.broker.unwrap_or_else(|| "alpaca".into());
        let s = live.create_session(&body.name, body.capital, &broker, body.config)?;
        let v = live.view(&s, false)?;
        // if the signal close is already in the data, journal its targets straight away
        let bg = live.clone();
        std::thread::spawn(move || { if let Err(e) = bg.compute_signals() { tracing::warn!("signals: {e:#}"); } });
        Ok(v)
    }).await?;
    Ok(Json(v))
}

async fn paper_detail(State(st): State<AppState>, Path(id): Path<String>) -> ApiResult {
    let live = st.live.clone();
    let s = { let l = live.clone(); let id = id.clone(); blocking(move || l.journal().session(&id)).await? };
    let s = s.ok_or_else(|| not_found("paper session"))?;
    Ok(Json(blocking(move || Ok(live.view_or_error(&s, true))).await?))
}

async fn paper_delete(State(st): State<AppState>, Path(id): Path<String>) -> ApiResult {
    let live = st.live.clone();
    if blocking(move || live.delete_session(&id)).await? { Ok(Json(json!({"deleted": true}))) } else { Err(not_found("paper session")) }
}

async fn research() -> ApiResult {
    let path = std::path::Path::new("reports").join("research_results.json");
    let s = tokio::fs::read_to_string(&path).await
        .map_err(|_| not_found("research results (run `qbot research` once to create reports/research_results.json)"))?;
    Ok(Json(serde_json::from_str(&s).map_err(internal)?))
}

// ---- lab --------------------------------------------------------------------------------
async fn lab_list(State(st): State<AppState>) -> ApiResult {
    let eng = st.live.engine();
    let f = &eng.ctx.panel.fund;
    Ok(Json(json!({
        "signals": crate::lab::list(),
        "tested": crate::lab::tested(),
        "fundamentals": {"companies": f.coverage(), "loaded": !f.is_empty()},
    })))
}

#[derive(Deserialize)]
struct LabRequest { signal: String, start: Option<chrono::NaiveDate> }

async fn lab_start(State(st): State<AppState>, Json(body): Json<LabRequest>) -> ApiResult {
    let spec: String = body.signal.split('+').map(str::trim).filter(|x| !x.is_empty()).collect::<Vec<_>>().join("+");
    qbot_core::strategies::signals::parse(&spec).map_err(bad)?;
    if spec.split('+').count() > 6 { return Err(bad("combine at most six signals")); }
    let eng = st.live.engine();
    if qbot_core::strategies::signals::needs_fundamentals(&spec) && eng.ctx.panel.fund.is_empty() {
        return Err(bad("this signal needs company fundamentals: run `qbot download --fundamentals`, then restart the server"));
    }
    let start = body.start.unwrap_or_else(|| crate::lab::Options::default().start);
    let (lo, hi) = (eng.ctx.panel.dates[0], *eng.ctx.panel.dates.last().unwrap() - chrono::Duration::days(3 * 365));
    if start < lo || start > hi { return Err(bad(format!("start must be between {lo} and {hi}"))); }
    Ok(Json(json!({"job_id": spawn_job(&st, Work::Lab { spec, start })})))
}

async fn lab_result(Path(spec): Path<String>) -> ApiResult {
    qbot_core::strategies::signals::parse(&spec).map_err(bad)?;
    let s = tokio::fs::read_to_string(crate::lab::file_for(&spec)).await.map_err(|_| not_found("lab result"))?;
    Ok(Json(serde_json::from_str(&s).map_err(internal)?))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::journal::Journal;
    use crate::live::tests::{day, mixed_engine, mixed_live, mixed_session, sessions_until};

    /// A market outside `config` would be dropped and start a US session: it is refused by name.
    #[tokio::test]
    async fn unknown_session_fields_are_refused() {
        let us = mixed_live(mixed_engine(&sessions_until(day("2026-12-11")), day("2026-12-13"), day("2026-12-11")), Journal::in_memory().unwrap());
        let st = AppState { live: Arc::new(us), jobs: Arc::new(Mutex::new(HashMap::new())) };
        let body = json!({"name": "x", "market": "mixed", "capital": 300});
        let e = paper_create(State(st.clone()), Json(body)).await.expect_err("refused");
        assert_eq!(e.0, StatusCode::BAD_REQUEST);
        assert!(e.1.contains("unknown field `market`"), "{}", e.1);
        assert!(st.live.journal().sessions().unwrap().is_empty());
        let body = json!({"name": "x", "capital": 300, "broker": "etp_xetra", "config": {"market": "mixed"}});
        assert!(paper_create(State(st), Json(body)).await.is_ok());
    }

    /// A session whose saved settings can't be read still opens, with its name and the reason (so
    /// the dashboard has a place for the delete button), and can be deleted.
    #[tokio::test]
    async fn an_unreadable_session_opens_and_can_be_deleted() {
        let path = std::env::temp_dir().join(format!("qbot-unreadable-{}.sqlite", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let journal = Journal::open(&path).unwrap();
        journal.insert_session(&mixed_session(day("2026-12-11"), 0.3)).unwrap();
        rusqlite::Connection::open(&path).unwrap().execute("UPDATE sessions SET config = '{broken'", []).unwrap();
        let live = Arc::new(mixed_live(mixed_engine(&sessions_until(day("2026-12-11")), day("2026-12-13"), day("2026-12-11")), journal));
        let st = AppState { live, jobs: Arc::new(Mutex::new(HashMap::new())) };
        let text = |r: ApiResult| match r { Ok(Json(v)) => v, Err(e) => panic!("{} {}", e.0, e.1) };
        let detail = text(paper_detail(State(st.clone()), Path("m".into())).await);
        assert_eq!((&detail["id"], &detail["name"], &detail["status"]), (&json!("m"), &json!("m"), &json!("error")));
        assert!(detail["error"].as_str().unwrap().contains("can't be read"), "{detail}");
        assert_eq!(text(paper_list(State(st.clone())).await)[0], detail);
        assert_eq!(text(paper_delete(State(st.clone()), Path("m".into())).await), json!({"deleted": true}));
        assert_eq!(text(paper_list(State(st)).await), json!([]));
        for ext in ["", "-wal", "-shm"] { let _ = std::fs::remove_file(format!("{}{ext}", path.display())); }
    }
}
