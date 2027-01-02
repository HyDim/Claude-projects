# qbot: what was built, how it was tested, and how it holds up

*Data through the close of 18 December 2026. Every US number below comes from `qbot research`, which rebuilds them from scratch in about a minute; the raw output is in `reports/research_results.json`. The phase three section, on EU funds and crypto, uses later data and `qbot backtest`.*

## The short version

qbot is a once-a-day trading bot for US stocks and ETFs, written in Rust. It combines three strategies that have held up in published research: trend following across asset classes, stock momentum and low-volatility stocks. Two risk overlays cut exposure in bad markets.

From January 2010 to December 2026, with $100,000 and Alpaca's costs, the backtest returned 7.0% a year with 8.3% volatility and a worst loss of −14.6%. Holding SPY returned 13.5% a year with a worst loss of −33.5%.

So the bot earned about half of the market's return for half of its risk. Its Sharpe ratio (0.68) is statistically indistinguishable from SPY's (0.74), and it beat SPY in only 4 of 17 calendar years, mostly the bad ones: 2011, 2018, 2022 and 2026 so far. What it does well is lose less. In the COVID crash it fell 13.9% while SPY fell 33.5%, and in the 2022 bear market it fell 5.9% against SPY's 24.4%.

Expect less in live trading. A realistic guess for the live Sharpe is about 0.34, half the backtest, because published strategies lose a third to two thirds of their edge after publication and our stock data misses delisted companies. In a taxable US account, taxes cut the backtest's 7.0% to 5.3% a year, while SPY held and sold at the end still compounds at 12.4%. This strategy belongs in a tax-advantaged account (IRA, Roth IRA, or an ISA in the UK) or not at all.

If you want the highest long-run return and can sit through a 34% drop, an S&P 500 index fund beat this bot over 2010 to 2026. The bot suits someone who wants a smoother ride and is willing to give up return for it.

Phase three added EU funds and crypto, both in euros. The one new strategy with a wide lead over the S&P 500 on return is a trend rule on bitcoin and ether. It made 25.9% a year from January 2018 to November 2026 against 14.5% for the S&P 500 in euros, with a similar worst loss (−36% against −34%), but its lead on risk-adjusted return isn't reliable. A trend-gated 2x S&P 500 fund beat the index by only about half a point a year and runs as a paper test. For €100, buying and holding an S&P 500 fund and topping it up monthly beat every short-term rule. See [Phase three](#phase-three-eu-funds-and-crypto) and [docs/STRATEGIES.md](docs/STRATEGIES.md).

## What was built

| Part | What it does | Where |
|---|---|---|
| Data | Daily prices, dividends and splits from Yahoo for 11 asset-class ETFs, 9 sector ETFs, T-bills (BIL) and every S&P 500 member since 2000 that Yahoo still serves (720 tickers load). Point-in-time S&P 500 membership from the fja05680/sp500 list, and the daily risk-free rate from Ken French's data library. | `crates/core/src/data/` |
| Account simulator | Holds real share counts at as-traded prices. Handles splits, dividends (with optional withholding), delistings, FIFO tax lots, wash sales, loss carryforward, margin and cash interest, borrow fees and monthly fixed fees. Signals use the close; orders fill at the next open (or close). | `crates/core/src/engine.rs`, `tax.rs` |
| Cost model | Commissions per broker, SEC Section 31 fee, FINRA trading activity fee, CAT fee (rounded up to the cent per order where the broker does that), half-spread by liquidity tier, square-root market impact capped at 1% of daily volume, and extra slippage. Six broker presets. | `crates/core/src/costs.rs` |
| Strategy | Three sleeves and two overlays, combined by equal risk contribution and rebalanced weekly with no-trade bands. Idle cash goes to T-bills. | `crates/core/src/strategies/` |
| Statistics | Performance metrics, Newey-West alpha, probabilistic and deflated Sharpe ratios, minimum track record length, stationary bootstrap, Monte Carlo drawdowns, PBO by combinatorially symmetric cross-validation, Harvey-Liu haircuts, White's reality check and Hansen's SPA test. Cross-checked against scipy, statsmodels and arch. | `crates/stats/` |
| Live paper trading | After each close the runner downloads fresh prices and records every session's targets in a SQLite journal. Each session's account is rebuilt by replaying the journal through the same simulator at the real next-day opens, so backtest and paper trading share one code path and a restart loses nothing. During market hours it marks sessions to market every five minutes from delayed quotes. | `crates/app/src/live.rs`, `journal.rs`, `calendar.rs` |
| Dashboard | Backtests with any starting sum, broker, date range, sleeves, overlays and tax settings; a starting-sum comparison; live paper sessions; and these research results. Served at `http://127.0.0.1:8787`. | `dashboard/`, `crates/app/src/api.rs` |
| Broker bridge | Sends a paper session's targets to an Alpaca account. Dry run by default, with a kill switch, size caps and duplicate-proof order ids. | `crates/app/src/broker/` |

