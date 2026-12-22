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
- `crates/core/src/market.rs` Market (us / eu / crypto): data dir, calendar ticker, periods per year, currency, benchmark, cost preset, cash proxy, instrument list; `strategies/registry.rs` market-aware strategy registry; `data/crypto.rs` Coinbase candles + Binance cross-check
- `crates/app/src/`: main.rs (CLI), report.rs (backtest -> dashboard JSON, capital sweep), research.rs (`qbot research`), api.rs (axum), live.rs (runner per market, replay, marks), journal.rs (SQLite), calendar.rs (NYSE + Xetra + crypto UTC, mixed = Xetra close), download.rs (per market), broker/alpaca.rs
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

## Phase 3 (2026-12-21): four new strategies
Brief (user): "a strategy with significant leverage over the S&P 500, a strategy that does well with 100 EUR short term, one focused on crypto the way we started, and one of your own choosing that has experimental research backing it; research properly before starting work and split the work across agents who deep-dive, not skim."
- Reading: (1) beat the S&P 500 by a meaningful margin, leverage allowed (leveraged ETFs/margin); (2) €100 EU retail account, holding days-weeks, UCITS/fractional, every fee incl. FX; (3) crypto with full fee anatomy (taker/maker, spread, funding, withdrawal, gas), 7-day bars; (4) lead's pick: earnings-announcement events dated from SEC EDGAR 8-K Item 2.02 (premium and/or EAR drift).
- Research agents write research/05-leveraged-sp500.md, 06-small-account-short-term.md, 07-crypto.md, 08-earnings-events.md, each with own replication and a pre-registered spec.
- Data reachable here: data.binance.vision (spot klines + bulk), Coinbase, Kraken, OKX funding, CoinGecko, Yahoo (BTC-USD, SSO/UPRO, UCITS like CSPX.L). api.binance.com/fapi geo-blocked (451), bybit 403.
- Engine implications to plan: crypto needs a 7-day calendar and a crypto cost model (no SEC/FINRA fees); EUR accounts need FX costs; leveraged S&P can use leveraged ETFs or engine margin (max_leverage, margin_rate_spread exist).
- Added (user, same day): politician / insider copy-trading. Verified: STOCK Act PTRs due within 30 days of notification, max 45 days after the trade (House/Senate ethics guidance); SEC Form 4 within 2 business days (SOX §403, 2002). Fifth agent writes research/09-politician-and-insider-trades.md (congress pre/post STOCK Act, NANC/KRUZ live record, Form 4 opportunistic insiders, persistence of individual insider skill, point-in-time "follow the best insider").

### Phase 3 research verdicts (research/05-08; 09 pending)
- 05 leverage: constant 2x/3x = more risk, not more Sharpe (2x MaxDD -88%, 3x -98% since 1999). Build `lrs2x`: SPY > 200d MA (±1% band, 2-close confirm) -> 100% DBPG.DE (Xtrackers S&P 500 2x UCITS), else XEON.DE; 1.5x variant 50% SXR8 + 50% DBPG. ibkr_eu preset. Expect ~+1pp/yr over S&P (CI wide). No margin, no 3x.
- 06 €100 short-term: nothing beats buy-and-hold SXR8 in EUR; €1/order brokers wipe it out. Build: trading212_eur preset; Spec A buy-and-hold + monthly contribution (real money); Spec B RSI(2)<10 & >200d MA, exit close>5d MA, on SXR8 (paper only, kill rules). Engine: rebalance band 0, contributions.
- 07 crypto: build `crypto_trend_v1`: BTC-EUR/ETH-EUR 50/50, slow (28/91/182/365d + 200d MA) and fast (7/14/28/56d + 50d MA) vote scores averaged, x min(1, 50%/EWMA vol hl20), EUR cash, daily 00:00 UTC bars, band max(5%, €5/NAV), Bitvavo preset (maker 15bp, taker 25bp, 1bp spread, 1bp slip, €5 min). Repro target Coinbase EUR 2017-07..2026-11 @27bp: CAGR 31.6%, Sharpe 1.12, MaxDD -37.2%. Alt momentum long-only and funding carry rejected.
- 08 earnings: PEAD/EAR drift dead in large caps (don't build). Build EAP-W2: hold stocks expected to announce (last year's regular 8-K 2.02 reaction date +364d) from E-20 to E+1, equal weight, 20-30% sleeve; data/events from submissions JSON incl. files[] pages; acceptanceDateTime timing. Expect +0.5-1%/yr net; pass criteria in research/08 §7.

