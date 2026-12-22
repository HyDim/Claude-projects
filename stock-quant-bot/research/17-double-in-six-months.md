# 17: Can €300 be doubled in six months?

*2026-12-22. Research, not investment advice. Only public, legally disclosed information was used.*

## Verdict

**No repeatable edge was found that doubles the money.** Seven separate searches ran about 280 tests. A few rules beat similar stocks by a small amount, and the two best looking ones mostly fell apart when a fresh reviewer attacked them.

Every way of raising the chance of a double also raised the chance of a large loss.

## What was searched

Returns are for about six months, after estimated costs. "Similar" means stocks with similar price, trading volume and volatility on the same day.

| Search | Best result | Doubled | Similar stocks doubled | Verdict |
|---|---|---|---|---|
| Patterns before a double (20 rules, 3 models) | Up 50%+, near its high, in a hot industry | 7.3%; 8.1% halved | n/a | None. Negative in 2010–19 |
| Insider buying outside the S&P 500 | 3+ insiders within 30 days | 4.6% | 4.7% | None for doubling |
| Company events and biotech | Biotech below net cash | 16% | 13% of biotechs | Weak, see below |
| Shortages and booms | Order backlog growing much faster than sales | 4.4% | 1.4% | Weak, 91 cases |
| Unusual public data | Taiwanese record monthly sales, up 50%+ | 4.5% | 1.8% of all Taiwanese stocks | Weak, impractical |
| Small-account offers | Kraken and Lightyear sign-up bonuses | 0% | n/a | About €26, once |
| Leverage | S&P 500 call spread at half its width | 47–61% | n/a | A coin flip that depends on a rising market |

## Base rates

US stocks at $1 or more, trading $1m+ a day, December 2024 to May 2026 (recomputed separately):

| | Doubled at the end | Touched double | Lost half |
|---|---|---|---|
| All | 3.3% | 6.3% | 5.2% |
| Calmest fifth | 0.0% | 0.2% | 0.3% |
| Wildest fifth | 9.1% | 19.0% | 19.1% |

These rows cover 73,160 pairs of a stock and a month-end, December 2024 to May 2026.

This was a strong period. In most years from 2010 to 2024 only 0.4–1.6% doubled.

## Single insider purchases, 2025 onwards

The table above has clusters of three or more insiders. The coordinator also rechecked every clean purchase by an officer or director from January 2025, bought the day after the filing or later and held six months, before costs. Each was compared with the 20 stocks closest in price, trading volume and volatility on the same day.

| | Insider purchases (1,391) | Similar stocks |
|---|---|---|
| Average gain | 12.8% | 12.8% |
| Doubled | 6.3% | 5.8% |
| Lost half | 8.2% | 10.1% |

The average difference was 0.1 points, with a likely range from −4.2 to +4.1.

## The two leads that were attacked

| | Claimed edge, 2025–26 | Reviewer's figure | Coordinator's recheck |
|---|---|---|---|
| Small company up 20+ points on results | +9.8 points | +0.8 (−7 to +8) | +3 to +6 |
| Biotech below net cash, against biotechs | +10.6 points | +4.4 (−14 to +25) | +8 to +9, against all similar stocks |

- **Unfair matching.** Volatility was measured after the jump, so calm companies were compared with wild ones. The coordinator's first check had the same fault.
- **A few winners.** Without the best five trades both edges are about zero or negative.
- **Direction didn't matter.** Stocks that fell 20% on results did about as well as those that rose.
- Five names at once doubled the account 2–3% of the time in 2025–26.

## The coin flip

An S&P 500 call spread bought at half its width pays double if the index ends above the upper strike and nothing below the lower one.

- Model, all history: full win 61%, lost half or more 37%, average 1.24 times the stake. With a weaker stock market: 47% and 0.99.
- 77 real spreads held about 52 days: full win 48%, average 1.11 (90% interval 0.90 to 1.33). Not a proven profit.
- From 2001 to 2009 the average was 0.94.
- One lot costs about $250, so €300 becomes about €510 after tax or about €60. It does not reach €600.
- The coordinator's simpler model gave a 70% win rate. It was not checked against real option prices, so the lower figures are used.

## Avoid

- Holding a small biotech through its FDA date: 50 cases, 20% lost half or more in 8 sessions, none doubled.
- Recent reverse splits: 42% halved. Stocks already down 80%, one-day spikes, volume surges and firms listed for 1–3 years also did badly.
- Stocks moving from over-the-counter to a main exchange: median −35%.
- New activist 13D stakes in general: 3.4 points behind similar stocks.
- Airdrops: the median drop paid the bottom 90% of claimers about $35, not counting those who got nothing.

## Worth following on paper

1. **Backlog growth.** Next company reports: late January to early March 2027.
2. **Biotech below net cash.** Next 10-K season: 24 February to 26 March 2027.
3. **Crypto trend plus the S&P 500 fund** (`research/16`), already in the dashboard.

Drop any of them that trails similar stocks after 50 trades or two seasons.

## Limits

- The free price file lacks most companies that vanished before late 2024, so earlier results are too rosy.
- The cleaner period holds about three independent half-years. It can rule out a large edge, not a small one.
- With about 280 tests, several good looking results are expected from luck alone.
- The price file misses many reverse splits, which create false jumps. Affected days were corrected or removed in the events study.
- Broker rules for options, and which small shares Trading 212 lists, are not confirmed.
- One helper fetched a page from Taiwan's MOPS site and one ClinicalTrials.gov API result before reading that robots.txt bars it. Neither was used.

## Main sources

- [SEC EDGAR](https://www.sec.gov/edgar), including the quarterly insider data sets
- [BLS producer prices](https://download.bls.gov/pub/time.series/pc/)
- [SEC study of small-company liquidity](https://www.sec.gov/files/marketstructure/research/small_cap_liquidity.pdf)
- [Bitquery on 2026 airdrops](https://bitquery.io/investigations/crypto-airdrops-2026)
- [Kraken bonus rules](https://www.kraken.com/eu-deposit-trade-bonus-rules) and [Lightyear promotion terms](https://lightyear.com/en-eu/signup-promotion-terms)
- Option quotes: DoltHub `post-no-preference/options` (CC BY-SA 4.0)
- Taiwan prices and monthly revenue: TWSE and FinMind