## How the strategy was chosen

Four researcher agents surveyed the published evidence before any code was written. Their notes, with citations, are in `research/`:

1. `01-momentum-trend-volatility.md`: trend following, stock momentum, volatility targeting, regime filters and calendar effects.
2. `02-factors-statarb-ml.md`: value, quality, low volatility, size, pairs trading, machine learning and sentiment.
3. `03-validation-sizing-risk.md`: how to tell a real edge from a lucky backtest, and how to size positions.
4. `04-costs-brokers-deployment.md`: every cost a retail account pays, broker APIs, taxes and running a bot.

Each technique got a verdict: include, include with caution, or exclude. The default configuration was fixed from those verdicts before the first backtest ran, and it has not been tuned since. That matters for the statistics further down: every other configuration we evaluated counts as a trial against it.

### What the bot uses

| Technique | Verdict | How it's used | Main evidence |
|---|---|---|---|
| Trend following on asset-class ETFs | Include | 11 ETFs (US, foreign and emerging stocks, real estate, Treasuries, TIPS, corporate bonds, gold, commodities). Each ETF's score blends 1, 3, 6 and 12-month excess returns with a vote on its 200-day average; holdings are sized by inverse volatility toward 10% portfolio volatility; checked weekly. | Moskowitz, Ooi and Pedersen (2012); Hurst, Ooi and Pedersen (2017); Faber (2007) |
| Stock momentum | Include | S&P 500 members ranked on a blend of 12-1 month return, residual momentum and distance from the 52-week high. Buy in the top 10%, sell below the top 25%, four tranches rebalanced on staggered weeks, at most 5% per stock. | Jegadeesh and Titman (1993); Blitz, Huij and Martens (2011); George and Hwang (2004) |
| Momentum crash rule | Include with caution | Halves the momentum sleeve when the market's 24-month return is negative and volatility is in its top fifth. | Daniel and Moskowitz (2016) |
| Low-volatility stocks | Include | The calmest fifth of S&P 500 stocks by one-year volatility, inverse-volatility weighted, enter at the 20th percentile and leave above the 30th, monthly. | Blitz and van Vliet (2007); Ken French data |
| Equal risk contribution across sleeves | Include | Sleeve weights re-estimated monthly from a Ledoit-Wolf shrunk covariance, each sleeve held between 10% and 60%. | Maillard, Roncalli and Teïletche (2010); Ledoit and Wolf (2004) |
| No-trade bands and tranching | Include | A position is left alone unless it's off target by more than 0.5% of the account or 25% of its own weight. | Research file 03 |
| Market trend filter | Include with caution | Halves the stock sleeves while SPY is clearly below its 200-day average (2-day confirmation, 1% band). | Faber (2007); Zakamulin (2014) |
| Volatility cap | Include with caution | Cuts exposure when forecast volatility runs above 1.25× the 12% target. Only scales down, never adds leverage. | Moreira and Muir (2017), with the out-of-sample caveats of Cederburg et al. (2020) and Bongaerts et al. (2020) |
| Sector momentum | Include with caution | Built and available, off by default. | Moskowitz and Grinblatt (1999) |
| Drawdown brake | Include with caution | Built and available, off by default because it slows recoveries. | Grossman and Zhou (1993) |

