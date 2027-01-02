# 10 — Crypto branch-out: auditing an influencer tier list, and hunting for new edges

Researcher brief, written 2026-12-21. This follows research/07 (crypto), which recommended `crypto_trend_v1`: a volatility-scaled, multi-lookback trend vote on BTC-EUR and ETH-EUR at Bitvavo costs. The user asked two things. First, check a social-media "tier list" of 15 trading strategies (Instagram account "leagueofbots1", "$10,000 each · fees incl. · Nov 2024 – Nov 2026"). Second, branch out and look for crypto edges research/07 did not cover.

**How to read this.**
- Literature figures are as the authors report them. I say where I read only an abstract or a secondary summary.
- "Our numbers" come from my own Python replication. Scripts and data are listed in §8.
- Every variant was written into `PREREGISTRATION.txt` before the first backtest ran. Deviations are listed in §1.3.
- Annualisation uses 365 days. Sharpe ratios are computed on daily returns against zero.
- I could not find or open the post itself: search engines don't index the account. I worked from the user's transcription of its numbers.

**Bottom line.**
- **The tier list's top tier does not replicate.** None of its three S-tier strategies came close on mechanical versions of the rules.
  - 4-hour fake breakouts: the post says +238%. We get −45% (long-short at perp costs) and −70% (long-only spot).
  - Turtle rules: the post says +332%. We get +15% and +1%.
  - Gann angles: the post says +1,206%. We get +13% and −22%.
  - The market fell over the window: 50/50 BTC/ETH buy-and-hold lost 25%. BTC fell 15% and ETH 34%.
- **Two of its middle-tier numbers do replicate almost exactly.**
  - 14-day trend: the post says +183%. We get +169% on the 50/50 portfolio, and +180% on BTC alone.
  - Betting against the crowd: the post says +58%. We get +58%.
  - Both need shorting through perpetual futures ("perps"). EU retail can't use Binance perps.
- **The +1,206% Gann number is most easily explained by look-ahead.** The same Gann rule using "repainting" swing pivots (pivots that are only known 5 days later) returns **+818% on BTC and +3,709% on ETH** in the window. With honestly lagged pivots it returns +16% and +11%.
- **Luck explains the rest.** Fifteen random, zero-skill long/short strategies run on the actual 2024–26 BTC/ETH price path give a median best result of **+208%** (unlevered, 20-day average holding period). There is a **42%** chance the best of the fifteen beats +238%. At 3× leverage there is a **19%** chance the best beats +1,206%.
- **Our corrected tier list** (§3.6) uses 2018–2024 out-of-sample net Sharpe, sub-period consistency and whether a long-only EU account can run it.
  - Only the **trend family** works: Turtle/Donchian breakouts, Gann swing breakouts and 14-day trend.
  - All three are 0.73–0.81 correlated with `crypto_trend_v1` and have a lower Sharpe than it.
  - Fake breakouts, SMC, mean reversion, triangles and ICT are bottom tier. Several earn a small gross edge that fees destroy.
- **Branch-out results: nothing new beats `crypto_trend_v1`.** I tested 19 pre-registered variants:
  - ETH/BTC rotation and trend on 4-hour bars came closest. Each cost about 0.05 Sharpe, and the bootstrap CI of the difference is centred below zero.
  - Time-of-day, weekend, volatility breakout, new listings and 4-hour fast trend all lose money after costs.
  - On-chain signals, stablecoin supply, Wikipedia attention and the halving cycle are either weaker than the trend rule or untestable (n = 3 halving cycles).
  - **Recommendation: add no new strategy.** §7 gives one optional paper-only tracker and states exactly what the engine would need for 4-hour bars, which no tested variant justifies.

---

## 1. Method

### 1.1 Data (all fetched 2026-12-21)
- **Binance spot BTCUSDT and ETHUSDT klines**, 4h and 1h bars, from the `data.binance.vision` monthly archive. Coverage 2017-08-17 to 2026-11-30.
  - 17 missing 4h bars were filled flat (O=H=L=C = previous close, zero volume).
  - The median gap between a bar's open and the previous close is 0.0001%. The 99th percentile is 0.19% for BTC and 0.25% for ETH. So "next bar's open" and "this bar's close" are almost the same print.
- **Daily bars** were aggregated from 4h bars at 00:00 UTC. The cross-sectional basket uses the research/07 panel: 710 Binance USDT pairs, including 194 that later delisted.
- **Cross-check:** Coinbase Exchange BTC-USD and ETH-USD 1h candles (78,145 bars each, 2018-01 to 2026-11), aggregated to 4h and daily. The whole Part 1 was rerun on them. Kraken was not used because its OHLC endpoint returns only 720 bars.
- **Funding:** Binance UM 8-hour funding for BTC, ETH and 20 large alts.
- **Long/short ratios:** Binance UM `metrics` files, 5-minute, BTC and ETH, 2020-09-01 to 2026-12-20, about 2,300 daily files per coin.
- **On-chain:** CoinMetrics community API (free, no key): `CapMVRVCur`, `AdrActCnt`, `FlowInExNtv`, `FlowOutExNtv`, `SplyExNtv`, and `SplyCur` for USDT and USDC.
- **Attention:** Wikipedia pageviews for the "Bitcoin" article (Wikimedia REST, 2015-07→).
  - Google Trends was not reachable (HTTP 400 without browser cookies).
  - DefiLlama's stablecoin series starts at $110k in 2017, so it is unusable before ~2019. I used CoinMetrics instead.
- **ETH staking APR:** Lido stETH API (`eth-api.lido.fi`). Daily APR was 2.3–2.4% in December 2026.

### 1.2 Protocol
- **Windows:**
  - **IN** = the post's window, 2024-11-01 to 2026-11-30 (760 days).
  - **OOS** = 2018-01-01 to 2024-10-31.
  - Sub-periods: 2018–20, 2021–23 and 2024-01 to 2026-11.
  - Each strategy runs once over all data, and results are sliced by window.
- **Execution:**
  - The signal uses a closed bar, and market orders fill at the next bar's open.
  - Resting stop, target and limit orders fill at their price, or at the open if price gapped through.
  - If a stop and a target are both touched in one bar, the stop is assumed to have filled first.
- **Two implementations of every tier-list strategy:**
  - **LO-SPOT:** long-only spot at Bitvavo. Taker fee 25 bp + 1 bp spread + 1 bp slippage = **27 bp per side**. Short signals mean flat.
  - **LS-PERP:** long/short at **7 bp per side** (5 bp perp taker + 2 bp), plus the actual Binance 8-hour funding (longs pay positive funding). This approximates what a "fees incl." backtest probably used.
    - It is *not* an EU retail option on Binance. Perps for EU retail exist only on MiFID venues under CFD rules (research/07 §7.2).
    - Funding is set to 0 before 2019-09, when Binance perps launched.
- **Headline portfolio:** a $10k-style 50/50 split, BTC sleeve and ETH sleeve, not rebalanced between sleeves.
- **Trial count:** one trial per (strategy, implementation, coin).
  - This study: 58 tier-list trials, 2 Turtle leverage diagnostics and 19 branch-out trials = **79**.
  - Added to research/07's ~60, that gives **N ≈ 139** for deflation.

