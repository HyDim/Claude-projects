# Strategy lab

The lab tests stock-picking ideas quickly, on the same data, costs and engine as the bot, and keeps a record of everything you've tried. Use it to answer one question before an idea gets near real money: does ranking stocks by this signal pick better stocks, after costs, by more than luck would?

![Strategy lab](screenshots/lab.png)

## One-time setup: company filings from SEC EDGAR

Price signals work straight away. Signals built from company accounts (value, profitability, leverage, asset growth) need the SEC's XBRL data.

SEC asks every automated client to name itself with a contact address in the User-Agent header. qbot reads that from an environment variable so the address never lives in the code or in git:

```sh
# macOS / Linux, in your shell profile
export QBOT_SEC_USER_AGENT="qbot your-name@example.com"

# Windows PowerShell, once
setx QBOT_SEC_USER_AGENT "qbot your-name@example.com"
```

Then:

```sh
./target/release/qbot download --fundamentals   # about 700 companies, 3 to 5 minutes, about 70 MB
```

Without the variable, qbot sends a generic name (`qbot-research/0.1`). SEC accepted that during development, but they can block clients that don't name a contact, so set it. qbot stays under SEC's limit of 10 requests a second. `qbot serve` refreshes the filings once a week if the folder exists.

To check the data for one company on one date:

```sh
./target/release/qbot inspect AAPL --date 2020-06-30
```

It prints what the bot would have known that day: the latest balance sheet, trailing-twelve-month income and cash flow, share count, market cap, and the date each figure was filed.

## Running a test

In the dashboard, open **Strategy lab**, tick a signal and press **Test signal**. Tick several and the lab tests their average rank as one combined signal. A run takes about 20 seconds.

From the command line:

```sh
./target/release/qbot lab --list                        # every signal, with its source
./target/release/qbot lab low_vol                       # one signal
./target/release/qbot lab high_52w+roe --start 2014-01-01  # a combination, from 2014
```

Results are saved in `reports/lab/` and listed under **Tested so far**.

## What the lab measures

At every month end it ranks the liquid S&P 500 members by the signal, splits them into fifths, and follows each fifth, equally weighted, over the next month. Then:

| Measure | Question it answers |
|---|---|
| Top fifth minus bottom fifth, with a Newey-West t | Do higher scores mean higher returns? |
| Top fifth minus the whole universe | Would holding the top fifth have beaten owning everything? |
| Top fifth's alpha and beta against the universe | Is there return left over once you adjust for how much market risk the top fifth takes? |
| Information coefficient (IC) and its decay at 1, 2, 3, 6 and 12 months | Does the ranking predict the order of returns, and for how long? |
| Monthly turnover and coverage | How much trading it needs, and how many stocks it can score |
| Spread by year | Was the result one lucky year? |
| Three engine backtests with your broker's costs | The signal alone as a top-20% sleeve; the default portfolio; the default portfolio plus this signal |
| Chance it truly beats SPY after costs, plain and deflated | Probabilistic Sharpe ratio of its returns over SPY's, then deflated for every signal tried in the lab so far |

A t above 2 is the usual bar. The deflated figure is the honest one: the more ideas you test, the more likely one of them looks good by chance, and the lab counts every test you run.

The chart shows the growth of $1 in each fifth. A signal that works fans out like a staircase, with the top fifth highest and the bottom lowest. Overlapping lines mean the ranking doesn't sort returns.

## How it avoids looking into the future

- A score on day *t* uses prices up to the close of day *t*. The fifths are formed at that close, and their returns start the next day.
- A company figure counts from the day **after** SEC received the filing, not from the end of the quarter it describes. If a figure was later restated, the lab uses the first version filed.
- Trailing-twelve-month figures are built from the four latest quarters, including quarters SEC only reports as year-to-date totals. Figures more than about 15 months old are dropped.
- Market cap uses the share count from the filing cover and that day's price, adjusted for any split in between.
- The universe on each date is the S&P 500 members on that date with enough trading history, so the lab doesn't pick from today's survivors (see the limits below).

## Adding your own signal

Signals live in `crates/core/src/strategies/signals.rs`. A signal is a function that returns one score per stock: higher is better, `NaN` means no score.

