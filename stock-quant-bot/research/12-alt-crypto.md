# 12 — Alt-coin strategies beyond BTC and ETH (memecoins excluded)

Researcher brief, written 2026-12-22. This follows research/07, which recommended `crypto_trend_v1`, and research/10, which logged ~139 trials and found nothing better. The question here is narrower: **is there a systematic, long-only, spot strategy on coins other than BTC and ETH (memecoins excluded; another researcher covers them) that an EU retail account can run, that beats the S&P 500 in EUR (SXR8) after every cost, and that improves `crypto_trend_v1` when combined?** A clear "no" was an acceptable answer from the start.

**How to read this.**
- Literature figures are as the authors report them. Each source is marked **[opened]** (full text read in this session or in research/07 or 10), **[abstract]** (abstract, excerpt or summary only) or **[secondary]** (press, vendor or search snippet).
- "Our numbers" come from my own Python backtests on survivorship-free Binance data. Scripts and data are listed in §10.
- Every trial was written into `PREREGISTRATION.txt` before the first backtest ran. It is reproduced in §3.
- Annualisation uses 365 days. Sharpe is computed on daily returns against zero. All returns are in EUR.

**Bottom line.**
- **Nothing passes the BUILD bar. Add no alt strategy to the bot.** I ran 32 pre-registered trials, which brings the running total to **N = 171**.
- **Trend-following on large alts (idea 1) works less well than on BTC/ETH and does not diversify.**
  - The `crypto_trend_v1` rule applied to the top-10 non-meme alts by volume, chosen point in time with delisted coins included, earned 6.8%/yr at Sharpe 0.42. SXR8 earned 14.6%/yr at Sharpe 0.89, and `crypto_trend_v1` on the same data 25.7% at Sharpe 0.95.
  - Adding the alt sleeve to `crypto_trend_v1` **lowered** the Sharpe: 0.95 → 0.88 at a 25% weight, and 0.77 at 50%. The bootstrap probability that the 25% blend beats v1 is 8%.
  - Alts are 0.60 correlated with each other and with BTC (0.68 when BTC is below its 200-day average). Eleven coins behave like about 2.5 independent bets, and 2.0 in downtrends.
  - Alts fall more than BTC on bad days (downside beta 1.14) and rise less on good days (upside beta 0.84). Breadth does not help the way it does in managed futures.
- **The best published claim does not replicate on our data.** Zarattini, Pagani & Barbon (2025) report Sharpe 1.57 for a Donchian ensemble on the top-20 coins over 2015–2025 at 10 bp costs. Our replication over 2018–2026 at 35 bp earned 3.8%/yr at Sharpe 0.70.
- **BTC-dominance / "alt season" rotation (idea 2) loses to plain trend.** Rotating risk-on capital between BTC and an alt basket on relative strength gave Sharpe 0.76 (fast) and 0.64 (slow), with 8–11%/yr of cost drag.
- **Exchange listings (idea 3) are a strong *negative* signal for a buyer after the listing.** This is the clearest new result.
  - In excess of BTC, a coin bought at the close of its first trading day on the new venue loses on average −16% over 30 days after a Coinbase listing (n = 145, t −5.6), −25% after a Binance listing (n = 37, t −5.4) and −19% after an Upbit KRW listing (n = 100, t −6.2).
  - The unconditional 30-day excess return of a top-100 alt is −7.5%, so the extra loss is 8 to 17 points.
  - The listing pop belongs to holders before the listing. Upbit and Binance listings add +21% on day 0. Coinbase listings ran up +19% in the 30 days *before* the first candle and add only +1% on day 0.
  - This can't be traded long-only. It is a guard-rail: never buy a coin in the 90 days after a big-exchange listing.
- **Token unlocks (idea 4) could not be tested.** The only free schedule dataset (DefiLlama emissions) became Pro-only, and the code repository could not be reached from this session. Evidence is industry-only (Keyrock: ~90% of 16,000 unlocks show negative price pressure).
- **Staking ETH inside `crypto_trend_v1` (idea 5) adds 0.14%/yr** (Sharpe 0.945 → 0.950) on Bitvavo flexible staking with a 50% commission. Even an untaxed, zero-commission upper bound adds only 0.46%/yr. Not worth the custody and tax complexity.
- **Other ideas (idea 6):** a long-only Liu–Tsyvinski–Wu size + momentum tilt lost 22%/yr. Halving crypto exposure when the S&P 500 is below its 200-day average cut Sharpe from 0.95 to 0.93.
- **A finding about the bar itself.**
  - On the common 2018-01 → 2026-11 window in EUR, `crypto_trend_v1` earns **26%/yr, Sharpe 0.96, MaxDD −36%** (Coinbase EUR; Binance→EUR gives 25.7% / 0.95).
    - The headline 31.6% / 1.12 includes the 2017 H2 bull.
    - research/07's Binance-USDT run (29.7% / 1.06) sat in cash until August 2018: its 365-day vote had no data before then.
  - Against SXR8 (14.6% / 0.89) v1 wins on CAGR. On Sharpe it is a coin-flip (bootstrap P = 0.55).
  - It beats SXR8 on both CAGR and Sharpe in only 1 of the 4 sub-periods (2018–20). v1 itself would fail criterion (a) of the bar used here.
  - At N = 171, v1's deflated Sharpe is 0.54–0.88, below 0.95.

---

## 1. Question and scope

The user asked to build only strategies that beat the S&P 500, and to look beyond BTC and ETH. The memecoin side is covered separately, so this file excludes memecoins by a fixed list (§3).

Ideas tested, as assigned:
1. Time-series trend on large-cap alts individually, risk-budgeted, standalone and as a "trend diversification" sleeve next to `crypto_trend_v1`.
2. BTC-dominance / alt-season rotation.
3. Exchange listing effects (Coinbase, Binance, Upbit) for non-meme coins, measured from the moment a retail bot could act.
4. Token unlocks as an avoid-filter.
5. Staking yield as carry on the risk-on leg.
6. Other ideas with experimental backing:
   - Liu–Tsyvinski–Wu factors restricted to liquid coins;
   - crypto–equity regimes;
   - on-chain data.

**BUILD bar (pre-registered):**
- (a) beats SXR8 on CAGR **and** Sharpe after costs, over the full sample and in at least 3 of 4 sub-periods;
- (b) combined with `crypto_trend_v1` through a pre-registered blend, it raises the Sharpe, or raises CAGR with MaxDD no more than 5 pp worse;
- (c) DSR > 0.95 at the full trial count.