### 1.3 Deviations from the pre-registration (all post hoc, none made after seeing results)
1. For market-order entries at the open, stops and targets are checked from the **entry bar** itself, not "the bar after entry". Price touches in that bar happen after the fill, so this is correct and more conservative.
2. For limit-order entries (SMC, ICT), the stop is also checked in the fill bar (conservative) and the target is not.
3. The T07/T08 hold rule ("hold 3 days, refresh on a new signal") is as written. T08 data start 2020-09, so its "2018–20" sub-period has only 4 months.
4. The T09 universe is thin in early 2018: about 10–15 USDT pairs, so each quintile holds 2–3 coins.

---

## 2. What the 15 strategies are: definitions and evidence

The precise mechanical rules are in `PREREGISTRATION.txt` (T01–T15). In summary, with the academic evidence for each:

| # | Strategy | Our mechanical definition | Credible evidence? |
|---|---|---|---|
| T01 | **4-hour fake breakout** (failed breakout / "stop hunt" reversal) | 4h bars. The bar pokes below the prior 20-bar low but closes back inside the range: go long, stop at the bar's low, target the range high, 12-bar time stop. Mirror for shorts. | Indirect only. **Osler (2003, JF 58(5) 1791–1819)** shows FX take-profit orders cluster *at* round numbers and stop-losses just *beyond* them. That explains why trends reverse at support/resistance and why they accelerate once those levels are crossed. Osler's FRBNY Staff Report 150 ("Stop-loss orders and price cascades", 2002; journal version 2005, pages not verified) finds stop-loss cascades significant for hours, not days. No peer-reviewed test of a crypto fake-breakout rule found. |
| T02 | **Turtle rules (1983)** | Daily. System 1 enters on a 20-day breakout and exits on a 10-day reverse breakout. System 2 uses 55/20. N = Wilder ATR(20). One unit = 1% of equity per N. Add a unit every +½N up to 4 units. Stop 2N. Cap 1.0× per coin. | The rules come from Faith, *The Original Turtle Trading Rules* (2003). I verified the parameters only through secondary summaries (turtletrader.com, an MQL5 article): the PDF mirrors were blocked. Channel-breakout rules are one of Hudson & Urquhart's (2021) five rule families in crypto. Trend-following in general: Hurst, Ooi & Pedersen (2017, JPM), "consistently profitable" since 1880 across 67 markets. |
| T03 | **14-day trend** | Daily. sign(14-day return). Long-only version: long or cash. | Crypto TSMOM: Liu & Tsyvinski (2021, RFS); Detzel et al. (2021). research/07 found 14–365-day rules all beat buy-and-hold net. |
| T04 | **Mean reversion** | 4h. z = (C−SMA20)/SD20. Long when z<−2, exit at z≥0 or after 30 bars. Mirror for shorts. | Short-horizon *reversal* exists mainly in small, illiquid coins (Fičura 2023). Large coins show weekly momentum, not reversal (research/07 §2.3). |
| T05 | **Range trading** | 4h. ADX(14)<20. Buy in the bottom 20% of the 20-bar range, sell in the top 20%. Stop at range − 0.5 ATR. | None found. |
| T06 | **Triangle breakout** | 4h. OLS lines through the last 30 highs (falling) and lows (rising), with the range contracting. Trade a close beyond a line, target the triangle height, stop at the other line. | Lo, Mamaysky & Wang (2000, JF 55(4)) automated chart patterns with kernel regression: several patterns "provide incremental information", in US stocks 1962–96. That is information, not net profit. |
| T07 | **Funding-rate fade** | Daily funding z-score over 90 days. z>2: short for 3 days. z<−2: long for 3 days. | No peer-reviewed contrarian-funding test found. The funding/carry literature (He et al. 2022; BIS WP 1087; research/07 §2.5) studies the *carry*, not the direction. |
| T08 | **Betting against the crowd** | Binance *global* long/short account ratio, percentile over 90 days. Top decile: short for 3 days. Bottom decile: long for 3 days. | None peer-reviewed. Practitioner notes only. |
| T09 | **Long-short factor basket** | Weekly. Top 100 by volume, point-in-time, delisted coins included. ½ momentum: 21-day return, top minus bottom quintile. ½ size: smallest minus largest volume quintile. Gross 1.0, 10 bp per side. | Liu, Tsyvinski & Wu (2022, JF): market, size and momentum price the cross-section. Momentum is +2.5–4.1%/week gross in 2014–18. research/07 measured about +1%/week among liquid coins. |
| T10 | **Gann angles** | Daily. From the latest *confirmed* 5-bar swing low, a rising 1×1 line with "squared" price unit u = 90-day range / 90 per day. A falling line runs from the latest swing high. Long above the up-line, short below the down-line. | **None found.** The only academic hit was an MSc thesis on Gann *swing* rules. Gann's angle scale is arbitrary (Wikipedia: placement "entirely arbitrary"). Every coder picks a different scale. That is a hidden parameter. |
| T11 | **Gann swings** | Daily 2-bar swing chart. Trend turns up when the close breaks the last swing top, and down when it breaks the last swing bottom. | Same: no peer-reviewed test. Mechanically it is a short-lookback breakout rule, i.e. trend-following. |
| T12 | **Elliott waves** | Daily. ZigZag on closes, threshold 2.5×ATR/close, pivots confirmed only after the reversal. "Wave 3" entry: low P0, high P1, higher low P2 with a 38.2–78.6% retracement, then buy the break of P1. Stop P2, target P2 + 1.618×(P1−P0). | **No peer-reviewed evidence of predictive power found.** The closest is a practitioner test (CXO Advisory) of a published Elliott service: 0.00 correlation with *future* S&P returns and 0.31 with *past* returns. Wave counts are revised after the fact, so honest backtests are rare. |
| T13 | **Smart money concepts (SMC)** | 4h. Fractal swings (2 bars each side, known 2 bars later). Break of structure (BOS), then a limit order at the last opposite candle ("order block"), stop beyond it, target 2R. | None. It is a rebranding of support/resistance and Osler-type order clustering. |
| T14 | **ICT model** | 1h. Asia range 00–08 UTC. A London/NY session sweep of the Asia low, then a bullish fair-value gap (FVG): limit order at the FVG midpoint, stop at the sweep low, 2R target, flat by 24:00. | None. Same family as SMC. |
| T15 | **Volume profile** | Prior 5 days of 1h bars give a point of control (POC) and a 70% value area. On 4h bars, re-entering the value area from below means long to the value-area high ("80% rule"), stop at the 2-bar low. | None peer-reviewed found. The Market Profile (Steidlmayer, CBOT) is a practitioner tool. |

**The general technical-analysis literature, verified:**
- **Brock, Lakonishok & LeBaron (1992, JF 47(5) 1731–1764).** Moving-average and trading-range-break rules on the Dow, 1897–1986, are "inconsistent with" random walk, AR(1), GARCH-M and EGARCH nulls. Buy signals beat sell signals.
- **Sullivan, Timmermann & White (1999, JF 54(5) 1647–1691)**, read in full via a course copy.
  - They expand to 7,846 rules and apply White's Reality Check.
  - In-sample (1897–1986) the best rule survives (p < 0.01).
  - Out of sample, **1987–1996, the best rule's Reality Check p-value is 0.154 for the BLL universe and 0.341 for the full universe.** In their words: "scant evidence that technical trading rules were of any economic value during the period 1987–1996."