Momentum is volatility-scaled at the portfolio level (the volatility cap) rather than inside the sleeve. Turn-of-month scheduling was rated include-with-caution but not built: it would only shift trade dates by a day or two.

### What the bot doesn't use, and why

| Technique | Why it's out |
|---|---|
| Short-term reversal | Strong on paper, but the profits don't survive retail trading costs. |
| Pre-FOMC drift | Disappeared after 2015 (Kurov, Wolfe and Gilbert 2021). |
| Overnight returns, January and pre-holiday effects | Gone in large caps or not tradable after costs. |
| Post-earnings drift (PEAD) | Absent in large caps since about 2006 (Martineau 2022), and it needs earnings data. |
| Pairs trading, PCA statistical arbitrage | Need shorting and fast execution; returns decayed sharply after 2009. |
| Betting-against-beta long-short | Needs leverage and shorting; the long-only low-volatility sleeve keeps the useful part. |
| Size | Weak since the 1980s and concentrated in microcaps. |
| LLM or news sentiment, options signals | Edges are in small stocks and decay fast; they need paid data. |
| Leveraged ETFs, covered calls, dividend capture | Volatility drag, an uncompensated bet, and a tax and cost loser respectively. |
| Day trading, tight stop-losses | Under 1% of Taiwanese day traders profit year after year (Barber et al.), and 97% of Brazilian day traders who persisted lost money (Chague et al.). Stops raise turnover without improving returns in the evidence reviewed. |

Value, quality and investment factors were rated include-with-caution but need company fundamentals. The free source (SEC EDGAR) asks for a contact address in every request and only covers 2011 onward, so they are left for a later version, together with the machine-learning ranker and factor-momentum overlay that would build on them.

## How it was tested

**Engine checks.** At zero cost, buying SPY and reinvesting dividends grows $1 to $8.99 from 2005 to 2026, against $9.01 for SPY's total return; the gap is the one-day delay in reinvesting dividends. Eighteen unit tests build small synthetic markets to check splits, dividends and withholding, delistings, each regulatory fee, broker minimums, no-trade bands, whole-share rounding, interest on cash, leverage and buying-power limits, the volume cap and fill timing. Writing them turned up one real bug: a missing weight, which should mean "leave this position alone", was read as zero and sold the position. It is fixed; no strategy produced missing weights, so the published numbers were unaffected. Tax lots, wash sales and loss netting have their own tests. The strategy lab has its own tests: a planted edge must be found, random scores must not show one, a score built from next month's return must be credited only to that month, and a company filing must not count before the day after it was filed. Writing them turned up two measurement bugs in the lab, both fixed before any lab result was published. The workspace now has 108 tests: 65 in the core crate, 19 in the app and 24 in the statistics crate.

**Same code path for paper and backtest.** A test journals the strategy's targets from October 2026 onward, replays them the way the live runner does, and checks the result against a direct backtest of the same targets. They match to one part in a billion every day.

**Calendar.** The NYSE holiday and early-close rules are computed, not hard-coded. A test checks every day from 2010 to 2025 against the days SPY actually traded.

**Statistics.** The statistics crate was checked against scipy, statsmodels and arch, and its tests cover edge cases such as constant series and NaNs.

**Dashboard.** Playwright drove every tab against the real server at desktop and phone widths, checking for console errors and failed API calls, with screenshots reviewed by eye.

**Review.** A separate reviewer agent read the whole code base for bugs. It found seven real problems, all fixed before release. The worst would have made live paper sessions rebalance every day instead of weekly, because the latest close always looked like the end of a week. The others: a half-finished price download could be traded on; live sessions with taxes switched on paid the year's tax early; the Alpaca bridge ignored a session's leverage setting and could have buys rejected for lack of buying power; a bad download could empty the risk-free rate file; and the research summary's verdicts were fixed text instead of following the numbers. None of them changed the backtest results above.

