# 07 — Crypto: what is predictable, what eats the profit, and a spec for the bot

Researcher brief, written 2026-12-21. Scope: a daily-bar, long-only crypto strategy that a European retail investor (EUR) can run 24/7 from a home PC through an exchange API, inside the existing Rust engine. The user originally asked for a crypto bot that accounts for "gas fees and everything that could eat from the trading profit". This file covers that list item by item and then runs its own backtests.

**How to read this.** Literature figures are as the authors report them. Where I could only read an abstract or a secondary summary, I say so. "Our numbers" come from my own replication in Python (scripts and data in the session scratchpad, listed at the end). Every variant was declared in writing before the first backtest ran. Verdicts use the house labels INCLUDE / CAUTION / EXCLUDE. Crypto trades 365 days a year, so all annualisation here uses **365**, not 252.

**Bottom line.**
- A trend filter on BTC and ETH, sized by volatility, held up after costs.
  - Long when a multi-lookback vote says so, cash otherwise.
  - Over 2018-01 to 2026-11 the net Sharpe was **1.06** against **0.59** for BTC buy-and-hold. Max drawdown was **−35%** against **−81%**.
  - It held up in three sub-periods and on EUR prices back to 2016. It passes a deflated-Sharpe test for 14 trials (DSR 0.97).
  - It earned less than buy-and-hold in strong bull years (2020, 2023, 2024). Most of the edge is drawdown avoidance, not extra return.
- Cross-sectional alt-coin momentum exists as a gross long-short factor, about +1% a week. It does **not** survive long-only implementation at retail costs. A top-20 alt basket lost money against BTC.
- Funding-rate carry was huge in 2020-21 but has compressed to a few percent a year. It needs perpetual futures, which EU retail can reach only through MiFID-licensed venues under CFD-style rules. **EXCLUDE for now.**
- "Gas" matters only for on-chain transfers or DEX trades. At a centralised exchange the real costs are taker fees (0.25–0.80% per side at the lowest tier), spread and slippage, and above all **taxes**.

---

## 1. Question

Which crypto return patterns are (a) documented in peer-reviewed or serious working-paper research, (b) still present after publication, and (c) large enough to survive realistic EU retail costs on a daily-bar, long-only bot? What is the full list of costs, and which venue, data source and parameters should the bot pre-register?

---

## 2. Literature: effect sizes, samples and what happened later

### 2.1 Time-series momentum and investor attention (Liu & Tsyvinski 2021)
- **Liu, Y. & Tsyvinski, A. (2021), "Risks and Returns of Cryptocurrency", *RFS* 34(6), 2689–2727** (NBER WP 24877, 2018).
  - Verified from the RePEc abstract: crypto returns "are driven and can be predicted by factors that are specific to cryptocurrency markets". There is "a strong time-series momentum effect", and proxies for investor attention strongly forecast returns.
  - Returns have little exposure to stock, currency or commodity factors. They load on network-adoption factors, not on production-cost factors.
  - Sample: BTC, XRP and ETH, roughly 2011–2018.
  - **Unverified:** the coefficient sizes. Secondary sources quote a one-standard-deviation weekly BTC return forecasting about +3% next week, and a Google-search shock forecasting about +1.8–2.5% next week, with figures that differ across drafts. I could not open the full paper (NBER and SSRN returned 403).
- **Post-publication check, our numbers.** A weekly AR(1) regression of BTC and ETH log returns gives a **positive slope in every sub-period**, but no single period is significant at 5%:

  | Coin | 2015–17 | 2018–20 | 2021–23 | 2024–26/11 |
  |---|---|---|---|---|
  | BTC | +0.007 (t 0.1) | +0.022 (t 0.3) | +0.135 (t 1.7) | +0.113 (t 1.4) |
  | ETH | +0.073 (t 0.7) | +0.061 (t 0.8) | +0.088 (t 1.1) | +0.135 (t 1.7) |

  A one-sd move predicts +0.1% to +1.3% the next week, well below the ~3% quoted for the original sample.
- **The authors' own update.** Borri, Liu, Tsyvinski & Wu (2025, arXiv 2510.14435) do not revisit TSMOM. They confirm that crypto's Sharpe ratio is "broadly similar" to equities': weekly Sharpe 0.13 for BTC against 0.11 for stocks, 2014–Sep 2025. They also find the crypto–equity correlation rose from **2% before 2020 to 37% after**.

### 2.2 Technical / trend rules on BTC and ETH
- **Detzel, Liu, Strauss, Zhou & Zhu (2021), *Financial Management* 50(1), 107–137.** Price-to-moving-average ratios (roughly 5 to 100 days) forecast daily BTC returns in and out of sample. MA strategies earn significant alpha and improve the Sharpe ratio over buy-and-hold (RePEc abstract). The authors offer a rational-learning explanation: hard-to-value fundamentals.
- **Hudson & Urquhart (2021), *Annals of Operations Research* 297, 191–220** (open-access copy at Reading).
  - About 15,000 rules from five families (MA, filter, support/resistance, oscillators, channel breakouts), tested on two BTC markets, LTC, ETH and XRP.
  - Significant predictability survives data-snooping corrections (Reality Check / SPA / stepwise tests).
  - Break-even costs are far above typical fees, and rules cut the deep drawdowns of buy-and-hold.
  - **But "there is no predictability for Bitcoin in the out-of-sample period"**, while other coins kept it.
- **Wei, Kyriakou, Sermpinis & Stasinakis (2023), *IJFE*, "Cryptocurrencies and Lucky Factors".**
  - Tested 7,846 technical rules, five log-MA ratios and 59 fundamentals on 12 coins, using the Lucky Factors and SPA tests.
  - Only the **short-term log-MA ratio** and a hashrate index show genuine IS and OOS profitability. The authors "question the value of both technical and fundamental analysis".
- **Borgards (2021), *NAJEF* 57, 101428.** Dynamic TSMOM on 20 coins against US stocks. Momentum periods are longer and stronger in crypto, and the strategy beats buy-and-hold on a risk-adjusted basis (abstract only).
- **Post-publication, our numbers (§5).** Every simple trend rule on BTC and ETH from 14 to 365 days beat buy-and-hold's Sharpe net of 27 bp per side, 2018–2026/11. Very short rules (7–10 days) did not. The plateau is broad, which is the robustness sign we want. The gain comes from sitting out 2018 and 2022 (−72% and −64% years for BTC), not from extra upside.

### 2.3 Cross-sectional momentum, size and reversal
- **Liu, Tsyvinski & Wu (2022), "Common Risk Factors in Cryptocurrency", *JF* 77(2), 1133–1177** (read in full).
  - Sample: 1,707 coins, 2014–2018, weekly rebalance.
  - A three-factor model (market, size, momentum) prices the cross-section.
  - Quintile long-short momentum spreads were **2.7% / 3.3% / 4.1% / 2.5% per week** for 1/2/3/4-week momentum.
  - Momentum works among large coins (4.2%/week, significant) and not among small coins (0.6%/week, insignificant).
  - Small-minus-big earned more than 3%/week before costs. Most equity "factor zoo" signals do not work in crypto.