- **Lo, Mamaysky & Wang (2000).** Patterns are "in the eyes of the beholder" unless automated. Automated, some carry incremental information.
- **Hudson & Urquhart (2021, Ann. OR 297)**, read in research/07: about 15,000 rules on BTC, ETH, LTC and XRP. Predictability survives data-snooping tests in-sample, but there is **"no predictability for Bitcoin in the out-of-sample period".**
- **Bailey, Borwein, López de Prado & Zhu (2014, Notices AMS 61(5) 458–471).** "High simulated performance is easily achievable after backtesting a relatively small number of alternative strategy configurations". Overfitting can make *expected* out-of-sample returns negative.

---

## 3. Part 1 — Auditing the tier list

### 3.1 The window was a bear market
Over 2024-11-01 to 2026-11-30:
- BTC went from 70,292 to 59,613 USDT (**−15%**, vol 44%, max drawdown −53%).
- ETH went from 2,519 to 1,665 (**−34%**, vol 69%, max drawdown −68%).
- A 50/50 buy-and-hold lost **25%** (Sharpe 0.01).

Strategies that could short, or that sat in cash, had an easy benchmark to beat.

### 3.2 Replication table (50/50 BTC/ETH, net of costs)

| Strategy (our mechanical version) | Post tier | Post 2y return | Ours IN LS-perp total | IN Sharpe | IN MaxDD | IN trades/yr / cost drag | Ours IN LO-spot total | OOS Sharpe LS | OOS Sharpe LO | Coinbase IN LS total |
|---|---|---|---|---|---|---|---|---|---|---|
| T01 Fake breakout 4h | S | +238% | −45% | −0.79 | −51% | 406 / 25%/yr | −70% | −0.18 | −0.96 | −36% |
| T02 Turtle 20/55 ATR | S | +332% | +15% | 0.40 | −18% | 95 / 2% | +1% | 0.76 | **0.99** | +10% |
| T10 Gann angles | S | +1,206% | +13% | 0.36 | −47% | 81 / 7% | −22% | 0.65 | 0.77 | +19% |
| T09 Long-short factor basket | A | +145% | −15% | −0.40 | −22% | ~35× NAV/yr | −92% | 0.75 | 0.50 | n/a |
| T03 14-day trend | A | +183% | **+169%** | 1.19 | −37% | 90 / 12% | +44% | 0.48 | 0.78 | +159% |
| T11 Gann swings | B | +13% | +95% | 0.91 | −55% | 20 / 4% | +38% | 0.69 | **0.94** | +61% |
| T08 Bet against crowd (L/S ratio) | B | +58% | **+58%** | 0.87 | −28% | 49 / 4% | +13% | 0.59 | 0.46 | +57% |
| T12 Elliott wave-3 | C | −3% | +21% | 0.60 | −25% | 4 / 1% | +17% | 0.50 | 0.61 | +23% |
| T04 Mean reversion 4h | C | −15% | −34% | −0.33 | −48% | 164 / 9% | −46% | −1.45 | −0.97 | −32% |
| T13 Smart money (BOS+OB) | D | −32% | −23% | −0.63 | −29% | 219 / 15% | −42% | −1.54 | −2.62 | −31% |
| T15 Volume profile (VA re-entry) | D | −48% | +8% | 0.29 | −20% | 207 / 16% | −45% | −0.30 | −0.85 | +21% |
| T05 Range trading 4h | D | −35% | −12% | −0.16 | −30% | 81 / 5% | −2% | −0.24 | −0.53 | +9% |
| T14 ICT (sweep+FVG) | F | −64% | −8% | −0.73 | −9% | 70 / 5% | −18% | −0.28 | −1.11 | −10% |
| T06 Triangle breakout 4h | F | −83% | −26% | −0.96 | −26% | 49 / 3% | −30% | −0.50 | −0.74 | −24% |
| T07 Funding-rate fade | F | −62% | −36% | −0.96 | −46% | 23 / 1% | −18% | −0.19 | 0.38 | −36% |
| *Buy & hold 50/50* | – | – | −25% | 0.01 | −60% | 0 | −25% | 0.67 | 0.67 | |
| *`crypto_trend_v1` (reference)* | – | – | – | 0.58 | – | ~11× NAV/yr | **+25%** | – | **1.19** | |

Per coin, IN window, LS-perp: 14-day trend BTC +180% / ETH +158%; bet-against-crowd BTC +85% / ETH +32%; Gann swings BTC +195% / ETH −5%.

**Out-of-sample detail, 2018-01 to 2024-10:**

| Strategy | Impl | OOS CAGR | OOS MaxDD | OOS trades/yr | OOS cost drag | SR 2018–20 | SR 2021–23 | SR 2024–26/11 |
|---|---|---|---|---|---|---|---|---|
| T01 Fake breakout 4h | LS | −16% | −79% | 384 | 22% | −0.59 | 0.27 | −0.82 |
| T01 Fake breakout 4h | LO | −34% | −95% | 182 | 40% | −1.39 | −0.60 | −1.95 |
| T02 Turtle 20/55 ATR | LS | +22% | −31% | 77 | 9% | 1.04 | 0.71 | 0.37 |
| T02 Turtle 20/55 ATR | LO | +29% | −30% | 45 | 2% | 1.18 | 0.98 | 0.35 |
| T03 14-day trend | LS | +9% | −70% | 85 | 15% | 0.70 | 0.42 | 0.74 |
| T03 14-day trend | LO | +30% | −67% | 42 | 16% | 0.88 | 0.78 | 0.59 |
| T04 Mean reversion 4h | LS | −58% | −100% | 155 | 3% | −1.71 | −1.07 | −0.70 |
| T04 Mean reversion 4h | LO | −37% | −96% | 77 | 14% | −1.17 | −0.71 | −1.05 |
| T05 Range trading 4h | LS | −9% | −50% | 77 | 4% | −0.51 | 0.02 | −0.44 |
| T05 Range trading 4h | LO | −12% | −60% | 42 | 11% | −0.85 | −0.19 | −0.28 |
| T06 Triangle breakout 4h | LS | −12% | −67% | 45 | 3% | −0.21 | −1.26 | −0.46 |
| T06 Triangle breakout 4h | LO | −12% | −60% | 24 | 6% | −0.71 | −1.00 | −0.88 |
| T07 Funding-rate fade (2019-10→) | LS | −6% | −45% | 12 | −2% | −0.56 | 0.06 | −0.75 |
| T07 Funding-rate fade (2019-10→) | LO | +4% | −14% | 6 | 2% | −0.12 | 0.36 | −0.11 |
| T08 Bet against crowd (2020-09→) | LS | +12% | −40% | 21 | 1% | (0.08) | 0.56 | 0.92 |
| T08 Bet against crowd (2020-09→) | LO | +6% | −37% | 10 | 3% | (0.84) | 0.58 | 0.35 |
| T09 Long-short factor basket | LS | +12% | −25% | weekly | 3% | 0.61 | 1.16 | −0.50 |
| T09 Long-short factor basket | LO | +4% | −92% | weekly | 14% | 0.39 | 0.85 | −1.01 |
| T10 Gann angles | LS | +24% | −63% | 80 | 17% | 1.18 | 0.29 | 0.12 |
| T10 Gann angles | LO | +26% | −54% | 40 | 15% | 1.01 | 0.63 | −0.10 |
| T11 Gann swings | LS | +27% | −72% | 22 | 14% | 1.05 | 0.21 | 0.78 |
| T11 Gann swings | LO | +46% | −59% | 11 | 4% | 1.18 | 0.70 | 0.78 |
| T12 Elliott wave-3 | LS | +11% | −53% | 4 | 1% | 1.37 | −0.13 | 0.08 |
| T12 Elliott wave-3 | LO | +10% | −23% | 2 | 1% | 1.10 | 0.25 | 0.42 |
| T13 Smart money (BOS+OB) | LS | −34% | −95% | 212 | 11% | −1.10 | −2.13 | −1.09 |
| T13 Smart money (BOS+OB) | LO | −42% | −98% | 126 | 24% | −2.54 | −2.81 | −1.95 |
| T14 ICT (sweep+FVG) | LS | −2% | −18% | 59 | 4% | −0.54 | −0.10 | −0.45 |
| T14 ICT (sweep+FVG) | LO | −6% | −39% | 30 | 8% | −0.93 | −1.33 | −1.95 |
| T15 Volume profile | LS | −11% | −60% | 188 | 12% | −0.52 | 0.01 | −0.11 |
| T15 Volume profile | LO | −19% | −77% | 99 | 23% | −0.99 | −0.82 | −2.14 |

