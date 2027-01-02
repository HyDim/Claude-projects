# 16: Crypto trend with the S&P 500 fund as the parking place

*2026-12-22. Research, not investment advice. Section 1 was written before the combined strategy was run.*

## 1. Pre-registration

**Question.** Can an account of at most €300 beat an S&P 500 fund at medium risk by holding BTC and ETH only while `crypto_trend_v1` says so, and the S&P 500 fund (SXR8) with everything else, instead of leaving that money in cash?

**What was already known.** Both parts have been tested alone (research/07, NOTES). A fixed 80/20 mix of the S&P 500 fund and the trend strategy gained nothing after 2022. So this is not a clean test: the parts were chosen with their history known. About 200 crypto trials came before it.

**Signal.** Exactly `crypto_trend_v1`, no constant changed: weight w per coin from ten trend votes and the 50% volatility cap. Crypto share = cap × w, and the rest is SXR8.

**Timing.** The signal uses the crypto close at 00:00 UTC before a Xetra trading day. The trade is priced at that Xetra day's close, a full day later. Trades happen on Xetra days only, and only when a target differs from the holding by 5% of the account.

**Costs.** Crypto through exchange-traded products on Xetra: 0.20% of every trade and 1.5% a year. SXR8: 0.05% of every trade. A second run uses 0.40% per crypto trade.

**Trials.**

| # | Rule |
|---|---|
| V1 (main) | crypto at most 50% of the account, rest SXR8 |
| V2 | crypto at most 30%, rest SXR8 |
| V3 | crypto at most 100%, rest SXR8 |
| V4 (control) | crypto at most 50%, rest cash |
| V5 (control) | fixed BTC/ETH share equal to V1's average crypto share, rest SXR8, reset each January |

**Period.** 2018-01-02 to 2026-12-17. Sub-periods 2018–19, 2020–21, 2022–23, 2024–26.

**Pass bar for V1.** All must hold:
1. At least 2 points a year above SXR8 over the full period.
2. Ahead of SXR8 in at least 3 of the 4 sub-periods.
3. Ahead of SXR8 from January 2022 on.
4. Worst drop no deeper than −40% (this is what "medium risk" means here).
5. A higher Sharpe than V5. Otherwise the timing adds nothing and a fixed slice would do.

The 90% block-bootstrap interval for the yearly difference is reported next to the verdict.

## 2. Results

A Python copy of `crypto_trend_v1` reproduces the Rust engine from 2018 (25.6% a year, Sharpe 0.96, worst drop −35.8%), so the signal is the same one.

| | Yearly return | Sharpe | Worst drop | Average in crypto | 2018–19 | 2020–21 | 2022–23 | 2024–26 | From 2022 |
|---|---|---|---|---|---|---|---|---|---|
| **V1, at most 50%** | 23.1% | 1.05 | −37.6% | 20% | 10.8% | 75.4% | 0.5% | 19.1% | 11.2% |
| V2, at most 30% | 19.4% | 1.04 | −35.8% | 12% | 15.1% | 48.8% | 1.5% | 17.6% | 10.9% |
| V3, at most 100% | 29.2% | 0.94 | −45.1% | 41% | 6.0% | 148.1% | −3.3% | 15.6% | 7.6% |
| V4, 50% and cash | 11.7% | 0.82 | −21.2% | 21% | −1.6% | 50.5% | 0.1% | 7.1% | 4.2% |
| V5, fixed 20% | 22.2% | 0.97 | −37.6% | 22% | 6.3% | 83.2% | 3.4% | 14.2% | 9.7% |
| SXR8 | 14.5% | 0.89 | −33.8% | 0% | 15.8% | 22.6% | 2.4% | 17.0% | 10.9% |

With 0.40% per crypto trade, V1 made 22.4% a year, and 10.5% from 2022.

| Pass bar for V1 | Result |
|---|---|
| 1. At least 2 points above SXR8 | yes, 8.6 points |
| 2. Ahead in 3 of 4 sub-periods | **no, 2 of 4** |
| 3. Ahead from 2022 | yes, by 0.3 points; no with the dearer costs |
| 4. Worst drop within −40% | yes |
| 5. Better Sharpe than a fixed slice | yes, 1.05 against 0.97 |

**Verdict: fail.** Most of the lead comes from 2020–21. The 90% interval for the yearly difference is −1.8 to +20.6 points over the full period and −9.3 to +11.5 from 2022.

**What €300 became after one year** (every start day; the windows overlap)

| | Worst | 1 in 10 worse than | Middle | 1 in 10 better than | Losing starts | Middle, starts since 2022 |
|---|---|---|---|---|---|---|
| V1 | −€78 | −€14 | +€57 | +€293 | 19% | +€38 |
| SXR8 | −€47 | +€1 | +€39 | +€100 | 10% | +€41 |

## 3. Limits

- V1 places about 45 orders a year. Prices are BTC-EUR and ETH-EUR closes, not real product quotes.
- Whether Trading 212's EU entity offers BTC and ETH products on Xetra, and at what fee, was seen only in forum posts.
- On 21 December 2026 the V1 target was 0% BTC and 4% ETH.
- Five more trials on top of about 200 in crypto. The deflated Sharpe was not recomputed.