---

## 2. Literature: what is claimed, and how big

| Idea | Source | Sample | Claimed effect | Net of costs? | Survivorship-free? | Status |
|---|---|---|---|---|---|---|
| Trend on alts | **Zarattini, Pagani & Barbon (2025), "Catching Crypto Trends", SFI RP 25-80** | CoinMarketCap, 21,616 coins, 2015-01 to 2025-03 | BTC Donchian ensemble: CAGR 30%, vol 17%, Sharpe 1.58, MDD 19% (no costs). Top-20 rotation: CAGR 18%, vol 9%, **Sharpe 1.57**, MDD 11%, alpha 10.8%/yr vs BTC. Sharpe flat at ~1.5 from 5 to 50 coins | 10 bp per trade, 20% rebalance band | Yes (dead coins in CMC data); includes memecoins (DOGE is in their tables); CMC volume is cross-exchange | **[opened]** |
| Trend on alts | Han, Kang & Ryu, "Time-Series and Cross-Sectional Momentum in the Cryptocurrency Market: A Comprehensive Analysis under Realistic Assumptions" (working paper) | n/a in excerpt | "Evidence of time-series momentum is strong, whereas evidence of cross-sectional momentum is weak". TSMOM profits are concentrated in bull markets and lose money in most cases when the market falls | Yes, per abstract | n/a | **[abstract]** (PDF behind a Cloudflare challenge) |
| Trend breadth | Hurst, Ooi & Pedersen (2017), JPM | 67 futures markets, 1880–2016 | Diversified trend works because markets are weakly correlated | Yes | n/a | **[opened]** (research/10) |
| Trend, BTC/ETH/XRP | Liu & Tsyvinski (2021), RFS 34(6) | BTC, ETH, XRP, 2011–2018 | Strong time-series momentum | No | n/a | **[abstract]** (research/07) |
| Cross-section, factors | Liu, Tsyvinski & Wu (2022), JF 77(2) | 1,707 coins, 2014–2018 | Long-short momentum 2.5–4.1%/week; among large coins 4.2%/week; size > 3%/week | No (gross) | Partly | **[opened]** (research/07) |
| Survivorship | Ammann, Burdorf, Liebi & Stöckl (2022), St. Gallen WP | 3,904 coins, 2014–2021 | Survivorship bias 0.93%/yr value-weighted, **62%/yr equal-weighted** | n/a | measures it | **[abstract]** (research/07) |
| Alt season / dominance | None peer-reviewed found. Aaro Capital note and CryptoBriefing analysis (practitioner) | small samples | "Falling dominance precedes alt rallies", dominated by 2017 | No | No | **[secondary]** |
| Listings | **Li, Luo, Wang & Wei (2024), "Cryptocurrency Listings on Cryptocurrency Exchanges"**, SSRN 4715718 (AFT 2025 extended abstract) | Coinbase 112 and Binance 300 listings, 2017–2021, CMC prices | Announcement-day raw return **+32.8% Coinbase** (median 18.4%) and **+22.7% Binance** (median 10.1%). Raw CR[0,29] +40% / +26%. Pre-announcement run-up CR[−30,−1] +40% / +57%. Raw returns, not BTC-adjusted; "do not revert" in raw terms | No | No | **[opened]** |
| Listings | Messari (2021, via CoinDesk) | Coinbase listings | +91% average over 5 days, outlier-driven | No | No | **[secondary]** |
| Listings | CoinMetrics, "Digital Alchemy" (via Cointelegraph) | Coinbase listings | Benchmark-adjusted mean/median −1% to +14% | No | n/a | **[secondary]** |
| Listings | Ante & Meyer (2021), DEF 44(2) | 250 ICO-token cross-listings | +6.5% abnormal on listing day, +10% over 7 days | No | n/a | **[abstract]** (research/10) |
| Token unlocks | Keyrock (2024), "From Locked to Liquidity" (industry) | >16,000 unlock events | ~90% show negative price pressure, starting ~30 days before; larger unlocks hit 2.4× harder; team unlocks worst (−25%); ecosystem unlocks slightly positive (+1.2%) | No | n/a | **[secondary]** (methodology not public) |
| Staking carry | **Cong, He & Tang, "Staking, Token Pricing, and Crypto Carry"** (Dec 2022 draft; later NBER WP 33640 "The Tokenomics of Staking") | 66 stakable tokens, Jul 2018 – Nov 2022 | Long high-carry / short low-carry: **Sharpe 1.60**. A 1% rise in staking ratio predicts +0.066% next-week price | No | n/a | **[opened]** (2022 draft) |
| Crypto–equity | Borri, Liu, Tsyvinski & Wu (2025), arXiv 2510.14435 | 2014–Sep 2025 | Crypto–equity correlation rose from 2% before 2020 to 37% after | n/a | n/a | **[opened]** (research/07) |
| On-chain | No peer-reviewed out-of-sample test found (research/10) | – | – | – | Data revised (look-ahead) | – |