**Gross versus net.** A few high-turnover rules have a real but tiny gross edge that costs wipe out:
- Fake breakouts earn a gross OOS Sharpe of 0.34 (+5.4%/yr) and net −0.18. Average trade +2.6 bp on BTC, win rate 28%.
- ICT earns 0.30 gross (+1.9%/yr) and −0.28 net. Average trade +11 bp, win rate 41%.

**Cross-check.** On Coinbase data every sign is the same and the magnitudes are close (last column of the main table). Exceptions: range trading (−12% → +9%) and volume profile (+8% → +21%), which are noise around zero.

### 3.3 Why one two-year, 15-strategy backtest is weak evidence
1. **Expected maximum of 15 noise strategies (simulated, `noise.py`).**
   - Setup: random long/short positions with geometric holding times, on the *actual* BTC/ETH daily path of the window, 7 bp per side. Zero skill by construction.

   | Avg holding | Leverage | Median best of 15 | 90th pct best of 15 | P(best ≥ +238%) | P(best ≥ +1,206%) | P(some strategy ≤ −60%) |
   |---|---|---|---|---|---|---|
   | 3 days | 1× | +128% | +351% | 22% | 0.3% | 99.6% |
   | 3 days | 3× | +95% | +847% | 31% | 6.4% | 100% |
   | 20 days | 1× | **+208%** | +528% | **42%** | 0.5% | 98% |
   | 20 days | 3× | **+324%** | +2,484% | **57%** | **19%** | 100% |
   | 20 days | 5× | −36% | +771% | 21% | 7.8% | 100% |

   - Gaussian version: 15 independent zero-edge strategies at 100% annual vol give a median best of +303% over two years, and a 90th percentile of +1,090%.
   - **Read:** the top two-thirds of the post (+238% to +1,206%) and its bottom tier (−62% to −83%) both look like what pure noise plus moderate leverage produces in a 69%-vol market.
2. **What +1,206% implies.**
   - 13.06× in two years is a log growth of 1.28/yr.
   - Even at full-Kelly leverage that needs a true Sharpe of about **1.6 or more**: the maximum Kelly growth is SR²/2, which is 1.12 at SR 1.5 and 2.0 at SR 2.0.
   - No crypto rule in the literature, or in research/07, has a long-sample *net* Sharpe near that. `crypto_trend_v1` has 1.06.
   - Said with trade arithmetic:
     - 50 trades/yr risking 2% each at 2:1 reward-to-risk needs a **77% win rate** (break-even is 33%).
     - At 1:1 it is impossible even at a 100% win rate.
     - 200 trades/yr risking 5% each at 2:1 needs 39%. That is a small edge at a risk level where one bad month ends the account.
3. **Look-ahead in pattern definitions (`lookahead.py`).**
   - Swing pivots, zigzags and fractals are only known *after* k more bars. Charting tools that draw them "on" the pivot bar repaint.
   - Our Gann rule using pivots known 5 days early returns **+818% (BTC) and +3,709% (ETH)** in the window, against +16% / +11% done honestly. OOS Sharpe jumps from 0.5–0.7 to 3.5–3.8.
   - Trading every swing in hindsight gives +10,525% on BTC.
   - A single "used the pivot one bar early" bug turns this rule into the post's S tier.
4. **Hidden degrees of freedom.**
   - Every discretionary method (Gann scale, Elliott thresholds, SMC "order block", ICT sessions, triangle fitting) has dozens of reasonable codings. Each is an unreported trial.
   - Fifteen strategies times unknown variants is exactly the Bailey et al. (2014) setting.
5. **Fees and leverage are unspecified.** "Fees incl." could mean maker rebates or 2 bp, and leverage is not stated.
   - Our fake-breakout rule turns over about 400 trades a year. That costs 25%/yr at 7 bp and about 40%/yr at Bitvavo's 27 bp.
   - At that turnover the fee assumption decides the sign of the result.
6. **Selection and survivorship of the post itself.** We see the 15 strategies the account chose to show, from a window it chose, on assets it chose. A single path through a single bear market can't separate "short bias in a falling market" from skill.
7. **Rank agreement.**
   - Spearman correlation between the post's returns and ours, same window: 0.37 for LS (p = 0.18) and 0.11 for LO.
   - Between the post's ranking and *our 2018–24 OOS* Sharpe ranking: 0.72 for LS and 0.60 for LO.
   - So the broad message ("trend good, pattern-trading bad") matches long-run evidence. The specific numbers and the S tier don't.
   - CSCV over our 30 tier-list configurations gives a **PBO of 0.18**. Picking the in-sample best usually still lands above median out of sample, because the trend-versus-pattern split is persistent. That is not evidence for the post's magnitudes.

### 3.4 Leverage check on Turtle and trend
- With the Turtles' 1%-of-equity-per-N sizing, average gross exposure is only 0.46× on BTC and 0.30× on ETH, even with a 4× cap (crypto's N is large).
- That capped-at-4× version made **+10%** in the window (OOS Sharpe 0.84).
- Reaching +332% would need several times the original risk per unit.
- Levering our own in-window winners shows how path-dependent the numbers are:
  - 14-day trend LS on BTC: +180% at 1×, +426% at 2×, +561% at 3×, +190% at 5×.
  - The same rule on ETH: −7% at 3× and −100% at 5×.

### 3.5 What does replicate
- **14-day trend** (+169%) and **betting against the crowd** (+58%) match the post almost exactly.
- Both are short-biased in a falling market, and both need perps.
- Out of sample (2018–24), the long-short 14-day trend's Sharpe (0.48) is *below* its long-only version (0.78). Shorting crypto lost money in the bull years.
- The window flatters short-capable rules. It is not evidence that a short leg belongs in an EU long-only bot.

### 3.6 Corrected tier list
Criteria: 2018–24 OOS net Sharpe for the 50/50 portfolio; positive in at least 2 of 3 sub-periods; implementable long-only on EU spot; literature support. "Corr" is daily correlation with `crypto_trend_v1`, using the per-coin long-only series.

