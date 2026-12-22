# 11 — Memecoins: is there a systematic long-only strategy worth building?

Researcher brief, written 2026-12-22. The question: is there any systematic, long-only memecoin strategy that an EU retail trader can run, that beats the S&P 500 in EUR (SXR8) after every cost, and that adds something to `crypto_trend_v1` (research/07)? This file uses the published evidence and our own backtests on a Binance universe that keeps delisted symbols. It follows research/07 (crypto) and research/10 (crypto branch-out), and it adds its trials to their count.

**How to read this.**
- Literature figures are as the authors report them. Each reference is marked **[full text]**, **[abstract]** or **[secondary]** for what I actually opened (§11).
- "Our numbers" come from my own Python replication. The pre-registration (§3) was written before any memecoin price series was loaded. Scripts and data are listed in §10.
- Returns are in **EUR**. Binance prices are in USDT and were converted with the daily EURUSD rate, assuming USDT = USD (§3).
- Crypto Sharpe ratios are annualised with √365 and SXR8's with √252, both against zero. Cash earns 0%.
- Full sample: **2019-07-05 to 2026-11-30.** It starts on DOGE's first Binance close. Sub-periods are S1 2019-07 to 2021 (mania), S2 2022 (bust) and S3 2023 to 2026-11.

**Bottom line: no. Build nothing.** Of 29 pre-registered trials, none clears the bar.
- **Buy-and-hold meme baskets beat the S&P 500 on CAGR, but only because of one year.**
  - The equal-weight basket made +54.5%/yr against SXR8's +14.7%. Its Sharpe was 0.75 against 0.89, and it fell −92% from peak to trough.
  - All of the gain comes from DOGE and SHIB in 2021 (+15,000% that year). From 2022 to 2026-11 the basket returned −30%/yr.
  - It lost money in 2022, 2023–26 as a whole, 2025 and 2026.
- **Trend-following on each memecoin** (the `crypto_trend_v1` rule, vol-scaled) is the best family. It still fails.
  - The three versions made 22–32%/yr with a Sharpe of 0.78–0.84 and a max drawdown of −28% to −37%.
  - They beat SXR8 on CAGR but **not on Sharpe**. They lose to it in 2023–26, the only period with a real meme universe (6 to 40 coins).
  - Since 2022 the best version returned +10.7%/yr against SXR8's +11.1%.
  - Their Sharpe is exactly what the best of 29 zero-skill random timers on the same coins produces: median 0.84, P = 0.50.
- **Buying after a Binance listing loses.** This held at every entry delay and holding period we tested.
  - Median excess return over BTC after day-1 entry on 23 spot listings: −8% (7 days), −18% (30 days) and −46% (90 days).
  - 55 perp listings give the same picture.
  - The listing pop belongs to holders *before* the listing. This replicates research/10's B09 result for memecoins specifically.
- **Attention breakouts** (a 7-day high on at least 2× volume) made +11%/yr at a Sharpe of 0.45 with a −72% drawdown. A cost drag of 9%/yr eats most of the gross edge. At Kraken costs the CAGR is −2%/yr.
- **A 10–20% meme sleeve inside `crypto_trend_v1`** does not clear the bar.
  - The trend-sleeve version raises Sharpe from 0.99 to **1.03–1.05** and cuts max drawdown from −37% to −32%. CAGR is unchanged at 27%. The bootstrap gives P(gain > 0) = 0.82–0.85, short of the 0.90 bar.
  - The buy-and-hold-sleeve version raises Sharpe to 1.07 only through the 2021 DOGE year, and it *lowers* Sharpe after 2022.
  - Nothing has DSR above 0.95 at N = 168 trials: the best value is 0.87, and that is under the most lenient assumption.
- **Survivorship cannot be fixed with exchange data, and the real bias makes things worse.**
  - None of the 55 Binance-listed memecoins in our universe has been delisted, so the survivors-only rerun is identical.
  - The selection happens *before* listing. Binance lists the few memes that survived, after they pumped.
  - On-chain base rates are brutal:
    - 62% of 2021 BSC meme tokens were rug pulls.
    - 0.2–2% of pump.fun launches "graduate" to a DEX.
    - 76% of new Solana DEX tokens in H1 2025 were flagged as rug pulls.
    - 11.6 million tokens stopped trading in 2025 alone.
  - A truly unfiltered universe would look worse than ours.

---

## 1. Question

Can a daily-bar, long-only memecoin rule that EU retail can run at Bitvavo or Kraken costs:
- (a) beat SXR8 on CAGR **and** Sharpe, over the full sample and in most sub-periods,
- (b) improve `crypto_trend_v1` when added as a sleeve, and
- (c) survive deflation for all trials run so far (DSR > 0.95)?

What do papers say about memecoin returns, attention, listings and lifecycles?

---

## 2. Literature: what is known about memecoins

### 2.1 What memecoins are, how they live and die