- **Update by the same group (Borri et al. 2025, Table 2).** The 2-week momentum quintile spread is **2.6%/week full sample (t 3.9) and 2.1%/week post-2020 (t 3.7)**, value-weighted, before costs. 12- and 24-week momentum is insignificant.
- **Fieberg, Günther, Poddig & Zaremba (2024), *IRFA* 92, 103106.** Across 20,736 research designs for 43 sorting variables, "size and momentum remain consistently robust". Non-standard errors (variation across reasonable design choices) exceed standard errors, and the smallest coins drive most of it.
- **Dobrynskaya (2023), *J. Alternative Investments* 26(1), 65–76.** About 2,000 coins, 2014–2020. Momentum peaks at roughly 2-week sort and hold periods. Reversal appears after **about 4–6 weeks**, much faster than the ~1 year seen in equities.
- **Fičura (2023), FFA WP 5:003.** The weekly *reversal* reported earlier lives only in small, illiquid coins (t = −7.31). Large, liquid coins show weekly *momentum* (t = 2.33).
- **Grobys & Sapkota (2019), *Economics Letters* 180, 6–10.** 143 coins, 2014–2018, monthly data: **no significant momentum payoffs**.
- **Survivorship: Ammann, Burdorf, Liebi & Stöckl (2022), St. Gallen working paper, not refereed.**
  - Sample: 3,904 coins, 2014–2021.
  - Survivorship and delisting bias is **0.93%/yr for value-weighted** portfolios and **62.19%/yr for equal-weighted** ones.
  - The size premium is overstated by 50% in survivor-only samples.

### 2.4 Volatility management
- I found **no peer-reviewed paper** that applies Moreira-Muir-style volatility management to crypto and reports net results. Search hits were blogs and an implausible preprint.
- Equity evidence and its critiques are in research/01 §4.
- **Our numbers:**
  - Scaling 50/50 BTC/ETH to a 50% vol target **did not raise the Sharpe** (0.55 against 0.60). It did cut max drawdown from −87% to −67%.
  - On top of the trend ensemble it lifted Sharpe slightly (1.00 → 1.06) and cut drawdown from −46% to −35%.
- Treat vol targeting as risk control, not alpha. That matches the critique literature for stocks.

### 2.5 Carry: perpetual funding and the cash-and-carry basis
- **Schmeling, Schrimpf & Todorov (2023), "Crypto carry", BIS WP 1087** (BIS abstract page).
  - Futures-spot carry "can exceed 60% per year" and varies strongly over time.
  - It is driven by trend-chasing small investors who want leverage, and by scarce arbitrage capital.
  - Cash-and-carry is risky: margin spikes and liquidations hit in drawdowns.
- **He, Manela, Ross & von Wachter, "Fundamentals of Perpetual Futures"** (arXiv 2212.06888, read in full).
  - Perp–spot deviations average **52–90% per year in absolute terms** across coins (2020–2022). They shrink by about 22 pp a year and fell about 80% after 2022.
  - A random-maturity arbitrage on BTC earns Sharpe **3.35 at high retail-level fees (3.27 after spreads)**, up to 11.65 for zero-fee market makers.
  - The paper links Alameda's and Three Arrows' collapse to their move from arbitrage into directional bets in 2021–22.
- **Borri et al. (2025), Fact 9.** Over 2020–2025 the carry Sharpe was 6.45. It fell to 4.06 from 2024 and turned **negative in 2025**. Mean funding was about 8% a year.
- **Our numbers (Binance UM funding, 2020-01 to 2026-11).** A 1× delta-neutral hedge with half the capital in spot and half as perp margin earns, on capital:

  | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 YTD |
  |---|---|---|---|---|---|---|
  | 11.8% | 18.6% | 1.3% | 4.1% | 6.4% | 2.6% | 1.3% |

  These figures are before basis mark-to-market and exchange risk. Funding was negative on 27% of days in 2022 and 24% in 2026. A switching rule (on only when 7-day funding > 5% annualised) did *worse* than always-on, because each switch costs four legs.

### 2.6 Day-of-week and time-of-day
- **Caporale & Plastun (2019), *FRL* 31, 258–269.** Higher Monday returns for BTC only. In trading simulations the effect is not distinguishable from random.
- **Long, Zaremba, Demir, Szczygielski & Vasenin (2020), *FRL* 35, 101566.** Cross-sectional same-weekday seasonality in 151 coins, 2016–2019.
- **Shen, Urquhart & Wang (2022), *Financial Review* 57(2), 319–344.** The first half-hour return predicts the last half-hour return within the UTC day. This is an intraday effect, out of scope for a daily bot.
- **Our numbers.** BTC mean daily return by weekday, 2018–2026/11: the largest |t| is 2.11 (Wednesday +0.34%) across 7 tests. Signs flip between sub-periods. With a Bonferroni threshold of about 2.7, nothing survives. **EXCLUDE.**

---

## 3. What is disputed

1. **Does trend work, or does it just avoid crashes?** Hudson & Urquhart find no BTC predictability in their OOS window, and Wei et al. find almost nothing survives Lucky-Factor testing.
   - Our weekly AR(1) slopes are positive but insignificant.
   - Our trend results work by **cutting exposure in prolonged bear markets** (2018, 2022, 2026), not by forecasting next week.
   - This is the crypto version of the Huang-Li-Wang-Zhou critique in research/01 §1. Treat the strategy as risk management with an expected Sharpe edge, not as an alpha engine.
2. **Cross-sectional momentum: real but small, and mostly in the long-short spread.**
   - The original 3–4%/week spreads come from 2014–2018, when thousands of tiny coins traded.
   - Among the top 20–100 liquid coins on Binance we measure about **1%/week gross** (t ≈ 2.4–2.8, §5.3), with the 2018–2020 sub-period insignificant.
   - Grobys & Sapkota find nothing at monthly frequency. Fieberg et al. show results depend heavily on design choices.
3. **Carry decay.** All sources agree carry has compressed since 2022–24. Whether it comes back in the next leveraged bull market is open. It did come back briefly in 2024.
4. **Crypto as a diversifier.** The pre-2020 near-zero equity correlation is gone (37% after 2020). Don't count on crypto to hedge the stock sleeves.
5. **Data choices move results** (Fieberg et al. 2024): exchange, bar time, universe filter and weighting all matter. That is why §8 pins all of them down.

---

## 4. Full cost anatomy (EU retail, December 2026)

### 4.1 Trading fees by venue (spot, lowest tiers; checked 2026-12-21)