| Tier | Strategy | Why |
|---|---|---|
| **S** | *(our existing `crypto_trend_v1`)* | OOS Sharpe 1.19 and full-period 1.06. +25% in the post's window while buy-and-hold lost 25%. Nothing in the list beats it. |
| **A** | Turtle 20/55 (long-only) | OOS Sharpe 0.99, positive in 3/3 sub-periods, low cost drag (2%/yr). Corr 0.65–0.73. Flat in the window (+1%). |
| **A** | Gann swings = 2-bar swing breakout (long-only) | OOS Sharpe 0.94, positive in 3/3 sub-periods. Corr 0.75–0.76. It is a trend rule with a Gann label. |
| **A−** | 14-day trend (long-only) | OOS Sharpe 0.78, 3/3. Cost drag 16%/yr at Bitvavo. Corr 0.72. |
| **B** | Gann angles (long-only) | OOS Sharpe 0.77, but −0.10 in 2024–26. The angle scale is an arbitrary hidden parameter. A trend rule in disguise. |
| **B** | Elliott wave-3 (long-only) | OOS Sharpe 0.61 from only ~2 trades a year (10 BTC trades in 9 years). Statistically meaningless. |
| **B−** | Bet against the crowd (L/S ratio) | LS OOS Sharpe 0.59, positive in every sub-period (data from 2020-09). The long-only version gives 0.46. Needs perps for the strong part. Worth watching, not trading. |
| **C** | Long-short factor basket | LS OOS Sharpe 0.75, but −0.50 in 2024–26 and −15% in the window. Needs alt shorts, and alt funding is not modelled. The long-only version lost 92% in the window. |
| **C** | Funding-rate fade | Long-only OOS Sharpe 0.38 on 6 trades a year. The LS version is negative. |
| **D** | Range trading; volume profile; triangle breakouts; ICT | All negative OOS net. ICT has a small gross edge (+11 bp per trade) eaten by costs. |
| **F** | 4h mean reversion; 4h fake breakouts; SMC | Strongly negative in every sub-period. SMC long-only has an OOS Sharpe of −2.62. Fake breakouts cost 22–40%/yr in fees. |

Biggest disagreements with the post:
- Fake breakouts move from **S → F**.
- Gann angles move from **S → B**: the +1,206% is best explained by look-ahead.
- The factor basket moves from **A → C**.
- The Turtle rules stay respectable, but as a slower, weaker cousin of what we already run.

---

## 4. Part 2 — Branching out: literature

- **Time-of-day / weekday.**
  - **Baur, Cahill, Godfrey & Liu (2019, FRL 31, 78–92)**: 15 million observations from 7 exchanges. "Time-specific anomalies in returns" that **do not persist** over time. Volume patterns are stable.
  - **Shen, Urquhart & Wang (2022)**: intraday half-hour momentum (research/07).
  - **Wen, Bouri, Xu & Zhao (2022, NAJEF 101733)**: intraday momentum and reversal (bibliographic record only; findings not read).
- **Volatility / opening-range breakout.** **Holmberg, Lönnbark & Lundström (2013, FRL 10(1) 27–33)**: an ORB rule on crude-oil futures earns returns significantly above zero (abstract only). No crypto peer-reviewed test found.
- **Investor attention.**
  - **Liu & Tsyvinski (2021, RFS 34(6))**: a 1-sd rise in Google searches for "Bitcoin" goes with +2.50% next-week BTC returns (NBER WP 24877 text as quoted in search results). The authors' VoxEU column says 1.84%. Figures differ by draft.
  - **Kristoufek (2013, Sci. Rep. 3:3415)**: price and Google Trends/Wikipedia views are strongly correlated (0.88 and 0.83), with *bidirectional* causality. Wikipedia views are cointegrated with price.
- **Stablecoins.**
  - **Griffin & Shams (2020, JF 75(4) 1913–1964)**: Tether issuance clustered after downturns and was followed by BTC rises in 2017–18. A CEPR/VoxEU rebuttal finds no systematic effect.
  - **Ante, Fiedler & Strehle (2021, FRL 41)**: 565 issuances, April 2019 to March 2020. Positive abnormal returns in ±24h; downturns in the week *before* issuance (working paper and abstract).
- **Listings.**
  - **Ante & Meyer (2021, Decisions in Economics and Finance 44(2) 957–980)**: 250 cross-listings of ICO tokens. +6.51% abnormal return on listing day, +9.97% over 7 days, larger for smaller tokens.
  - **Li, Luo, Wang & Wei (AFT 2025 extended abstract)**: positive short-run listing returns on Binance and larger ones on Coinbase.
  - Neither reports what a buyer *after* the listing day earns, which is what a bot could do.
- **DCA.** **Constantinides (1979, JFQA 14(2) 443–450)**: committing to dollar-cost averaging is dominated by more flexible policies.
- **On-chain metrics (MVRV, exchange flows).** I found **no peer-reviewed out-of-sample test**. These come from industry research. CoinMetrics exchange-flow series are labelled "flash" and are revised as new exchange addresses get tagged. Any backtest on today's vintage has **look-ahead from revisions**.
- **Halving cycle.** No credible study. With n = 3 halvings since BTC had a liquid market (2016, 2020, 2024), no test has power.

---

## 5. Part 2 — Our numbers

### 5.1 Summary table (2018-01 to 2026-11, net)

| Variant | Full CAGR | Full Sharpe | Full MaxDD | OOS Sharpe | IN total | 2018–20 | 2021–23 | 2024–26/11 | Cost drag | Corr. w/ v1 |
|---|---|---|---|---|---|---|---|---|---|---|
| **REF `crypto_trend_v1`** | +30% | **1.06** | −35% | **1.19** | +25% | 1.35 | 1.09 | 0.72 | 4% | 1.00 |
| B01 ETH/BTC rotation | +29% | 1.01 | −38% | 1.10 | +33% | 1.38 | 0.96 | 0.66 | 7% | 0.98 |
| B02 TOD-best (13–21 UTC), 27 bp | −85% | −4.51 | −100% | −4.10 | −99% | −3.42 | −4.50 | −6.10 | 91% | 0.44 |
| B02 TOD-best, 7 bp | −36% | −0.91 | −99% | −0.68 | −76% | −0.10 | −1.10 | −1.77 | 42% | 0.44 |
| B02 Weekend-only | −20% | −0.77 | −88% | −0.65 | −43% | −0.57 | −0.79 | −1.19 | 26% | 0.29 |
| B02 Weekday-only | −16% | 0.00 | −86% | 0.14 | −54% | 0.24 | −0.07 | −0.29 | 27% | 0.69 |
| B03 Trend v1 on 4h bars | +28% | 1.00 | −36% | 1.13 | +22% | 1.51 | 0.87 | 0.59 | 8% | 0.99 |
| B03 Trend 4h fast (1/3/7/14d) | −9% | −0.18 | −86% | 0.19 | −61% | 0.87 | −0.51 | −1.03 | 44% | 0.83 |
| B04 Vol breakout BTC | −29% | −0.88 | −98% | −0.51 | −76% | 0.55 | −1.62 | −2.00 | 82% | 0.39 |
| B04 Vol breakout + trend filter, BTC | −13% | −0.44 | −83% | −0.23 | −44% | 0.47 | −1.04 | −1.03 | 44% | 0.40 |
| B04 Vol breakout ETH | −20% | −0.33 | −97% | −0.06 | −71% | 0.80 | −0.78 | −1.24 | 95% | 0.40 |
| B04 Vol breakout + trend filter, ETH | +4% | 0.28 | −63% | 0.28 | +10% | 0.69 | −0.13 | 0.19 | 50% | 0.39 |
| B05 Halving + 540 days | +33% | 0.98 | −53% | 0.99 | +64% | 1.65 | 0.80 | 0.75 | 0% | 0.57 |
| B06 Wikipedia attention × momentum | +2% | 0.23 | −60% | 0.20 | +16% | 0.21 | 0.24 | 0.27 | 4% | 0.51 |
| B07a v1 with BTC halved when MVRV > 3 | +28% | 1.04 | −35% | 1.16 | +25% | 1.33 | 1.04 | 0.72 | 4% | 1.00 |
| B07b Active-address growth > 0 | +3% | 0.28 | −75% | 0.33 | −6% | 0.49 | −0.13 | 0.60 | 8% | 0.63 |
| B07c Net exchange outflow | +21% | 0.68 | −55% | 0.90 | −25% | 1.12 | 0.61 | 0.17 | 17% | 0.55 |
| B08 Stablecoin supply growth > median | +30% | 0.83 | −57% | 0.95 | +6% | 1.02 | 0.77 | 0.64 | 4% | 0.64 |
| B09 Buy new Binance listings, hold 30d | −69% | −0.57 | −100% | −0.35 | −98% | −0.08 | −0.55 | −1.05 | 4% | 0.42 |
| B12 Combo (rule picked weekend-only, 20%) | – | 0.82 | – | – | – | – | – | – | – | – |