| Study | Sample | Finding (effect size) | Net of costs? Survivorship-free? | Opened |
|---|---|---|---|---|
| **Li, Shin, Sun & Wang (2023), "The Dark Side of DeFi: Evidence from Meme Tokens"** (AEA 2023 / CICF 2023 working paper) | 311,354 meme tokens on Binance Smart Chain, Sep 2020 to Dec 2021, $30bn+ volume. Meme status defined by 500+ name keywords (doge, floki, shiba, baby, moon...). | **62% of tokens: investors are victims of a rug pull.** Median 30-day volume is $170 (mean $56,503). 96% of the first month's volume trades in the first 2 days. The top 5% of tokens stop trading within 2 days, the top 1% within 2 weeks. Mean first-day log return is negative; the 75th percentile is above +50%. Returns co-move within a meme "style". A 1-sd style return predicts 3.4–4.4% more new rug pulls. Musk's DOGE tweets raised the price, volume and issuance of "doge" tokens by more than 10%, 40% and 20% relative to other memes. | Gross. On-chain universe, includes dead tokens. | [full text] |
| **Mongardini & Mei (2025, rev. 2026), "A Midsummer Meme's Dream"**, arXiv 2507.01963 | 34,988 meme tokens on Ethereum, BSC, Solana and Base; 3-month longitudinal panel | **82.8% of tokens with returns > 100% show artificial growth** (wash trading, liquidity-pool price inflation). 17,000+ victim addresses, $9.3m realised losses. | n/a | [abstract] |
| **Chen et al. (2026), "From Hype to Collapse: Rug Pulls on Solana"**, arXiv 2603.24625 | 100,063 new tokens on Orca, Raydium and Meteora, H1 2025 | **76,469 (76.4%) flagged as rug pulls.** Manual audit false-positive rate 0.26%. "Extremely short lifecycles." | n/a | [abstract] |
| **Kamat (2026), "Pump.fun Graduation Regime Windows"**, arXiv 2607.02823 (single-author preprint) | 832,941 pump.fun launches, 2026-05-08 to 06-10 | **Graduation rate 0.198%** (95% CI 0.189–0.208%), against 0.63% reported by Marino et al. for Sep–Oct 2025. Launches advertising Telegram graduate at 1.49% against 0.17% without. | n/a | [abstract]; Marino et al. not opened |
| **Mancino (2025), "The Memecoin Phenomenon"**, arXiv 2512.11850 (IEEE ISCC 2025) | pump.fun, Q4 2024 | pump.fun minted up to 71% of all Solana tokens. **Fewer than 2% of tokens reach a major DEX.** | n/a | [abstract] |
| **CoinGecko (2025/26) token-failure report** | Tokens that once traded on GeckoTerminal | 11.6 million tokens stopped trading in 2025 (7.7 million in Q4 alone), against 1.3 million in 2024 and 2,584 in 2021. Headline: 53% of all tokens listed since 2021 are dead. Analysts attribute the surge to launchpads such as pump.fun. | n/a | [secondary]: Cointelegraph; the CoinGecko page returned 403 |
| **Shin, Sun & Wang (2026), "Meme-Driven Gamification"** (working paper, Jan 2026) | Wallet-level Solana data around the BONK airdrop (Dec 2022 to Jan 2023); 115 meme-coin exchange listings | Airdrop recipients trade about 80% more, move to riskier tokens, and **earn 0.27–0.63 pp lower 7–14-day returns** than matched controls. Meme exposure spreads to correlated tokens. | Behavioural, not a strategy | [full text] |

**Read.** The memecoin "universe" in the economic sense is millions of tokens, almost all of them short-lived, many fraudulent. The coins a retail trader can buy on a MiCA exchange are the top sliver that survived long enough to be listed. Every listed-coin backtest, ours included, is conditioned on that survival.

### 2.2 Attention, social media and Musk

| Study | Sample | Finding | Usable by a daily bot? | Opened |
|---|---|---|---|---|
| **Ante (2023), "How Elon Musk's Twitter activity moves cryptocurrency markets"**, *Technological Forecasting & Social Change* 186 | 47 crypto-related Musk tweets | Significant positive abnormal returns and volume after the events. **On average, price effects are significant only for Dogecoin tweets.** Single tweets moved BTC by +16.9% / −11.8%. The earlier SSRN draft (6 events) reported up to +17.3% for DOGE. | No: effects play out within minutes to hours, and tweets are not forecastable | [abstract] |
| **Liu & Tsyvinski (2021, RFS)**: Google-search attention predicts BTC returns | BTC, 2011–2018 | Discussed in research/07 and /10. Our Wikipedia replication found **no effect after 2018**. | Rejected in research/10 (B06) | via research/07 and /10 |
| Practitioner coverage of Robinhood meme listings (PEPE Nov 2024 +30–40% within 24h; WIF Robinhood EU Mar 2024 ~+30%; TRUMP Jan 2025 $45 → $61 in two hours; PENGU/POPCAT/PNUT rallies that "faded quickly") | Selected single events | Same-day pops that fade | No: no controlled study found | [secondary] (The Block, AMBCrypto) |
| **Xu & Livshits (2019), USENIX Security**: Telegram pump-and-dumps | 412 pumps, Jun 2018 to Feb 2019 | A model predicting which coin will be pumped reportedly returned up to 60% in 2.5 months on small stakes | No: needs minute-level execution on illiquid exchanges | [abstract] |

I found **no peer-reviewed paper that tests a systematic, long-only, net-of-cost memecoin strategy** (trend, momentum, basket or listing) on a survivorship-free sample. The memecoin literature is about fraud, attention and behaviour. Several ResearchGate preprints report meme-portfolio results, but I couldn't open them (HTTP 403), so they aren't used:
- "An Empirical Analysis of Meme Coin Performance 2025–2026": per the search snippet, an equal-weight meme portfolio made −78.7% and underperformed BTC, the S&P 500 and gold.
- "Beyond the Hype".
- "The Risk-Return Paradox of Meme Coins".

### 2.3 Exchange listings (the "Coinbase effect")

| Study | Sample | Announcement / listing effect | After listing | Opened |
|---|---|---|---|---|
| **Ante (2019), "Market Reaction to Exchange Listings of Cryptocurrencies"**, BRL WP 3 | 327 listings, 180 coins, 22 exchanges | CAAR **+5.7% on day 0** and +9.2% over (−3, +3). **Binance (n = 45): +14.7% on day 0, +17.5% over (−3, +3).** | **Binance +1 to +3: −6.3%.** All exchanges, +1 to +2: −1.7% (t −2.4). | [full text] |
| Ante & Meyer (2021), *Decisions in Economics and Finance* 44(2) | 250 cross-listings of ICO tokens | +6.51% on listing day, +9.97% over 7 days | not reported | via research/10 [abstract] |
| **Li, Luo, Wang & Wei, "Cryptocurrency Exchange Listings"**, AFT 2025 | Coinbase vs Binance, extended to 80 exchanges | Positive short-run abnormal returns on both, significantly larger for Coinbase | not reported | [abstract] |
| Coin Metrics (2020) on Coinbase listings | 16 Coinbase Pro listings | Average/median −1% to +14% over a ±10-day window; median 10-day post-launch +4%; 6 of 16 negative | mixed | [secondary] (Cointelegraph) |
| Messari (2021): "Coinbase effect" | Coinbase listings 2018–21 | Average +91% in 5 days, range −32% to +645% | not reported | [secondary] (search snippet; the article returned 503) |
| RockawayX (2025), Binance / Bybit / MEXC 2024 listings | All 2024 USDT listings | Binance: bullish on days 1–2, **fades to about zero by day 7 and over 30 days**. MEXC: gradual decline. 30- and 60-day difference-in-differences not significant. | fade / decline | [full text], but the charts are images |

