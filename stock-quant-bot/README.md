# qbot

A once-a-day trading bot written in Rust, with a local dashboard for backtests and live paper trading. It covers three markets: US stocks and ETFs in dollars, EU funds on Xetra in euros, and bitcoin and ether in euros.

In the US it combines trend following across asset classes, S&P 500 momentum and low-volatility stocks, each chosen from published research, and counts every cost a retail account pays: commissions, SEC and FINRA fees, bid-ask spread, market impact, margin and borrow interest, fixed fees and US taxes. The EU and crypto markets add euro cost models for Trading 212, Interactive Brokers, Bitvavo and Kraken, including percentage fees, FX fees and minimum order sizes.

![Backtest view](docs/screenshots/backtest.png)

**Results in brief:** from 2010 to 2026 the US portfolio made 7.0% a year with a worst loss of 14.6%, against 13.5% and 33.5% for the S&P 500. It loses less in crashes and lags in rallies. In crypto, the BTC/ETH trend strategy made 25.9% a year from 2018 to November 2026 with a worst loss of 36%, against 14.5% for the S&P 500 in euros, but its lead on risk-adjusted return isn't reliable. [REPORT.md](REPORT.md) has the full picture, including why live results will probably be lower.

## Quick start

You need Rust (<https://rustup.rs>).

```sh
cargo build --release
./target/release/qbot download     # prices, S&P 500 membership, T-bill rate (about 2 minutes)
./target/release/qbot serve        # dashboard at http://127.0.0.1:8787
```

For the EU funds and crypto markets, see [Strategies](#strategies) below.

Optional: `./target/release/qbot research` runs the full validation study (about a minute) and fills the dashboard's Research tab.

For the strategy lab's value and quality signals, also download company filings from SEC EDGAR. SEC wants a contact address, which qbot reads from an environment variable so it never ends up in the code:

```sh
export QBOT_SEC_USER_AGENT="qbot your-name@example.com"
./target/release/qbot download --fundamentals   # 3 to 5 minutes
```

## Strategies

Each market has its own strategies. [docs/STRATEGIES.md](docs/STRATEGIES.md) explains what each one holds, how it did, what to expect, and the ideas we tested and dropped (memecoins, other alt coins, copying Congress, insider buys and more).

| Market | Default | Also available |
|---|---|---|
| US stocks (USD, vs SPY) | Sleeve portfolio: built to fall less than the market, not to beat it | `spy_buy_hold` |
| EU funds (EUR, vs SXR8) | `eu_buy_hold`: S&P 500 fund with monthly top-ups, the answer for €100 | `lrs2x`: trend-gated 2x S&P 500, paper only |
| Crypto (EUR on Bitvavo, vs Bitcoin) | `crypto_trend_v1`: BTC/ETH trend, sized by volatility | `crypto_buy_hold_btc`, `crypto_buy_hold_5050` |
| Crypto plus the S&P 500 fund (EUR, vs SXR8), **paper only** | `crypto_over_sp500`: the crypto trend rule on up to 30% (or 50%) of the account, SXR8 on the rest. It failed our own test | none |

Download each market's data once; `qbot serve` keeps it fresh:

```sh
./target/release/qbot download --market eu       # Xetra UCITS funds, plus SPY and EUR/USD for signals
./target/release/qbot download --market crypto   # Coinbase EUR daily candles for BTC and ETH
./target/release/qbot backtest --list            # every market's strategies and cost presets
./target/release/qbot backtest --market crypto --strategy crypto_trend_v1
```

In the dashboard, the market switch at the top of the Backtest and Paper trading forms picks the market.

## What you can do

- **Backtest** any market and strategy with any starting sum, monthly top-up, broker cost preset and date range. In the US you can also pick the sleeves, overlays and tax setting.
- **Compare starting sums** side by side, from $500 to $1,000,000.
- **Test your own strategy ideas** in the Strategy lab: pick a signal or combine several, and see in about 20 seconds whether it sorts stocks into better and worse, what it adds to the portfolio after costs, and how likely the result is luck. Adding a signal is one Rust function and one line. [docs/STRATEGY_LAB.md](docs/STRATEGY_LAB.md) explains how, and what the first ten tests found.
- **Paper trade** in any of the three markets: sessions trade at each real market open, keep running across restarts, and update every five minutes while the market is open.
- **Mirror a US paper session to an Alpaca account** with `qbot alpaca` (dry run by default). EU and crypto sessions are paper only for now, and the crypto-plus-fund account always will be. [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) covers brokers, keeping it running 24/7, security and going live.

## Commands

| Command | Does |
|---|---|
| `qbot download [--market us\|eu\|crypto\|mixed] [--refresh] [--fundamentals]` | Fetch or refresh market data into `data/`; `--fundamentals` adds SEC filings (US) |
| `qbot backtest [--market M] [--strategy ID] [--capital N] [--broker ID] [--contribution N] [--start DATE] [--list]` | Print one backtest's metrics as JSON; `--list` shows the strategies and cost presets |
| `qbot research` | Run the validation study; writes `reports/` |
| `qbot lab [SIGNAL] [--list] [--start DATE]` | Test a signal or `a+b` combination; writes `reports/lab/` |
| `qbot inspect TICKER [--date DATE]` | Show the company figures the bot knew on a date |
| `qbot serve [--port 8787] [--no-runner]` | Dashboard, API and the live paper-trading runner |
| `qbot alpaca --session ID [--submit] [--live]` | Send a session's targets to Alpaca |

## Layout

```
crates/core     data loading, cost model, account simulator, strategies
crates/stats    performance metrics and overfitting tests
crates/app      the qbot program: API server, live runner, journal, calendar, research, Alpaca bridge
dashboard/      the web dashboard (plain HTML, CSS and JavaScript)
research/       the literature reviews and replications behind every strategy
reports/        output of `qbot research` and `qbot lab`
docs/           the strategies guide, the strategy lab guide and screenshots
```

`data/` (about 450 MB for the US market, plus 70 MB of filings) is created by `qbot download` and isn't in git.

## Tests

```sh
cargo test --release --workspace
```

Some tests use the downloaded data and skip themselves if it's missing.

## Data sources

Daily prices come from Yahoo Finance's public chart API, which is unofficial and for personal use. S&P 500 membership history comes from [fja05680/sp500](https://github.com/fja05680/sp500), the risk-free rate from [Ken French's data library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html), and company accounts from [SEC EDGAR's XBRL API](https://www.sec.gov/search-filings/edgar-application-programming-interfaces). EU fund prices also come from Yahoo, with bad prints cleaned out. Crypto prices are Coinbase's public EUR candles, cross-checked against Binance. Yahoo lacks most delisted companies, which biases stock results upward; the report measures by how much.

Not investment advice.