| Venue (EU entity, licence) | Maker / taker at entry tier | Next tiers | SEPA deposit / withdrawal | Notes |
|---|---|---|---|---|
| **Bitvavo** (NL, MiCA via AFM, June 2025) | **0.15% / 0.25%** (€0+) | 0.10/0.20 at €100k; 0.05/0.14 at €1M | free / free (API `withdrawalFee: 0`) | Min order **€5**. EUR pairs are "Category A". Public REST and WebSocket API. Cheapest small-account option found. |
| **Kraken Pro** (IE, MiCA via Central Bank of Ireland, June 2025) | **0.40% / 0.80%** ($0+) | 0.30/0.60 at $2.5k; 0.22/0.38 at $10k; 0.12/0.25 at $100k | SEPA withdrawal €1 (instant €0.90) | Min ~0.00006 BTC (≈€2.5). Stablecoin/FX pairs 0.20/0.20. Kraken app "instant buy" is 1% plus spread: never use it. |
| **Coinbase Advanced** (LU, MiCA via CSSF, June 2025) | **0.25% / 0.50%** EU/UK entry (from 2026-09-16) | tiers from $10k (full EU tier table not verified) | not verified | Fee page blocked (403). EU entry rates from a Sept 2026 press report. |
| **Bitstamp** (LU, Robinhood group; MiCA, approval date unverified) | ~0.30% / 0.40% (<$10k) | secondary sources disagree | not verified | Official fee page would not render. Treat as unverified. |
| **Binance** | n/a | n/a | n/a | **Not MiCA-authorised.** Applied in Greece (Jan 2026) and withdrew. Not in the ESMA register as of late Nov 2026. The transition period ended 2026-07-01. **Do not use as an EU trading venue.** Its public data is still the best free research dataset. |

Fee tiers use rolling 30-day volume. A €100–€10k account trading the recommended spec (≈11× NAV a year) stays in the entry tier everywhere. **Fee tier matters more than anything else:** at Kraken's entry tier the strategy's cost drag is 3× that at Bitvavo (§5.4).

### 4.2 Spread and slippage (live order-book snapshot, 2026-12-21 ~13:00 UTC, EUR pairs)
Half-spread, then cost of a market buy of €1k / €10k / €100k against mid, in bp:

| Coin | Kraken | Bitvavo | Coinbase |
|---|---|---|---|
| BTC | 0.0 · 0.0 / 0.1 / 1.6 | 0.1 · 0.1 / 0.2 / 1.7 | 0.8 · 0.8 / 1.1 / 1.3 |
| ETH | 0.3 · 0.3 / 0.3 / 0.8 | 0.2 · 0.3 / 0.4 / 1.7 | 2.2 · 2.2 / 3.0 / 4.9 |
| SOL | 0.9 · 0.9 / 1.7 / 6.7 | 0.1 · 0.6 / 1.0 / 1.8 | 1.9 · 1.9 / 4.0 / 10 |
| ADA | 2.5 · 2.8 / 6.4 / 19 | 0.4 · 1.8 / 4.2 / 6.1 | 2.5 · 5.2 / 23 / 2,492 |
| DOGE | 2.8 · 2.8 / 4.0 / 18 | 2.1 · 2.3 / 2.5 / 18 | 7.8 · 11 / 377 / 7,011 |
| DOT | 2.9 · 5.7 / 10 / 187 | 4.3 · 6.4 / 8.9 / 219 | 3.8 · 5.8 / 39 / 27,290 |

**Takeaway.** For BTC and ETH up to €10k, spread plus impact is **≤ 1 bp**, negligible next to the fee. Mid-cap alts cost 2–10 bp at small size. EUR books on some venues are very thin beyond €10k (Coinbase EUR alts). This is one snapshot. Spreads widen sharply in crashes (not measured here), so the preset below uses 2 bp for BTC/ETH and 10 bp for alts.

### 4.3 "Gas" (on-chain network fees): when they apply
- **Trading on a centralised exchange costs no gas.** Trades are internal ledger entries.
- Gas applies only when you (a) withdraw coins to your own wallet, (b) trade on a DEX, or (c) move stablecoins on-chain.
- Exchanges charge withdrawals as a **flat fee per asset**, not market gas. For example:
  - Kraken: BTC 0.000015 BTC; ETH mainnet 0.00014 ETH; ETH on Arbitrum or Base 0.00015 ETH; USDC on Ethereum 0.40.
  - Bitvavo: BTC 0.00003, ETH 0.00051, SOL 0.011, XRP 0.57.
  - At current prices these are about €0.2–€1 per withdrawal.
- **Ethereum L1 base fee, sampled from blocks via public RPC (median of 7 blocks spaced about an hour apart):**

  | Date | Base fee (gwei) | DEX swap, ~150k gas (ETH) |
  |---|---|---|
  | 2021-11 | 107 | 0.016 (≈ $70 at the time) |
  | 2022-02 | 95 | 0.014 |
  | 2023-12 | 67 | 0.010 |
  | 2024-12 | 23 | 0.0035 |
  | 2025-03 | 0.45 | 0.00007 |
  | 2026-12 | 0.06–0.11 | ~0.00001–0.00002 (≈ €0.02) |

  Live gas on 2026-12-21: L1 0.11 gwei, Arbitrum 0.02 gwei, Base 0.006 gwei.
- **Gas was a real retail cost for DEX trading in 2020–2024 and is close to zero on L1 today.** It can spike again with demand.
- The real DEX costs are the pool fee (typically 0.05–0.30%), price impact and MEV/sandwich risk (not quantified here).
- **Verdict:** the bot trades on a CEX and never moves coins on-chain in normal operation, so gas is **zero** in the cost model. Withdrawals are an optional fixed fee per event.

### 4.4 Everything else that eats profit

| Item | Size | In the model? |
|---|---|---|
| Taker fee | 25 bp (Bitvavo) to 80 bp (Kraken tier 1) per side | yes, per order |
| Spread + slippage | BTC/ETH ≤1 bp measured, model 2 bp; alts 10 bp | yes |
| Minimum order | €5 Bitvavo; ~€2.5 Kraken | yes: no-trade band ≥ €5 |
| EUR on/off ramp | SEPA free (Bitvavo); €1 withdrawal (Kraken); card deposits 1–3% (avoid) | fixed fee per withdrawal |
| Instant-buy / app pricing | ~1% plus spread (Kraken app); much worse than the order book | never use; API only |
| Interest on idle EUR | 0% at exchanges (assumed) | 0 |
| Perp funding | pays or receives ~0–20%/yr on notional, sign varies (§2.5) | n/a (no perps in the spec) |
| Stablecoin depeg | UST 1.00 → 0.25 in 6 days (May 2022, Binance USTUSDT); USDC low ~0.88 (11–12 Mar 2023, Binance 1h bars) | avoided: hold **EUR**, not stablecoins |
| Exchange failure | FTX (Ch. 11 on 11 Nov 2022; debtors report an $8.7bn customer-asset shortfall) | not modelled; mitigated by venue choice and withdrawals (§6) |
| Delisting | 194 of 710 Binance USDT pairs (27%) stopped trading within the sample | forced exit in backtest (XS only) |
| Taxes | usually the largest item (§7.3) | engine tax module, jurisdiction preset |