## How it holds up

### Against simple alternatives (2010 to 2026, $100,000, Alpaca costs, same engine for everything)

| | CAGR | Volatility | Sharpe | Worst loss | Worst year |
|---|---|---|---|---|---|
| **qbot** | **7.0%** | **8.3%** | **0.68** | **−14.6%** | **−5.1%** |
| SPY buy and hold | 13.5% | 17.0% | 0.74 | −33.5% | −18.1% |
| 60/40 SPY and Treasuries | 9.5% | 10.1% | 0.81 | −21.8% | −17.1% |
| Dual momentum (GEM) | 6.6% | 16.3% | 0.38 | −34.1% | −17.6% |
| Equal weight across the 11 asset classes | 6.5% | 9.4% | 0.56 | −20.6% | −14.5% |

A plain 60/40 portfolio had the best Sharpe ratio of the lot over this stretch. The years since 2010 were unusually kind to US large caps and to bonds, and a strategy built to dodge bear markets gives up a lot in a market that mostly went up.

### How sure we can be

| Test | Result | Reading |
|---|---|---|
| Sharpe ratio, 95% range | 0.68 (0.39 to 1.35) | Stationary bootstrap. The range is wide even with 17 years of data. |
| CAGR, 95% range | 7.0% (2.9% to 11.1%) | |
| Probability the true Sharpe is above zero | 1.00 | Probabilistic Sharpe ratio (Bailey and López de Prado). |
| The same, after allowing for all 13 configurations tried | 0.98 | Deflated Sharpe ratio. |
| Probability the true Sharpe beats SPY's | 0.40 | No evidence either way. |
| Alpha against SPY | 1.2% a year, t = 0.90, beta 0.36 | Could be luck. |
| Best configuration vs SPY after data snooping | p = 1.00 (White), 1.00 (SPA) | None of the 13 configurations beats SPY's daily return. |
| Best configuration vs cash after data snooping | p = 0.01 (White), 0.00 (SPA) | The edge over T-bills is real. |
| Years of data needed to trust a positive Sharpe | 6.1 | We have 17. |
| Sharpe after the Harvey-Liu multiple-testing haircut | 0.54 | |
| Worst loss within a year, Monte Carlo | −6.1% typical, −13.5% in 1 year of 20, −17.2% in 1 of 100 | |
| Expected live Sharpe | 0.34 realistic, 0.18 pessimistic | Half and a quarter of the backtest. |

### Did we overfit?

The probability of backtest overfitting across the 13 configurations is 0.70. Taken alone that looks bad. Here, it means the configurations are too similar to rank reliably: whichever looks best in one half of the data is usually below the median in the other half. None of them loses money out of sample, though (the chance of a loss is 0.00). The practical lesson is the one the bot already follows: don't pick a variant because it backtested best.

A walk-forward test makes the same point from another angle. Each January it switched to whichever configuration had the best Sharpe over the previous three years. From 2013 on, that scored a Sharpe of 0.86 against 0.83 for never changing anything, a gap well inside the noise.

### Which parts earn their keep

| Configuration | CAGR | Sharpe | Worst loss | Turnover a year |
|---|---|---|---|---|
| Default | 7.0% | 0.68 | −14.6% | 5.7× |
| Trend sleeve only | 4.0% | 0.35 | −18.8% | 9.7× |
| Momentum sleeve only | 8.4% | 0.58 | −20.0% | 2.8× |
| Low-volatility sleeve only | 9.0% | 0.75 | −20.5% | 1.5× |
| Without trend | 9.1% | 0.70 | −20.5% | 2.3× |
| No overlays | 8.0% | 0.71 | −19.1% | 5.3× |
| Plus drawdown brake | 6.1% | 0.62 | −13.0% | 5.5× |
| Market-on-close fills | 7.3% | 0.71 | −13.6% | 5.8× |

