//! qbot: research-backed daily stock/ETF trading bot.
//!
//!   qbot download [--refresh]      fetch prices, S&P 500 membership, risk-free rate
//!   qbot backtest [--capital ..]   run the default portfolio and print a summary
//!   qbot research                  full validation run -> reports/research_results.json
//!   qbot serve [--port 8787]       dashboard + API + 24/7 live paper-trading runner
//!   qbot alpaca --session ID       mirror a paper session to an Alpaca account (dry run by default)
mod api;
mod calendar;
mod download;
mod journal;
mod lab;
mod live;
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
    },
    /// Backtest the default portfolio
    Backtest {
        #[arg(long, default_value_t = 100_000.0)]
        capital: f64,
        #[arg(long, default_value = "2010-01-01")]
        start: String,
        #[arg(long, default_value = "alpaca")]
        broker: String,
        /// JSON file with a BacktestRequest (overrides the other flags)
        #[arg(long)]
        config: Option<std::path::PathBuf>,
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
        Cmd::Download { refresh, etfs_only, fundamentals } => {
            download::run(refresh, etfs_only)?;
            if fundamentals { download::fundamentals(refresh) } else { Ok(()) }
        }
        Cmd::Backtest { capital, start, broker, config } => {
            let req = match config {
                Some(p) => serde_json::from_str(&std::fs::read_to_string(p)?)?,
                None => report::BacktestRequest { capital, start: start.parse()?, broker, ..Default::default() },
            };
            let ctx = report::Context::load()?;
            let res = report::run(&ctx, &req, &mut Default::default(), &|_| {})?;
            println!("{}", serde_json::to_string_pretty(&serde_json::json!({
                "metrics": res.metrics, "benchmark_metrics": res.benchmark_metrics, "costs": res.costs,
                "sleeves": res.sleeves,
            }))?);
            Ok(())
        }
        Cmd::Research => research::run(),
        Cmd::Alpaca { session, submit, live, fractional, force, max_order_frac } =>
            broker::run(broker::alpaca::Options { session, submit, live, fractional, force, max_order_frac }),
        Cmd::Serve { port, host, no_runner } => api::serve(&host, port, !no_runner),
    }
}