**Read.** The money in listings is made before and on the announcement day, by people who already hold the coin or know the listing is coming. From the first close after listing, returns are flat to negative. No study I found reports a positive drift for someone who buys after the listing.

---

## 3. Pre-registration (written before any memecoin return was computed)

The full text is in `PREREGISTRATION.txt` (§10). Before writing it I had seen only symbol lists, one order-book snapshot and the literature. Four clarifications (C1–C4) were added while coding, before any result existed.

**Hypotheses.**
- H1: a meme basket beats SXR8.
- H2: per-coin trend beats SXR8 and meme buy-and-hold.
- H3: buying N days after a Binance listing and holding H days is profitable.
- H4: attention breakouts are profitable.
- H5: a 10–20% meme sleeve improves `crypto_trend_v1`.
- **Prior, stated in writing:** H1 false, H3 false, H2 possible only in mania years, H5 unlikely after costs.

**Universe rule (knowable at launch).**
- A token is a memecoin if its identity *at issuance* is an internet meme, animal, celebrity or joke with no claim of protocol utility. That is fixed on day one, so membership never uses future information.
- **STRICT, Binance spot (23):**
  - DOGE, SHIB, PEPE, FLOKI, BONK, WIF, BOME, MEME
  - 1000SATS, 1000CAT, 1000CHEEMS, 1MBABYDOGE
  - TURBO, NEIRO, DOGS, PNUT, ACT, PENGU, TRUMP
  - BANANAS31, MUBARAK, TST, GIGGLE
- **STRICT, perp-only (32):**
  - BRETT, POPCAT, MEW, MOG, SPX, FARTCOIN, MOODENG, GOAT
  - CHILLGUY, HIPPO, BAN, MELANIA, PONKE, SLERF, MYRO, RATS
  - WHY, BOB, VINE, DJT, TOSHI, WEN, NEIROETH, BROCCOLI714
  - BROCCOLIF3B, USELESS, JELLYJELLY
  - five 2025–26 BNB-chain Chinese-name memes
  - For these, Binance USDⓈ-M perpetual closes are the price proxy.
- **BROAD** adds ambiguous cases: PEOPLE (DAO), DEGEN, AI-agent tokens (PIPPIN, AI16Z, ZEREBRO, GRIFFAIN, SWARMS, AVAAI) and PUMP (a platform token).
- **Data:**
  - Source: the `data.binance.vision` daily archive, which keeps delisted symbols.
  - Splice rule: a day's return uses spot when spot closes exist on both days, otherwise the perp; no return is computed across a gap.
- **Eligibility for baskets and signals on day t:** at least 30 days of history and a 30-day median quote volume of at least $1m.
- **Delisted coins:** liquidated at the last close, with costs.

