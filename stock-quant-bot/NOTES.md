# stock-quant-bot: working notes

Read this first in any new session. Plan, decisions and to-dos live here.

## Brief (from the user, 2026-12-20)
- Trading bot for **US stocks/ETFs** (user switched from crypto: "crypto is too volatile"), able to run 24/7 on a home PC.
- Implement every technique with positive research backing, after broad research.
- Run the project as orchestrator → researcher / coder / tester agents.
- Model everything that eats profit (the user said "gas fees"; for stocks that means commissions, SEC/FINRA/CAT fees, spread, impact, borrow, margin interest, taxes and fixed costs).
- Dashboard: backtest with different starting sums, and live paper trading in today's market.
- Report: what was built, how it was researched and tested, and how it holds up in backtests.
- Thorough guide for deploying to a real broker: which environment, and so on.

## Done-criteria (briefproof-style checklist)
1. research/01-04 exist with citations. ✅
2. Cost model covers every item in research/04 §cost YAML.
3. Engine: share-level, next-open execution, dividends, splits, delistings, FIFO tax lots, wash sale, margin/borrow/cash interest, fixed fees. Engine reproduces SPY total return at zero cost (verified 8.99× vs 9.01×, 2005-2026; the gap is the one-day dividend reinvestment lag).
4. Each INCLUDE technique implemented as a sleeve or overlay; each EXCLUDE technique documented with its reason.
5. Validation: walk-forward, DSR (with all trials logged), PBO/CSCV, stationary bootstrap CIs, survivorship-bias estimate (equal-weight of our members vs RSP), capital sweep.
6. Dashboard: backtest runner (capital, broker, tax, sleeves, overlays, dates) and live paper sessions (several starting sums); Playwright screenshots checked.
7. Tests pass; fresh-reviewer code review done.
8. REPORT.md and DEPLOYMENT_GUIDE.md, humanized.

## Key decisions
- **Daily bars, signal at close t, trade at the next open** (market-on-open / opening auction). No intraday trading: the research says retail intraday edges don't survive costs.
- **Long-only, gross exposure ≤ 1.0 by default.** Shorting and leverage are toggles; the cost model charges borrow and margin if they're used.
- **Universes:** asset-class ETFs (no survivorship problem) and point-in-time S&P 500 from fja05680/sp500. Yahoo lacks most delisted names (coverage is 56% in 2000, 75% in 2014, 98% now). Stock sleeves are reported from 2010 onward, with a measured bias estimate.
- **No fundamentals in v1:** EDGAR needs a contact User-Agent and only covers 2011 onward. Value and quality are listed as future work.
- **Live paper = journaled forward test.** Each day after the close, the runner computes the targets and writes them to SQLite. Fills replay through the same engine at the actual next-day open. Backtest and live share one code path. Restarts are safe because state is rebuilt from the journal, and an intraday mark-to-market comes from Yahoo quotes.
- **Pre-registered default config** (chosen from the research before seeing any backtest; `StrategyConfig::default()` in portfolio.rs). Every other variant run counts as a trial for the DSR (reports/trials.json).
- **Language: Rust** (user asked for a fast language instead of Python on 2026-12-20). Dashboard stays plain JS. No Python in the deliverable.

## Sleeves and overlays (from research verdicts)
| Item | Verdict | Where |
|---|---|---|
| Multi-lookback trend on asset-class ETFs (21/63/126/252 + SMA200 vote, inverse vol, 10% vol) | INCLUDE | strategies/trend.rs |
| Stock momentum: 12-1, residual (vs SPY, 36m), 52w-high composite; top 10% in / top 25% out; 4 weekly tranches | INCLUDE | strategies/momentum.rs |
| Low-volatility stocks: 252d vol bottom quintile, inverse-vol weights, in 20% / out 30% | INCLUDE | strategies/lowvol.rs |
| Sector ETF momentum | CAUTION (optional, off) | benchmarks.rs (sector_momentum) |
| Vol targeting (scales down only, floor 0.25) | CAUTION (overlay) | portfolio.rs |
| SPY 200d filter (2-day confirm, 1% band → equity sleeves 50%) | CAUTION (overlay) | portfolio.rs |
| Momentum panic rule (24m mkt < 0 and vol in top quintile → halve) | CAUTION | momentum.rs |
| Drawdown control (Grossman-Zhou, D_max 0.25) | CAUTION (overlay, off by default) | portfolio.rs |
| ERC across sleeves, Ledoit-Wolf covariance, caps 10-50% | INCLUDE | portfolio.rs |
| No-trade band max(25% of target, 0.5pp) | INCLUDE | engine |
| Turn-of-month scheduling | CAUTION: not implemented (minor) | - |
| Benchmarks: SPY, 60/40, GEM dual momentum, 1/N | benchmark | strategies/benchmarks.rs |
| EXCLUDED: short-term reversal, pre-FOMC, overnight, PEAD, Jan/holiday effects, pairs/PCA stat-arb, BAB long-short, size, LLM sentiment, options signals, leveraged ETFs, covered calls, dividend capture, intraday/day trading, tight stop-losses | EXCLUDE | REPORT.md |

