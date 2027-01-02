# Markets and strategies

qbot trades three markets. Each has its own currency, its own benchmark and its own short list of strategies. This guide covers what each strategy holds, when it trades, what it costs, how it did in backtests, and what to expect from it. The second half lists the ideas we tested and dropped.

The rule for this phase was to build only strategies that beat the S&P 500. One new strategy, `crypto_trend_v1`, clearly beat it on return, though not reliably once risk is counted. The 2x S&P 500 rule (`lrs2x`) beat it by only about half a point a year and runs as a paper session. Everything here is research, not investment advice.

| Market | Currency | Benchmark | Default strategy | Cost presets |
|---|---|---|---|---|
| US stocks (`us`) | USD | SPY | The sleeve portfolio | `alpaca` (default), IBKR Pro tiered and fixed, IBKR Lite, Schwab, frictionless, `trading212_usd` (the pie's default) |
| EU funds (`eu`) | EUR | SXR8 (iShares Core S&P 500 UCITS ETF on Xetra) | `eu_buy_hold` | `ibkr_eu` (default), `trading212_eur`, `eur1_per_order` |
| Crypto (`crypto`) | EUR | Bitcoin | `crypto_trend_v1` | `bitvavo` (default), `kraken_pro_entry` |

Backtest numbers below use data to 21 December 2026 (crypto to 20 December). Every benchmark is run by the same engine with the same cost preset. "Sharpe" is the Sharpe ratio, the return earned per unit of volatility: higher means more return for the same bumpiness. "Worst loss" is the largest fall from a previous peak.

## US stocks

The US market runs the original bot: trend following on asset-class ETFs, S&P 500 momentum and low-volatility stocks, with two risk overlays. It was built to fall less than the market in a crash. It was never meant to beat SPY, and it doesn't: from 2010 to 2026 it made 7.0% a year with a worst loss of 14.6%, while SPY made 13.5% with a worst loss of 33.5%. [REPORT.md](../REPORT.md) has the full results.

`spy_buy_hold` is also available in the US market as a stand-alone reference.

The US market also has `pie`, a fixed-weight basket you choose yourself. It has its own section below.

## EU funds

![EU market, eu_buy_hold, €100 plus €50 a month](screenshots/markets-eu-100.png)

The EU market trades UCITS funds on Xetra in euros, which a European retail investor can actually buy. Signals that come from the US (SPY's close) are only used once that close is known before the next Xetra session opens. The runner checks after the last US close, normally at 22:20 CET, and orders fill at the next Xetra open at 09:00.

### `eu_buy_hold`: the answer for €100

This holds SXR8 and invests any new cash once a month. It's the EU default and the bar every EU strategy has to clear.

Our research for a €100 account (research/06) found that nothing short-term beats it. At €100 the strategy matters much less than how much you add each month. At a broker that charges about €1 per order, the fees alone grind a small account down. Trading 212 was the only broker found with zero commission, fractional shares, a euro-quoted S&P 500 fund and an API that places real orders (the `trading212_eur` preset).

| | Paid in | Ends at | Yearly return | Sharpe | Worst loss | Costs |
|---|---|---|---|---|---|---|
| €1,000, `ibkr_eu`, from Nov 2010 | €1,000 | | 15.0% | 0.97 | −33% | |
| €100, `trading212_eur`, Nov 2010 to Dec 2026 | €100 | €1,017 | 15.4% | 0.97 | −33.8% | €0.07 |
| €100 + €50 a month, same | €9,750 | €37,456 | 15.3% time-weighted, 14.9% on your money | | | €7 |
| €100 + €100 a month, same | €19,300 | €73,861 | 15.2% time-weighted, 14.9% on your money | | | |

The screenshot ran on a data snapshot whose last Xetra bar is 17 December 2026, so its totals come out slightly lower than the table's.

Don't plan on 15% a year. Those years were good for US large caps, and the euro fell against the dollar, which added about 2 points a year for a euro investor between 2014 and 2026 (research/06). Over 2004 to 2026 the S&P 500 in euros made 11.3% a year with a worst loss of 51%.

### `lrs2x`: trend-gated 2x S&P 500 (paper only)

**What it holds.** When SPY has closed more than 1% above its 200-day average for two days running, it holds the Xtrackers S&P 500 2x Leveraged Daily Swap UCITS ETF (DBPG on Xetra; XS2L on Milan is the fallback). After two closes more than 1% below the average, it moves everything to XEON, a fund that earns the euro overnight rate. It starts risk-off. It never borrows and never uses 3x products.

**When it trades.** A switch happens about two and a half times a year. The signal comes from SPY's US close; the order fills at the next Xetra open.

**Costs.** On `ibkr_eu` (0.05% a trade, at least €1.25, plus spread), costs came to 0.36% a year at €100,000. Turnover was 2.2 times a year.

**Safety checks.** If SPY's latest bar is more than five calendar days old, it holds. If a held fund or SPY shows a one-day move that looks like a bad price print, it holds that day.

| €100,000, `ibkr_eu`, next-open fills | Yearly return | Volatility | Sharpe | Worst loss | Worst year | SXR8: return / Sharpe / worst loss / worst year |
|---|---|---|---|---|---|---|
| 2011 to 2026 | 15.4% | 23.0% | 0.74 | −39.1% | −33.4% (2022) | 14.7% / 0.93 / −33.8% / −14.3% |
| June 2011 to 2026 | 15.8% | 23.0% | 0.75 | −39.1% | −33.4% | 15.3% / 0.96 / −33.8% / −14.3% |
| 2011 to 2018 | 14.3% | 21.9% | 0.72 | −27.2% | −14.3% | 12.7% / 0.86 / −20.0% / −1.0% |
| 2019 to 2026 | 16.5% | 24.1% | 0.76 | −39.1% | −33.4% | 16.6% / 1.00 / −33.8% / −14.3% |

At €100 on Trading 212 it stays ahead of `eu_buy_hold` after costs: €100 grew to €1,212 (16.6% a year, Sharpe 0.78, worst loss −39.0%, €25 of costs), and €100 plus €50 a month grew to €39,914 (16.5% time-weighted, €736 of costs).

**Why it's paper only.** The research behind it (research/05) expected about 17.9% a year from June 2011. That run filled trades at the Xetra close the day after the signal. The bot's rule fills at the next open, and that costs about 2 points a year, because on switch days DBPG tended to move against the trade between the open and the close. Exits after big down days often bounced back during the day. What's left is an edge over SXR8 of about half a point a year (+0.5 to +0.7 over the full period), and none at all from 2019 (−0.1 points). It also has a lower Sharpe ratio than SXR8 and a deeper worst year. We could switch to close fills, but choosing them after seeing the result would be a new trial, not a fix. If six months of paper trading show the open-fill drag holds, it will be deleted.

Even the research's own numbers weren't strong. Its 95% range on the excess return was about −3 to +9 points a year, its deflated Sharpe ratio after 28 trials was about 0.04, and it expected 0 to +3 points a year over the S&P 500 before tax. In a flat-tax country like Germany, realising gains about once a year can wipe out a 2-point pre-tax edge.

**State today.** Risk-off since the close of 20 November 2026, holding XEON. At the 21 December US close, SPY's adjusted close was 728.64 against a 200-day average of 731.87, inside the band. It goes risk-on again after two closes above about 739.2.

## Crypto

![Crypto market, crypto_trend_v1, €1,000 start](screenshots/markets-crypto.png)

The crypto market trades bitcoin and ether against the euro at Bitvavo, an exchange authorised under MiCA, the EU's crypto rules. Prices are Coinbase EUR daily candles (00:00 UTC), cross-checked against Binance. The runner computes signals at 00:05 UTC and fills at that day's open. Crypto trades 365 days a year, so every annual figure uses 365 days.

### `crypto_trend_v1`: the crypto default

**What it holds.** Half bitcoin and half ether when the trend is fully up, and euros otherwise. Each coin gets a score from two sets of trend votes: a slow set (28, 91, 182 and 365-day returns plus the 200-day average) and a fast set (7, 14, 28 and 56-day returns plus the 50-day average). The two scores are averaged. The position is then cut back whenever 20-day volatility runs above 50% a year. It never borrows, shorts or uses futures.

**When it trades.** It checks every day and trades when a position is more than 5% of the account off target. The smallest order is €5. It turns the portfolio over about seven times a year.

**Costs.** Every fill is counted as a taker order on Bitvavo: 0.25% fee, plus 0.01% spread and 0.01% slippage, so 0.27% a trade. That added up to about 4% a year, which is a lot. €1,000 and €100,000 give the same results.

| €10,000, `bitvavo` | Yearly return | Volatility | Sharpe | Worst loss | Worst year | Costs | Bitcoin: return / worst loss | SXR8: return / worst loss |
|---|---|---|---|---|---|---|---|---|
| Jul 2017 to Dec 2026 | 31.1% | 27.7% | 1.12 | −35.8% | −23.5% | €25.6k | 37.0% / −83.1% | 14.2% / −33.3% |
| Jul 2017 to Dec 2018 | 18.5% | 19.4% | 0.97 | −28.5% | −23.3% | €0.4k | 32.3% / −83.1% | 2.9% / −15.2% |
| 2019 to 2026 | 33.6% | 29.1% | 1.14 | −35.8% | −23.5% | €19.6k | 37.3% / −73.6% | 16.6% / −33.7% |

A 50/50 bitcoin and ether portfolio held over the same full period made 36.7% a year with a worst loss of 85.8%.

The engine reproduces the research (research/07) closely: 31.4% a year against 31.6%, worst loss −35.8% against −37.2%, Sharpe 1.12 for both.

**From 2018.** Those windows start in July 2017, in the middle of a bull market. From January 2018, the picture is less flattering:

| Jan 2018 to Nov 2026 | `crypto_trend_v1` | SXR8 |
|---|---|---|
| Whole period: return / Sharpe / worst loss | 25.9% / 0.96 / −36% | 14.5% / 0.89 / −34% |
| 2018 to 2020 | 36.7% / 1.23 | 12.5% / 0.70 |
| 2021 | 85% / 1.85 | 41.5% / 2.66 |
| 2022 | −24% | −13.7% |
| 2023 to 2026 | 21.7% / 0.86 | 17.7% / 1.24 |

It beat the S&P 500 on return in three of the four periods, but on return per unit of risk only in 2018 to 2020. Across the whole period its Sharpe ratio is about the same as SXR8's; research/12 puts the chance that it's truly higher at 55%, a coin flip. Its deflated Sharpe ratio, after all the crypto ideas we tried, is 0.54 to 0.88, below the 0.95 we'd want.

What the strategy does reliably is avoid the worst of crypto crashes. Bitcoin fell 83% from its peak in this sample; the strategy's worst fall was 36%. In strong bull years it earns less than simply holding.

**What to expect.** A return above the S&P 500's is plausible but not assured, with drops of a third or more along the way. It stays the crypto default because none of the roughly 200 crypto ideas we tested did better. That doesn't mean it reliably beats the stock market. In Germany it also gives up the tax exemption for coins held more than a year (see [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md)).

**State today.** After the 21 December 2026 bar the backtest holds roughly a tenth of the account in crypto (more ether than bitcoin) and the rest in euros.

### `crypto_over_sp500`: crypto and the S&P 500 fund in one account (paper only)

**This strategy failed our own test.** The main version (up to 50% crypto) beat the S&P 500 fund in only 2 of 4 periods, and most of its lead came from 2020 and 2021. You can backtest it and follow it with pretend money. The code won't send it to a broker.

It runs `crypto_trend_v1` unchanged, multiplies the result by a cap (30% of the account, or 50%) and keeps everything else in SXR8. The decision uses the 00:00 UTC crypto close. Trades fill at the Xetra close that same day, and a coin trades only when it's more than 5% of the account off target or its target is zero. Costs are 0.20% of each crypto trade, 0.05% of each fund trade and 1.5% a year inside the crypto products.

| 2 Jan 2018 to 17 Dec 2026 | Per year | Sharpe | Worst loss | Average in crypto |
|---|---|---|---|---|
| Cap 30% | 19.4% | 1.04 | −35.8% | 12% |
| Cap 50% | 23.0% | 1.05 | −37.6% | 20% |
| SXR8 alone | 14.5% | 0.89 | −33.8% | 0% |

These match research/16 (which rounds the second row to 23.1%). Crypto is priced at the BTC-EUR and ETH-EUR closes, not at the quotes of a real listed product.

To follow it, press New session on the Paper trading tab and pick Crypto + S&P 500. The session starts with €300 unless you change it. Each Xetra day it lists what to buy, sell or keep in euros, from about 01:05 Frankfurt time (02:05 in summer), and compares the account with €300 in SXR8 alone. The runner has to be running before Xetra closes (17:30, or 14:00 on the last trading day of the year); a day it misses is not traded. A day is booked only once the fund and both coins have a closing price for it. Until then the page lists that day's orders as not booked and says which price is missing. If the price still comes, the day is booked at its own close; if not, its orders lapse and nothing carries over. The next day's list is worked out from what the paper account really holds, so an order you already placed yourself can show up again: don't repeat it.

### Crypto buy-and-hold references

- `crypto_buy_hold_btc` holds bitcoin. It's the crypto benchmark. With the Kraken Pro preset it made 53% a year with a worst loss of 83%.
- `crypto_buy_hold_5050` holds half bitcoin, half ether, rebalanced each month end. From May 2017, €1,000 on Bitvavo made 38% a year (Sharpe 0.81) with a worst loss of 86% and €129 of fees.

Both beat `crypto_trend_v1` on raw return over these periods. Both also lost more than four fifths of their value at their worst.

## Backtesting a Trading 212 pie

A Trading 212 pie is a basket of shares with a target weight for each slice. The `pie` strategy backtests one: you give it tickers and weights, and it buys them on the first day and then follows the rebalancing rule you pick. It ignores the stock filter and the risk overlays and holds exactly what you list. Weights are rescaled to add up to 100%. Empty lists, negative or zero weights, duplicate tickers and more than 50 holdings are refused.

### Read the hindsight warning first

A pie built today from stocks that have done well, then tested over the years in which they did well, will look better than anything an investor could have picked at the time. Nobody in 2010 knew that NVIDIA would be the stock to own. Treat the result as a record of what these companies did, not as evidence that the pie will beat the index from here. Every pie result carries this warning, and it also shows the pie from 1 January 2022, a period that includes the 2022 tech fall. That later window is a fairer test, but it is still flattered by knowing which companies came out on top.

### Rebalancing

- `drift` (the default) works like a Trading 212 pie you never rebalance. The pie is bought once and the weights then move with prices. Monthly top-ups and dividends go to the holdings that are below their target, split by how far below target each one is. Nothing is sold.
- `monthly` sells and buys back to the target weights at the end of every month.
- `none` buys once and never trades again. Top-ups and dividends stay as cash.

If a holding has no price yet on the start date (TSLA before June 2010, META before May 2012), its weight is shared among the others until its first price. On that day the backtest buys it at its target weight and trims the other holdings in proportion. The result lists each holding's first date and the date from which every holding exists.

### Costs

The default broker for a pie is `trading212_usd`, which models a euro account buying US shares:

- no commission, and fractional shares from $1;
- a 0.15% currency conversion fee on every buy and every sell;
- half the bid-ask spread for each stock's liquidity, plus 2 basis points of slippage;
- the SEC and FINRA fees on sales. We could not confirm whether Trading 212 passes these on, so they stay on. They are a few cents on most orders;
- no interest on uninvested cash.

Results are in US dollars. Moves in EUR/USD are not modelled, so a euro investor's return will differ by the change in the exchange rate. Dividend withholding tax is off by default; set it to 15% for a non-US account with a W-8BEN form. ADR custody fees on TSM and ASML are not modelled.

Two simplifications matter. Trading 212 decides how to split a deposit across a pie itself, and the backtest splits it by each holding's shortfall from target, which may not match the app. The from-2022 comparison is a fresh run that buys the pie on 3 January 2022, not a slice of the longer run.

### What the result shows

- The pie next to SPY and QQQ (the Nasdaq-100), each held over the same dates with the same deposits and costs, for the whole run and from 2022: yearly return, Sharpe ratio, worst drop and worst calendar year.
- Each holding's target weight, its weight at the end, its first price date, the money it gained for the account, and its share of the total gain.
- How much of the gain came from the single best holding and from the top three.
- Calendar-year returns for the pie, SPY and QQQ.

### Example pies

These come with the dashboard as starting points. Their weights are illustrative, not advice. "AI Powerhouse" uses the weights the Trading 212 app showed for that public pie on 22 December 2026, rounded to whole percents: MSFT, GOOG, AMZN, AAPL, META and NVDA 8% each; AMD, TSM, AVGO and CSCO 7%; MU, MPWR, ANET and ASML 6%. Those are today's weights, and the pie's past weights may have been different. GOOG is the class C share. TSM and ASML are the US-listed shares.

$10,000 on `trading212_usd`, drift, no top-ups, data to 21 December 2026. The whole run starts on 4 January 2010 and the second run on 3 January 2022. SPY and QQQ are held on the same terms.

| Whole run, 2010 to 2026 | Yearly return | Sharpe | Worst drop | Worst year |
|---|---|---|---|---|
| AI Powerhouse (14 holdings) | 31.3% | 1.00 | −49.5% | −40.2% |
| Magnificent 7, equal weight | 32.6% | 0.95 | −62.1% | −56.1% |
| AI megacaps, equal weight (10) | 32.1% | 1.01 | −51.6% | −42.1% |
| SPY | 13.6% | 0.74 | −33.7% | −18.2% |
| QQQ | 18.2% | 0.83 | −35.1% | −32.6% |

| From 2022 | Yearly return | Sharpe | Worst drop | Worst year |
|---|---|---|---|---|
| AI Powerhouse | 28.1% | 0.77 | −42.6% | −37.6% |
| Magnificent 7 | 16.4% | 0.51 | −49.2% | −47.4% |
| AI megacaps | 23.8% | 0.68 | −46.7% | −40.4% |
| SPY | 10.5% | 0.42 | −24.5% | −18.6% |
| QQQ | 11.9% | 0.42 | −34.8% | −33.2% |

All three pies fell harder than QQQ in 2022, between 40% and 56% in the whole run. NVIDIA made most of the money in each: 37% of the AI Powerhouse pie's gain, 43% of the AI megacaps pie's and 57% of the Magnificent 7's. The top three holdings made 62%, 78% and 88%. Over 2010 to 2026 the drifting Magnificent 7 pie ended up more than half NVIDIA.

Calendar years depend on when the pie was bought. Inside the drifting run that starts in 2010, the AI Powerhouse pie made 40.8% in 2025 and 10.7% in 2026 to 21 December, because by then its weights had drifted far from the targets. Bought fresh at today's weights, it made 48.1% in 2025 alone (SPY 18.0%) and 37.3% from 1 January to 21 December 2026 (SPY 8.2%, QQQ 11.1%). The Magnificent 7 pie lost 16.8% in 2026 inside the long run.

### Running a pie

In the dashboard, pick US stocks and then "Your own pie". The editor has a row for each holding with its weight in percent, a running total that has to reach 100%, an Equal weights button, a list of example pies and the rebalancing choice. You can also paste a list, one "TICKER weight" per line or comma-separated; leave the weights out for equal weights. Paper trading sessions use the pie from the Backtest tab.

From the command line:

```sh
./target/release/qbot backtest --strategy pie --capital 10000 --holdings "NVDA=30,MSFT=25,AAPL=25,AVGO=20" --rebalance drift
```

The pie's weights travel in the request as `params`, for example `{"strategy": "pie", "params": {"holdings": {"NVDA": 0.3, "MSFT": 0.7}, "rebalance": "drift"}}`.

### Tickers without price data

qbot downloads prices for the S&P 500 and its ETF list. If a pie holds anything else, the run stops and names the missing tickers. In the dashboard, the Fetch missing prices button downloads them from Yahoo Finance, reloads the data and runs the backtest again. From the command line:

```sh
./target/release/qbot download --tickers TSM,ASML
```

Tickers may contain letters, digits, dots and dashes, up to 10 characters, with at most 40 in one request. Fetched tickers go into `data/user_tickers.json` and are refreshed with the rest of the US data.

## What we tested and dropped

Each of these has a research file in `research/` with the full method and numbers.

| Idea | Research | Why it was dropped |
|---|---|---|
| RSI(2) short-term trading for €100 | 06 | It made about 2.2% a year on SXR8, because it's invested only about 11% of the time. Buy-and-hold made about €14.8 a year on €100 against €2.2 to €2.4 for RSI(2). At €1 per order it loses about €14 a year. |
| `lrs15` (half SXR8, half 2x fund when risk-on) | 05 | 12.8% a year against SXR8's 14.7% (2011 to 2026). Even with close fills it trailed SXR8 (14.5% against 15.3%). Code deleted. |
| Earnings-announcement premium | 08 | Holding stocks in the weeks before their expected earnings date earned +2.2% a year gross (t 2.04), but only about 0.5 to 1% a year was expected after costs and decay. Its deflated Sharpe ratio was 0.71. Post-earnings drift is dead in large caps. |
| Copying Congress trades | 09 | Buying House members' purchases on the disclosure date returned −0.6% a year against the equal-weight S&P 500 (t −0.6). The median trade reaches the public 28 days late, and 18% are filed after the 45-day deadline. The NANC ETF's alpha against SPY is about zero, and GOP lagged SPY by 3.4 points a year. |
| Opportunistic insider buys (SEC Form 4) | 09 | +4.3% a year (t 2.2) from 2006 to 2026, but almost all of it came in 2009 and 2010. Since 2012 it's +1.5% (t 0.8). An insider's past success doesn't predict their next trade (rank correlation −0.04). |
| Stablecoin shadow tracker | 10 | Stablecoin supply growth predicted bitcoin's next week only in 2024 to 2026 (t 2.36), not in earlier years. It was proposed as a paper-only tracker with no money behind it, and dropped under the rule to build only what beats the S&P 500. |
| Memecoins | 11 | None of 29 trials passed. An equal-weight meme basket made 54.5% a year, all of it from DOGE and SHIB in 2021, then lost 30% a year from 2022, with a worst fall of 92%. Trend rules on memecoins did no better than the best of 29 random timers. Buying after a Binance listing lost 18% against bitcoin over 30 days (median). |
| Other alt coins | 12 | None of 32 trials passed. Trend on the top 10 alts made 6.8% a year at Sharpe 0.42, and adding it to `crypto_trend_v1` lowered the Sharpe. The clearest finding is the listing effect: 30 days after a new listing, coins trailed bitcoin by 16% (Coinbase), 25% (Binance) and 19% (Upbit). That is a reason to avoid newly listed coins, and it can't be traded long-only. Staking ETH inside `crypto_trend_v1` would add only 0.1 to 0.5% a year. |
| Instagram "tier list" of 15 crypto strategies | 10 | The top tier doesn't replicate. The post's +238% for 4-hour fake breakouts came out at −45% and −70% in our tests. Its +1,206% for Gann angles only reproduces with swing points that are known 5 days late (look-ahead); with honest timing it's +16% on bitcoin. The best of 15 zero-skill random strategies on the same prices has a median result of +208%. Only the trend-following family works, and it overlaps heavily with `crypto_trend_v1` with a lower Sharpe. |

### Data we don't use

Politician and insider research used only public, legally required disclosures: House periodic transaction reports and SEC Form 4 filings. The Senate's eFD system is excluded because its terms bar commercial use of the data (5 U.S.C. § 13107(c)), so the bot holds no Senate data.

## How many ideas we tried, and why that matters

If you test enough strategies, one of them will look good by chance. We logged every crypto variant: about 139 in research/07 and 10, 32 more in research/12 and 29 memecoin trials in research/11, so roughly 200 in all.

The deflated Sharpe ratio (DSR) corrects for that. It asks: given how many strategies were tried and how different their results were, how likely is it that this one's true Sharpe ratio is above zero rather than just the luckiest draw? It runs from 0 to 1, and we want at least 0.95 before calling an edge real. `crypto_trend_v1` scores 0.54 to 0.88 at 171 trials; the range comes from different assumptions about how spread out the trial results were. That's why we describe it as plausible, not proven.

## How to run them

Download each market's data once. `qbot serve` keeps it fresh after that.

```sh
./target/release/qbot download                    # US: prices, S&P 500 membership, T-bill rate
./target/release/qbot download --market eu        # Xetra UCITS funds, plus SPY and EUR/USD for signals
./target/release/qbot download --market crypto    # Coinbase EUR daily candles for BTC and ETH
```

Backtest from the command line. The result prints as JSON.

```sh
./target/release/qbot backtest --list                                       # every market's strategies and cost presets
./target/release/qbot backtest --market crypto --strategy crypto_trend_v1 --start 2017-07-01
./target/release/qbot backtest --market eu --strategy lrs2x --capital 100000 --start 2011-01-01
./target/release/qbot backtest --market mixed --crypto-cap 0.5             # needs the eu and crypto downloads
./target/release/qbot backtest --market eu --strategy eu_buy_hold --capital 100 --contribution 50 --broker trading212_eur
```

Outside the US the default starting sum is €1,000, the default start is the first day with data (for `crypto_trend_v1` the backtest starts once bitcoin has a full year of history, in early 2017, because the trend votes need that much; `--start 2017-07-01` matches the table above), and the default broker is the market's (`ibkr_eu` or `bitvavo`). `--contribution` pays that amount in on the first trading day of each month. `--end` sets an end date, and `--config` takes a JSON request file instead of the flags.

**In the dashboard,** the Backtest tab opens with a market switch at the top: US stocks, EU funds, Crypto, or Crypto + S&P 500. Pick one, choose a strategy, set the starting sum and monthly top-up, and run it. Money is shown in that market's currency and compared with its benchmark.

**Paper trading.** On the Paper trading tab, press New session, pick the market and strategy, and choose a starting sum and broker preset. EU sessions trade at each Xetra open and crypto sessions once a day after 00:05 UTC. Sessions survive restarts like the US ones. There is no live broker connection for the EU or crypto markets yet; see [DEPLOYMENT_GUIDE.md](../DEPLOYMENT_GUIDE.md).

### The AI-infrastructure pie (research/13)

Two research notes looked at a chip and AI-infrastructure pie without the big platforms (Microsoft, Amazon, Apple, Alphabet, Meta): `research/13-ai-infrastructure.md` (the supply chain, layer by layer) and `research/13-quant-ai-infra.md` (backtests, 60 trials counted).

- A rule applied each January with only the data known then (11 layers at fixed weights, the two strongest names per layer by 12-1 month momentum) made 28.9% a year from 2012 to 2026, against 14.5% for SPY and 27.1% for the SMH semiconductor ETF. Its worst drop was 43%.
- The stock picking added nothing: holding every name on the list at equal weight did as well. A third of the edge is plain leverage to the market (beta 1.4).
- From 2001 to 2011 the same rule made 2.6% a year with a 70% fall. The 2012–2026 result belongs to one long boom.
- 70% SMH plus 30% XLU, two ETFs, made 22.5% a year with a 36% worst drop and almost the same Sharpe. On the pre-set bar it is the better choice.
- From the 22 June 2026 peak the rule pie fell 43% by 20 November, while SPY fell 12%.

The dashboard has both as presets: "AI infrastructure, rules-based (January 2027 picks)" and "Semiconductor ETF + utilities ETF (70/30)". The suggested use is 70% S&P 500 fund and 30% one of these, set back to that split each January. A backtest of the January 2027 list over past years is hindsight; the evidence is for the rule.