The trend sleeve is the weakest on its own and causes most of the trading. Removing it raises the return and leaves the Sharpe ratio about the same, but deepens the worst loss from 14.6% to 20.5%. Its job is crash protection, and 2010 to 2026 had few crashes long enough for trend following to pay. Turnover of 5.7 times a year is above the 3.6 the research suggested, and almost all of the excess is the trend sleeve's weekly reshuffling. Because the default was fixed in advance, it stays as is. A future version could test a slower trend sleeve on new data.

### Costs

At $100,000 on Alpaca, costs took 0.44% a year. Bid-ask spread and market impact make up 93% of that, almost all of it spread; SEC and FINRA fees are most of the rest. Market impact barely registers at this size.

| Broker | $10,000 CAGR (cost drag) | $100,000 CAGR (cost drag) |
|---|---|---|
| Alpaca | 7.3% (0.54%) | 7.0% (0.44%) |
| IBKR Pro tiered | 6.3% (1.17%) | 6.3% (0.55%) |
| IBKR Pro fixed | 4.6% (2.85%) | 6.0% (0.87%) |
| No costs at all | 7.9% | 7.5% |

Per-order minimum commissions hurt small accounts badly: IBKR's $0.35 minimum turns many small rebalancing trades into 1% to 3% costs. Under about $25,000, use a commission-free broker.

A stress test doubled every spread and market impact and added 10 basis points of slippage per trade. Under all of that together the bot still made 5.6% a year (Sharpe 0.52), so it doesn't depend on the cost model being exactly right.

### Taxes (US, taxable account)

| | Before tax | After tax, paid each year | If sold at the end |
|---|---|---|---|
| qbot | 7.0% | 5.3% | 5.3% |
| SPY buy and hold | 13.5% | 13.2% | 12.4% |

Weekly rebalancing realizes gains every year, mostly short-term at ordinary income rates, while an index fund defers almost everything. The model uses 35.8% for short-term gains, 15% for long-term gains and dividends, applies wash sales, nets gains and losses and carries losses forward.

### Starting sum

| Starting sum (Alpaca) | CAGR | Sharpe | Holdings |
|---|---|---|---|
| $500 | 7.7% | 0.74 | 11 |
| $1,000 | 8.0% | 0.78 | 11 |
| $5,000 | 8.4% | 0.82 | 13 |
| $10,000 | 7.3% | 0.71 | 27 |
| $100,000 | 7.0% | 0.68 | 162 |
| $1,000,000 | 6.9% | 0.67 | 193 |

Fractional shares let even $500 follow the strategy. Small accounts hold fewer stocks so that each position stays above about $250. That concentration happened to help over this period; it adds about 3% a year of tracking error, so treat the higher numbers as luck, not as a reason to keep the account small. At IBKR, with whole shares only, $2,000 sat 34% in cash and made 1.6% a year. Whole-share brokers need $10,000 or more.

### Survivorship bias

Yahoo has no prices for most companies that left the S&P 500, so the stock sleeves choose from a universe of survivors. To measure the effect, we compared an equal-weighted portfolio of the members we do have against RSP, the real equal-weight S&P 500 ETF:

| Years | Members with data | Our equal weight | RSP | Bias |
|---|---|---|---|---|
| 2005 to 2009 | 52% | 5.8% | 1.6% | +4.2% |
| 2010 to 2014 | 64% | 19.7% | 16.9% | +2.8% |
| 2015 to 2019 | 69% | 11.1% | 9.4% | +1.7% |
| 2020 to 2026 | 86% | 12.2% | 11.2% | +1.0% |

From 2010 the bias on a stock universe is about 1.7 points a year. The stock sleeves hold roughly half the portfolio, so the backtest's 7.0% probably overstates a survivorship-free result by around 1 point. Results before 2010 are worse affected, which is why the headline starts in 2010. Paid survivorship-free data (Norgate, Sharadar) would remove the problem.