## Module map (Rust workspace)
- `crates/core/src/data/`: yahoo.rs (history, quotes), universe.rs (ETF lists, S&P membership), panel.rs (aligned panel), rf.rs (Ken French T-bill rate)
- `crates/core/src/costs.rs` CostModel + broker presets; `tax.rs` TaxLedger (FIFO, wash sales, carryforward)
- `crates/core/src/engine.rs` run_backtest(panel, liq, targets, cfg, start, end); a target row at i fills at i+1 (row at start-1 fills on day one)
- `crates/core/src/strategies/` trend.rs, momentum.rs, lowvol.rs, benchmarks.rs, portfolio.rs (ERC combiner + overlays), common.rs
- `crates/stats/` metrics.rs, validation.rs (PSR/DSR/MinTRL/bootstrap/MC/PBO/haircuts/RC-SPA)
- `crates/app/src/`: main.rs (CLI), report.rs (backtest -> dashboard JSON, capital sweep), research.rs (`qbot research`), api.rs (axum), live.rs (runner, replay, marks), journal.rs (SQLite), calendar.rs (NYSE), download.rs, broker/alpaca.rs
- `dashboard/` static HTML/CSS/JS (no build step); `research/` literature notes; `reports/` research output

## API contract (dashboard ↔ server)
All JSON. Dates are ISO strings. Money values are floats in USD.

`GET /api/meta` →
```
{ "brokers": [{"id","name"}], "sleeves": [{"id","name","description","default_on"}],
  "overlays": [{"id","name","description","default_on"}],
  "data": {"first_date","last_date","n_stocks","n_etfs"},
  "defaults": BacktestRequest }
```
`BacktestRequest`:
```
{ "capital": 10000, "start": "2010-01-01", "end": null, "broker": "alpaca",
  "execution": "open", "taxes": {"enabled": false, "short_term_rate": 0.358, "long_term_rate": 0.15, "dividend_rate": 0.15},
  "monthly_fixed": 0, "dividend_withholding": 0,
  "sleeves": {"trend_etf": true, "momentum": true, "lowvol": true, "sector": false},
  "overlays": {"vol_target": true, "index_filter": true, "drawdown_control": false},
  "max_leverage": 1.0 }
```
`POST /api/backtest` (body BacktestRequest) → `{ "job_id" }`
`GET /api/backtest/{job_id}` → `{ "status": "running"|"done"|"error", "progress": 0-1, "error"?, "result"? }`, where result is:
```
{ "request": BacktestRequest,
  "metrics": { "final_equity","total_return","cagr","vol","sharpe","sortino","max_drawdown","max_dd_days",
               "calmar","ulcer","turnover_annual","cost_drag_annual","hit_rate","exposure","beta","alpha_annual","alpha_t",
               "psr","dsr","sharpe_ci":[lo,hi],"cagr_ci":[lo,hi],"maxdd_ci":[lo,hi], "expected_live_sharpe":{"realistic","pessimistic"} },
  "benchmark_metrics": { same keys for SPY },
  "series": { "dates":[...], "equity":[...], "benchmark":[...], "drawdown":[...], "exposure":[...] },   // <= ~1500 points
  "annual": [{"year","strategy","benchmark"}],
  "costs": { "commission","sec_fee","finra_taf","spread","impact","margin_interest","borrow_fee","fixed_fees",
             "dividend_withholding","taxes","dividends","cash_interest","total_costs","costs_pct_of_capital" },
  "sleeves": [{"id","weight_avg","cagr","sharpe"}],
  "positions": [{"ticker","shares","value","weight"}],
  "trades": [{"date","ticker","shares","price","notional","commission","fees","slippage"}]   // last 200
}
```
`POST /api/capital-sweep` (body BacktestRequest, capitals in `"capitals": [..]`) → `{job_id}`; result is
`{"rows": [{"capital","final_equity","cagr","sharpe","max_drawdown","cost_drag_annual","costs_pct","tracking_error_vs_large"}]}`

`GET /api/paper` → `[{"id","name","capital","broker","created","equity","return_pct","day_pct","status"}]`
`POST /api/paper` body `{"name","capital","broker","config": BacktestRequest-subset}` → session
`GET /api/paper/{id}` → `{ session..., "series": {"dates","equity","benchmark"}, "intraday": {"times","equity"},
   "positions":[...], "trades":[...], "pending_orders":[...], "costs":{...}, "metrics":{...} }`
`DELETE /api/paper/{id}`
`GET /api/status` → `{"market_open","now_et","next_open","next_close","last_data_refresh","last_signal_date","runner_alive","messages":[...]}`
`GET /api/research` → precomputed report numbers (`reports/research_results.json`).

