# qbot

A once-a-day trading bot for US stocks and ETFs, written in Rust, with a local dashboard for backtests and live paper trading.

It combines trend following across asset classes, S&P 500 momentum and low-volatility stocks, each chosen from published research, and counts every cost a retail account pays: commissions, SEC and FINRA fees, bid-ask spread, market impact, margin and borrow interest, fixed fees and US taxes.

![Backtest view](docs/screenshots/backtest.png)

**Results in one line:** from 2010 to 2026 the backtest made 7.0% a year with a worst loss of 14.6%, against 13.5% and 33.5% for the S&P 500. It loses less in crashes and lags in rallies. [REPORT.md](REPORT.md) has the full picture, including why live results will probably be lower.

## Quick start

You need Rust (<https://rustup.rs>).

```sh
cargo build --release
./target/release/qbot download     # prices, S&P 500 membership, T-bill rate (about 2 minutes)
./target/release/qbot serve        # dashboard at http://127.0.0.1:8787
```

Optional: `./target/release/qbot research` runs the full validation study (about a minute) and fills the dashboard's Research tab.

## What you can do

- **Backtest** any starting sum, broker cost preset, date range, set of strategies and tax setting.
- **Compare starting sums** side by side, from $500 to $1,000,000.
- **Paper trade** in today's market: sessions trade at each real market open, keep running across restarts, and update every five minutes while the market is open.
- **Mirror a paper session to an Alpaca account** with `qbot alpaca` (dry run by default). [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) covers brokers, keeping it running 24/7, security and going live.

## Commands

| Command | Does |
|---|---|
| `qbot download [--refresh]` | Fetch or refresh market data into `data/` |
| `qbot backtest [--capital N] [--broker ID] [--start DATE]` | Print one backtest's metrics as JSON |
| `qbot research` | Run the validation study; writes `reports/` |
| `qbot serve [--port 8787] [--no-runner]` | Dashboard, API and the live paper-trading runner |
| `qbot alpaca --session ID [--submit] [--live]` | Send a session's targets to Alpaca |

## Layout

```
crates/core     data loading, cost model, account simulator, strategies
crates/stats    performance metrics and overfitting tests
crates/app      the qbot program: API server, live runner, journal, calendar, research, Alpaca bridge
dashboard/      the web dashboard (plain HTML, CSS and JavaScript)
research/       the literature reviews the strategy is based on
reports/        output of `qbot research`
```

`data/` (about 450 MB) is created by `qbot download` and isn't in git.

## Tests

```sh
cargo test --release --workspace
```

Some tests use the downloaded data and skip themselves if it's missing.

## Data sources

Daily prices come from Yahoo Finance's public chart API, which is unofficial and for personal use. S&P 500 membership history comes from [fja05680/sp500](https://github.com/fja05680/sp500) and the risk-free rate from [Ken French's data library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html). Yahoo lacks most delisted companies, which biases stock results upward; the report measures by how much.

Not investment advice.