### Bad times and good times

| Period | qbot | SPY |
|---|---|---|
| 2011 US downgrade | −4.1% | −17.8% |
| 2015 to 2016 China and oil | −5.7% | −12.1% |
| 2018 Q4 sell-off | −10.2% | −19.2% |
| COVID crash (Feb to Mar 2020) | −13.9% | −33.5% |
| COVID rebound (Mar to Aug 2020) | +11.9% | +56.8% |
| 2022 bear market | −5.9% | −24.4% |
| 2023 rally | +4.2% | +35.6% |
| 2025 tariff shock | −6.3% | −18.6% |
| Last 12 months | +9.3% | +9.8% |

The bot reliably loses about half as much in a sell-off. The cost is that it also misses much of the rebound, because the trend and market filters wait for proof before buying back in.

### Strategy lab: testing new ideas

Phase two added a lab for testing stock-picking signals and a point-in-time database of company accounts from SEC EDGAR. Each test ranks the S&P 500 by the signal every month, follows the five fifths, and runs the top fifth through the engine with full costs. Every test is logged, and the chance of beating SPY is deflated for all of them, so trying many ideas doesn't quietly turn luck into a result.

The first ten tests, from 2011, found no reliable return spread for any classic factor in large US stocks: value, profitability, quality, asset growth, momentum or short-term reversal. Low volatility earned significant risk-adjusted alpha (3.5% a year, t = 2.03), which supports the sleeve the bot already holds. A 52-week-high plus return-on-equity combination showed the strongest alpha (3.0%, t = 2.99), but it was the tenth idea tried and its deflated chance of beating SPY is 15%, so it stays out of the default portfolio until paper trading confirms it. The guide has the full table and how to add a signal.

### What it holds today

After the 18 December 2026 close, a $100,000 account would hold 43% in T-bills (BIL), 28% in US real estate (VNQ) and 29% spread across 162 low-volatility and momentum stocks. That is a defensive position. Real estate is the only asset class with a positive trend on every lookback, gold and emerging markets have fallen about 16% in three months, and SPY sits just below its 200-day average, so the market filter has halved the stock sleeves.

## Phase three: EU funds and crypto

*Data to 21 December 2026 (crypto to 20 December). These numbers come from `qbot backtest --market <market> --strategy <id>`, not from `qbot research`. Details, tables for every strategy and the commands are in [docs/STRATEGIES.md](docs/STRATEGIES.md).*

The brief for this phase asked for four strategies: one that uses leverage to beat the S&P 500 by a real margin, one that does well with €100 over days to weeks, one for crypto, and one of our own choosing with experimental backing. Copying politicians and corporate insiders was added the same day, then an audit of a social-media tier list of crypto strategies, then memecoins and other alt coins. Midway, the rule became: build only strategies that beat the S&P 500.

### What was researched

Eight research files, each with its own replication and a specification fixed before the first backtest:

| File | Question | Finding |
|---|---|---|
| `05-leveraged-sp500.md` | Does leverage beat the S&P 500? | Constant 2x or 3x adds risk, not risk-adjusted return (2x fell 88% in 2000 to 2009, 3x 98%). A 2x fund switched off below the 200-day average beat the index historically, but the 95% range on its edge is about −3 to +9 points a year. |
| `06-small-account-short-term.md` | What works with €100 over days to weeks? | Nothing beats buying and holding an S&P 500 fund. RSI(2), the best short-term rule, earned €2.2 to €2.4 a year on €100 against €14.8 for holding, and €1-per-order brokers wipe it out. |
| `07-crypto.md` | What crypto patterns survive retail costs? | A volatility-sized trend vote on BTC and ETH. Long-only alt momentum and funding-rate carry don't survive. |
| `08-earnings-events.md` | Earnings-date effects from SEC filings | Post-earnings drift is dead in large caps. A small pre-announcement premium remains, about 0.5 to 1% a year after costs. |
| `09-politician-and-insider-trades.md` | Can you copy Congress or company insiders? | Copying Congress from the filing date earned −0.6% a year. Opportunistic insider buys earned +1.5% a year since 2012 (t 0.8). |
| `10-crypto-branch-out.md` | Audit an Instagram tier list and look for new crypto edges | The tier list's top picks don't replicate. Nineteen new ideas found nothing better than the trend rule. |
| `11-memecoins.md` | Is there a systematic memecoin strategy? | No. None of 29 trials passed. |
| `12-alt-crypto.md` | Alt-coin strategies beyond BTC and ETH | No. None of 32 trials passed. Buying after an exchange listing loses 16 to 25% against bitcoin within 30 days. |