### 5.2 Notes, edge by edge
- **ETH/BTC rotation (B01).**
  - The ETH/BTC ratio has no reliable weekly momentum. Weekly AR(1) coefficients are +0.09 (t 0.8) in 2017–20, +0.03 (t 0.3) in 2021–23 and +0.03 (t 0.4) in 2024–26.
  - Tilting the sleeves toward the stronger coin raised turnover from 11× to 18× NAV a year and cost 0.05 Sharpe. Bootstrap 90% CI of the Sharpe difference: [−0.16, +0.06].
  - It helped in the window (+33% vs +25%) because ETH lagged. **Reject.**
- **Time-of-day and weekend (B02).** Mean BTC log return per day, by UTC block:

  | Block | 2018–21 | 2022–26/11 | 2018–20 | 2021–23 | 2024–26 |
  |---|---|---|---|---|---|
  | 00–08 (Asia) | −5.8 bp (t −1.0) | −1.9 (t −0.6) | −7.0 | −2.5 | −1.2 |
  | 08–13 (Europe) | −0.3 (t −0.1) | +3.9 (t +1.7) | −1.6 | +3.0 | +4.6 |
  | 13–21 (US) | +7.2 (t +1.2) | **−2.9 (t −0.7)** | +10.1 | −1.5 | −4.0 |
  | 21–24 (late US) | +7.2 (t +1.9) | +2.3 (t +1.1) | +5.2 | +4.4 | +3.8 |

  - The pre-registered rule chose the 13–21 UTC "US session" on 2018–21 data. It **reversed sign** in 2022–26: a textbook case of Baur et al.'s "anomalies that don't persist".
  - The 21–24 UTC block is positive in every sub-period (t 1.2–1.9 each). It is post hoc, about +4 bp a day against a 54 bp round trip, so it is **not exploitable**.
  - Weekend vs weekday mean daily returns: 2018–20 +9.5 vs +17.2 bp; 2021–23 +9.2 vs +9.2; 2024–26 +6.7 vs +6.0. No effect.
  - **Reject.**
- **4-hour trend (B03).**
  - The same `crypto_trend_v1` logic on 4h bars doubles turnover (22× vs 11× NAV a year) and loses 0.06 Sharpe. 90% CI of the difference: [−0.15, +0.01].
  - A genuinely fast 4h version (1–14-day lookbacks) turns over 145× a year and loses 9%/yr.
  - Daily is the right frequency. **The engine does not need 4h bars for trend.**
- **Volatility breakout (B04).**
  - The "Larry Williams" k = 0.5 breakout worked in 2018–20 (Sharpe 0.5–0.8) and then failed.
  - Each trade-day costs 54 bp, and cost drag is 44–95%/yr.
  - Only ETH with a trend filter is marginally positive (0.28), and that is 1 of 4 variants. **Reject.**
- **Halving cycle (B05).**
  - BTC returned +2,008%, +638% and +77% in the 540 days after the 2016, 2020 and 2024 halvings.
  - The rule's Sharpe of 0.98 and its +64% in the window come from **three observations**. The 540-day length is folklore fitted to the same history, so even "OOS" here is not out of sample.
  - It can't be tested. **Exclude as a signal.**
- **Wikipedia attention (B06).**
  - The Liu-Tsyvinski attention effect does not show up after 2018 with Wikipedia data.
  - Next-week BTC return per 1-sd attention shock: +0.70% (t 0.75) in 2018–20, −0.31% (t −0.41) in 2021–23, −0.11% (t −0.22) in 2024–26.
  - The attention × momentum rule earns a Sharpe of 0.23.
  - Google Trends, the paper's actual measure, was unreachable. **Reject.**
- **On-chain (B07).**
  - Regression of next-30-day BTC log return on log MVRV: −1.95% per sd (t −0.71) in 2018–21 and −0.60% (t −0.42) in 2022–26. Sign as expected, insignificant.
  - MVRV was above 3 on only 103 days since 2018, so the MVRV cap barely changes `crypto_trend_v1`.
  - Active-address growth: nothing.
  - Exchange net outflow: Sharpe 0.68 overall, but it fades (1.12 → 0.61 → 0.17), and the series is subject to revision look-ahead. **Reject all three.**
- **Stablecoin supply (B08).**
  - Weekly regression of next-week BTC return on stablecoin supply growth: −0.15% per sd (t −0.23) in 2018–20, +0.57% (t 0.51) in 2021–23 and **+1.17% (t 2.36)** in 2024–26.
  - The timing rule makes Sharpe 0.83, below the trend rule, and is 0.64 correlated with it.
  - This is the one new signal with recent strength, which is why it is the optional paper-only tracker in §7.
- **New listings (B09).**
  - 634 Binance USDT listings, 2019-01 to 2026-08, delisted coins included.
  - Relative to BTC from the first daily close: median excess return **−21.8% over days 1–30** (mean −11.4%; only 25% beat BTC) and **−23.7% over days 30–90**.
  - The listing-day pop in the literature belongs to those who held *before* the listing. A buyer after it loses. The buy-and-hold-30-days rule lost 69%/yr.
  - **Hard exclude.** It could only work as a short, which we can't implement.
- **ETH staking as a cash/ETH leg (B10).**
  - `crypto_trend_v1` holds on average 17.4% of NAV in ETH. At Lido's ~2.4% APR that is **+0.42%/yr gross**, before the exchange's staking commission (unverified).
  - Unbonding and lock-up delays conflict with daily rebalancing.
  - **Not worth the operational and venue risk.**