### Phase 3 build plan
1. Foundation (one coder agent, first): markets US / EU (Xetra, EUR) / crypto (7-day UTC, EUR); periods-per-year instead of hard-coded 252; per-market data download (Yahoo period1/period2 + bad-print filter for UCITS; Coinbase EUR candles for crypto); cost model: % maker/taker, FX fee, min order, no US reg fees outside US, fractional crypto; presets bitvavo, trading212_eur, eur1_per_order, ibkr_eu; monthly contributions; API/meta per market; live runner per market (crypto daily 00:05 UTC; EU after US close -> next Xetra open).
2. Strategies in parallel (coder agents, own files): crypto_trend_v1; lrs2x/lrs1.5x + small-account (buy-hold+contrib, RSI2 paper); EAP-W2 events pipeline + sleeve; insider sleeve (after research/09).
3. Tester agent: reproduce research targets in the Rust engine (±10%), synthetic look-ahead tests, calendar/annualisation tests.
4. Dashboard: market selector (frontend-design skill), currency labels, per-market benchmark (SPY / SXR8 / BTC).
5. Docs (humanizer), /code-review, commit, push to PR #1.
- 2026-12-21 (afternoon): usage limit paused the foundation coder and the research/09 agent; both resumed. User asked to branch out crypto and audit a social post (leagueofbots1 tier list, 15 strategies, Nov 2024-Nov 2026, $10k, fees incl.; Gann angles +1,206%, Turtle +332%, 4h fake breakouts +238%, 14-day trend +183%, ...). New agent writes research/10-crypto-branch-out.md: replicate the mechanisable ones in-window and out of sample 2018-2024, corrected tier list, plus new edges (ETH/BTC rotation, time-of-day, 4h trend, on-chain, attention, stablecoin flows); at most two new specs.
- 09 politicians/insiders: copying Congress from the filing date = -0.6%/yr (t -0.63); median House filing lag 28 days, 18% late; NANC alpha ~0 vs SPY, negative vs sector-matched; GOP (ex-KRUZ) lagged SPY 3.4pp/yr. Corporate insiders (Form 4, 2-day lag): opportunistic CMP buys +4.3%/yr (t 2.17) 2006-26 but +1.5% (t 0.82) since 2012; past insider success does NOT persist (Spearman -0.04..-0.07). Build only as a paper-traded 10% "oip" sleeve (research/09 §9); Senate eFD terms bar commercial use (5 USC 13107(c)) - no Senate data in the bot.
- Data quality: PARA.csv (ticker reused; prices ~1e8, 61% zero volume), COMS, MI, STI, CPWR have garbage/reused histories. Checked: none passes stock_filter on dates they're index members (PARA/COMS/STI/CPWR never pass the $20M median dollar-volume test; MI only in 2021 when not a member), so published results are unaffected. TODO: add a download-time sanity check (max |log ret|, zero-volume share, absurd price) that quarantines such files.
- 10 crypto branch-out: tier-list top tier doesn't replicate (4h fake breakouts -45%/-70% in window; Gann +1,206% reproduced only with repainting pivots: +818% BTC/+3,709% ETH vs +16%/+11% honest). Noise null: best of 15 zero-skill strategies median +208% in the post's window. Corrected tiers: S crypto_trend_v1; A Turtle/Gann-swings/14d trend long-only (corr 0.65-0.81 with ours, lower Sharpe). Part 2 (ETH/BTC rotation, 4h trend, time-of-day, weekend, vol breakout, halving, attention, on-chain, stablecoin supply, listings): nothing beats crypto_trend_v1; N~139 trials -> its DSR 0.71-0.87. Build: no new trading spec; optional paper-only shadow `crypto_stableflow_shadow_v0`; guard-rail tests for confirmation-lagged pivots.