### What was built

- **Markets.** `--market us|eu|crypto` on `qbot download` and `qbot backtest`, and a market switch in the dashboard. EU funds trade on the Xetra calendar in euros; crypto trades every day at 00:00 UTC. Every annual figure uses that market's number of bars a year: 252 for the US and EU, 365 for crypto.
- **Data.** EU fund prices from Yahoo, with one-day bad prints dropped and stale pre-listing quotes trimmed (DBPG had 11 bad prints). US signals used in EU strategies only count once the US close is known before the next Xetra open; a test covers Christmas 2024. Crypto prices from Coinbase EUR candles, checked against Binance (median gap 0.07%).
- **Costs.** Percentage fees with maker and taker rates, FX fees, minimum order sizes and per-fund spreads. Five new presets: `ibkr_eu`, `trading212_eur` and `eur1_per_order` for EU funds, `bitvavo` and `kraken_pro_entry` for crypto.
- **Monthly contributions,** with both time-weighted and money-weighted returns reported.
- **Live paper trading** for each market on its own schedule: EU after the last US close, with orders at the next 09:00 Xetra open; crypto at 00:05 UTC.
- **Strategies:** `crypto_trend_v1` (crypto default), `lrs2x` (EU, paper only), and buy-and-hold references in each market (`eu_buy_hold`, `crypto_buy_hold_btc`, `crypto_buy_hold_5050`, `spy_buy_hold`).

The US results above are unchanged: the US backtest gives the same numbers as before this phase, apart from rounding noise in the fifteenth decimal place.

### Results

**`crypto_trend_v1`** holds BTC and ETH, half each, scaled by ten trend votes and cut back when volatility is high, with the rest in euros. In the Rust engine it reproduced the research: 31.4% a year against the research's 31.6% from July 2017, worst loss −35.8% against −37.2%, Sharpe 1.12 for both. Trading costs at Bitvavo take about 4% a year.

Starting in July 2017 flatters it, because the second half of 2017 was a bull market. From January 2018:

| Jan 2018 to Nov 2026 | `crypto_trend_v1` | S&P 500 in euros (SXR8) |
|---|---|---|
| Whole period: return / Sharpe / worst loss | 25.9% / 0.96 / −36% | 14.5% / 0.89 / −34% |
| 2018 to 2020 | 36.7% / 1.23 | 12.5% / 0.70 |
| 2021 | 85% / 1.85 | 41.5% / 2.66 |
| 2022 | −24% | −13.7% |
| 2023 to 2026 | 21.7% / 0.86 | 17.7% / 1.24 |

It beat the S&P 500 on return in three of four periods, but on risk-adjusted return only in 2018 to 2020. After about 171 crypto trials its deflated Sharpe ratio is 0.54 to 0.88, short of the 0.95 we'd want. It stays the crypto default because none of the roughly 200 crypto ideas we tested did better, and because its worst loss (36%) is far smaller than bitcoin's (83%).