- **DCA vs lump sum (B11).** 95 rolling 12-month windows, 2018–2026:
  - BTC: lump sum beat DCA in **60%** of windows (median terminal wealth 1.44 vs 1.27). DCA had the better bad case (5th percentile 0.58 vs 0.37).
  - 50/50 BTC/ETH: lump sum won 61% of the time.
  - This matches Constantinides: DCA buys a smaller downside at the price of lower expected wealth. For a user adding €100 a month, DCA is simply how contributions arrive. It is not an edge.
- **Combining with a small uncorrelated sleeve (B12).**
  - The pre-registered rule picks the best OOS Sharpe among branch-out sleeves with correlation < 0.3. Only weekend-only qualified, and it has a negative Sharpe. The combo drops to 0.82.
  - Every positive-Sharpe candidate is 0.5–1.0 correlated with `crypto_trend_v1`.
  - From Part 1, the two near-uncorrelated sleeves both need perps: the long-short factor basket (corr −0.01, LS OOS Sharpe 0.75, negative since 2024) and funding fade (corr 0.07).
  - **There is no long-only, uncorrelated, positive sleeve on offer.**

### 5.3 Multiple testing and uncertainty
- **Trials:** 79 here + ~60 in research/07 = **N ≈ 139**.
- **Deflated Sharpe at N = 139**, depending on the variance assumed for trial Sharpes:

  | Strategy (full-period SR) | null sampling sd 0.33 → SR0 0.89 | trend-family sd 0.26 → SR0 0.69 | all-trials sd 0.90 → SR0 2.39 |
  |---|---|---|---|
  | `crypto_trend_v1` (1.06) | 0.71 | 0.87 | 0.00 |
  | B07a MVRV cap (1.04) | 0.68 | 0.85 | 0.00 |
  | B01 ETH/BTC rotation (1.01) | 0.65 | 0.83 | 0.00 |
  | B03 Trend on 4h (1.00) | 0.64 | 0.83 | 0.00 |
  | B05 Halving (0.98) | 0.61 | 0.81 | 0.00 |
  | B08 Stablecoin flow (0.83) | 0.43 | 0.65 | 0.00 |

  - The all-trials column is degenerate: it is dominated by deliberately bad strategies with Sharpes down to −4.5. It is shown only as a bound.
  - **Nothing clears the 0.95 gate at this trial count, including `crypto_trend_v1`.**
  - `crypto_trend_v1` was pre-registered before this study, so its fairer count is research/07's N = 14–60 (DSR 0.94–0.97). The point is different: this study's extra trials found nothing that would justify spending more of the multiple-testing budget.
- **Bootstrap** (stationary, mean block 20 days, 1,000 draws), Sharpe minus `crypto_trend_v1`'s:
  - ETH/BTC rotation −0.05, CI [−0.16, +0.06].
  - 4h trend −0.06, CI [−0.15, +0.01].
  - Stablecoin flow −0.23, CI [−0.70, +0.23].
  - Turtle long-only 50/50 −0.22, CI [−0.63, +0.14].
  - Gann swings long-only −0.23, CI [−0.57, +0.09].
  - 14-day trend long-only −0.31, CI [−0.64, +0.02].
- **The post's window is too short to rank anything.** `crypto_trend_v1`'s Sharpe in it is 0.58, with a 90% CI of [−0.75, +1.70].

---

## 6. Risks and caveats
- **Definitions are ours.** A different coding of "fake breakout" or "Gann angle" could produce a different number. That is the core weakness of the post, and it applies to our replication too. We pre-registered one coding each and didn't tune.
- **Perp results ignore venue risk and liquidation mechanics.** The LS-perp results assume 1× notional, Binance funding and no liquidation, and the venue is not available to EU retail. Alt funding is not modelled in T09.
- **The window is a bear market**, which favours anything short-capable or mostly in cash.
- **Intrabar fills.** The stop-first convention can understate rules whose stops and targets sit close together (fake breakouts, SMC, ICT). Their gross edges are small enough that this doesn't change any verdict.
- **On-chain data are revised.** The B07 backtests use today's data vintage.

---

## 7. What to add to the bot

**Verdict: nothing new beats `crypto_trend_v1`. Add no new trading strategy.** No tested variant clears the promotion bar in `PREREGISTRATION.txt`:
- OOS Sharpe above `crypto_trend_v1`'s, or a combination that raises Sharpe with DSR ≥ 0.95.
- Positive in at least 2 of 3 sub-periods.
- Long-only spot.

The closest candidates (ETH/BTC tilt, 4h execution of the same trend rule, MVRV cap) are statistically indistinguishable from `crypto_trend_v1`, and slightly worse on point estimates and costs.

Three concrete outputs instead:

1. **Use the tier-list audit as a guard-rail in the engine's validation pipeline.**
   - Any new pattern strategy must run with confirmation-lagged pivots.
   - Add a unit test showing that a pivot at bar p is unavailable before p + k (§3.3 item 3: repainting turned +13% into ~+2,000%).
   - Report gross versus net and turnover × cost first.

2. **Optional, paper-only tracker (no capital): `crypto_stableflow_shadow_v0`.** This is not a trading spec. It exists so we can test, with untouched forward data, the one new signal that strengthened recently.

```yaml
strategy: crypto_stableflow_shadow_v0     # PAPER ONLY — never allocated capital until the promotion test passes
universe: [BTC-EUR]
data: CoinMetrics community API, SplyCur for usdt + usdc (daily); store each day's fetched vintage (no back-revision)
signal (daily, 00:05 UTC): g = ln(S_{t-1} / S_{t-29}) where S = USDT+USDC supply (1-day publication lag)
       on = g > median(g over trailing 365 days)
position: 1.0 BTC-EUR if on else cash; costs bitvavo_retail (27 bp/side), band 0
log: daily return, the signal, the data vintage hash
promotion test (pre-registered, evaluate 2028-12-31 on forward data only, from go-live):
  forward Sharpe > 0.5 AND weekly-regression t(stablecoin growth -> next-week BTC return) > 2.0 on the forward sample
  AND correlation with crypto_trend_v1 < 0.6 AND blend 0.8*v1 + 0.2*shadow beats v1 Sharpe in a stationary bootstrap with P > 0.9
kill: drop the tracker if forward Sharpe < 0 after 12 months, or if the data source changes definition
expected: backtest 2018-2026/11 Sharpe 0.83, CAGR 30%, MaxDD -57%, turnover ~12x/yr; 2024-26 weekly t = 2.36 (only sub-period significant)
```

3. **What the engine would need for 4-hour bars.** Nothing tested here justifies 4h bars; the 4h trend lost 0.06 Sharpe. If a future spec needs them, the engine needs all of the following:
   1. A bar-interval abstraction: `periods_per_year = 365 × 6 = 2190`. It must feed annualisation, EWMA half-lives (in bars), bootstrap block lengths, DSR/MinTRL and the vol target.
   2. A data adapter for 4h candles:
      - Bitvavo `/v2/{market}/candles?interval=4h` live.
      - Binance archive history for backfill.
      - Coinbase has no 4h granularity: aggregate its 1h candles at 00/04/08/12/16/20 UTC.
      - Plus gap-fill and duplicate checks.
   3. Signals on a closed 4h bar and fills at the next bar's open, with a configurable extra-lag option.
   4. A **resting-order fill model**:
      - Stop and limit orders fill intrabar at the order price, or at the open on a gap.
      - Stop-first when a stop and a target are both touched in one bar.
      - Limit fills disallow the target in the fill bar.
   5. A per-bar cost model, with turnover reporting in NAV per year.
   6. For any perp variant: 8-hour funding accrual at 00/08/16 UTC, venue-specific (a MiFID venue for EU retail), and liquidation and margin logic. This is out of scope for a long-only bot.