---

## 5. Our replication

**Data.**
- Binance spot USDT daily klines for **all 710 non-stablecoin USDT pairs, including 194 that later delisted**, from the `data.binance.vision` bulk archive. Coverage 2017-08-17 to 2026-11-30. Daily bar = 00:00–24:00 UTC.
- Binance UM funding history (BTC, ETH, 2020-01 to 2026-11).
- Coinbase Exchange daily candles for BTC-EUR (2015-04→), ETH-EUR (2017-05→), BTC-USD and ETH-USD. Gap-free after each listing date.
- Data checks:
  - Relisted symbols (LUNA in 2022, FTT) have internal gaps. Returns are set to NaN across a gap, so no splice returns are created.
  - The LUNA collapse (82 → 0.00005 USDT) is in the data.
  - No BTC/ETH gaps.

**Protocol.** Pre-registered 14 variants (file `PREREGISTRATION.txt`).
- The signal is computed at the 00:00 UTC close of day t. The fill is at the open of bar t+1, which on a 24/7 venue is the same print. So w_t earns r_{t+1}, and a one-day extra lag is tested separately.
- Primary costs (Bitvavo taker): **27 bp per side for BTC/ETH, 35 bp for alts**.
- Idle cash earns 0%. Sharpe is measured against zero. Evaluation 2018-01-01 to 2026-11-30.
- Weights:
  - **TS-SLOW**: vote over sign(28/91/182/365-day return) plus close > SMA200, negatives → 0, w = mean of the 5 votes.
  - **TS-FAST**: lookbacks 7/14/28/56 plus SMA50.
  - **ENS**: average of SLOW and FAST, 50/50 BTC/ETH sleeves.
  - **VT**: × min(1, 50% / EWMA vol), half-life 20 days, annualised with √365.
  - **XS**: top 20 USDT pairs by 30-day median quote volume, point-in-time, ≥120 days of history. Hold the top 5 by 28-day return, equal weight, rebalanced Monday 00:00 UTC.

### 5.1 Main results, net of costs, 2018-01 to 2026-11

| Variant | CAGR | Vol | Sharpe | Sortino | MaxDD | Worst month | Turnover/yr | Avg exposure | Cost drag |
|---|---|---|---|---|---|---|---|---|---|
| BH-BTC | 18.2% | 63.9% | 0.59 | 0.84 | −81.2% | −37.3% | 0.1 | 100% | 0.0% |
| BH-ETH | 9.2% | 84.1% | 0.53 | 0.77 | −94.0% | −53.8% | 0.1 | 100% | 0.0% |
| BH-5050 (monthly rebal.) | 18.4% | 70.9% | 0.60 | 0.85 | −87.3% | −43.4% | 0.9 | 100% | 0.3% |
| TS-SLOW-BTC | 29.6% | 38.7% | 0.86 | 1.30 | −52.4% | −29.4% | 7.2 | 54% | 2.6% |
| TS-FAST-BTC | 28.1% | 37.4% | 0.85 | 1.34 | −62.7% | −13.7% | 28.6 | 52% | 10.4% |
| TS-SLOW-ETH | 22.7% | 51.6% | 0.66 | 0.95 | −65.8% | −41.9% | 7.5 | 51% | 2.5% |
| TS-FAST-ETH | 41.7% | 50.8% | 0.94 | 1.45 | −60.5% | −20.0% | 26.2 | 51% | 10.5% |
| **TS-ENS-BTCETH** | **37.7%** | 40.2% | **1.00** | 1.49 | **−46.0%** | −19.4% | 15.2 | 52% | 5.8% |
| **VT-TS-ENS** | **29.7%** | 28.1% | **1.06** | 1.63 | **−34.9%** | −10.5% | 10.8 | 40% | 3.8% |
| VT-BH-5050 | 15.8% | 46.6% | 0.55 | 0.78 | −67.2% | −31.0% | 1.9 | 73% | 0.6% |
| XS-MOM-ungated | −14.7% | 94.4% | 0.31 | 0.44 | −90.6% | −46.4% | 40.7 | 100% | 12.8% |
| XS-MOM-gated (× BTC trend) | 9.3% | 59.5% | 0.45 | 0.65 | −68.0% | −37.5% | 26.3 | 53% | 10.3% |
| XS-MOM-gated-VT | 9.0% | 33.5% | 0.43 | 0.63 | −48.0% | −21.4% | 15.3 | 31% | 5.8% |
| CARRY switching (2020-01→) | 2.9% | 0.8% | (3.41)* | | −5.7% | −0.7% | | 65% | 3.3% |
| *diag:* carry always-on (2020-01→) | 6.5% | 0.6% | (10.3)* | | −0.4% | | | | 0.0% |
| *diag:* EW top-20 by volume | −18.0% | 84.6% | 0.20 | 0.27 | −92.7% | −40.5% | 9.7 | 100% | 2.8% |
| *diag:* XS-ungated, survivors only | −8.7% | 93.5% | 0.38 | 0.54 | −93.9% | −48.5% | 39.5 | 100% | 13.3% |

\* Carry Sharpe ratios ignore basis mark-to-market, margin calls and venue risk, so they are not comparable. Treat carry as "funding income on capital".

### 5.2 Sub-periods (Sharpe / CAGR / MaxDD)

| Variant | 2018–2020 | 2021–2023 | 2024–2026/11 |
|---|---|---|---|
| BH-BTC | 0.73 / 29% / −81% | 0.52 / 14% / −77% | 0.48 / 13% / −53% |
| BH-5050 | 0.66 / 21% / −87% | 0.76 / 34% / −76% | 0.31 / 2% / −60% |
| TS-ENS-BTCETH | 1.10 / 46% / −46% | 1.11 / 49% / −46% | 0.73 / 20% / −30% |
| **VT-TS-ENS** | **1.35 / 41% / −32%** | **1.09 / 32% / −35%** | **0.72 / 17% / −28%** |
| XS-MOM-gated | 0.49 / 13% / −54% | 0.82 / 37% / −68% | 0.00 / −16% / −59% |
| Carry always-on (on capital) | 11.6%/yr (2020 only) | 7.7%/yr | 3.5%/yr |

Calendar-year returns, BH-BTC vs VT-TS-ENS:

| | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 YTD |
|---|---|---|---|---|---|---|---|---|---|
| BH-BTC | −72% | +94% | +302% | +60% | −64% | +156% | +121% | −6% | −32% |
| VT-TS-ENS | −18% | +32% | +159% | +81% | −21% | +59% | +53% | +3% | +0% |