**Currency.** r_EUR = (1 + r_USDT) × EURUSD(t−1) / EURUSD(t) − 1, using the Yahoo EURUSD=X close forward-filled over weekends. This **assumes USDT = USD** (USDT's 2022–23 wobbles were < 1%). `crypto_trend_v1` uses Coinbase EUR candles, as specified in research/07.

**Benchmark.** SXR8.DE (iShares Core S&P 500, accumulating, EUR) total return. It is held from the start and its 3 bp one-off cost is ignored.

**Costs per side** (Bitvavo EUR order books, 2026-12-22 04:34 UTC, €1k market buy, plus a margin for stress and crashes):

| Coin group | Taker | Spread + impact (measured) | Modelled | Total per side |
|---|---|---|---|---|
| DOGE, SHIB, PEPE | 25 bp | 2–3 bp | 10 bp | **35 bp** |
| All other memes | 25 bp | median ~13 bp, tail to 1,200 bp | 30 bp | **55 bp** |
| BTC, ETH (`crypto_trend_v1`) | 25 bp | ≤ 1 bp | 2 bp | 27 bp |
| Stress (D5, D6) | 80 bp (Kraken tier 1) | 2× modelled | | 100 / 140 bp |

**Timing.** The signal uses the 00:00 UTC close of day t, fills at that print and earns r(t+1).

**Trials (29).**

| ID | Rule |
|---|---|
| M01 | Buy-and-hold DOGE |
| M02 | Equal-weight basket of eligible memes, rebalanced monthly |
| M03 | Volume-weighted basket (30-day median quote volume, cap 40%), monthly |
| M04 | Equal-weight top 5 by volume, monthly |
| M05 | Trend per coin: the `crypto_trend_v1` score (slow and fast votes; needs 365 days of history) × min(1, 50% / EWMA vol). Each eligible coin gets 1/N of capital. Daily, with band 0.10 × (1/N). |
| M06 | As M05 but fast votes only (7/14/28/56 days + SMA50; needs 56 days) |
| M07 | The `crypto_trend_v1` rule on DOGE alone |
| M08a–i | Buy at the close N ∈ {1, 7, 30} days after the first Binance **spot** close, hold H ∈ {7, 30, 90} days. 1/10 NAV per position, at most 10 open, the rest in cash. |
| M08j | As M08 with the first **perp** listing date, N = 1, H = 30 |
| M09a / b | Breakout: close > the prior 7-day high AND quote volume > 2× its 30-day median. Buy, hold 7 / 28 days, 1/10 NAV each, at most 10 open. |
| M10a–d | `crypto_trend_v1` plus a meme sleeve, rebalanced monthly: 90/10 and 80/20 with M05; 90/10 and 80/20 with M02 |
| D1–D2 | Survivors-only reruns of M02 and M05 |
| D3–D4 | BROAD-list reruns of M02 and M05 |
| D5–D6 | Cost stress on M05 and M09a |

**Promotion bar.** BUILD requires all three of:
- Beat SXR8 on CAGR **and** Sharpe after costs over the full sample **and** in at least 2 of 3 sub-periods.
- As a 10–20% sleeve, raise `crypto_trend_v1`'s Sharpe with bootstrap P > 0.9.
- **DSR > 0.95 at N = 139 + 29 = 168.**

PAPER ONLY means passing the first leg but not the others. Otherwise EXCLUDE.

---

## 4. Data checks
- **Universe size:** 55 STRICT coins.
  - Before mid-2020, DOGE's Binance USDT volume was below the $1m filter (about $0.25–0.4m/day; DOGE traded mostly against BTC then). So the eligible universe at each year-end is:

  | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026-11 |
  |---|---|---|---|---|---|---|
  | 1 | 2 | 2 | 6 | 32 | 40 | 22 |

  - **S1 and S2 are effectively DOGE (plus SHIB from mid-2021).** Only S3 tests "memecoins" as a class.
  - The fall from 40 to 22 eligible coins in 2026 is volume dying away, not delistings.
- **Delistings: zero.** All 55 STRICT coins still traded on 2026-11-30, and none has an internal gap. Binance has listed memes late and rarely delisted them. The survivorship problem sits upstream of Binance (§6).
- **Reproduction:** our `crypto_trend_v1` on Coinbase EUR data, 2017-07 to 2026-11, gives **CAGR 31.6%, Sharpe 1.12, MaxDD −37.2%**. That matches research/07 §8.1 exactly.
- **Order books (§3 and §9):** at €1k, DOGE, SHIB and PEPE cost 2–3 bp beyond the fee. Most mid-cap memes cost 5–30 bp. PONKE, GIGA and BOB cost 150–1,200 bp. Kraken's EUR meme books are much thinner: of the 39 we fetched, 12 had less than €50 of asks within 2% of mid.

---

## 5. Results (net of costs, EUR, 2019-07-05 to 2026-11-30)

### 5.1 Main table

| Strategy | CAGR | Vol | Sharpe | Monthly Sharpe | MaxDD | Worst month | Turnover/yr | Avg exposure | Cost drag |
|---|---|---|---|---|---|---|---|---|---|
| **SXR8 (S&P 500, EUR)** | **14.7%** | 17.1% | **0.89** | 1.01 | −33.8% | −9.4% | – | 100% | – |
| BH BTC-EUR | 26.1% | 59.2% | 0.69 | 0.67 | −73.6% | −36.5% | – | 100% | – |
| **REF `crypto_trend_v1`** | **27.3%** | 28.6% | **0.99** | 0.86 | −37.2% | −11.0% | 12.3 | 44% | 4.3% |
| M01 BH DOGE | 47.0% | 186% | 0.71 | 0.57 | −91.3% | −38.9% | 0.1 | 100% | 0.1% |
| M02 EW meme basket | 54.5% | 188% | 0.75 | 0.61 | −91.7% | −38.8% | 2.8 | 84% | 2.0% |
| M03 Volume-weighted basket | 15.8% | 119% | 0.60 | 0.52 | −94.6% | −35.9% | 3.2 | 76% | 1.7% |
| M04 EW top-5 by volume | 37.5% | 191% | 0.70 | 0.58 | −96.5% | −41.1% | 4.4 | 84% | 2.9% |
| M05 Trend per coin (v1 rule) | 22.5% | 31.9% | 0.78 | 0.61 | −34.0% | −11.0% | 6.1 | 16% | 2.9% |
| M06 Fast trend per coin | 24.5% | 31.5% | 0.84 | 0.64 | −27.9% | −7.2% | 10.4 | 15% | 5.4% |
| M07 v1 rule on DOGE | 31.9% | 41.4% | 0.84 | 0.67 | −37.4% | −13.6% | 10.9 | 20% | 5.1% |
| M08 Listing grid (9 cells) | −9.2% to +0.8% | 5–25% | −0.61 to 0.12 | | −20% to −59% | | 0.6 | 0.6–7% | 0.3% |
| M08j Perp listing N=1 H=30 | −0.5% | 29.6% | 0.12 | 0.08 | −55.3% | −12.4% | 1.4 | 6% | 0.8% |
| M09a Breakout, hold 7 | 10.9% | 51.7% | 0.45 | 0.42 | −72.3% | −31.4% | 15.6 | 22% | 9.1% |
| M09b Breakout, hold 28 | 11.4% | 78.4% | 0.51 | 0.44 | −90.7% | −44.7% | 5.6 | 41% | 3.1% |
| M10a v1 90% + M05 10% | 27.4% | 27.2% | 1.03 | 0.87 | −34.5% | −11.0% | | | |
| M10b v1 80% + M05 20% | 27.3% | 26.2% | 1.05 | 0.87 | −31.8% | −11.0% | | | |
| M10c v1 90% + M02 10% | 43.7% | 41.5% | 1.07 | 0.87 | −41.6% | −13.8% | | | |
| M10d v1 80% + M02 20% | 54.8% | 60.1% | 0.98 | 0.78 | −49.0% | −16.6% | | | |
| D1 / D2 Survivors only (M02 / M05) | identical to M02 / M05 (no delistings) | | | | | | | | |
| D3 M02, BROAD list | 60.1% | 188% | 0.77 | 0.62 | −90.5% | −39.1% | 3.1 | 84% | 2.4% |
| D4 M05, BROAD list | 21.8% | 30.5% | 0.78 | 0.61 | −31.7% | −8.4% | 5.9 | 15% | 2.9% |
| D5 M05 at Kraken + 2× spread | 17.5% | 31.8% | 0.65 | 0.52 | −39.0% | −11.1% | 6.1 | 16% | 8.0% |
| D6 M09a at Kraken + 2× spread | −2.4% | 51.4% | 0.20 | 0.19 | −84.3% | −32.9% | 15.5 | 22% | 22.2% |

### 5.2 Sub-periods (Sharpe / CAGR) and "beats SXR8 on both CAGR and Sharpe?"

| Strategy | S1 2019-07 to 2021 | S2 2022 | S3 2023 to 2026-11 | 2022 to 2026-11 | Full sample beats SXR8? | Sub-periods beaten |
|---|---|---|---|---|---|---|
| SXR8 | 1.09 / +22% | −0.70 / −14% | 1.27 / +19% | 0.76 / +11.1% | – | – |
| `crypto_trend_v1` | 1.67 / +67% | −1.89 / −25% | 0.89 / +23% | 0.53 / +10.8% | yes | 1 |
| M01 BH DOGE | 1.21 / +373% | −0.23 / −56% | 0.35 / −5% | 0.20 / −18.7% | no (Sharpe) | 1 |
| M02 EW basket | 1.35 / +633% | −0.46 / −63% | 0.28 / −18% | 0.12 / −29.9% | no (Sharpe) | 1 |
| M03 / M04 | 1.36 / +270% · 1.35 / +633% | −0.65 / −60% · −0.46 / −63% | 0.18 / −28% · 0.13 / −34% | | no | 1 |
| M05 Trend per coin | 1.15 / +50% | 0.14 / +0% | 0.62 / +13% | 0.52 / +10.7% | no (Sharpe) | 2 |
| M06 Fast trend per coin | 1.37 / +66% | 0.17 / +1% | 0.51 / +9% | 0.42 / +7.5% | no (Sharpe) | 2 |
| M07 v1 on DOGE | 1.35 / +90% | 0.24 / +3% | 0.50 / +11% | 0.45 / +9.7% | no (Sharpe) | 2 |
| M08 listings (all) | −1.2 to 0.2 | no events | −0.9 to 0.25 | | no | 0 |
| M09a / M09b | 1.18 / +32% · 1.20 / +89% | −0.58 / −7% · −0.36 / −8% | 0.39 / +4% · 0.26 / −17% | | no | 2 |
| M10b v1 + 20% M05 | 1.80 / +66% | −1.46 / −21% | 0.89 / +21% | 0.57 / +11.2% | yes | 1 |
| M10c v1 + 10% M02 | 1.85 / +150% | −1.51 / −29% | 0.75 / +21% | 0.42 / +8.5% | yes | 1 |

- **Every positive meme result comes from S1, that is, from DOGE and SHIB in 2021.** In S3, the only period where the universe holds more than two coins, *no* meme strategy beats SXR8's Sharpe of 1.27, and every buy-and-hold basket loses money.
- The trend rules "beat" SXR8 in S2 only by being flat (0–3%) while SXR8 fell 14%.

### 5.3 Calendar years (%)

| | 2019 (from 07-05) | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 (to 11-30) |
|---|---|---|---|---|---|---|---|---|
| SXR8 | +10 | +7 | +41 | −14 | +22 | +32 | +5 | +16 |
| `crypto_trend_v1` | −24 | +153 | +88 | −25 | +43 | +60 | −4 | +1 |
| M01 BH DOGE | −42 | +111 | **+3,860** | −56 | +23 | +275 | −67 | −46 |
| M02 EW basket | 0 (no eligible coin) | −5 | **+15,041** | −63 | +14 | +128 | −75 | −27 |
| M05 Trend per coin | 0 | +10 | +149 | 0 | +14 | +98 | −16 | −13 |
| M07 v1 on DOGE | 0 | +76 | +181 | +3 | 0 | +115 | −16 | −15 |
| M10b v1 + 20% M05 | −20 | +117 | +104 | −21 | +37 | +68 | −7 | −2 |

**The memecoin "edge" in this sample is a single draw: the 2021 DOGE run (Musk, Robinhood, the GameStop month).**
- Remove 2021 and the baskets compound at about −30% a year.
- Trend rules survive the busts by sitting in cash, as `crypto_trend_v1` does on BTC/ETH. But they earn their keep only in the one year a meme went 40×, and they lost money in 2025 and 2026.

### 5.4 Listing events (USDT, excess return over BTC; all events, including pre-2019 and pre-eligibility)

| Event | Entry N days after first close | Hold H | n | Mean return | Median return | Median excess vs BTC | Share beating BTC |
|---|---|---|---|---|---|---|---|
| Binance spot | 1 | 7 | 23 | +5.8% | −8.0% | −7.9% | 35% |
| Binance spot | 1 | 30 | 23 | +1.2% | −13.1% | −17.5% | 35% |
| Binance spot | 1 | 90 | 23 | −12.3% | −43.7% | −46.2% | 26% |
| Binance spot | 7 | 30 | 23 | −12.3% | −22.8% | −29.5% | 30% |
| Binance spot | 30 | 90 | 23 | −25.6% | −23.4% | −41.9% | 13% |
| Binance perp | 1 | 7 | 55 | −6.5% | −11.7% | −12.0% | 24% |
| Binance perp | 1 | 30 | 55 | +3.4% | −8.8% | −18.0% | 27% |
| Binance perp | 1 | 90 | 54 | −20.7% | −51.2% | −51.3% | 19% |
| Binance perp | 30 | 90 | 52 | −10.6% | −33.2% | −44.8% | 23% |

**Distribution.** Day-1 entries, 30-day hold, spot: winners were PNUT +149%, NEIRO +143%, TURBO +71% and WIF +70% excess. Losers were SHIB −65%, MUBARAK −64%, TST −57%, PEPE −56% and TRUMP −51%.
- Means are sometimes positive because of a few 2–3× winners, but the median holder loses at every horizon.
- In the portfolio form (M08), the strategy is in cash 93–99% of the time, because only 23 spot listings fall after 2019-07. Its CAGR is −9% to +1%.
- **No peer-reviewed post-listing drift exists to exploit, and our own data show reversal.**
- Untested: Coinbase, Bitvavo and Robinhood announcement dates (no free historical announcement feed). The literature puts their effect on the announcement day itself, which a daily bot that reads announcements cannot capture before the price moves.

### 5.5 Breakouts (M09)
1,871 signals in 2019-07 to 2026-11.
- The 7-day hold turns over 15.6× NAV a year. Costs take **9.1%/yr** at Bitvavo and 22%/yr at Kraken.
- Net Sharpe is 0.45 (Bitvavo) and 0.20 (Kraken), with −72% to −91% drawdowns.
- The gross edge is positive, but small and concentrated in 2021.

---

## 6. Survivorship: what we could and could not measure
1. **Within Binance, survivorship bias is zero by construction:** none of the 55 STRICT memes was delisted, so the survivors-only reruns D1 and D2 equal M02 and M05. That is not reassuring: it means Binance's filter acts *before* listing.
   - Binance lists a meme once its volume and market cap make it listable, which is after the early run that created them. We can't measure that run: there are no pre-listing prices in the archive.
   - Our listing table shows what happens next: a median −13% to −44% over 30–90 days.
2. **The relevant base rate is on-chain**, and it is dreadful:
   - 62% rug pulls among 311k BSC meme tokens in 2021; the top 1% stopped trading within 2 weeks (Li et al.).
   - 76% rug pulls among 100k new Solana DEX tokens in 2025 (Chen et al.).
   - 0.2–2% pump.fun graduation (Kamat; Mancino).
   - 11.6 million tokens stopped trading in 2025 (CoinGecko, secondary).
   - Ammann et al. (research/07 §2.3) measured equal-weighted survivorship bias at **62%/yr** across 3,904 coins.
3. **Why we couldn't build a wider universe within the rules:**
   - CoinGecko's free API limits history to 365 days.
   - CryptoCompare/CoinDesk now needs an API key (account required).
   - Gate.io's public archive starts in 2023 and has no index of delisted pairs.
   - Tickers get reused: Gate's "ELON" is now "Echelon", not Dogelon Mars.
   - A keyword-based DEX universe in the style of Li et al. would need paid on-chain data.
4. **Direction of the bias.** Every exclusion removes coins that went to zero. A truly survivorship-free meme basket would therefore do *worse* than our M02, which already fails, so the bias we couldn't measure can't overturn the conclusion.
5. **Classification check:** widening the list to the ambiguous BROAD set (D3, D4) changes almost nothing (M02 Sharpe 0.75 → 0.77; M05 0.78 → 0.78).

---

## 7. Multiple testing and uncertainty

**Trial count.** This study adds **29** to research/10's ≈ 139, for **N ≈ 168**. The 29 are 23 M-runs (M01–M07, ten M08 variants, two M09, four M10) and six diagnostics D1–D6, counted conservatively. The `crypto_trend_v1` reference row is not a trial.

**Deflated Sharpe at N = 168**, under three assumptions for the spread of trial Sharpe ratios:
- measured sd across this study's trials: 0.49, giving SR0 = 1.33;
- trend family: 0.26, giving SR0 = 0.70;
- sampling sd 1/√7.4 yrs: 0.37, giving SR0 = 0.99.

| Strategy | Sharpe | Skew | Kurtosis | DSR (measured) | DSR (trend family) | DSR (sampling) | PSR(SR > 0) |
|---|---|---|---|---|---|---|---|
| M06 Fast trend per coin | 0.84 | 11.8 | 271 | 0.04 | 0.68 | 0.29 | 0.998 |
| M07 v1 on DOGE | 0.84 | 15.1 | 435 | 0.04 | 0.70 | 0.29 | 0.999 |
| M05 Trend per coin | 0.78 | 11.2 | 246 | 0.03 | 0.60 | 0.24 | 0.996 |
| M02 EW basket | 0.75 | 24.6 | 959 | 0.01 | 0.58 | 0.15 | 0.999 |
| M10b v1 + 20% M05 | 1.05 | 0.45 | 10.8 | 0.22 | 0.83 | 0.57 | 0.998 |
| M10c v1 + 10% M02 | 1.07 | 6.2 | 155 | 0.21 | 0.87 | 0.59 | 1.000 |
| *`crypto_trend_v1` (same window)* | 0.99 | 0.03 | 7.9 | 0.18 | 0.78 | 0.49 | 0.996 |
| *SXR8 (same window)* | 0.89 | −0.64 | 15.1 | 0.12 | 0.69 | 0.39 | 0.991 |

**Nothing clears 0.95.** The kurtosis column shows why: daily meme returns have kurtosis of 250–960, which means a handful of days in 2021 carry the whole Sharpe ratio.

**Stationary bootstrap** (mean block 20 days, 2,000 draws), Sharpe differences:

| Comparison | Mean | 90% CI | P(> 0) |
|---|---|---|---|
| M06 − SXR8 | −0.10 | [−0.88, +0.62] | 0.42 |
| M07 − SXR8 | −0.08 | [−0.83, +0.65] | 0.44 |
| M05 − SXR8 | −0.16 | [−0.98, +0.60] | 0.37 |
| M02 − SXR8 | −0.17 | [−0.91, +0.53] | 0.36 |
| M10a (v1 + 10% M05) − v1 | +0.04 | [−0.02, +0.10] | **0.85** |
| M10b (v1 + 20% M05) − v1 | +0.06 | [−0.05, +0.18] | **0.82** |
| M10c (v1 + 10% M02) − v1 | +0.08 | [−0.17, +0.36] | 0.68 |
| M10d (v1 + 20% M02) − v1 | −0.00 | [−0.38, +0.39] | 0.50 |

The SXR8 comparison uses calendar-day SXR8 returns, with zeros on Xetra holidays and weekends, so the series pair up. The Sharpe of M06 alone has a 90% CI of [0.24, 1.31].

**Noise null.** I simulated 1,000 sets of 29 zero-skill, long/flat random timers on the EW meme basket. Each is on half the time with a mean spell of 20 days, sized to M06's average exposure (0.15), at 55 bp per side.
- A single random timer has a median Sharpe of 0.48.
- **The best of 29 has a median Sharpe of 0.84 and a 90th percentile of 0.99.** P(best ≥ 0.84) = **0.50**, so our best meme strategy is exactly as good as the luckiest of 29 coin-flippers.
- Only 1% of single random timers beat SXR8's Sharpe, but the best of 29 does so half the time. So a search over 29 strategies has even odds of turning up one that beats SXR8's Sharpe by luck alone.

**Correlation.**
- Meme trend sleeves correlate 0.37–0.40 daily with `crypto_trend_v1` and 0.04–0.05 with SXR8.
- The diversification is real but modest. The 2022 sleeve was flat while v1 lost 25%, which is where M10b's drawdown improvement comes from.

---

## 8. Verdicts

| Strategy | Verdict | Why |
|---|---|---|
| M01 Buy-and-hold DOGE | **EXCLUDE** | Sharpe 0.71 < 0.89. −91% drawdown. The positive CAGR is one year (2021, +3,860%). −19%/yr since 2022. |
| M02 / M03 / M04 meme baskets | **EXCLUDE** | Beat SXR8 on CAGR only through 2021. Sharpe 0.60–0.75, drawdowns −92% to −97%. −18% to −34%/yr in 2023–26, the only period with a real universe. |
| M05 / M06 Trend per coin | **EXCLUDE** | Best family, but Sharpe 0.78–0.84 < 0.89. Loses to SXR8 in 2023–26. P(beats SXR8 Sharpe) = 0.37–0.42. Indistinguishable from the max of 29 random timers. DSR ≤ 0.68. |
| M07 v1 rule on DOGE | **EXCLUDE** | Same as above. One coin, and its edge is the 2021 run. |
| M08 Buy after Binance listing (10 variants) | **EXCLUDE** (hard) | Median excess over BTC is negative at every N and H (−8% to −51%). Replicates research/10's B09. Would only work as a short, which we cannot implement. |
| M09 Attention / volume breakouts | **EXCLUDE** | Sharpe 0.45–0.51, cost drag 9%/yr (22% at Kraken), drawdowns −72% to −91% |
| M10a / b Trend sleeve in `crypto_trend_v1` | **EXCLUDE** (closest call) | +0.04 to +0.06 Sharpe and −3 to −5 pp max drawdown, with no CAGR gain. Bootstrap P = 0.82–0.85 < 0.90. DSR ≤ 0.83. Not worth the extra coins, order books and tax lots. |
| M10c / d Buy-and-hold sleeve in `crypto_trend_v1` | **EXCLUDE** | Sharpe gain only from 2021 (P = 0.50–0.68). Lowers Sharpe after 2022 (0.53 → 0.42 for M10c). |
| Musk / influencer tweet trading | **EXCLUDE** (out of scope) | Effects last minutes to hours (Ante 2023). They can't be forecast and need intraday execution. |
| Pump.fun / DEX launch sniping | **EXCLUDE** | 0.2–2% graduation, 62–76% rug-pull rates. Needs on-chain execution with MEV exposure. No regulated EU venue. |

**Nothing passes, so there is no spec to hand to a coder.** `crypto_trend_v1` stays as it is: BTC and ETH only.

If the user wants memecoin exposure anyway, the least-bad form found here is M05: the `crypto_trend_v1` rule on each liquid meme, vol-scaled, at most 20% of the crypto sleeve. It adds operational load and tax lots for a Sharpe gain the data can't distinguish from zero, and I recommend against it.

I'm not proposing a paper tracker either: the user asked only for builds that beat the S&P 500, and none does.

---

## 9. EU retail practicalities (checked 2026-12-22)

**Where memes trade in EUR.**
- **Bitvavo** (MiCA via AFM) lists **34 meme EUR markets** (including ambiguous ones such as PEOPLE, PUMP, DEGEN, NPC and GIGA), all fee category A (0.15% maker / 0.25% taker at entry). PNUT-EUR was halted at the time of the check.
  - ACT, BOB, BOME, BONK, BRETT, CAT, CHILLGUY, DEGEN, DOGE, DOGS
  - FARTCOIN, FLOKI, GIGA, GOAT, MEME, MEW, MOG, MOODENG, NEIRO, NPC
  - PENGU, PEOPLE, PEPE, PNUT, PONKE, POPCAT, PUMP, SHIB, SPX, TOSHI
  - TRUMP, TURBO, USELESS, WIF
- **Kraken** (MiCA via the Central Bank of Ireland) lists **41 meme EUR pairs**, two of them (APU, SUNDOG) cancel-only. Entry fees are 0.40% / 0.80%.

**Minimum orders.**
- Bitvavo: €5 per order.
- Kraken: €0.45 cost minimum plus a per-asset base minimum (e.g., 1.1m PEPE, 60m MOG).

**Spreads and depth (€1k market buy, bp beyond the fee, 2026-12-22 ~04:35 UTC, a quiet hour).**

| | DOGE | SHIB | PEPE | WIF | BONK | TRUMP | FARTCOIN | SPX | POPCAT | MEW | PONKE | GIGA |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Bitvavo | 2.4 | 2.7 | 3.0 | 5.3 | 5.6 | 5.2 | 5.9 | 7.6 | 27.6 | 31.3 | 156 | 1,208 |
| Kraken | 2.4 | 3.4 | 5.3 | 15.0 | 13.2 | 15.7 | 9.8 | 13.3 | 20.4 | 20.1 | 9,907 | 623 |

- At €10k the mid-caps cost 10–500 bp on Bitvavo.
- On Kraken, 12 of the 39 meme books we fetched had less than €50 of asks within 2% of mid.
- This is a single snapshot. Spreads widen in crashes, which is exactly when a trend rule sells.

**Withdrawal / network fees (Bitvavo, flat per asset):**
- DOGE €0.33 (DOGE chain).
- ERC-20 memes (SHIB, PEPE, FLOKI, MEME, SPX, MOG, TURBO, NEIRO) about €0.96–0.99.
- Solana memes (BONK, WIF, BOME, TRUMP, PENGU, FARTCOIN, POPCAT, MOODENG) about €0.55.
- BRETT (Base) €0.31.
- Irrelevant if coins stay on the exchange. Trading on a CEX costs no gas.

**MiCA status of the tokens.**
- MiCA authorises venues, not coins.
- For crypto-assets **with no identifiable issuer** (DOGE, and most community memes), the Commission's answer to ESMA Q&A 2552 (answer dated 2026-02-18) says **no white paper is required**. The trading platform must still assess whether an identifiable issuer exists.
- Where there is one (e.g., celebrity or company-launched tokens), a MiCA white paper is needed for admission to trading. Platforms have until **31 December 2027** to make sure existing listings have one.
- Expect some meme delistings from EU venues if issuers don't cooperate. This is another reason not to build on them.
- Memes carry no investor protection beyond the venue's MiCA custody segregation (research/07 §6).

**Tax (Germany, §23 EStG; see research/07 §7.3).**
- Gains on coins held more than 1 year are tax-free.
- Gains within a year are taxed at the personal income rate, with a €1,000 Freigrenze (cliff, not allowance).
- Any rotation or trend rule on memes realises short-term gains and forfeits the exemption.
- Losses on a meme that goes to zero are deductible only against other §23 gains.
- DAC8 reporting applies from 2026, so every trade on Bitvavo or Kraken is reported.
- Other EU countries differ; not verified here.

---

## 10. Files (session scratchpad; not committed)

All under `/tmp/claude-0/s/245975284587/scratchpad/research-meme/`:
- `PREREGISTRATION.txt`: hypotheses, universe, costs, the 29 trials and the bar, written before any return was computed; C1–C4 added before any run.
- `scripts/meme.py`: loaders (Binance spot panel from research/07, UM perp archive), EUR conversion, the weight and event simulators, stats.
- `scripts/run.py`: all trials and the listing event table.
- `scripts/report.py`: tables.
- `scripts/validate.py`: DSR, bootstrap, correlations, calendar years, noise null.
- `scripts/books.py`: Bitvavo and Kraken EUR order-book snapshot.
- `scripts/dl_perp.py`, `scripts/listfut.py`: UM perp archive download and symbol list.
- `raw/perp/`: 64 perp daily-kline files.
- `raw/bv_*.json`, `raw/kr_pairs.json`: venue lists and assets.
- `raw/books_*.json`: order-book snapshots.
- `out/results.pkl`, `out/validate.pkl`, `out/table.pkl`.
- `papers/`: extracted texts of Li et al. (2023), Shin-Sun-Wang (2026) and Ante (2019).
- Reused from research/07: the Binance spot daily panel (`research-crypto/panel/`), Coinbase EUR candles, and `bt.py` (for the `crypto_trend_v1` reference). From research/05: Yahoo SXR8.DE and EURUSD=X (`research-lev/csv/`).

## 11. Sources (each opened on 2026-12-22 unless noted)

Papers and reports:
- Li, Shin, Sun & Wang (2023), "The Dark Side of Decentralized Finance: Evidence from Meme Tokens" [full text]: https://chuyi-sun.github.io/repo/papers/meme_token.pdf
- Shin, Sun & Wang (2026), "Meme-Driven Gamification" [full text]: https://afajof.org/management/viewp.php?n=216720
- Mongardini & Mei, "A Midsummer Meme's Dream", arXiv 2507.01963 [abstract]: https://arxiv.org/abs/2507.01963
- Chen et al., "From Hype to Collapse: Investigating Rug Pull Scams on Solana", arXiv 2603.24625 [abstract]: https://arxiv.org/abs/2603.24625
- Kamat, "Pump.fun Graduation Regime Windows", arXiv 2607.02823 [abstract]: https://arxiv.org/abs/2607.02823v1
- Mancino, "The Memecoin Phenomenon: An In-Depth Study of Solana's Blockchain Trends", arXiv 2512.11850 [abstract]: https://arxiv.org/abs/2512.11850
- Ante (2023), "How Elon Musk's Twitter activity moves cryptocurrency markets", TFSC 186 [abstract]: https://ideas.repec.org/a/eee/tefoso/v186y2023ipas0040162522006333.html
- Ante (2019), "Market Reaction to Exchange Listings of Cryptocurrencies", BRL WP 3 [full text]: https://www.blockchainresearchlab.org/wp-content/uploads/2019/10/Exploring-Market-Reactions-to-Exchange-Listings-of-Cryptocurrencies-BRL-working-paper3.pdf
- Li, Luo, Wang & Wei, "Cryptocurrency Exchange Listings", AFT 2025 [abstract]: https://drops.dagstuhl.de/storage/00lipics/lipics-vol354-aft2025/html/LIPIcs.AFT.2025.11/LIPIcs.AFT.2025.11.html
- Xu & Livshits (2019), "The Anatomy of a Cryptocurrency Pump-and-Dump Scheme", USENIX Security [abstract]: https://www.usenix.org/conference/usenixsecurity19/presentation/xu-jiahua
- RockawayX, "Bullish or Bearish: What Really Happens When Tokens List on a CEX" [full text; charts not readable]: https://rockawayx.com/insights/bullish-or-bearish-what-really-happens-when-tokens-list-on-a-cex
- Coin Metrics on the Coinbase effect [secondary]: https://cointelegraph.com/news/coinmetrics-finds-the-coinbase-effect-is-actually-pretty-lame
- Messari "Coinbase effect" [secondary, search snippet only; page returned 503]: https://www.nasdaq.com/articles/coinbase-effect-means-average-91-token-price-gain-in-5-days-messari-says-2021-04-07
- CoinGecko token-failure report [secondary; original returned 403]: https://cointelegraph.com/news/crypto-project-failures-record-2025-memecoin-turbulence ; https://www.coingecko.com/research/publications/how-many-cryptocurrencies-failed
- Robinhood meme listings, press [secondary]: https://www.theblock.co/news/markets/2024-11-13-pepe-price-surges-amid-robinhood-listing-and-coinbases-plan-to-add-the-memecoin-326245 ; https://www.theblock.co/news/markets/2024-03-01-dogwifhat-robinhood-europe-280152
- Ammann et al. (2022), Liu-Tsyvinski (2021), Ante & Meyer (2021): see research/07 §10 and research/10 §9.
- Not opened (HTTP 403): "An Empirical Analysis of Meme Coin Performance 2025–2026", "Beyond the Hype", "The Risk-Return Paradox of Meme Coins" (ResearchGate).

Regulation and venues:
- ESMA Q&A 2552 (Commission answer on MiCA Art. 5(2), no identifiable issuer): https://www.esma.europa.eu/publications-data/questions-answers/2552
- MiCA Art. 5: https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mica/article-5-admission-trading-crypto-assets
- Bitvavo public API: https://api.bitvavo.com/v2/markets , /v2/assets , /v2/{market}/book , /v2/ticker/price
- Kraken public API: https://api.kraken.com/0/public/AssetPairs , /0/public/Depth
- Data: https://data.binance.vision/ (spot and futures/um monthly klines); Coinbase Exchange EUR candles; Yahoo SXR8.DE and EURUSD=X (via research/05)

**Unverified items (flagged).**
- Effect sizes for Ante (2023), Mongardini & Mei, Chen et al., Kamat, Mancino and Li et al. (AFT) come from abstracts only.
- Marino et al.'s 0.63% graduation figure (quoted by Kamat).
- The CoinGecko failure totals and the Messari 91% (secondary sources).
- Spreads in stressed markets (one quiet-hour snapshot).
- Whether specific EU-listed memes have an identifiable issuer under MiCA.
- Non-German tax treatment.