**Reading the literature critically.**
1. The strongest positive claim (Zarattini et al.) differs from what a retail bot can run in four ways:
   - its sample starts in 2015 and includes the 2016–17 bubble;
   - it uses 10 bp costs (Bitvavo's entry taker is 25 bp plus spread);
   - it uses CoinMarketCap volumes, which include wash-traded venues;
   - its universe includes memecoins.
2. The listing literature measures from the **announcement**, so the jump goes to whoever already held the coin. None of these papers reports what a buyer after the public listing earns, net of the market.
3. The carry and factor results are **long-short**. EU retail can't short alts cheaply (research/07 §7.2).

---

## 3. Pre-registration (written before any return was computed)

Full text: `PREREGISTRATION.txt` in the scratch folder (§10). Summary:

**Data**
- Binance spot daily klines from data.binance.vision, which keeps delisted symbols:
  - 710 USDT pairs (194 delisted);
  - 489 BTC-quoted pairs for 2017-07 to 2019-12, giving history before a coin had a USDT pair.
- Per coin, the price is the USDT close, or the BTC-pair close × BTCUSDT before the USDT pair existed. Volume is the sum of both, in USDT.
- EUR conversion: price / Yahoo EURUSD close, forward-filled. USDT is treated as USD.
- SXR8: Yahoo SXR8.DE adjusted close, forward-filled to calendar days, 3 bp entry cost.

**Universe (point in time)**
- At each month-end, take coins with ≥ 200 days of history and a 30-day median daily volume ≥ $1M. Rank by that volume and keep the top N for the next month.
- Exclusion lists, fixed before any run:
  - BTC and ETH;
  - stablecoins and fiat;
  - wrapped tokens;
  - leveraged tokens;
  - the 2026 tokenized-stock tokens;
  - **memecoins**: DOGE, SHIB, PEPE, FLOKI, BONK, WIF, BOME, TRUMP, PENGU, ORDI/SATS, BTT, WIN, LUNC and ~45 more, plus any name containing DOGE/SHIB/PEPE/INU/CAT/FROG/MEME.
- A coin that stops trading is liquidated at its last close minus cost minus a 2% haircut.

**Signal and sizing (same as `crypto_trend_v1`)**
- Score = average of a slow vote (28/91/182/365-day returns and the 200-day SMA) and a fast vote (7/14/28/56-day returns and the 50-day SMA). The 365-day vote is dropped while history is shorter.
- w = budget × score × min(1, 50% / EWMA vol).

**Costs and execution**
- Daily at the 00:00 UTC close.
- Band: trade only if the change is ≥ 20% of the coin's budget; exits always execute.
- Cost per side: **35 bp for alts** (Bitvavo taker 25 + 10 spread/slippage), 27 bp for BTC/ETH. Sensitivity at 50 bp.
- Today's Bitvavo EUR books (2026-12-22 05:00 UTC) support the 10 bp:
  - half-spreads 0.1–6.3 bp;
  - a €10k market buy costs 1.3–7.5 bp for the current top-10 alts;
  - DOT costs 16 bp.

**Windows:** full sample 2018-01-01 to 2026-11-30; sub-periods 2018–20, 2021, 2022 and 2023–26/11.

**Trials (32)**

| # | Trial | Idea |
|---|---|---|
| A1–A3 | `crypto_trend_v1` rule on top-10 / top-20 / top-5 alts, equal risk budget | 1 |
| A4 | BREADTH-12: one book, BTC + ETH + top-10 alts, budget 1/12 each | 1 |
| A5, A6 | Blends: 50% and 25% A1 inside `crypto_trend_v1` | 1 |
| A7 | A1 gated by BTC's own trend score | 1 |
| A8 | Zarattini et al. replication: Donchian ensemble over 9 lookbacks with trailing stop, 25% vol target, top-20 monthly, 20% band, no leverage | 1 |
| A9 | A1 on survivors only | 1 |
| A10 | A1 at 50 bp | 1 |
| X | Equal-weight top-10 alt basket (baseline) | 1 |
| P×8 | v1 rule on SOL, XRP, BNB, ADA, AVAX, LINK, DOT and LTC individually (diagnostic, survivor-picked, counted anyway) | 1 |
| D1, D2 | Alt-season rotation on fast (28/56/91) or slow (91/182 + SMA200) relative-strength votes of the alt index / BTC ratio, gated by BTC's trend score | 2 |
| D3 | 50/50 blend of D1 and v1 | 2 |
| E1–E3 × {5, 30 days} | Buy at the close of the first trading day on Coinbase / Binance / Upbit and hold 5 or 30 days | 3 |
| U1 | Unlock avoid-filter, conditional on free data | 4 (not run: no data) |
| K1 | v1 + ETH staking yield (plus an upper-bound variant) | 5 |
| F1 | Long-only LTW size + momentum tilt, weekly, gated by BTC trend | 6 |
| F2 | v1 × 0.5 when SXR8 is below its 200-day SMA | 6 |

**Decisions recorded during the work (none made after seeing a candidate's result):**
1. SXR8 had no bad prints (largest daily move ±8.5%, March 2020).
2. The Yahoo EURUSD conversion adds ~0.6–0.8% daily tracking noise against Coinbase EUR prices, mostly from the late-2017 Coinbase premium and the October–November 2018 USDT discount.
   - An implied Coinbase EUR/USD rate was no cleaner, so I kept Yahoo as pre-registered.
   - The reference strategy on Binance→EUR and on Coinbase EUR agree to 0.3 pp CAGR over 2018–26 (25.7% vs 26.0%).
3. F1 holds its Monday target until the next Monday with a 2% band.
4. For K1 I assumed ETH flexible staking was available to EU retail from 2023-05, after Ethereum's Shapella upgrade enabled withdrawals. I used the optimistic end (50%) of Bitvavo's stated flexible-staking commission range.
5. U1 was not run, because the free data source is gone (§5.4).

---

## 4. The benchmark and the reference strategy on common data

| Series, 2018-01-01 → 2026-11-30, EUR | CAGR | Vol | Sharpe | MaxDD | Turnover/yr |
|---|---|---|---|---|---|
| **SXR8** buy-and-hold | **14.6%** | 16.9% | **0.89** | −33.8% | 0 |
| `crypto_trend_v1`, Binance→EUR (reference for all blends) | 25.7% | 28.5% | 0.95 | −36.0% | 11.6 |
| `crypto_trend_v1`, Coinbase EUR (cross-check) | 26.0% | 28.2% | 0.96 | −35.8% | 11.6 |
| `crypto_trend_v1`, Coinbase EUR, 2017-07 → (research/07 headline) | 31.8% | 28.2% | 1.12 | −35.8% | 11.2 |

- The research/07 headline reproduces exactly (31.6% / 1.12 / −37% quoted; 31.8% / 1.12 / −35.8% here).
- The higher number comes from starting in July 2017. research/07's Binance-USDT table (29.7% / 1.06) was in cash until 2018-08 because its 365-day vote needed a year of Binance history. That is why it shows −18% for 2018, against −24% to −30% here.
- **On common dates, v1 is 26% / 0.96 / −36%.**

Sub-periods (Sharpe / CAGR), SXR8 against v1:

| | 2018–20 | 2021 | 2022 | 2023–26/11 |
|---|---|---|---|---|
| SXR8 | 0.69 / +12% | 2.58 / +41% | −0.71 / −14% | 1.28 / +19% |
| v1 (Binance→EUR) | **1.09 / +32%** | 1.88 / +89% | −1.67 / −23% | 0.91 / +24% |

v1 beats SXR8 on both CAGR and Sharpe only in 2018–20. In 2021 and 2023–26 it has more return but a lower Sharpe. In 2022 it lost more. The bootstrap CI of Sharpe(v1) − Sharpe(SXR8) is [−0.64, +0.75], with P(> 0) = 0.55.

---

## 5. Results

### 5.1 Idea 1 — time-series trend on large alts

Full sample, net of costs:

| Trial | CAGR | Vol | Sharpe | MaxDD | Turnover/yr | Avg exposure | Cost drag | Corr. w/ v1 |
|---|---|---|---|---|---|---|---|---|
| SXR8 | 14.6% | 16.9% | 0.89 | −33.8% | – | 100% | – | – |
| v1 (reference) | 25.7% | 28.5% | 0.95 | −36.0% | 11.6 | 40% | 4.0% | 1.00 |
| A1 ALT-TREND-10 | 6.8% | 21.3% | 0.42 | −41.2% | 5.0 | 25% | 1.9% | 0.80 |
| A2 ALT-TREND-20 | 5.6% | 20.1% | 0.37 | −32.7% | 4.3 | 22% | 1.6% | 0.79 |
| A3 ALT-TREND-5 | 8.8% | 23.1% | 0.48 | −43.1% | 6.0 | 28% | 2.3% | 0.77 |
| A4 BREADTH-12 (BTC+ETH+10 alts) | 10.1% | 21.9% | 0.55 | −39.6% | 5.3 | 28% | 2.0% | 0.87 |
| A5 BLEND-50 (v1 + 50% A1) | 16.6% | 23.7% | 0.77 | −37.3% | 8.4 | 33% | 2.9% | 0.96 |
| A6 BLEND-25 (v1 + 25% A1) | 21.3% | 25.8% | 0.88 | −35.7% | 10.0 | 36% | 3.4% | 0.99 |
| A7 A1 × BTC trend gate | 9.3% | 17.1% | 0.60 | −25.5% | 4.3 | 17% | 1.7% | 0.77 |
| A8 Zarattini et al. replication (top-20) | 3.8% | 5.5% | 0.70 | −8.4% | 0.7 | 4% | 0.3% | 0.61 |
| A9 A1, survivors only | 9.0% | 20.9% | 0.52 | −40.4% | 4.8 | 25% | 1.9% | 0.79 |
| A10 A1 at 50 bp | 6.0% | 21.3% | 0.38 | −42.1% | 5.0 | 25% | 2.7% | 0.80 |
| X EW top-10 alt basket, buy-and-hold | −18.0% | 84.4% | 0.20 | −94.3% | 12.7 | 98% | 3.8% | 0.70 |

Sub-periods (Sharpe / CAGR / MaxDD):

| Trial | 2018–20 | 2021 | 2022 | 2023–26/11 |
|---|---|---|---|---|
| SXR8 | 0.69 / +12% / −34% | 2.58 / +41% / −4% | −0.71 / −14% / −17% | 1.28 / +19% / −23% |
| v1 | 1.09 / +32% / −32% | 1.88 / +89% / −18% | −1.67 / −23% / −24% | 0.91 / +24% / −27% |
| A1 | 0.05 / −1% / −30% | 2.55 / +96% / −12% | −1.71 / −25% / −26% | 0.40 / +6% / −29% |
| A4 | 0.27 / +4% / −30% | 2.44 / +95% / −14% | −1.72 / −25% / −26% | 0.55 / +10% / −26% |
| A6 | 0.93 / +23% / −29% | 2.07 / +90% / −17% | −1.75 / −24% / −25% | 0.85 / +20% / −25% |
| A7 | −0.13 / −4% / −25% | 2.82 / +86% / −8% | −1.25 / −9% / −10% | 0.63 / +10% / −19% |
| A8 | 0.24 / +1% / −7% | 1.83 / +12% / −4% | −1.26 / −2% / −2% | 0.86 / +5% / −7% |

Calendar years (%):

| | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 YTD |
|---|---|---|---|---|---|---|---|---|---|
| SXR8 | −1 | 34 | 7 | 41 | −14 | 22 | 32 | 5 | 16 |
| v1 | −30 | 32 | 147 | 89 | −23 | 39 | 66 | −2 | 3 |
| A1 | −18 | 1 | 16 | 96 | −25 | 27 | 16 | −9 | −5 |
| A6 | −27 | 25 | 105 | 90 | −24 | 37 | 53 | −3 | 1 |
| EW alts | −69 | −13 | 51 | 387 | −88 | 71 | 16 | −46 | −35 |

**What the numbers say.**
- **The alt trend sleeve only shines in one year, 2021.** Over the other eight years it earned roughly nothing.
  - Even gross of all costs, A1 makes 8.7%/yr at Sharpe 0.50. Costs are not the reason it fails.
  - The underlying problem is the asset class: the equal-weight top-10 alt basket lost 18%/yr while BTC gained. A trend filter turns a −18%/yr asset into a +7%/yr one, which is impressive, but not enough.
- **Breadth does not work like managed futures**, measured per quarter on daily returns of the top-10 alts plus BTC:
  - average pairwise correlation 0.60 (0.68 when BTC < SMA200, 0.56 otherwise);
  - effective number of independent bets out of 11 (eigenvalue measure) **2.5**, falling to **2.0** in BTC downtrends;
  - on the 169 days BTC fell more than 5%, the alt basket fell 9.5% (BTC −7.7%); on the 190 days BTC rose more than 5%, alts rose 7.2% (BTC +7.8%);
  - in the 16 months BTC lost more than 15%, alts lost 27% (BTC −23%);
  - downside beta 1.14, upside beta 0.84;
  - A1's correlation with v1 is 0.80 overall and 0.81 while v1 is more than 15% under water. The sleeve adds risk exactly when v1 is already losing.
- **Per-coin results show the survivorship trap.**
  - Picked with hindsight, SOL (Sharpe 0.87 from 2021) and LINK (0.78) look fine.
  - The same rule on DOT (−0.16), LTC (0.11), AVAX (0.35) and XRP (0.37) is poor.
  - Nobody knew in 2018 which of these would be the SOL.
- **Survivorship bias, measured.** Running A1 on survivors only adds **+2.2 pp/yr CAGR and +0.10 Sharpe** (2018–20: +5 pp). That is smaller than research/07's +6 to +25 pp for cross-sectional momentum, because a trend filter sits in cash in most collapses.
- **Noise null.** I shifted each coin's trend score by a random offset of 180 days or more, which keeps exposure, turnover and signal persistence but destroys timing. Over 300 draws the random sleeves average Sharpe **0.26** (sd 0.13); **11%** of them beat the real A1's 0.42. The alt trend timing is not distinguishable from luck at 5%.
- **The Zarattini et al. replication (A8)** keeps its low volatility (5.5%) and small drawdown (−8%), but earns 3.8%/yr at Sharpe 0.70, against the paper's 18% at 1.57.
  - Cost drag is only 0.3%/yr, so the gap is not our higher fee.
  - The likely causes are the sample (theirs includes 2015–17, ours starts in 2018) and the data (CMC aggregate prices and volumes, memecoins included).
  - It doesn't beat SXR8 on CAGR (bootstrap CI of the difference −20.5 to −2.0 pp) or on Sharpe.

### 5.2 Idea 2 — BTC-dominance / alt-season rotation

Point-in-time dominance history isn't free (it needs paid CoinGecko or CoinMarketCap keys), so the test uses the tradable equivalent: the ratio of an equal-weight top-10 alt index to BTC.

| Trial | CAGR | Vol | Sharpe | MaxDD | Turnover/yr | Cost drag | 2018–20 | 2021 | 2022 | 2023–26 |
|---|---|---|---|---|---|---|---|---|---|---|
| D1 fast (28/56/91-day ratio votes) | 20.7% | 31.4% | 0.76 | −45.1% | 28.1 | 10.5% | 0.98 / +30% | 1.96 / +99% | −2.29 / −29% | 0.60 / +15% |
| D2 slow (91/182 + SMA200) | 16.4% | 31.3% | 0.64 | −52.4% | 23.6 | 8.2% | 0.86 / +25% | 1.94 / +96% | −2.36 / −32% | 0.47 / +11% |
| D3 50% v1 + 50% D1 | 23.1% | 28.9% | 0.86 | −39.3% | 20.7 | 7.5% | 1.07 / +32% | 1.97 / +93% | −2.04 / −27% | 0.75 / +19% |

- The alt/BTC ratio has almost no weekly persistence. AR(1) coefficients: 2018–20 +0.07, 2021 +0.10, 2022 +0.01, 2023–26 +0.11 (t ≈ 1.6).
- The rule held alts on 34% (fast) and 25% (slow) of risk-on days, and switching cost 8–11%/yr.
- D1 does beat SXR8 on CAGR, but its Sharpe is lower (0.76 vs 0.89). It also trails v1's Sharpe by 0.19 (90% CI of the difference [−0.49, +0.10]).
- D3 lowers v1's Sharpe from 0.95 to 0.86. **Reject.**

### 5.3 Idea 3 — listing events, measured from when a retail bot can act

Day 0 is the first daily candle on the listing venue: Coinbase Exchange `/products/{id}/candles` (852 products, including 349 delisted), Binance first kline, and Upbit `/v1/candles/days` (only the 307 KRW markets still listed, so Upbit has survivorship that *flatters* post-listing returns).
- Announcements come hours to days earlier, so day 0 is the earliest close at which a daily bot can buy after a public listing.
- Returns are log returns in excess of BTC, on the prices of the other exchange (Binance for E1 and E3, Coinbase USD for E2).
- Coins need at least 30 days of prior trading elsewhere. Memecoins are excluded.

| Event | N | CAR[−30,−1] | CAR[0] | CAR[+1,+5] | CAR[+1,+30] | CAR[+1,+90] | Share > 0, [+1,+30] |
|---|---|---|---|---|---|---|---|
| E1 Coinbase listing (2018-08 → 2026-10) | 145 | **+18.7%** (t 4.9) | +1.0% (t 1.1) | −4.9% (t −2.9) | **−16.0%** (t −5.6) | −26.8% (t −6.8) | 23% |
| E2 Binance listing of Coinbase coins (2019-09 → 2026-09) | 37 | +8.7% (t 1.5) | **+21.1%** (t 4.8) | −14.1% (t −5.4) | **−24.8%** (t −5.4) | −48.4% (t −5.4) | 14% |
| E3 Upbit KRW listing (2018-04 → 2026-11) | 100 | −0.4% (t −0.1) | **+20.9%** (t 8.2) | −11.5% (t −8.4) | **−19.1%** (t −6.2) | −34.0% (t −7.4) | 21% |
| *Unconditional top-100 alt, any 30 days* | | | | | −7.5% (median −8.7%) | | |

Medians tell the same story (E1 −15.9%, E2 −23.8%, E3 −23.3% over days +1 to +30). Against the −7.5% unconditional baseline, the excess loss is significant: t ≈ −3.0 (E1), −3.7 (E2) and −3.7 (E3). It holds in every era: E1's 30-day drift was −31% (2018–20), −11% (2021–22) and −17% (2023–26).

The trading rules (buy at the close of day 0, hold 5 or 30 days, equal-weight, 35 bp per side) all lost heavily: E1-5 −44%/yr, E1-30 −69%, E2-5 −39%, E2-30 −42%, E3-5 −71%, E3-30 −61%.

**Interpretation.**
- The literature's listing "pop" (Li et al.: +33% Coinbase, +23% Binance on announcement day) is real but goes to holders before the listing.
- For Coinbase most of it now happens before the first trade: +19% in the 30 days before, as roadmap additions leak or are announced.
- After day 0, listed coins underperform BTC by a lot. A long-only retail account can't harvest this.
- It is useful as an **avoid rule** for any future alt or memecoin strategy: no new position in a coin within 90 days of its first trading day on Coinbase, Binance or Upbit.

### 5.4 Idea 4 — token unlocks

- **Not testable with public, free, point-in-time data today.**
  - DefiLlama's emissions endpoint returned HTTP 402 ("only available on the DefiLlama Pro API").
  - Its open-source adapter repository could not be downloaded from this session (GitHub access is limited to the session's own repositories).
  - TokenUnlocks, CryptoRank and Messari need accounts or keys.
  - CoinMetrics' free supply series does not cover the unlock-heavy tokens (APT, ARB, OP, SUI, AVAX, dYdX all returned "not supported").
- The evidence is industry-only. Keyrock reports ~90% negative price pressure across >16,000 events, starting ~30 days before.
- The pre-registered A1 alt sleeve is the only place this filter would apply, and it fails on its own (§5.1). So even a perfect unlock filter would have to add more than 8 pp/yr to matter.
- **EXCLUDE (untestable). No trial counted.**

### 5.5 Idea 5 — staking as carry

| Variant (on v1's ETH leg) | Added return | CAGR | Sharpe |
|---|---|---|---|
| v1, no staking | – | 25.74% | 0.945 |
| K1: Bitvavo flexible staking, 50% commission, from 2023-05 | +0.14%/yr (+0.34%/yr since 2023-05) | 25.91% | 0.950 |
| Upper bound: 100% of Lido APR from 2020-12, no commission | +0.46%/yr | 26.31% | 0.961 |

Inputs:
- Lido stETH APR from DefiLlama yields: 4.5% (2022), 4.3% (2023), 3.2% (2024), 2.8% (2025), 2.4% (2026).
- v1 holds 17.7% of NAV in ETH on average.

Terms, as found:
- **Bitvavo:** flexible staking has no lock-up and staked coins stay tradable. Its commission is 50–80% of protocol yield for flexible staking and 10–40% for fixed (30-day lock, not tradable). Bitvavo states staking is **not** MiCA-regulated. [secondary: search snippet of Bitvavo's pages; its site returned 403]
- **Kraken:**
  - rates before its commission: ETH 2.33% (bonded only), SOL 2.67% flexible / 5.41% bonded, ADA 2.8% flexible, DOT 1.61% / 3.24%;
  - weekly payouts; flexible staking pays on only up to 50% of the assets;
  - [opened, kraken.com/features/staking-coins] Kraken's support pages give a 30% commission on flexible staking and Auto Earn, tiered from 20% on bonded; bonded coins can't be traded during the ≥3-day unbonding [secondary].
- For a daily-rebalanced book only flexible staking is usable, and it pays about 1–1.5%/yr on ETH after commission.

Tax (Germany):
- Staking rewards are income under §22 Nr. 3 EStG at market value when received (BMF letter of 2025-03-06) [secondary].
- In a trend strategy that sells often, the coins are taxed again on disposal within a year.

**Verdict:** +0.1–0.5%/yr is noise relative to the strategy's ±0.6 Sharpe CI. It adds custody, commission and tax-bookkeeping work. **PAPER ONLY:** use it if the venue does it automatically on held ETH and the tax handling is trivial, but don't treat it as a strategy. I did not evaluate alt staking (SOL, ADA, DOT), because no alt sleeve passes.

### 5.6 Idea 6 — other

| Trial | CAGR | Sharpe | MaxDD | Sub-periods (Sharpe / CAGR) |
|---|---|---|---|---|
| F1 long-only LTW size + 3-week momentum, top-30 liquid, weekly, × BTC trend | −21.8% | −0.15 | −95.8% | −0.03 / −16% · 2.11 / +271% · −2.54 / −60% · −0.66 / −41% |
| F2 v1 × 0.5 when SXR8 < SMA200 | 24.1% | 0.93 | −36.9% | 1.08 / +31% · 1.88 / +89% · −1.62 / −21% · 0.83 / +20% |

- F1 confirms research/07: the long-only side of crypto factors is alt beta plus turnover.
- F2: the equity regime only helped in 2022. Elsewhere it cut exposure for nothing.
- **On-chain signals** (NVT, exchange flows): no new trial. research/10 tested MVRV, exchange flows and active addresses on BTC and found nothing robust. Free alt-coin on-chain series are sparse and revised after the fact.

---

## 6. Multiple testing and uncertainty

- **Trials:** 32 here (11 in idea 1, 8 per-coin diagnostics, 3 in idea 2, 6 listing rules, 2 staking, 2 in idea 6) + 139 earlier = **N = 171**.
- **Deflated Sharpe**, with SR0 from (i) the null sampling variance (1/T per day), giving SR0 = 0.91 annualised, and (ii) the variance of this study's trend-family trial Sharpes (sd 0.21), giving SR0 = 0.56:

| Strategy | Sharpe | DSR (null SR0 0.91) | DSR (family SR0 0.56) | Gate (lower) |
|---|---|---|---|---|
| K1 v1 + ETH staking | 0.95 | 0.55 | 0.88 | fail |
| v1 (reference) | 0.95 | 0.54 | 0.88 | fail |
| F2 equity regime | 0.93 | 0.52 | 0.86 | fail |
| SXR8 (for scale) | 0.89 | 0.48 | 0.84 | – |
| A6 v1 + 25% alt trend | 0.88 | 0.46 | 0.83 | fail |
| D3 v1 + alt-season | 0.86 | 0.44 | 0.82 | fail |
| D1 alt-season | 0.76 | 0.32 | 0.72 | fail |
| A8 Zarattini replication | 0.70 | 0.27 | 0.66 | fail |
| A4 BREADTH-12 | 0.55 | 0.14 | 0.49 | fail |
| A1 alt trend top-10 | 0.42 | 0.07 | 0.33 | fail |

- **Stationary bootstrap** (mean block 20 days, 1,000 draws), 90% CIs:

| Strategy | Sharpe CI | Sharpe − v1 | P(beats v1) | CAGR − SXR8 |
|---|---|---|---|---|
| A1 | [−0.19, 1.03] | −0.54 [−0.93, −0.15] | 0.01 | −7.4 pp [−21.4, +6.8] |
| A4 | [−0.07, 1.17] | −0.41 [−0.72, −0.09] | 0.02 | −4.0 pp [−18.5, +11.1] |
| A5 | [0.14, 1.41] | −0.18 [−0.35, −0.02] | 0.03 | +2.8 pp [−13.4, +21.0] |
| A6 | [0.25, 1.52] | −0.07 [−0.15, +0.01] | 0.08 | +7.8 pp [−10.8, +29.1] |
| A7 | [−0.03, 1.21] | −0.36 [−0.78, +0.08] | 0.09 | −5.2 pp [−18.3, +7.9] |
| A8 | [0.08, 1.29] | −0.26 [−0.79, +0.28] | 0.21 | −10.8 pp [−20.5, −2.0] |
| D1 | [0.06, 1.42] | −0.19 [−0.49, +0.10] | 0.14 | +8.0 pp [−15.8, +36.0] |
| D3 | [0.20, 1.53] | −0.08 [−0.24, +0.08] | 0.19 | +10.1 pp [−12.0, +36.1] |
| F2 | [0.29, 1.58] | −0.02 [−0.10, +0.06] | 0.37 | +11.0 pp [−10.4, +34.9] |
| v1 | [0.32, 1.59] | – | – | +12.8 pp [−8.7, +37.9] |

- **Noise null** (§5.1): the alt trend sleeve's timing beats 89% of randomly shifted copies (p ≈ 0.11).
- **Gate check.** No candidate meets (a): the best sub-period count is 1 of 4. None meets (b): every blend has a lower Sharpe than v1, and no blend raises CAGR. None meets (c).

---

## 7. EU practicalities (as of 2026-12-22)

- **Venues.** Bitvavo (MiCA, AFM) and Kraken (MiCA, Central Bank of Ireland); see research/07 §4.1.
- **Bitvavo `/v2/markets`:** 432 EUR markets. **Kraken `AssetPairs`:** EUR pairs for all of the coins below except where noted.
  - Most frequent top-10 universe members 2018–26: BNB, XRP, ADA, SOL, TRX, LTC, LINK, AVAX, SUI, NEAR, NEO, ETC, DOT, XLM, BCH, ARB, VET, ENA, WLD, RUNE, FET, FIL, OP. All trade in EUR at both Bitvavo and Kraken.
  - Exceptions: ZEC (Kraken only); EOS, MATIC, FTM and BCC (renamed or delisted).
  - The current (Dec 2026) top-10 is BNB, ENA, NEAR, SOL, SUI, TRX, UNI, WLD, XRP, ZEC.
- **MiCA.**
  - The two venues are authorised CASPs.
  - Title II requires a crypto-asset white paper for assets admitted to trading. I did not check the ESMA white-paper register coin by coin.
  - Bitvavo says its staking service is outside MiCA.
- **Costs.** Bitvavo entry tier 15 / 25 bp maker / taker, plus 0.1–6 bp half-spread on these coins today (DOT is thinner). Kraken's entry tier (40 / 80 bp) roughly doubles the cost drag. Withdrawals are irrelevant for on-exchange trading.
- **Tax (Germany).**
  - §23 EStG: gains on coins held over 1 year are tax-free.
  - A daily trend book turns over its alt positions ~5× a year, so almost every gain is short-term and taxed at the personal rate, above the €1,000 Freigrenze.
  - Staking rewards are §22 Nr. 3 income at receipt [secondary; check the BMF letter of 2025-03-06].
  - DAC8 reporting has applied since 2026, so assume every trade is reported (research/07 §7.3).

---

## 8. Verdicts

| Idea | Verdict | Why |
|---|---|---|
| 1. Trend on large alts, standalone (A1–A4, A7) | **EXCLUDE** | Sharpe 0.37–0.60 against SXR8's 0.89. Positive only because of 2021. Timing p ≈ 0.11 against a shifted-signal null |
| 1. Alt trend as a diversification sleeve on v1 (A5, A6) | **EXCLUDE** | Lowers v1's Sharpe (0.95 → 0.88 / 0.77). Correlation 0.80 rising in drawdowns; ~2 effective bets in downtrends |
| 1. Zarattini et al. Donchian ensemble (A8) | **EXCLUDE** | Sharpe 0.70, CAGR 3.8% on 2018–26. The paper's 1.57 doesn't replicate on survivorship-free Binance data without 2015–17 |
| 2. Alt-season / dominance rotation (D1–D3) | **EXCLUDE** | Sharpe 0.64–0.76. The ratio has no reliable persistence. 8–11%/yr cost drag. The blend lowers v1's Sharpe |
| 3. Buying after Coinbase / Binance / Upbit listings | **EXCLUDE** (as a strategy) | −16% to −25% vs BTC over the 30 days after day 0; every rule lost 39–71%/yr |
| 3. Post-listing avoid rule | **Guard-rail** (no capital) | Strong, consistent negative drift (t −5 to −8). Useful for any alt or memecoin sleeve (§9) |
| 4. Token-unlock avoid filter | **EXCLUDE** (untestable) | No free point-in-time schedule data. Evidence is industry-only |
| 5. Staking ETH inside v1 | **PAPER ONLY** | +0.14%/yr realistic, +0.46%/yr upper bound. Not MiCA-covered at Bitvavo. Extra income-tax lines |
| 6. LTW long-only factor tilt (F1) | **EXCLUDE** | −22%/yr. The long-only factor is alt beta plus turnover |
| 6. Equity-regime cut (F2) | **EXCLUDE** | Sharpe 0.93 vs 0.95; helps only in 2022 |
| 6. On-chain (NVT, flows) for alts | **EXCLUDE** (not tested) | Sparse, revised data; BTC tests in research/10 negative |

---

## 9. Spec

**No spec passes. Nothing here should be built as a trading strategy.** The bot should keep `crypto_trend_v1` as its only crypto strategy, and the user should know it clears the S&P 500 bar on CAGR but not clearly on Sharpe (§4).

One reusable output is a **universe guard-rail**. It is not a strategy and carries no expected return. Any future alt or memecoin sleeve should apply it, including the other researcher's:

```yaml
guardrail: alt_universe_v1          # filter only; no capital of its own
source: Binance spot daily klines (data.binance.vision), incl. delisted symbols; per-venue first-candle dates from
        Coinbase Exchange /products/{id}/candles, Binance first kline, Upbit /v1/candles/days
rules:
  min_history_days: 200             # since first trade anywhere in the dataset
  min_30d_median_volume_usd: 1_000_000
  exclude: [stablecoins, wrapped, leveraged tokens, tokenized equities]
  post_listing_lockout_days: 90     # no NEW position within 90 days after the first trading day
                                    # on Coinbase, Binance or Upbit KRW (existing positions unaffected)
evidence: CAR[+1,+30] vs BTC  Coinbase -16.0% (n=145, t -5.6), Binance -24.8% (n=37, t -5.4),
          Upbit -19.1% (n=100, t -6.2); unconditional top-100 alt -7.5%
reproduce: scripts/events.py -> tables in §5.3 (within ±1 pp of the means)
```

If an alt sleeve is ever reconsidered, the bar to beat on 2018-01 → 2026-11 EUR data is v1 at **26% / Sharpe 0.96 / MaxDD −36%** and SXR8 at **14.6% / 0.89 / −34%**, at N ≥ 171 trials.

---

## 10. Files (session scratchpad; not committed)

All under `/tmp/claude-0/s/245975284587/scratchpad/research-alt/`:
- `PREREGISTRATION.txt`: hypotheses, universe rule, exclusion lists, trials and bar, written before any run.
- `scripts/dl_btcpairs.py`: Binance BTC-pair klines, 2017–2019.
- `scripts/build_panel.py`: combined USDT/EUR panel, 771 coins.
- `scripts/lib12.py`: universe rule, trend score, simulator with relative band and delisting haircut, stats.
- `scripts/ref.py`: v1 reproduction (Binance→EUR and Coinbase EUR) and SXR8.
- `scripts/alt.py`: idea 1 (A1–A10, X).
- `scripts/percoin.py`: per-coin diagnostics.
- `scripts/noise.py`: shifted-signal null.
- `scripts/dom.py`: idea 2.
- `scripts/misc.py`: F1, F2 and breadth diagnostics.
- `scripts/stake.py`: idea 5.
- `scripts/dl_events.py`, `scripts/dl_cb2.py`: Upbit and Coinbase listing dates and candles.
- `scripts/events.py`: idea 3.
- `scripts/validate12.py`: DSR and bootstrap.
- `raw/`: BTC pairs; `cb_products.json` and `cb_daily.json` (Coinbase); `upbit_markets.json` and `upbit_first.json`; `bitvavo_markets.json`; `kraken_pairs.json`; `lido_yield.json`.
- `out/`: pickled results; `bitvavo_books.json` (order-book snapshot).
- `papers/`: `zpb.pdf` (Zarattini et al.), `lwlw.pdf` (Li et al.) and `cht.pdf` (Cong, He & Tang), with text extracts.
- Reused: research/07's USDT panel (`research-crypto/panel/`) and Coinbase EUR candles; research/05's Yahoo SXR8.DE and EURUSD=X.

## 11. Sources (accessed 2026-12-22)

Papers:
- Zarattini, Pagani & Barbon (2025), "Catching Crypto Trends: A Tactical Approach for Bitcoin and Altcoins", SFI Research Paper 25-80, SSRN 5209907 **[opened]**: https://concretumgroup.com/wp-content/uploads/2026/02/Catching-Crypto-Trends.pdf ; https://ideas.repec.org/p/chf/rpseri/rp2580.html
- Han, Kang & Ryu, "Time-Series and Cross-Sectional Momentum in the Cryptocurrency Market: A Comprehensive Analysis under Realistic Assumptions" **[abstract]**: https://acfr.aut.ac.nz/__data/assets/pdf_file/0009/918729/Time_Series_and_Cross_Sectional_Momentum_in_the_Cryptocurrency_Market_with_IA.pdf (Cloudflare challenge; abstract via search excerpt)
- Li, Luo, Wang & Wei (2024), "Cryptocurrency Listings on Cryptocurrency Exchanges", SSRN 4715718 **[opened]**: https://loyola.edu/_media/sellinger-business/documents/academics/departments/finance/wealth-management-conference/speakers/J_Li.pdf ; AFT 2025 extended abstract: https://drops.dagstuhl.de/storage/00lipics/lipics-vol354-aft2025/html/LIPIcs.AFT.2025.11/LIPIcs.AFT.2025.11.html
- Cong, He & Tang, "Staking, Token Pricing, and Crypto Carry" (Dec 2022 draft) **[opened]**: https://www.abfer.org/media/abfer-events-2023/annual-conference/papers-investment/AC23P3055-Staking-Token-Pricing-and-Crypto-Carry.pdf ; later version NBER WP 33640: https://ideas.repec.org/p/nbr/nberwo/33640.html
- Liu, Tsyvinski & Wu (2022), JF 77(2); Liu & Tsyvinski (2021), RFS 34(6); Borri, Liu, Tsyvinski & Wu (2025), arXiv 2510.14435; Ammann et al. (2022): see research/07 §10.
- Hurst, Ooi & Pedersen (2017), JPM: see research/10 §9.
- Ante & Meyer (2021), DEF 44(2): see research/10 §9 **[abstract]**.

Industry and press **[secondary]**:
- Keyrock, "From Locked to Liquidity: What 16,000+ Token Unlocks Teach Us": https://keyrock.com/from-locked-to-liquidity-what-16000-token-unlocks-teach-us/ ; summary: https://beincrypto.com/keyrock-research-token-unlocks/
- Messari "Coinbase effect" (via CoinDesk): https://www.coindesk.com/markets/2021/04/07/coinbase-effect-means-average-91-token-price-gain-in-5-days-messari-says/
- CoinMetrics on the Coinbase effect (via Cointelegraph): https://cointelegraph.com/news/coinmetrics-finds-the-coinbase-effect-is-actually-pretty-lame
- Alt-season commentary: https://cryptobriefing.com/bitcoin-provides-spectacular-altcoin-return-on-investment
- CXO Advisory summary of Zarattini et al.: https://www.cxoadvisory.com/technical-trading/crypto-asset-trend-following-strategies/

Venues, staking and tax:
- Kraken staking coins page **[opened]**: https://www.kraken.com/features/staking-coins ; Kraken staking overview (support) **[secondary]**: https://support.kraken.com/articles/360037682011-overview-of-staking-on-kraken
- Bitvavo staking terms **[secondary; site returned 403]**: https://support.bitvavo.com/hc/en-us/articles/49299813628945 ; https://bitvavo.com/en/earn
- BMF letter of 2025-03-06, "Einzelfragen zur ertragsteuerrechtlichen Behandlung bestimmter Kryptowerte" **[secondary summaries]**: https://www.bundesfinanzministerium.de/Content/DE/Downloads/BMF_Schreiben/Steuerarten/Einkommensteuer/2025-03-06-einzelfragen-kryptowerte.html ; https://blogs.pwc.de/de/steuern-und-recht/article/247870/

Data:
- Binance archive: https://data.binance.vision/
- Coinbase Exchange: https://api.exchange.coinbase.com/products and `/products/{id}/candles`
- Upbit: https://api.upbit.com/v1/market/all and `/v1/candles/days`
- Bitvavo: https://api.bitvavo.com/v2/markets and `/v2/{market}/book`
- Kraken: https://api.kraken.com/0/public/AssetPairs
- DefiLlama yields (Lido stETH pool): https://yields.llama.fi/chart/747c1d2a-c668-4682-b9f9-296708a3dd90 ; emissions API (HTTP 402, Pro only): https://api.llama.fi/emissions
- CoinMetrics community API: https://community-api.coinmetrics.io/v4

**Unverified items (flagged).**
- Han, Kang & Ryu's numbers (abstract only).
- Keyrock's methodology.
- Bitvavo's staking commission range and the MiCA status of its staking service (search snippets of its own pages; the site blocked direct reads).
- Kraken's commission tiers (support-page summaries).
- The BMF 2025 staking treatment (secondary summaries).
- The per-coin MiCA white-paper status (ESMA register not checked).
- Order-book spreads are one calm-day snapshot.