The trend strategy lags badly in strong bull years and wins in bear years. In 4 of 9 years (2019, 2020, 2023, 2024) it returned much less than BTC. **A user who judges it year by year against BTC will want to quit in exactly the wrong years.**

### 5.3 Cross-sectional momentum replication (diagnostic, gross, equal-weight quintile L/S, weekly)

| Universe | 1-week | 2-week | 3-week | 4-week |
|---|---|---|---|---|
| Top 20 by volume | +0.69%/wk (t 1.5) | +1.23% (t 2.6) | +1.23% (t 2.4) | +1.24% (t 2.4) |
| Top 100 by volume | +0.61% (t 1.7) | +1.05% (t 2.8) | +0.87% (t 2.2) | +0.94% (t 2.3) |

By sub-period (top 100, 2-week): 2018–20 +0.63% (t 0.8), 2021–23 +1.33% (t 2.0), 2024–26 +1.10% (t 2.5).

The momentum factor is **real but about a third to a quarter of the LTW magnitude**, consistent with Borri et al.'s post-2020 2.1%/week value-weighted figure being an upper bound. Two things kill it for us:
1. **Long-only costs.** About 40× annual turnover × 35 bp ≈ 13%/yr drag.
2. **Alt beta.** The long-only top-5 basket is mostly alt market exposure, and the equal-weight top-20 alt basket lost **18%/yr** while BTC gained 18%/yr.

The gain sits in the spread (short losers), which EU retail cannot short cheaply without perps.

**Survivorship, measured.** Restricting the same XS strategy to pairs still listed at the end *raises* its CAGR by **+6 pp/yr** over the full sample and by **+25 pp/yr in 2018–2020**. This matches Ammann et al.'s warning that equal-weighted alt strategies are badly biased by survivor-only data.

### 5.4 Robustness of the trend ensemble

| Check | CAGR | Sharpe | MaxDD | Turnover/yr | Cost drag |
|---|---|---|---|---|---|
| ENS, 10 bp/side | 41.3% | 1.06 | −44.8% | 15.2 | 2.2% |
| ENS, 27 bp (Bitvavo taker) | 37.7% | 1.00 | −46.0% | 15.2 | 5.8% |
| ENS, 50 bp (Coinbase EU taker) | 32.9% | 0.91 | −47.7% | 15.2 | 10.6% |
| ENS, 80 bp (Kraken tier-1 taker) | 27.0% | 0.79 | −50.5% | 15.2 | 16.5% |
| ENS, 100 bp | 23.2% | 0.72 | −52.3% | 15.2 | 20.3% |
| ENS, +1 day execution lag | 33.9% | 0.92 | −47.7% | 17.6 | 6.5% |
| ENS, weekly (Monday) rebalance | 33.0% | 0.91 | −51.0% | 7.5 | 2.7% |
| VT-ENS, +1 day lag | 26.9% | 0.98 | −37.9% | 11.7 | 4.1% |
| VT-ENS, weekly | 25.8% | 0.95 | −41.7% | 5.9 | 2.0% |
| VT-ENS, band 0.10 | 27.3% | 0.99 | −38.0% | 6.2 | 2.1% |
| VT-ENS, band 0.20 | 29.9% | 1.03 | −39.4% | 1.9 | 0.7% |
| VT-ENS, Bitvavo maker 17 bp | 31.1% | 1.10 | −34.2% | 10.8 | 2.4% |
| VT-ENS, Kraken tier-1 82 bp | 22.2% | 0.85 | −38.9% | 10.8 | 11.3% |

**Parameter plateau.** A single rule fully long or fully in cash, net of 27 bp, 2018–2026/11. BH Sharpe is BTC 0.59, ETH 0.53.
- **Price > SMA(n):**
  - BTC: n=10 0.34, 20 0.52, 50 0.98, 100 0.87, 150 0.84, 200 0.68, 300 0.77.
  - ETH: 0.39, 0.75, 0.93, 0.68, 0.61, 0.70, 0.63.
- **r_L > 0:**
  - BTC: L=7 0.27, 14 0.75, 28 0.79, 56 0.88, 91 0.57, 182 0.64, 365 0.85.
  - ETH: 0.71, 0.72, 0.71, 0.86, 0.64, 0.31, 0.61.
- Almost every rule from 14 days to a year beats buy-and-hold. 7–10-day rules die from costs. The ensemble sits at the top of the plateau without being its best member, which is what an ensemble should do.

**EUR prices and pre-sample data (Coinbase EUR candles; the parameters were never fitted to these series):**

| Series | CAGR | Vol | Sharpe | MaxDD | Turnover/yr |
|---|---|---|---|---|---|
| BH BTC-EUR, 2016-07→2026-11 | 53.9% | 65.6% | 0.99 | −83.1% | 0.1 |
| TS-ENS BTC-EUR | 54.2% | 43.4% | 1.21 | −66.6% | 21.1 |
| VT-TS-ENS BTC-EUR | 41.6% | 31.7% | 1.25 | −46.3% | 17.4 |
| BH 50/50 BTC/ETH-EUR, 2017-07→ | 34.3% | 68.1% | 0.78 | −84.3% | 0.1 |
| VT-TS-ENS BTC/ETH-EUR, 2017-07→ | 31.6% | 27.9% | 1.12 | −37.2% | 11.0 |
| BH BTC-USD, 2016-07→2017-12 (bubble) | 642% | 80.6% | 2.89 | −36.3% | |
| TS-ENS BTC-USD, 2016-07→2017-12 | 479% | 67.7% | 2.93 | −32.5% | 14.1 |

In a pure bull market (2016–17) the trend rule matched buy-and-hold's Sharpe and gave up return, as expected.

### 5.5 Multiple testing
- **Deflated Sharpe** (Bailey & López de Prado, formulas in research/03 §A3):
  - With N=14 pre-registered trials (variance of trial Sharpes measured), SR0 = 0.42 annualised. VT-TS-ENS (SR 1.06, skew 0.31, kurtosis 9.2) gets **DSR = 0.974**; TS-ENS gets 0.958.
  - Counting all ~60 runs including the robustness grids: SR0 = 0.56, DSR 0.935 and 0.902. That is **below the 0.95 promotion gate**, so treat it as a pass at N=14 and borderline at N=60.
- **Stationary bootstrap** (mean block 20 days, 2,000 draws):
  - Sharpe(VT-TS-ENS) − Sharpe(BH-BTC) = +0.47, 90% CI [+0.09, +0.86], P(≤0) = 0.02.
  - The Sharpe of VT-TS-ENS alone has a 90% CI of [0.43, 1.70]. **The point estimate of 1.06 is very uncertain.** Plan on 0.5–0.8 live.
- **Short history.** About 9 years, two full crypto cycles, and only three or four bear phases that drive the result. MinTRL for SR > 0 at 95% is 2.4 years. Telling SR 1.0 apart from SR 0.6 would take far longer than we have.

---

## 6. Risks (beyond the backtest)