## Contract details agreed with the dashboard
- Sweep poll: GET /api/capital-sweep/{id} (also /api/backtest/{id}, /api/jobs/{id}). Running jobs include `stage`.
- All ratios are fractions. Errors are `{"detail": "..."}`.
- Paper POST `{name, capital, broker, config}` returns the session (with `id`). Statuses: active, waiting, paused, stopped, error. `intraday.times` are ISO with offset, `intraday.prev_close`; `series.benchmark` is SPY scaled to the starting sum. `pending_orders[]`: ticker, side, shares, est_price, est_notional, when.
- Status times are ISO with offset; messages are `{level, text, ts}`.
- Research shape: `{title, generated_at, summary, tables[{title, columns, rows}], notes, key_numbers}`.
- `costs` may carry info-only keys (unrealized_gain, deferred_tax_estimate, wash_sale_disallowed, benchmark_total_costs); the dashboard excludes them from the cost table.

## Status (2026-12-21)
- Done: research, core, strategies, stats, validation study, live runner + journal + API, dashboard wired to the real server, Alpaca bridge, REPORT.md, DEPLOYMENT_GUIDE.md, README.md.
- Verified: cargo test (64 tests), clippy clean, replay == backtest test, calendar vs SPY history, Playwright on the real server (desktop + mobile, no console/API errors), 18 synthetic-market engine tests, /code-review (7 findings, all fixed).
- Live-mode rules from the review: `Panel.next_session` (set by the live Engine from the NYSE calendar) decides whether the last bar is a week/month end; `BacktestConfig.settle_at_end=false` in replay so tax/fees settle only at real month/year ends; the runner holds new targets while ETFs or >2 index members lack the latest bar (retries 10 min apart, gives up waiting after 6 tries); `qbot alpaca` sizes with the session's config and scales buys to Alpaca buying power.
- Key result: 2010-2026 $100k Alpaca: CAGR 7.0%, Sharpe 0.68, MaxDD -14.6% vs SPY 13.5% / 0.74 / -33.5%. PBO 0.70 (variants indistinguishable), DSR 0.98, survivorship bias ~1.7pp/yr on stock universe.

## Open items / ideas
- Turnover 5.7x/yr vs research target 3.6x; mostly the weekly trend sleeve (9.7x alone). Test a slower trend sleeve only on new data (default is pre-registered).
- Value/quality need fundamentals (EDGAR needs a contact User-Agent; ask the user before sending any address).
- No IBKR adapter; no UCITS mapping for UK/EU.
- Survivorship-free data (Norgate/Sharadar) would remove the ~1pp/yr bias.

## Phase 2 (2026-12-21): fundamentals + strategy lab
Goal (user): make it easy to test and research new strategies; use SEC EDGAR fundamentals.
- Privacy: the user's email must not be committed (repo is public) or sent by me; the privacy plugin blocks it. The SEC client name comes from `QBOT_SEC_USER_AGENT` (user sets it, e.g. "qbot you@example.com"); unset -> generic "qbot-research/0.1".
- `core/data/edgar.rs`: download company_tickers.json + per-company companyfacts + submissions (SIC); store compact `data/fundamentals/{T}.json`. <= 8 req/s.
- `core/data/fundamentals.rs`: point-in-time snapshots per filing date (usable the day after `filed`; first-filed value per period; TTM from discrete quarters incl. YTD differencing; stale after 15 months). Market cap = shares_cover * close_t * raw/close at the cover date (close is split-adjusted only).
- `core/strategies/signals.rs`: SIGNALS registry (id, name, description, evidence, needs_fundamentals). `a+b` composites = mean of sector-neutral z-scores. Any signal is also a sleeve via `all_sleeves()` (default off; dashboard groups them as "lab").
- `app/lab.rs`: `qbot lab <signal>`: quintiles, long-short + NW t-stat, IC/IR + decay, turnover, coverage, by-year, costed long-only sleeve alone and added to the default; every run logged as a trial (reports/lab/) and DSR counts them all.
- Dashboard Lab tab (frontend-design skill), API /api/lab.

### Phase 2 status (2026-12-21)
- Done: EDGAR download (30-ticker PREDECESSORS table for reorganized filers, CIKs checked against submissions), point-in-time fundamentals, 14 signals, `qbot lab`/`inspect`, API, dashboard "Strategy lab" tab (signal picker, quintile staircase chart, key-number ledger, tested-so-far list, "Use in a backtest"), lab sleeves folded under "Signals from the lab" in Backtest/Paper forms, docs/STRATEGY_LAB.md, README/REPORT/DEPLOYMENT_GUIDE updates.
- Verified: cargo test (80) + clippy, tester agent's look-ahead/planted-edge/no-edge tests (found + fixed 2 lab bugs: unscored month stretched the forward window; delisted-next-day names dropped), `qbot inspect AAPL 2020-06-30` against Apple's 10-Q, Playwright flow (tick 2 signals -> run -> result -> Use in a backtest), desktop/mobile/dark screenshots.
- Findings (2011-2026, liquid S&P 500): no classic factor has a significant spread; low_vol alpha 3.5%/yr t 2.03; high_52w+roe alpha t 2.99 but 10th trial, DSR 0.15 -> watch in paper trading only.
- Fundamentals were downloaded in the cloud session with the generic UA; the user sets QBOT_SEC_USER_AGENT on their own PC.
- Ideas: sector-neutral spread option in the lab, small-cap universe, Fama-French alpha instead of universe alpha, IFRS tags for 20-F filers.