**Answer to "is there something better in crypto than what we run?"**
- For a long-only EU retail account at Bitvavo costs: no, not that I could find with a pre-registered test.
- The tier list's genuine signal, "trend-following beats pattern-trading", is already the core of `crypto_trend_v1`.
- Its headline numbers (+238%, +332%, +1,206%) are consistent with noise, leverage and look-ahead.

---

## 8. Files (session scratchpad; not committed)
All under `/tmp/claude-0/s/245975284587/scratchpad/research-crypto2/`:
- `PREREGISTRATION.txt`: variants T01–T15, B01–B12, protocol and promotion bar, written before any run.
- `scripts/lib.py`: data loaders, the two simulators (weight-based and trade-based with intrabar stops), stats.
- `scripts/strat.py`: the 15 mechanical tier-list strategies.
- `scripts/part1.py` and `scripts/report1.py`: Part 1 on Binance (`binance`) or Coinbase (`coinbase`).
- `scripts/part1b.py`: T09 factor basket.
- `scripts/turtle4.py`: Turtle 4× cap.
- `scripts/noise.py`: noise null, leverage arithmetic, rank correlations.
- `scripts/lookahead.py`: repainting demonstration.
- `scripts/part2.py`: B01–B09.
- `scripts/validate.py`: DSR, bootstrap, correlations, CSCV/PBO.
- `scripts/mdtables.py`: tables.
- `raw/kl/`: Binance 4h and 1h; Coinbase 1h.
- `raw/funding/`, `raw/metrics/`, `raw/ext/`: CoinMetrics, Wikipedia, DefiLlama.
- `out/`: pickled results and `tables.md`.
- Reused from research/07: the daily panel and `bt.py` in `/tmp/claude-0/s/245975284587/scratchpad/research-crypto/`.

## 9. Sources (each opened or its bibliographic record checked on 2026-12-21)
- Brock, Lakonishok & LeBaron (1992), JF 47(5) 1731–1764: https://ideas.repec.org/a/bla/jfinan/v47y1992i5p1731-64.html
- Sullivan, Timmermann & White (1999), JF 54(5) 1647–1691 (full text read): https://ideas.repec.org/a/bla/jfinan/v54y1999i5p1647-1691.html ; https://bashtage.github.io/kevinsheppard.com/files/teaching/mfe/advanced-econometrics/Sullivan_Timmermann_White.pdf
- Lo, Mamaysky & Wang (2000), JF 55(4) 1705–1765: https://ideas.repec.org/a/bla/jfinan/v55y2000i4p1705-1765.html
- Hurst, Ooi & Pedersen (2017), "A Century of Evidence on Trend-Following Investing", JPM (full text read): https://www.aqr.com/Insights/Research/Journal-Article/A-Century-of-Evidence-on-Trend-Following-Investing ; https://fairmodel.econ.yale.edu/ec439/hurst.pdf
- Hudson & Urquhart (2021), Annals of OR 297 (full text, via research/07): https://centaur.reading.ac.uk/85715/
- Osler (2003), JF 58(5) 1791–1819 (working-paper text read): https://econpapers.repec.org/RePEc:bla:jfinan:v:58:y:2003:i:5:p:1791-1819 ; https://www.newyorkfed.org/medialibrary/media/research/staff_reports/sr125.pdf
- Osler, "Stop-loss orders and price cascades in currency markets", FRBNY Staff Report 150 (journal version 2005, pages unverified): https://www.newyorkfed.org/research/staff_reports/sr150
- Faith, *The Original Turtle Trading Rules* (2003). Parameters verified only via secondary summaries: http://www.turtletrader.com/rules/ ; https://www.mql5.com/en/forum/513829
- Bailey, Borwein, López de Prado & Zhu (2014), Notices AMS 61(5): https://scholarworks.wmich.edu/math_pubs/40/
- Liu & Tsyvinski (2021), RFS 34(6) 2689–2727: https://www.nber.org/papers/w24877 ; VoxEU column: https://cepr.org/voxeu/columns/risks-and-returns-cryptocurrencies
- Liu, Tsyvinski & Wu (2022), JF 77(2) (via research/07)
- Baur, Cahill, Godfrey & Liu (2019), FRL 31, 78–92: https://ideas.repec.org/a/eee/finlet/v31y2019icp78-92.html
- Wen, Bouri, Xu & Zhao (2022), NAJEF, 101733 (record only): https://www.econbiz.de/Record/intraday-return-predictability-in-the-cryptocurrency-markets-momentum-reversal-or-both/10013534113
- Holmberg, Lönnbark & Lundström (2013), FRL 10(1) 27–33: https://ideas.repec.org/a/eee/finlet/v10y2013i1p27-33.html
- Kristoufek (2013), Sci. Rep. 3:3415: https://pmc.ncbi.nlm.nih.gov/articles/PMC3849639
- Griffin & Shams (2020), JF 75(4) 1913–1964: https://econpapers.repec.org/RePEc:bla:jfinan:v:75:y:2020:i:4:p:1913-1964 ; rebuttal: https://cepr.org/voxeu/columns/stable-coins-dont-inflate-crypto-markets
- Ante, Fiedler & Strehle (2021), FRL 41: https://ideas.repec.org/a/eee/finlet/v41y2021ics1544612320316810.html
- Ante & Meyer (2021), Decisions in Economics and Finance 44(2) 957–980: https://ideas.repec.org/a/spr/decfin/v44y2021i2d10.1007_s10203-021-00323-0.html
- Li, Luo, Wang & Wei, "Cryptocurrency Exchange Listings", AFT 2025 (LIPIcs vol. 354): https://drops.dagstuhl.de/storage/00lipics/lipics-vol354-aft2025/html/LIPIcs.AFT.2025.11/LIPIcs.AFT.2025.11.html
- Constantinides (1979), JFQA 14(2) 443–450: https://ideas.repec.org/a/cup/jfinqa/v14y1979i02p443-450_00.html
- Elliott wave evidence (practitioner, not peer-reviewed): https://www.cxoadvisory.com/technical-trading/review-of-tony-caldaros-objective-elliott-wave-outlooks
- Gann angles, arbitrary scale: https://en.wikipedia.org/wiki/Gann_angles ; Gann swing MSc thesis: https://www.bracil.net/finance/papers/CCFEA-MSc/Fu-Trading-MSc2011.pdf
- Data: https://data.binance.vision/ ; https://api.exchange.coinbase.com ; https://community-api.coinmetrics.io/v4 ; https://wikimedia.org/api/rest_v1/ ; https://eth-api.lido.fi/v1/protocol/steth/apr/sma

**Unverified items (flagged).**
- The post itself, which I couldn't locate.
- The Turtle rule parameters (secondary sources only).
- Osler 2005's journal pages.
- Liu-Tsyvinski's exact published coefficient.
- Wen et al.'s findings.
- The Holmberg et al., Ante et al. and Li et al. full texts (abstracts and extended abstracts only).
- Bitvavo's staking commission.