1. **Venue and custody.** FTX shows exchange assets can vanish: customer funds were commingled with Alameda, and the debtors report an $8.7bn shortfall.
   - MiCA (Reg. 2023/1114) Art. 70 and Art. 75 require CASPs to safeguard client assets and keep them segregated on-ledger from their own. That is a real improvement, but not deposit insurance.
   - **Mitigations:**
     - Use a MiCA-authorised venue.
     - Keep only the bot's working capital on the exchange.
     - Hold idle funds as **EUR, not stablecoins**.
     - Make API keys **trade-only (no withdrawal permission)** and IP-whitelist them where the venue supports it.
     - Optionally sweep long-term holdings to self-custody (one withdrawal fee, §4.3).
2. **Gap and jump risk.** Jumps are "common disasters" in crypto. Borri et al. find a significant BTC/ETH jump on roughly 40% of days pre-2020 and 15–20% after. A daily trend rule exits only after the move. The worst single month for VT-TS-ENS was −10.5%, and for BTC −37%.
3. **Regime change.** The post-2020 equity correlation is 0.37. A joint equity/crypto drawdown would hit the stock sleeves at the same time.
4. **Whipsaw and opportunity cost.** The strategy returned much less than BTC in 4 of 9 years (§5.2). It has been **in cash since late 2026** (signal 0 at 2026-11-30).
5. **Operational.**
   - API outages during crashes, and rate limits: use limit-on-close-style logic with retries.
   - Clock and timezone bugs: 00:00 UTC is 01:00 CET or 02:00 CEST.
   - Exchange maintenance windows.
   - Fat-finger risk: cap order size at target + 1%.
6. **Regulatory drift.**
   - ESMA's statement of Feb 2026 puts perps under CFD rules for retail.
   - The DAC8 reporting regime has applied since 2026-01-01, with first exchange reports to tax authorities in 2027. **Assume every trade is reported to your tax office.**

---

## 7. EU implementation

### 7.1 Venue and API
- **Primary: Bitvavo.**
  - MiCA-authorised (AFM) and the cheapest entry tier found (0.15% maker / 0.25% taker).
  - Free SEPA in and out, €5 minimum order.
  - Public REST endpoints used in this research: `/v2/markets`, `/v2/assets`, `/v2/{market}/book`, `/v2/{market}/candles`. Signed (HMAC) private endpoints place orders.
- **Alternative: Kraken Pro.**
  - MiCA via the Central Bank of Ireland; deepest EUR books for BTC/ETH (§4.2).
  - Its entry tier (0.40/0.80) is too expensive for small accounts until 30-day volume passes $10k.
  - Kraken's `OHLC` endpoint returns only the last 720 bars, so backfill history elsewhere.
- **Not Binance** (no MiCA authorisation, §4.1). Use Binance *data* only.
- **Use limit orders where practical.** A post-only limit at the touch, falling back to a taker order after N minutes, cuts the fee from 25 to 15 bp at Bitvavo. That is worth about +0.05 Sharpe (§5.4).

### 7.2 Can EU retail trade perps (and therefore carry)?
- **Only through MiFID II-licensed venues, under CFD-style product rules.**
  - ESMA (Feb 2026): perpetual futures are "almost certainly" covered by the CFD product-intervention measures whatever they are called. That brings leverage caps, margin close-out, negative-balance protection, a ban on incentives, appropriateness tests and a PRIIPs KID.
  - Licensed venues include One Trading (NL, MiFID II OTF, BTC/ETH perps for retail in DE/NL/AT since May 2025) and Kraken's Cyprus MiFID entity (EEA futures and perps since May 2025, positioned for "advanced traders").
  - The exact current retail eligibility per country is unverified.
- Binance and Bybit futures are not an option.
- **Implication:** carry is implementable in principle via Kraken EU spot + Kraken EU perps. But returns in 2025–26 were 1–3% a year on capital, you pay four legs per round trip, and you carry venue risk on both legs. **EXCLUDE** until funding regimes return. If they do, re-test with venue-specific funding data.

### 7.3 Taxes (broad strokes; verify for your country)
- **Germany (§23 EStG; BMF crypto circular 2025):**
  - Gains on coins held **more than 1 year are tax-free**.
  - Gains within a year are taxed at the personal income rate (up to 45% plus solidarity surcharge). There is a **€1,000 Freigrenze**: below it the whole amount is exempt, above it the whole amount is taxable. It covers all private disposals per year.
  - Crypto-to-crypto swaps are disposals. FIFO is the accepted lot method.
  - A trend bot with about 11× turnover a year **forfeits the 1-year exemption** that buy-and-hold enjoys.
  - Rough illustration: if all VT-TS-ENS gains were taxed at ~44%, its ~30% pre-tax CAGR becomes ~17%. That is *below* untaxed buy-and-hold BTC at 18%, though the strategy keeps its much smaller drawdowns.
  - **For a German taxable account this strategy only makes sense as risk control, or inside a structure where the 1-year rule doesn't matter.**
  - A vendor reports a plan for a flat 25% tax on crypto bought from 2027. **Unverified, not law.**
- **Elsewhere:** France taxes crypto-to-fiat disposals at a flat rate, while crypto-to-crypto swaps are not taxable events. The Netherlands taxes deemed wealth returns in Box 3 rather than realised gains. *Both are stated from memory, not verified in this session.*
- **Everywhere in the EU:** since 2026 DAC8 has CASPs collecting transaction data for automatic reporting.

---

## 8. RECOMMENDED PRE-REGISTERED SPEC: `crypto_trend_v1`

Chosen from §2 and the *pre-registered* variant VT-TS-ENS. The only post-hoc change is the explicit €5 minimum-order floor on the no-trade band, a venue constraint. At €100 NAV the floor equals the pre-registered 0.05 band, and at €1k+ the 0.05 band binds.