1. Write the function. `ctx.each(t, |c| ...)` runs over the stocks in the universe for a price signal. `ctx.each_fund(t, |c, s| ...)` does the same with `s`, that stock's company figures as known on day `t`:

   ```rust
   // Sales-to-price: trailing revenue over market cap.
   fn sales_yield(ctx: &SignalCtx, t: usize) -> Vec<f64> {
       ctx.each_fund(t, |c, s| s.revenue_ttm / ctx.market_cap(c, t, s))
   }
   ```

   Available figures: `assets`, `assets_1y` (a year earlier), `liabilities`, `equity`, `net_income_ttm`, `revenue_ttm`, `gross_profit_ttm`, `cfo_ttm`, `shares`. Helpers: `ctx.sic(c)` for the industry code, and `is_financial`, `is_utility`, `sector` from `data/fundamentals.rs`. For a price signal, read `ctx.p.close` (split-adjusted) or `ctx.p.tr` (total return) up to row `t`, never past it.

2. Add a line to `SIGNALS` in the same file:

   ```rust
   SignalInfo { id: "sales_yield", name: "Sales yield", kind: "fundamental", f: sales_yield,
       description: "Trailing twelve months' revenue over market value.",
       evidence: "Barbee, Mukherji and Raines (1996)" },
   ```

3. Rebuild with `cargo build --release` and restart `qbot serve`. The signal now shows up in the lab, can be combined with others (`sales_yield+roe`), and is available as a sleeve under **Signals from the lab** in the Backtest and Paper trading settings. **Use in a backtest** on a lab result switches it on for you.

## What was found so far

Tested from January 2011 to December 2026 on the liquid S&P 500, before deciding anything:

| Signal | Top-fifth alpha a year (t) | Top minus bottom a year (t) | Default portfolio Sharpe, without and with it |
|---|---|---|---|
| Low volatility | 3.5% (2.03) | −3.9% (−0.80) | 0.65 → 0.69 |
| Near 52-week high + return on equity | 3.0% (2.99) | −0.1% (−0.03) | 0.65 → 0.68 |
| Low volatility + gross profitability | 2.8% (1.79) | −3.0% (−0.69) | 0.65 → 0.68 |
| Momentum 12-1 | 2.0% (1.25) | 1.5% (0.39) | 0.65 → 0.64 |
| Multi-factor composite | 1.2% (1.06) | −1.3% (−0.45) | 0.65 → 0.66 |
| Gross profitability | 0.3% (0.17) | 0.8% (0.26) | 0.65 → 0.66 |
| Quality composite | 0.3% (0.31) | −1.5% (−0.79) | 0.65 → 0.66 |
| Low asset growth | −0.3% (−0.24) | −0.7% (−0.30) | 0.65 → 0.66 |
| Short-term reversal | −1.4% (−1.03) | 1.9% (0.66) | 0.65 → 0.65 |
| Value composite | −2.8% (−1.63) | −1.3% (−0.57) | 0.65 → 0.65 |

In large US stocks since 2011, none of the classic factors produced a reliable return spread. Low volatility is the one with risk-adjusted support: its top fifth earned about the same return as the whole universe with 60% of its market risk. The bot already holds a low-volatility sleeve. The 52-week-high plus ROE combination has the strongest alpha t, but it was found after nine other tests, and its deflated chance of beating SPY is 15%. Treat it as a lead to watch in paper trading, not a result.

That fits much of the published evidence since 2000: value has had a long drought in large caps, and most anomalies are weaker after publication and among the biggest, most-traded companies.

## Limits

- **Coverage.** About 670 of the 700 stocks have filings. Foreign filers that report under IFRS on Form 20-F mostly lack the US-GAAP tags, so they get no fundamental score. Gross profit is only available for about half the companies, so gross profitability scores about half the universe.
- **Ticker reuse.** SEC maps today's tickers to today's companies. For about 30 companies that were reorganized (for example Exxon, Alphabet, Linde, Disney) the bot carries a hand-checked table of the earlier filer. A ticker that was reused by an unrelated company can still get the wrong price history from Yahoo.
- **Survivorship.** Yahoo lacks most delisted stocks, so the universe misses companies that later failed. This biases results upward by roughly a point a year, more for signals that favour distressed stocks, such as value.
- **One region, one size.** Everything here is large US stocks. A factor that fails here can still work in small caps or abroad, where the bot doesn't trade.
