//! qbot: research-backed daily stock/ETF trading bot.
//!
//!   qbot download [--refresh] [--market us|eu|crypto|mixed]   fetch prices (US: + S&P 500 membership, risk-free rate)
//!   qbot download --tickers TSM,ASML  fetch extra US tickers (for pies) into data/prices
//!   qbot backtest [--market ..] [--strategy ..] [--capital ..]   run a strategy and print a summary
//!   qbot research                  full validation run -> reports/research_results.json
//!   qbot serve [--port 8787]       dashboard + API + 24/7 live paper-trading runner
//!   qbot alpaca --session ID       mirror a paper session to an Alpaca account (dry run by default)
mod api;
mod calendar;
mod download;
mod journal;
mod lab;
mod live;
mod pie;
mod report;
mod research;
mod broker;

use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(name = "qbot", version, about = "Research-backed daily stock/ETF trading bot")]
struct Cli {
    #[command(subcommand)]
    cmd: Cmd,
}

#[derive(Subcommand)]
enum Cmd {
    /// Download / refresh market data into ./data (or $QBOT_DATA)
    Download {
        #[arg(long)]
        refresh: bool,
        /// Only ETFs (fast)
        #[arg(long)]
        etfs_only: bool,
        /// Also download company fundamentals from SEC EDGAR (about 20 minutes the first time).
        /// Set QBOT_SEC_USER_AGENT to "qbot your@email" first: SEC asks for a contact.
        #[arg(long)]
        fundamentals: bool,
        /// us (default), eu (Xetra UCITS ETFs + SPY signal), crypto (Coinbase EUR candles) or
        /// mixed (both of the last two)
        #[arg(long, default_value = "us")]
        market: qbot_core::market::Market,
        /// Fetch only these US tickers (comma-separated, e.g. TSM,ASML) into data/prices, for pies
        #[arg(long)]
        tickers: Option<String>,
    },
    /// Backtest a strategy (US default: the sleeve portfolio)
    Backtest {
        /// us (default), eu, crypto or mixed (crypto plus the S&P 500 fund, paper only)
        #[arg(long, default_value = "us")]
        market: qbot_core::market::Market,
        /// Strategy id from the registry (non-US default: the market's buy & hold). `--list` shows them.
        #[arg(long)]
        strategy: Option<String>,
        /// List the strategies and cost presets of each market
        #[arg(long)]
        list: bool,
        /// Starting capital (default 100,000 for US, 1,000 elsewhere)
        #[arg(long)]
        capital: Option<f64>,
        /// Start date (default 2010-01-01 for US, the first data elsewhere)
        #[arg(long)]
        start: Option<String>,
        #[arg(long)]
        end: Option<String>,
        /// Cost preset (default: the market's, e.g. alpaca / ibkr_eu / bitvavo)
        #[arg(long)]
        broker: Option<String>,
        /// Cash paid in on the first session of each month
        #[arg(long, default_value_t = 0.0)]
        contribution: f64,
        /// JSON file with a BacktestRequest (overrides the other flags)
        #[arg(long)]
        config: Option<std::path::PathBuf>,
        /// For --strategy pie: the holdings, e.g. "NVDA=20,MSFT=15,AAPL=10" (weights are normalised)
        #[arg(long)]
        holdings: Option<String>,
        /// For --market mixed: the most crypto to hold, 0.3 (default) or 0.5
        #[arg(long)]
        crypto_cap: Option<f64>,
        /// For --strategy pie: drift (default), monthly or none
        #[arg(long)]
        rebalance: Option<String>,
    },
    /// Run the full validation study and write reports/research_results.json
    Research,
    /// Test a stock-selection signal: quintiles, information coefficient, costed backtest.
    /// SIGNAL is an id from `qbot lab --list`, or several joined with + (e.g. value+mom_12_1).
    /// Show what the bot knew about a stock on a date: fundamentals as filed, market value and
    /// every signal's score (checks the point-in-time data)
    Inspect {
        ticker: String,
        #[arg(long)]
        date: Option<String>,
    },
    Lab {
        signal: Option<String>,
        /// List the available signals
        #[arg(long)]
        list: bool,
        #[arg(long, default_value = "2011-01-01")]
        start: String,
    },
    /// Send a paper session's latest targets to an Alpaca account (dry run unless --submit)
    Alpaca {
        /// Paper session id (from the dashboard or /api/paper)
        #[arg(long)]
        session: String,
        /// Actually send the orders
        #[arg(long)]
        submit: bool,
        /// Use the live (real money) account; also needs QBOT_ALLOW_LIVE=yes
        #[arg(long)]
        live: bool,
        /// Fractional quantities as day orders instead of whole-share market-on-open orders
        #[arg(long)]
        fractional: bool,
        /// Override the safety checks (stale signal, order size, turnover)
        #[arg(long)]
        force: bool,
        /// Largest single buy as a fraction of equity
        #[arg(long, default_value_t = 0.35)]
        max_order_frac: f64,
    },
    /// Serve the dashboard/API and run the live paper-trading loop
    Serve {
        #[arg(long, default_value_t = 8787)]
        port: u16,
        #[arg(long, default_value = "127.0.0.1")]
        host: String,
        /// Don't start the live runner (dashboard/backtests only)
        #[arg(long)]
        no_runner: bool,
    },
}

fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();
    let cli = Cli::parse();
    match cli.cmd {
        Cmd::Inspect { ticker, date } => lab::inspect(&ticker, date.as_deref()),
        Cmd::Lab { signal, list, start } => match (signal, list) {
            (Some(spec), false) => lab::cli(&spec, start.parse()?),
            _ => {
                for s in qbot_core::strategies::signals::SIGNALS {
                    println!("{:<22} {:<12} {}", s.id, s.kind, s.description);
                }
                println!("\nRun one with `qbot lab <id>`, or combine with +, e.g. `qbot lab value+mom_12_1`.");
                Ok(())
            }
        },
        Cmd::Download { tickers: Some(list), .. } => download::run_tickers(&list),
        Cmd::Download { refresh, etfs_only, fundamentals, market, .. } => {
            download::run_market(market, refresh, etfs_only)?;
            if fundamentals && market == qbot_core::market::Market::Us { download::fundamentals(refresh) } else { Ok(()) }
        }
        Cmd::Backtest { list: true, .. } => {
            use qbot_core::market::Market;
            for m in Market::ALL {
                println!("{} - {} ({}, {} bars/yr, benchmark {})", m.id(), m.name(), m.currency(), m.periods_per_year(), m.benchmark());
                if m == Market::Us { println!("  strategy: (none) = the sleeve portfolio (default)"); }
                for s in qbot_core::strategies::registry::for_market(m) {
                    println!("  strategy: {:<22} {}{}", s.id, s.name, if s.default_on { " (default)" } else { "" });
                }
                for c in qbot_core::costs::presets_for(m) { println!("  broker:   {:<22} {}", c.id, c.name); }
            }
            Ok(())
        }
        Cmd::Backtest { market, strategy, capital, start, end, broker, contribution, config, holdings, rebalance, crypto_cap, .. } => {
            let mut req: report::BacktestRequest = match config {
                Some(p) => serde_json::from_str(&std::fs::read_to_string(p)?)?,
                None => {
                    let mut r = report::BacktestRequest::for_market(market);
                    if market == qbot_core::market::Market::Us { r.capital = 100_000.0; }
                    if let Some(c) = capital { r.capital = c; }
                    if let Some(s) = start { r.start = s.parse()?; }
                    if let Some(e) = end { r.end = Some(e.parse()?); }
                    let pie = strategy.as_deref() == Some("pie");
                    if pie { r.broker = "trading212_usd".into(); }
                    if let Some(b) = broker { r.broker = b; }
                    if strategy.is_some() { r.strategy = strategy; }
                    if pie {
                        let mut h = serde_json::Map::new();
                        for part in holdings.as_deref().unwrap_or("").split(',').filter(|x| !x.trim().is_empty()) {
                            let (t, w) = part.split_once('=').unwrap_or((part, "1"));
                            h.insert(t.trim().to_string(), serde_json::json!(w.trim().parse::<f64>().map_err(|_| anyhow::anyhow!("bad weight in '{part}'"))?));
                        }
                        r.params = serde_json::json!({"holdings": h, "rebalance": rebalance.as_deref().unwrap_or("drift")});
                    }
                    if let Some(c) = crypto_cap {
                        anyhow::ensure!(market == qbot_core::market::Market::Mixed, "--crypto-cap is for --market mixed");
                        r.params = serde_json::json!({"crypto_cap": c});
                    }
                    r.monthly_contribution = contribution;
                    r
                }
            };
            req.normalize();
            let ctx = report::Context::load_market(req.market, None)?;
            let res = report::run(&ctx, &req, &mut Default::default(), &|_| {})?;
            let mut out = serde_json::json!({
                "metrics": res.metrics, "benchmark_metrics": res.benchmark_metrics, "costs": res.costs,
                "sleeves": res.sleeves,
            });
            // keep the US output exactly as before; other markets say what they ran
            if req.market != qbot_core::market::Market::Us {
                out["market"] = res.market.clone();
                out["request"] = serde_json::to_value(&res.request)?;
                out["period"] = serde_json::json!([res.series["dates"][0], res.series["dates"].as_array().and_then(|a| a.last()).cloned()]);
                out["notes"] = serde_json::json!(res.notes);
            }
            if let Some(pie) = &res.pie {
                out["pie"] = pie.clone();
                out["notes"] = serde_json::json!(res.notes);
                out["annual"] = serde_json::json!(res.annual);
            }
            println!("{}", serde_json::to_string_pretty(&out)?);
            Ok(())
        }
        Cmd::Research => research::run(),
        Cmd::Alpaca { session, submit, live, fractional, force, max_order_frac } =>
            broker::run(broker::alpaca::Options { session, submit, live, fractional, force, max_order_frac }),
        Cmd::Serve { port, host, no_runner } => api::serve(&host, port, !no_runner),
    }
}