```yaml
strategy: crypto_trend_v1
universe: [BTC-EUR, ETH-EUR]            # no alts (XS momentum rejected, §5.3)
sleeve_weights: {BTC-EUR: 0.5, ETH-EUR: 0.5}
data:
  history: Coinbase Exchange daily candles BTC-EUR (2015-04→), ETH-EUR (2017-05→), granularity 86400, UTC-aligned
  cross_check: Binance spot BTCUSDT/ETHUSDT (data.binance.vision) and Kraken OHLC interval=1440
  live: venue candles (Bitvavo /v2/{market}/candles?interval=1d) + Coinbase as fallback; abort if |close diff| > 1%
bar: daily, close = 00:00 UTC (bar covers 00:00–24:00 UTC), 7 days/week, 365/yr
signal (per coin, computed on the EUR close):
  slow_votes: sign(P/P[-28]-1), sign(P/P[-91]-1), sign(P/P[-182]-1), sign(P/P[-365]-1), sign(P/SMA200-1)
  fast_votes: sign(P/P[-7]-1),  sign(P/P[-14]-1), sign(P/P[-28]-1),  sign(P/P[-56]-1),  sign(P/SMA50-1)
  score_slow = mean(max(v,0)), score_fast = mean(max(v,0)); score = (score_slow + score_fast)/2  in [0,1]
sizing:
  sigma_hat = sqrt(EWMA(r^2, halflife=20d)) * sqrt(365)
  w_coin = sleeve_weight * score * min(1, 0.50 / sigma_hat)     # scales down only, never levers
  gross cap 1.0, long-only, cash = EUR (never stablecoins)
rebalance:
  evaluate daily at 00:05 UTC on the 00:00 UTC close; trade coin i only if |w_target - w_current| >= max(0.05, 5 EUR / NAV)
  execution: post-only limit at best bid/ask, re-peg every 2 min, after 30 min cross the spread (taker)
venue_cost_preset: bitvavo_retail
  maker_fee: 0.0015
  taker_fee: 0.0025            # backtest assumes all-taker (conservative)
  half_spread_bps: {BTC: 1, ETH: 1}  # measured ≤0.3 bp; pessimistic
  slippage_bps: {BTC: 1, ETH: 1}
  min_order_eur: 5
  sepa_deposit: 0
  sepa_withdrawal: 0
  crypto_withdrawal: {BTC: 0.00003 BTC, ETH: 0.00051 ETH}   # only if sweeping to self-custody
  gas: 0                       # CEX trading is off-chain
  cash_interest: 0
alt_presets:
  kraken_pro_tier1: {maker: 0.0040, taker: 0.0080, sepa_withdrawal_eur: 1.0, min_order: ~0.00006 BTC}
  kraken_pro_tier3: {maker: 0.0022, taker: 0.0038}       # >= $10k 30-day volume
  coinbase_adv_eu_entry: {maker: 0.0025, taker: 0.0050}  # from 2026-09-16 (secondary source)
risk:
  kill switch: flatten and alert if data stale > 26h, or price feeds disagree > 1%
  api keys: trade-only, no withdrawal permission, IP whitelist
expected (backtest, net, 2018-01→2026-11): CAGR ~30%, vol ~28%, Sharpe ~1.06 (90% CI 0.43–1.70), MaxDD ~−35%, turnover ~11x NAV/yr, cost drag ~3.8%/yr
plan for live: Sharpe 0.5–0.8, drawdowns to −40%, multi-year underperformance vs BTC in bull markets
```

**Benchmarks to show next to it:** BH-BTC, BH 50/50 BTC/ETH (monthly rebalance), and the single rules TS-SLOW and TS-FAST, so the user sees the ensemble isn't the cherry-picked best.

### 8.1 How to validate it in the bot's engine
1. **7-day calendar.** Add a `CryptoCalendar` in which every UTC date is a session, with no holidays and no early closes. Everything that assumes 252 must take `periods_per_year` from the calendar (365): annualisation, vol targeting, √T, DSR, MinTRL and the bootstrap block length (20 days). Today `metrics.rs` hard-codes 252 (`PERIODS_PER_YEAR`). Session times are 00:00 UTC, not New York.
2. **Execution model.** Fill at the next bar's open, which equals the 00:00 UTC close (`execution: "open"` works if the open is taken from the same candle source). Add a `lag_days` option and keep the +1-day-lag run as a standing robustness report (§5.4: Sharpe 0.98).
3. **Cost model.** Add a `CryptoCostModel` preset alongside the US broker presets. It needs a percentage maker/taker fee with a maker-fill fraction (default 0, all taker), per-pair half-spread and slippage, a €5 minimum order, fixed withdrawal fees, and zero SEC/FINRA/CAT, borrow, dividends and splits. Fractional quantities to 8 decimals.
4. **Reproduction targets.** The engine on Coinbase EUR data, 2017-07-01 to 2026-11-30, 27 bp per side, should reproduce:
   - VT-TS-ENS: CAGR 31.6%, Sharpe 1.12, MaxDD −37.2%, turnover ≈ 11/yr.
   - BH 50/50 (no rebalance): CAGR 34.3%, Sharpe 0.78.
   - Allow ±1 pp CAGR and ±0.03 Sharpe for implementation differences such as the band rule and the first-day treatment.
   - At zero cost, the engine's BH-BTC must match the raw price ratio, as was done for SPY.
5. **Validation suite (research/03):**
   - Walk-forward with anchored 3-year train and 1-year test blocks. Parameters are fixed, so this is a pure OOS stitch.
   - Hold out **2025-01 to 2026-11 as a lockbox**, already seen here, so it is weak. Instead, **paper-trade forward from the go-live date**.
   - DSR with the trial log seeded with the 14 pre-registered variants plus ~46 robustness runs from this study: N ≈ 60.
   - PBO/CSCV over the single-rule plateau grid. Stationary-bootstrap CIs.
6. **Tax module.** Add a `de_private` jurisdiction: FIFO lots, gains on lots held > 365 days at 0%, the €1,000 Freigrenze as a cliff, and personal rate as a parameter. Report after-tax results next to pre-tax by default, because for this strategy tax is the largest cost (§7.3).
7. **Live paper first.** Run the journaled paper runner on the 7-day calendar for at least 3 months at €100–€1,000 notional. Compare fills against the 00:00 UTC close (target slippage ≤ 5 bp) and check that the signal and orders match the backtest exactly on the same data.

---

## 9. Verdicts

| Item | Verdict | Why |
|---|---|---|
| Multi-lookback trend ensemble on BTC + ETH, cash otherwise | **INCLUDE** (core) | Broad parameter plateau. Net Sharpe 1.00–1.06 against 0.59. Works in 3 sub-periods and on EUR data. DSR 0.97 (N=14). |
| Volatility targeting (scale down only, 50%) | **INCLUDE** (overlay) | Cuts MaxDD by ~10 pp. Doesn't add Sharpe on its own. |
| Limit (maker) execution | **INCLUDE** | 25 → 15 bp at Bitvavo; about +0.05 Sharpe |
| Cross-sectional alt momentum, long-only | **EXCLUDE** | Gross L/S ~1%/wk exists, but long-only after costs lost money (−15%/yr ungated). Alt beta drag; strong survivorship bias. |
| Alt-coin baskets in general | **EXCLUDE** | EW top-20 by volume: −18%/yr, MaxDD −93% |
| Funding / basis carry | **EXCLUDE (revisit)** | Compressed to 1–3%/yr in 2025–26. EU retail access only via MiFID venues under CFD rules. Four legs of cost; venue risk. |
| Investor-attention signals (Google Trends) | **EXCLUDE** | No stable, reproducible free data feed; post-2018 evidence not checked |
| Day-of-week / weekend effects | **EXCLUDE** | Nothing survives multiple testing (max t 2.1 of 7) |
| Intraday time-of-day momentum | **EXCLUDE** (out of scope) | Needs intraday bars and execution; retail costs |
| DEX trading / on-chain execution | **EXCLUDE** | Pool fees, impact and MEV. Gas is cheap now but not guaranteed. |
| Stablecoins as the cash leg | **EXCLUDE** | Depeg history (UST, USDC 2023). Hold EUR. |
| Binance as venue | **EXCLUDE** | Not MiCA-authorised. Use its data only. |