### Phase 3 foundation: done (2026-12-21)
- Markets: `--market us|eu|crypto` on `qbot download` and `qbot backtest` (`--strategy`, `--list`, `--capital`, `--broker`, `--contribution`, `--start/--end`). Data: US `data/prices`, EU `data/eu/prices` (+ `data/eu/signals`: SPY, EURUSD=X), crypto `data/crypto/prices`. Periods per year live on the Panel (252 US/EU, 365 crypto) and drive every annualisation (metrics, Sharpe/DSR/MinTRL, haircuts, bootstrap/MC, lab, interest accrual). EU stays 252 (Xetra 250-256 sessions; <=0.8% Sharpe effect; matches research/05-06).
- EU downloads clean Yahoo bad prints: one-day spikes >25% (>10% on zero-volume quotes) that revert are dropped; persistent jumps near a split ratio are split-adjusted; stale pre-listing quotes are trimmed (SXR8 starts 2010-11-01, DBPG 2010-04-21; DBPG had 11 bad prints). Each run writes `data/eu/download_status.json`. Crypto: Coinbase EUR daily candles (BTC from 2016-01-01, ETH-EUR from 2017-05-23, Coinbase's listing), completed UTC days only, cross-checked against Binance BTCEUR/ETHEUR closes: median gap 0.07%, 4/7 days >2% (max 2.9% on 2026-10-30); `data/crypto/download_status.json`.
- US signals in EU strategies: `Panel::visible(series, i)` shows a US bar only if it closed before the next Xetra session (no look-ahead; test covers Christmas 2024).
- Costs: % commission (taker / maker via `maker_fraction`), FX fee on foreign lines, minimum order, `regulatory_fees` switch, `qty_decimals`, per-ticker half-spreads. Presets ibkr_eu, trading212_eur, eur1_per_order (EU), bitvavo, kraken_pro_entry (crypto); each preset lists its markets. US presets unchanged.
- Engine: `monthly_contribution` (first session of each month; returns are time-weighted, `money_weighted_return` reported too), rebalance band 0 allowed, interest accrual per market periods.
- Strategy registry: `eu_buy_hold` (SXR8.DE, default EU), `crypto_buy_hold_5050` (default crypto, monthly rebalance), `crypto_buy_hold_btc`, `spy_buy_hold`. US default stays the sleeve portfolio. New strategies add a `StrategyDef` to `registry::STRATEGIES` (see the module doc).
- API: `/api/meta` keeps the US shape and adds `markets[]` (id, name, currency, symbol, benchmark, periods_per_year, cash_proxy, default_broker, brokers, strategies, sleeve_portfolio, defaults, data or null). `/api/backtest` and `/api/capital-sweep` accept `market` (default us), `strategy`, `params`, `monthly_contribution`, `rebalance_band(_rel)`, `maker_fraction`; results carry `market {id, currency, benchmark, periods_per_year}`. Paper sessions take `config.market`; views add `market`/`currency` outside the US; `/api/status` adds `markets[]`.
- Live runner: one data snapshot per market, each refreshed on its own calendar: US unchanged; EU after the last NYSE close before the next Xetra session (normally 22:20 CET), orders at the next Xetra 09:00 open; crypto at 00:05 UTC, orders at that day's bar open. EU/crypto load once their data exists. Journal keys for EU/crypto get a `:eu` / `:crypto` suffix.
- Verified: US `qbot backtest` (two configs) and `qbot research` match the pre-change binary on the same data snapshot (only `costs.fx_fee = 0` added; a few sleeve stats differ at 1e-15, the same jitter two runs of the old binary show). 97 tests pass, clippy clean.
- Sample (buy & hold, to 2026-12-21): EU SXR8 €1,000 ibkr_eu 2010-11..: CAGR 15.0%, Sharpe 0.97, MaxDD -33%. With €100 + €100/month on trading212_eur: TWR 15.2%, MWR 14.9%, €19,300 paid in -> €73,861. Crypto 50/50 €1,000 bitvavo 2017-05..: CAGR 38%, Sharpe 0.81, MaxDD -86%, fees €129; BTC only on kraken_pro_entry: CAGR 53%, MaxDD -83%.
- Deferred: German tax model (Abgeltungsteuer + Vorabpauschale; non-US runs have taxes off unless asked); EUR risk-free series (EU/crypto use rf 0 in Sharpe; cash proxy XEON earns its own return); withdrawal/network fees; per-market trial logs feed DSR (`reports/<market>/trials.json`, empty so far); `zero_cost` keeps the US 1%-of-ADV cap, which already bites at €10k on Yahoo's Xetra-only volumes (use ibkr_eu); Yahoo has no Xetra bars on Whit Monday/Oct 3 before 2022 and none yet for 2026-12-18; the runner retries a missing bar every 10 minutes, hourly after 6 tries; dashboard market selector.

### Phase 3 strategies: built (2026-12-22)
Engine runs with `qbot backtest --market <m> --strategy <id>`; data to 2026-12-21 (crypto to 2026-12-20). Benchmarks are run by the same engine with the same preset and hints.

**`crypto_trend_v1`** (`strategies/crypto_trend.rs`, crypto default): research/07 §8 as written; hints band 0.05, rel 0, cash buffer 0, all taker; bitvavo (25 bp + 1 bp spread + 1 bp slip = 27 bp). Targets equal research's `research_targets.csv` to 2e-10 on every day 2017-07..2026-11. **Reproduction: PASS** (CAGR 31.4% vs 31.6%, -0.6% rel; MaxDD -35.8% vs -37.2%, 3.8% rel; Sharpe 1.12 vs 1.12). Gap = engine band rule (entries from 0 and full exits always trade; a cash gap > 5% is deployed) and next-open fills. Engine turnover is one-way on mean equity (7.3) vs research's two-way on daily NAV (11.0); cost drag agrees (3.97% vs 3.96%/yr). €1k and €100k give the same numbers.

| €10k, bitvavo | CAGR | Vol | Sharpe | MaxDD | Worst yr | Turnover | Costs | BTC B&H CAGR / MaxDD | SXR8 B&H CAGR / MaxDD |
|---|---|---|---|---|---|---|---|---|---|
| 2017-07..2026-11 (repro) | 31.4% | 27.8% | 1.12 | -35.8% | -23.5% | 7.3 | €25.5k (3.97%/yr) | 41.1% / -83.1% | 14.1% / -33.3% |
| 2017-07..2026-12 | 31.1% | 27.7% | 1.12 | -35.8% | -23.5% | 7.3 | €25.6k | 37.0% / -83.1% | 14.2% / -33.3% |
| 2017-07..2018-12 | 18.5% | 19.4% | 0.97 | -28.5% | -23.3% | 3.6 | €0.4k | 32.3% / -83.1% | 2.9% / -15.2% |
| 2019-01..2026-12 | 33.6% | 29.1% | 1.14 | -35.8% | -23.5% | 7.4 | €19.6k | 37.3% / -73.6% | 16.6% / -33.7% |
Beats the S&P 500 (SXR8) on CAGR and Sharpe in these windows (all start 2017-07); from 2018 it is 3 of 4 sub-periods on CAGR and 1 of 4 on Sharpe (see Lead decisions). Trails BTC buy-and-hold on CAGR but with under half the drawdown. (BTC/ETH 50/50 B&H: 36.7% / -85.8%, 2017-07..2026-12.) `crypto_buy_hold_5050` is no longer the crypto default.

**`lrs2x`** (`strategies/lrs.rs`, EU, not default): research/05 §8 regime on SPY adjclose via `Panel::visible`; DBPG.DE (fallback XS2L.MI, added to the EU list and downloaded: 4,209 bars 2010-04-27..2026-12-17, clean) / XEON.DE; ibkr_eu, max_leverage 1, cash buffer 0. Registry strategies never pass through `index_filter`/`vol_target` (those live in `portfolio::build_targets`; `report::strategy_bundle` calls `def.build` directly). Kill switches as data checks: SPY bar > 5 calendar days old -> hold; |log return| > 0.5 vs the last good bar on a held fund or on SPY -> hold that day (a bad SPY bar is skipped by the regime machine and replaced in the SMA).
**Reproduction: FAIL under the spec's execution.** Engine with next-open fills (spec: "Execution::Open of t+1"): 15.8% CAGR, -39.1% MaxDD (2011-06..2026-12) vs target 17.9% / -41.8%: -2.1 pp/yr. Cause found, not tuned: research/05's EU run (`eu2.py`, `mode='close_lag'`) filled at the Xetra *close* of t+1. Engine with `execution: close` gives 17.6% / -34.0% (-0.3 pp, passes); a Python re-run on our data gives 17.8% (close) and 15.9% (open), so the code is right and the target assumed a different fill. On the 35 switch days DBPG moved against the switch between the open and the close by 0.71% on average (sum -25%; exits after big down days rebound intraday, e.g. 2026-11-23 +5.6%, 2022-01-27 +4.7%). Research's vol (27.7%) and DBPG B&H vol (35%) are higher than ours (23.0%, 31.1%) because its data kept DBPG's reverting zero-volume spikes, which the foundation cleaner drops. Choosing close fills now would be a post-hoc change: a new trial for the lead to decide.

| €100k, ibkr_eu, open fills | CAGR | Vol | Sharpe | MaxDD | Worst yr | Turnover | Costs | SXR8 B&H CAGR / Vol / Sharpe / MaxDD / worst yr |
|---|---|---|---|---|---|---|---|---|
| 2011-01..2026-12 | 15.4% | 23.0% | 0.74 | -39.1% | -33.4% (2022) | 2.2 | €25.0k (0.36%/yr) | 14.7% / 16.1% / 0.93 / -33.8% / -14.3% |
| 2011-06..2026-12 (repro window) | 15.8% | 23.0% | 0.75 | -39.1% | -33.4% | 2.2 | €24.0k | 15.3% / 16.2% / 0.96 / -33.8% / -14.3% |
| 2011-01..2018-12 | 14.3% | 21.9% | 0.72 | -27.2% | -14.3% | 1.7 | €4.5k (0.28%/yr) | 12.7% / 15.2% / 0.86 / -20.0% / -1.0% |
| 2019-01..2026-12 | 16.5% | 24.1% | 0.76 | -39.1% | -33.4% | 2.3 | €7.0k (0.38%/yr) | 16.6% / 16.9% / 1.00 / -33.8% / -14.3% |
Edge over SXR8 is small and comes from 2011-2018: +0.5 to +0.7 pp/yr over the full period, -0.1 pp in 2019-2026, with lower Sharpe and a deeper worst year. Paper only.

**`lrs15` dropped**: 50% SXR8 + 50% DBPG when risk-on, 5 pp band checked weekly. 2011-01..2026-12: 12.8% CAGR, 17.6% vol, Sharpe 0.78, MaxDD -30.3%, worst yr -26.0%, turnover 2.2, costs €17.1k vs SXR8 14.7%. 2011-06..: 13.2% (research 15.9%); 2011-2018: 11.7% vs 12.7%; 2019-2026: 14.0% vs 16.6%. With close fills 14.5% (2011-06..), still below SXR8's 15.3%. Code and registry entry deleted.

**€100 case** (trading212_eur, 2010-11-02..2026-12-21, open fills):
| | lrs2x | eu_buy_hold |
|---|---|---|
| €100, no contributions: CAGR / Sharpe / MaxDD / final | 16.6% / 0.78 / -39.0% / €1,212 (costs €25) | 15.4% / 0.97 / -33.8% / €1,017 (costs €0.07) |
| €100 + €50/month (€9,750 paid in): TWR / MWR / final | 16.5% / 15.6% / €39,914 (costs €736) | 15.3% / 14.9% / €37,456 (costs €7) |
lrs2x stays ahead at €100 on a zero-commission broker, so its description says so.

**lrs2x state at the 2026-12-21 US close:** risk-off since the 2026-11-20 close (hold XEON.DE). SPY adjclose 728.64 vs SMA200 731.87 (0.996, inside the band); risk-on needs two closes above ~739.2.

- Other changes: `QBOT_USER_AGENT` env override for the Yahoo client; the EU downloader merges `download_status.json` instead of overwriting it with only the files it fetched; the crypto live test pins `crypto_buy_hold_5050`. US `qbot backtest` is unchanged (same metrics as the pre-change binary on today's data, to 1e-15 jitter: CAGR 0.0701, Sharpe 0.678, MaxDD -0.1456; it read 0.0700/0.677 before SPY.csv got the 2026-12-21 bar at 04:30 UTC today). 108 tests pass, clippy clean.

### Lead decisions (2026-12-22, after the user's "only build ones that beat the S&P")
- Dropped without building: rsi2_sxr8 (2.2%/yr), earnings-premium sleeve (expected 0.5-1%/yr net, t≈2 gross), insider "oip" sleeve (+1.5%/yr since 2012), stablecoin shadow tracker. Research docs 06/08/09/10 stay as the record.
- `crypto_trend_v1`: built, crypto default. Beats SXR8 on CAGR clearly; on Sharpe only in windows that include 2017 (see the honest bar below).
- `lrs2x`: kept, EU, not default, PAPER ONLY. At the spec's next-open fills it beats SXR8 on CAGR by only +0.5-0.7 pp/yr (−0.1 pp in 2019-2026) with a lower Sharpe. Not switched to close fills: that would be a post-hoc change (new trial). If six months of paper trading show the open-fill drag holds, delete it.
- Memecoins (research/11): all 29 trials EXCLUDE; N ≈ 168 trials now. Nothing built.
- Alt-crypto (research/12): 32 trials, nothing passes; N ≈ 171 (139 + 32; research/11's 29 were counted separately, so ~200 crypto trials in all). Listing effect is strongly negative (Coinbase −16%, Binance −25%, Upbit −19% vs BTC over 30 days): an avoid rule, not a strategy. ETH staking inside v1 adds only +0.1-0.5%/yr: paper only, not built.
- Honest bar for crypto_trend_v1 (engine, 2018-01..2026-11): 25.9% CAGR / Sharpe 0.96 / MaxDD −36% vs SXR8 14.5% / 0.89 / −34%. Sub-periods: 2018-20 36.7%/1.23 vs 12.5%/0.70; 2021 85%/1.85 vs 41.5%/2.66; 2022 −24% vs −13.7%; 2023-26 21.7%/0.86 vs 17.7%/1.24. It beats the S&P on return in 3 of 4 periods but not reliably on risk-adjusted return; DSR at N≈171 is 0.54-0.88. Kept as the crypto default, described honestly.
- Known issue: the S&P 500 membership CSV URL (fja05680/sp500) returns 404; the cached copy is used. Fix the URL in download.rs.

## Trading 212 pie backtester (2026-12-22)

Built: the `pie` strategy (US, not default), the `trading212_usd` cost preset, `qbot download --tickers`, `POST /api/download-tickers`, the result's `pie` block, three example pies in `/api/meta`, and the dashboard's pie editor and Pie section. User docs are in docs/STRATEGIES.md under "Backtesting a Trading 212 pie".

How it works:
- `params = {"holdings": {"T": w, ...}, "rebalance": "drift"|"monthly"|"none"}`. Weights are normalised. `pie::parse` refuses empty lists, weights of zero or below, duplicates, more than 50 holdings and bad tickers.
- `StrategyDef.param_hints` validates the params and sets the engine bands.
  - drift: relative band 1e6, so nothing is ever sold, and the engine's cash-gap deployment sends deposits and dividends to the underweight holdings, split by shortfall;
  - monthly: band 0, back to target at each month end;
  - none: no month-end rows.
- Late listings: a holding's weight goes to the others until its first close. On that day a row buys it and trims the others pro rata.
- `load_full_panel` now appends every other price file as an extra column (never eligible, not an ETF), so the sleeves and the default backtest are unchanged. Checked: CAGR 0.0701, Sharpe 0.678, MaxDD −0.1456, with the same 1e-15 run-to-run jitter as before.
- `trading212_usd`: zero commission, `fx_on_all_trades` with 15 bp on buys and sells, liquidity half-spreads plus 2 bp, fractional shares from $1, no cash interest. SEC and FINRA fees stay on because pass-through is unconfirmed. Results are in USD with no EUR/USD.
- A missing ticker gives a 400 with `missing_tickers` (backtest, sweep, paper). Ticker rule: `[A-Z0-9][A-Z0-9.-]{0,9}`, at most 40 per request. Fetched tickers are listed in `data/user_tickers.json`. TSM and ASML were fetched this way into the shared data dir.
- A pie paper session stores its params in `config.params`. The runner journals the pie's weights (test `pie_session_uses_its_params_live`).

API additions:
- `GET /api/meta`: the pie strategy has `default_broker: "trading212_usd"`. The US market has `pie_presets: [{id, name, note, params, weights_pct: [[ticker, pct]]}]`.
- `POST /api/download-tickers` takes `{"tickers": ["TSM", "ASML"]}` or `"TSM,ASML"`. It returns `{results: [{ticker, ok, bars, first, last, cleaned} | {ticker, ok: false, error}], reloaded, data: {last_date, n_instruments}}`, or 409 while another download runs.
- Result `pie`:
  - `rebalance`, `holdings[{ticker, weight, first_date, listed_after_start, gain, contribution, share_of_gain, dividends, costs, final_value, final_weight}]` and `all_listed_from`;
  - `concentration{top1, top3, holdings_gain, total_gain, other}`;
  - `comparison{full, since_2022}{start, end, pie, spy, qqq}`;
  - `annual[{year, pie, spy, qqq, partial}]`;
  - `hindsight_warning: true`, `hindsight_text` and `costs_modelled`.

Example pie results: $10k, `trading212_usd`, drift, no top-ups, 2010-01-04 to 2026-12-21. "From 2022" is a fresh run from 2022-01-03.

| | Whole run CAGR / Sharpe / MaxDD / worst yr | From 2022 CAGR / Sharpe / MaxDD / worst yr |
|---|---|---|
| AI Powerhouse (T212 social pie, Dec 2026 weights) | 31.3% / 1.00 / −49.5% / −40.2% | 28.1% / 0.77 / −42.6% / −37.6% |
| Magnificent 7, equal weight | 32.6% / 0.95 / −62.1% / −56.1% | 16.4% / 0.51 / −49.2% / −47.4% |
| AI megacaps, equal weight | 32.1% / 1.01 / −51.6% / −42.1% | 23.8% / 0.68 / −46.7% / −40.4% |
| SPY | 13.6% / 0.74 / −33.7% / −18.2% | 10.5% / 0.42 / −24.5% / −18.6% |
| QQQ | 18.2% / 0.83 / −35.1% / −32.6% | 11.9% / 0.42 / −34.8% / −33.2% |

- AI Powerhouse by calendar year, as years inside the 2010 drift run (weights far from target by then): 2025 +40.8%, 2026 +10.7%, 2022 −40.2%. Bought fresh at today's weights (drift, $10k, T212 costs): 2025 alone +48.1% (SPY +18.0%); 2026-01-01 to Dec 21 +37.3% (SPY +8.2%, QQQ +11.1%); from 2022 +240% (monthly rebalance +257%) vs SPY +64%, QQQ +74%. Matches an independent script check (+47.9%, +38.1%, +260% gross, monthly).
- Magnificent 7: 2025 +28.1%, 2026 −16.8%. AI megacaps: 2025 +40.3%, 2026 +1.4%.
- NVDA's share of the gain: 37% (AI Powerhouse), 57% (Mag 7), 43% (AI megacaps). The top three made 62%, 88% and 78%.
- These numbers carry the hindsight warning: the pies were chosen knowing which stocks won.

Open:
- Confirm whether Trading 212 passes SEC and FINRA fees to EUR clients; switch `regulatory_fees` off if it does not.
- The deposit split under drift is our assumption, not Trading 212's documented rule.
- A running server needs a restart on the new code before it sees TSM, ASML and other extra columns.

## AI-infrastructure pie (research/13), 2026-12-22

- Researcher: value chain map, pre-registered rules (T1–T8, pass bars P1–P3). Quant: point-in-time walk-forward, N = 60 trials.
- Verdict: no rule is reliably better than SPY. 2012–2026, M2 (top 2 per layer by 12-1 momentum) made 28.9% vs SPY 14.5% and SMH 27.1%; equal-weighting all 57 names gave 28.8%, so selection adds nothing; beta 1.4; beta-adjusted alpha ~9 pp (DSR 0.89 < 0.95). 2001–2011: 2.6% vs SPY 1.5%, max DD −70%.
- 70% SMH + 30% XLU: 22.5%, Sharpe 0.91, max DD −36% (qbot reproduces the quant's number). Wins on the researcher's P3 bar.
- Presets added: `ai_infra_rules_2027` (M2 picks with data to 2026-12-21; INTC removed by the E3 profit screen, its weight to TSM) and `semis_utilities_etf`. Suggested use: 30% next to 70% S&P 500 fund.
- Open: the researcher's T1–T7 (market-cap selection, bubble brake) weren't run. The E4 late-filing screen would exclude NVDA (NT 10-Q 2026-12-04, 10-Q filed 2026-12-09).

## Bulgarian Stock Exchange (research/15), 2026-12-22

- Verdict: nothing built. 10 pre-registered rules, all fail (23 trials with the post hoc ones). Holding Expat's SOFIX fund (BGX): 7.9% a year after costs from June 2017 vs 13.9% for SXR8, worst drop −48% vs −34%.
- Closest: SOFIX above its 10-month average, else the S&P 500 fund. BGX version 21.1% vs 15.6% from April 2018, on five trades. Independent re-run by the coordinator with separate code and stricter costs and timing: 19.1% vs 15.6%, but behind until July 2026 (14.1% vs 15.8%).
- Stock-level momentum, value and dividends are untested: the sites with prices disallow automated collection. Expat's daily series must not be committed (its terms).
- Tax: the law exempts gains on regulated markets (checked in the text of ZDDFL on a private consolidated site); that this covers Xetra is a reading plus a secondary source. CORRECTION (research/18): it depends on where the order is executed; Trading 212's off-exchange sales are reported as taxable, about 9% of gains.
- Possible later study: Bulgarian tender offers, collected by hand. Only 2 to 3 a year.

## Odd-lot tender offers (research/14), 2026-12-22

- Verdict: no scanner built. The main pre-registered rule (gap ≥15%, 10% US withholding on the gross payment) found 2 trades in 2001–2023 and earns €28 a year on €5,000.
- Withholding decides it. The 32 trades with a gap ≥5% made +$3,232 with nothing withheld, −$896 at the 10% treaty rate and −$9,151 at 30%. The coordinator recomputed all four totals from the raw prices in the event table and they match.
- Practicality: Trading 212 staff said in 2024 that it gives no access to tender offers. For IBKR it is unverified whether it submits the odd-lot certification and what it withholds for a Bulgarian W-8BEN holder.
- Data gap: 178 offers have no validated price, 141 of them listed.
- Reopen only if a broker confirms it marks odd lots and withholds nothing. Even then expect about €60–110 a year on €1,000–5,000.

## Crypto trend with SXR8 as the parking place (research/16), 2026-12-22

- V1 (crypto at most 50%, idle money in SXR8): 23.1% a year vs 14.5% from 2018, worst drop −37.6%, Sharpe 1.05 vs 0.89. Fails the pre-set bar: ahead in only 2 of 4 sub-periods, and 11.2% vs 10.9% from 2022. Not built as a strategy to trade.
- It beats both the same rule with idle cash (11.7%) and a fixed 20% slice (Sharpe 0.97), so it is the best use of the trend rule found so far. Candidate for paper trading only.
- Built for paper only as `Market::Mixed` (`mixed`), strategy `crypto_over_sp500` (`strategies/crypto_over_fund.rs`), params `{"crypto_cap": 0.3 | 0.5}`. The engine gives 19.38% / 1.037 / −35.78% (cap 30%) and 23.05% / 1.050 / −37.61% (cap 50%), with the reference script's 175 and 409 crypto trades. A test holds these.
- How it works: the panel is SXR8's Xetra bars with crypto columns joined on (`Panel::link`), and the whole 7-day crypto panel kept in `Panel::linked` for the signal. `BacktestConfig::residual` makes SXR8 take what is left (`engine::residual_orders`, also used for the "what to do today" list). `CostModel::holding_fee_by_ticker` is the 1.5% a year. 254 periods a year, because the research measures calendar years.
- Live: the runner goes by the clock, not SXR8's last bar (Yahoo skipped 18 and 21 Dec 2026). Targets for Xetra day T are journaled under the session before T once both coins' T−1 bars are in, never after T's close. Booked after 00:05 UTC. `GET /api/paper/{id}` adds `plan` (state, trade_day, targets with action and amount, verdict).
- One source of truth for "is this price real and final": `Panel::final_bars`, filled by the loader before any forward fill. A bar counts only if its file was fetched after that UTC day ended (`fetched` in `eu/download_status.json`, else the file's time). `Panel::link` keeps only the days on which SXR8, BTC and ETH all have one, so live sessions and mixed backtests never see another day.
- A day without every final price isn't traded and its orders lapse. If the price comes later, that day is booked at its own close. `plan.unbooked` lists such days since the last booked one, with the missing prices and the orders the reader may have placed.
- Xetra closes at 14:00 on its last trading day of the year (`calendar::xetra_early_close`, source in its comment). `plan.trade_at` carries the real time.
- Real money: `broker::alpaca::BrokerSession` is needed to make an Alpaca client and refuses `Market::paper_only()`. A session whose saved settings can't be read now gets status "error" instead of turning into a US session.

## Doubling €300 in six months (research/17), 2026-12-22

- Seven searches, about 280 tests: no repeatable 2x. Insider clusters doubled as often as similar stocks (about 7% each since 2025).
- Two leads (20%+ jump on results; biotech below net cash) shrank to about 1–6 and 4–9 points after a red-team check, and to about zero without the best five trades. Not built.
- Lesson: when matching control stocks, measure volatility BEFORE the event. Including the jump made an edge look twice as big.
- Lesson: the shared Hugging Face price copy lacks companies gone before late 2024 and misses many reverse splits. Report 2025 onwards separately and correct splits.
- Paper-track only: backlog growth (February 2027), biotech below net cash (March 2027), crypto trend plus SXR8 (dashboard).

## Hands-off income on €300 (research/18), 2026-12-22

- PC rental, yield, digital products, reselling, simple portfolios, floor-plus-boom designs: nothing is hands-off, reliable, hard to lose and better than the S&P 500 at once. Nothing built.
- Best hands-off option: a monthly fund plan (stocks plus a euro cash fund). The share of stocks sets growth and falls. No bot needed.
- Floor 90% plus trend coins and SXR8: worst first year −9%, 8 of 96 starts doubled, all in 2020; typical +2% vs +13% since 2022. Dead by its own rule.
- A PC on 24/7 costs €6–10 a month, more than €300 can earn.
- Open: the user's graphics card (decides PC rental), and which goal comes first: growth, small losses or boom chance.