**`lrs2x`** holds the Xtrackers S&P 500 2x fund (DBPG) while SPY is above its 200-day average and a euro overnight-rate fund (XEON) otherwise. From 2011 to 2026, with €100,000 at IBKR, it made 15.4% a year against SXR8's 14.7%, with a lower Sharpe ratio (0.74 against 0.93) and a deeper worst loss (−39.1% against −33.8%). From 2019 it trailed SXR8 by 0.1 points a year. It failed its reproduction: the research expected 17.9% a year from June 2011, but that run filled trades at the next day's close, and the bot fills at the next open. On switch days DBPG tended to move against the trade during the day, and that cost about 2 points a year. With close fills the engine matches the research (17.6%), so the code is right. Switching to close fills now would be a choice made after seeing the result, so `lrs2x` stays as written, as a paper test. If six months of paper trading confirm the open-fill drag, it will be deleted. It has been risk-off since 20 November 2026.

**`eu_buy_hold`** is the answer for a small account. €100 plus €50 a month on Trading 212 from November 2010 grew to €37,456 from €9,750 paid in, at 15.3% a year time-weighted and €7 of costs.

### What failed

Dropped without being built, under the rule to build only what beats the S&P 500: RSI(2) for €100 (about 2.2% a year), the earnings-announcement premium (about 0.5 to 1% a year expected after costs), opportunistic insider buys (+1.5% a year since 2012) and a paper-only stablecoin tracker. `lrs15`, a 1.5x version of `lrs2x`, was built and deleted: 12.8% a year against SXR8's 14.7%. Memecoins (29 trials) and other alt coins (32 trials) produced nothing worth building. The Instagram tier list's best numbers come from look-ahead and luck: the best of 15 random zero-skill strategies on the same prices has a median result of +208%. The research files have the full record.

Senate trading data is left out because the Senate's terms bar commercial use. Everything in the politician and insider research comes from public, legally required filings.

## Limitations

- **Free data.** Yahoo is unofficial, rate-limited and for personal use. A missing or revised bar changes the signals. The bot keeps working if a day's download fails, but a broker-grade data feed is better for real money.
- **Survivorship.** See above: about 1 point a year of upward bias since 2010.
- **Fills.** The simulator fills at the official open with modelled costs. Real opening auctions can fill partially or at worse prices, and the live paper sessions inherit the same assumption.
- **Short history for the stock sleeves.** Before 2010 the stock universe is too incomplete to trust, so the realistic test period is 17 years. That's one full cycle of a long bull market plus three sharp bear markets.
- **Fundamentals are tested, not traded.** Value, quality and the other accounting factors are in the strategy lab, built from SEC filings with each figure dated by when it was filed. None of them earned a reliable edge in large US stocks since 2011, so the default portfolio doesn't use them. See [docs/STRATEGY_LAB.md](docs/STRATEGY_LAB.md).
- **Intraday marks are estimates.** On a rebalance day, the dashboard prices that morning's trades at the previous close until the day's bar is downloaded.
- **No German tax model.** EU and crypto backtests run without taxes. In Germany a trend rule on crypto gives up the tax exemption for coins held more than a year, and the leveraged rule realises gains about once a year; both can erase a small pre-tax edge.
- **Risk-free rate of zero outside the US.** Sharpe ratios for EU and crypto are computed against 0%, not a euro deposit rate. The cash fund XEON earns its own return inside the backtest.
- **Withdrawal fees aren't modelled.** Taking euros out by SEPA is free at Bitvavo and €1 at Kraken; moving coins to your own wallet costs a flat fee per withdrawal.
- **Crypto spreads come from one order-book snapshot** (21 December 2026). Spreads widen sharply in crashes, which that snapshot doesn't show.
- **Yahoo's Xetra data has gaps.** Some holidays before 2022 and some recent days are missing, so EU results can end a few days before the US ones.

## How to reproduce everything

```sh
cargo build --release
./target/release/qbot download      # about 2 minutes the first time
./target/release/qbot download --market eu
./target/release/qbot download --market crypto
./target/release/qbot research      # about a minute; rewrites reports/
./target/release/qbot serve         # dashboard at http://127.0.0.1:8787
```

For the phase three numbers, run `qbot backtest --market <market> --strategy <id>`; [docs/STRATEGIES.md](docs/STRATEGIES.md) lists the commands.