---

## 10. Sources

Papers:
- Liu & Tsyvinski (2021), RFS 34(6): https://ideas.repec.org/a/oup/rfinst/v34y2021i6p2689-2727..html ; https://www.nber.org/papers/w24877 (abstract only; full text 403)
- Liu, Tsyvinski & Wu (2022), JF 77(2) (full text read): https://cowles.yale.edu/sites/default/files/2022-10/LiuTsyvinskiWu2019%20COMMON%20RISK%20FACTORS.pdf ; https://econpapers.repec.org/RePEc:bla:jfinan:v:77:y:2022:i:2:p:1133-1177
- Borri, Liu, Tsyvinski & Wu (2025), "Cryptocurrency as an Investable Asset Class: Coming of Age" (full text read): https://arxiv.org/abs/2510.14435
- Detzel, Liu, Strauss, Zhou & Zhu (2021), Financial Management 50(1): https://ideas.repec.org/a/bla/finmgt/v50y2021i1p107-137.html
- Hudson & Urquhart (2021), Annals of OR 297 (full text read): https://centaur.reading.ac.uk/85715/
- Wei, Kyriakou, Sermpinis & Stasinakis (2023), IJFE (abstract read): https://eprints.gla.ac.uk/302711/
- Borgards (2021), NAJEF 57: https://ideas.repec.org/a/eee/ecofin/v57y2021ics1062940821000590.html
- Dobrynskaya (2023), JAI 26(1): https://www.hse.ru/en/news/research/559533243.html ; https://publications.hse.ru/en/articles/811744977
- Fičura (2023), FFA WP 5:003: https://wp.ffu.vse.cz/artkey/wps-202301-0003_impact-of-size-and-volume-on-cryptocurrency-momentum-and-reversal.php
- Grobys & Sapkota (2019), Economics Letters 180: https://ideas.repec.org/a/eee/ecolet/v180y2019icp6-10.html
- Fieberg, Günther, Poddig & Zaremba (2024), IRFA 92: https://ideas.repec.org/a/eee/finana/v92y2024ics1057521924000383.html
- Ammann, Burdorf, Liebi & Stöckl (2022), survivorship and delisting bias: https://alexandria.unisg.ch/handle/20.500.14171/108037
- Schmeling, Schrimpf & Todorov (2023), BIS WP 1087 (abstract page; the PDF was behind a JS challenge): https://www.bis.org/publ/work1087.htm
- He, Manela, Ross & von Wachter, Fundamentals of Perpetual Futures (full text read): https://arxiv.org/abs/2212.06888
- Caporale & Plastun (2019), FRL 31: https://bura.brunel.ac.uk/handle/2438/17208
- Long, Zaremba, Demir, Szczygielski & Vasenin (2020), FRL 35: https://ideas.repec.org/a/eee/finlet/v35y2020ics154461232030235x.html
- Shen, Urquhart & Wang (2022), Financial Review 57(2): https://centaur.reading.ac.uk/100181

Venues, regulation and tax:
- Kraken Pro fees: https://www.kraken.com/pro/fees
- Kraken fee schedule (instant buy): https://www.kraken.com/features/fee-schedule
- Kraken crypto withdrawal fees: https://support.kraken.com/articles/360000767986-cryptocurrency-withdrawal-fees-and-minimums
- Kraken cash withdrawal fees: https://support.kraken.com/articles/360000423043
- Bitvavo fees: https://www.bitvavo.com/en/fees ; Bitvavo public API: https://api.bitvavo.com/v2/assets , /v2/markets
- Coinbase EU entry rates (secondary): https://cryptodaily.co.uk/2026/09/coinbase-advanced-fees-usdc-vip-tiers
- MiCA licences: Kraken via CBI https://www.theblock.co/post/359751 ; Bitvavo via AFM https://www.theblock.co/post/360216 ; Coinbase via CSSF and Bitstamp via CSSF (secondary search results; the ESMA register was not checked directly)
- Binance MiCA status: https://www.theblock.co/news/regulation/2026-01-23-binance-applies-for-eu-crypto-license-in-greece-under-mica-framework-386824 ; https://casptracker.eu/exchange/binance/
- ESMA on perps as CFDs (Feb 2026): https://www.financemagnates.com/forex/regulation/esma-tells-firms-perpetual-futures-fall-under-eu-cfd-rules/
- One Trading EU perps: https://www.financemagnates.com/cryptocurrency/european-retail-gains-regulated-access-to-leveraged-crypto-trading/
- Kraken EU MiFID derivatives: https://www.theblock.co/news/markets/2025-05-20-kraken-expands-derivatives-trading-to-eu-with-cypriot-license-acquisition-354948
- MiCA Art. 70: https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mica/article-70-safekeeping-clients-crypto-assets
- MiCA Art. 75: https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mica/article-75-providing-custody-and
- DAC8: https://taxation-customs.ec.europa.eu/taxation/tax-transparency-cooperation/administrative-co-operation-and-mutual-assistance/directive-administrative-cooperation-dac/dac8_en
- German crypto tax (secondary, PwC): https://blogs.pwc.de/en/german-tax-and-legal-news/article/236238/cryptocurrencies-to-be-taxed-as-capital-gain-if-not-held-for-more-than-one-year/ ; §23 EStG at gesetze-im-internet.de returned 503 and was not read
- FTX: https://www.axios.com/2023/06/27/ftx-management-misuse-customer-funds

Data:
- Binance bulk archive: https://data.binance.vision/ (spot monthly klines; futures/um/monthly/fundingRate)
- Coinbase Exchange candles: https://api.exchange.coinbase.com/products/{BTC-EUR,ETH-EUR,BTC-USD,ETH-USD}/candles
- Live order books: Kraken /0/public/Depth, Bitvavo /v2/{market}/book, Coinbase /products/{id}/book?level=2
- Ethereum gas: cloudflare-eth.com and publicnode RPCs (eth_getBlockByNumber, eth_gasPrice); Arbitrum and Base via publicnode

**Unverified items (flagged).**
- Liu-Tsyvinski coefficient sizes (full paper not accessible).
- BIS carry paper body (only the abstract page was read).
- Coinbase full EU tier table, and Bitstamp's tiers and MiCA approval date.
- Current per-country retail eligibility for Kraken EU perps.
- The French and Dutch tax descriptions, and the German 2027 reform.
- Spreads in stressed markets (one calm-day snapshot only).
- The Caporale-Plastun, Long et al., Shen et al., Borgards, Dobrynskaya and Fičura effect sizes come from abstracts or press summaries, not full texts.
