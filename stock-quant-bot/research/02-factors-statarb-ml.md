# 02 — Factors, relative value / stat-arb, and ML for US equities

Researcher brief for the stock-quant-bot. Scope: which cross-sectional techniques have real out-of-sample backing and can be run by a retail bot that trades daily or slower, through a retail broker, on mostly free data. Written 2026-12-20.

Where a number is labelled **[KF calc]**, I computed it myself from the Ken French Data Library files (built from the CRSP database through 2026-10, downloaded 2026-12-20). Every other number comes from the cited source.

---

## 0. Ground rules from the meta-research

These four findings should shape every design decision below.

1. **Most published anomalies are weaker than reported.** Hou, Xue & Zhang (2020) tested 452 anomalies using NYSE breakpoints and value weighting, which mutes microcaps. 65% failed a |t| ≥ 1.96 test, and 82% failed at t ≥ 2.78. 96% of the "trading frictions" category failed. Even the ones that replicated had smaller magnitudes than originally reported. Microcaps are about 3% of market cap but about 60% of the number of stocks.
2. **But the robust factors do replicate.** Jensen, Kelly & Pedersen (2023) use a Bayesian framework and factors clustered into themes. They find about 82% of factors replicate, including in a 93-country global sample. Their raw baseline replication rate is about 56%. The pattern: broad, economically motivated themes (value, momentum, quality, low risk) hold up; one-off signals don't.
3. **Expect decay.** McLean & Pontiff (2016) studied 97 predictors. Long-short returns fall about 26% out of sample and about 58% after publication. **Rule of thumb for the bot: haircut any paper's in-sample premium by 50% or more.**
4. **Turnover decides whether a strategy survives costs.** Novy-Marx & Velikov (2016) find that most anomalies with less than 50% monthly one-sided turnover keep significant net returns when they're built to limit costs. Few higher-turnover strategies do. The most effective cost-mitigation tool is a **buy/hold spread**: a stricter rank to enter a position than to keep it. Institutional market impact can be single-digit basis points (bp). Frazzini, Israel & Moskowitz (2018) measured an average of about 9 bp, but the average quoted spread at order arrival was about 21 bp. A retail bot sending market orders will pay closer to the half-spread.

The short side is expensive. Drechsler & Drechsler (2014) show that the main anomalies effectively disappear in the 80% of stocks with low borrow fees and are concentrated in the high-fee stocks. **A retail long-only implementation captures less than a long-short paper factor, but much of the paper's short-leg alpha was never capturable anyway.**

---

## 1. Low volatility / low beta / betting against beta (BAB)

**Evidence.**
- Blitz & van Vliet (2007): the global low-minus-high volatility decile alpha spread was about 12% a year over 1986–2006. The effect also shows up separately in the US, Europe and Japan, and isn't explained by size or value.
- Baltussen, Blitz & van Vliet (2020) revisit the effect and find it highly persistent over time and across markets, with volatility as the main driver.
- Frazzini & Pedersen (2014) build BAB: long low-beta stocks levered to beta 1, short high-beta stocks de-levered to beta 1. The earlier draft reports a Sharpe ratio of about 0.85.
- **Critique: Novy-Marx & Velikov (2022), "Betting against betting against beta."** BAB's high Sharpe comes from non-standard construction. Rank-weighting plus leverage means each $1 in BAB puts about $1.05 into stocks in the bottom 1% of market cap. Its net-of-cost returns come from tilts toward profitability and investment, not from beta itself.
- Hou-Xue-Zhang's "trading frictions" failures cover the *raw high-minus-low return spread*. The robust low-risk finding is different: **similar returns with much less risk.**

**[KF calc]**, value-weighted (VW) quintiles of all CRSP stocks:

| Portfolio | Period | Excess return/yr | Volatility | Sharpe | Max drawdown | CAPM α/yr (t) |
|---|---|---|---|---|---|---|
| Lowest-variance quintile (60-day variance) | 1964–2025 | 6.9% | 12.2% | 0.57 | −42% | +2.0% (2.8) |
| Same | 2000–2025 | 8.2% | 11.9% | 0.69 | −36% | +3.6% (2.7) |
| Same | 2021–2026-10 | 9.3% | 12.5% | 0.74 | −13% | +2.9% (0.8) |
| Market | 1964–2025 | 7.1% | 15.5% | 0.46 | | |
| Lowest-beta quintile (60-month beta) | 1964–2025 | 6.3% | 12.2% | 0.52 | −43% | +1.6% (1.9) |

So a **long-only** low-volatility portfolio of large stocks has matched the market's return at about 0.6–0.7 beta, with a shallower drawdown. That's a Sharpe and drawdown improvement, not extra return.

**Costs, decay, data.** Turnover is low (the volatility rank is persistent), so it survives costs. It works with price data only (Yahoo/Stooq). Known risks are crowding and rate sensitivity, since low-vol stocks behave a bit like bonds. A sector cap helps (Asness, Frazzini & Pedersen 2014, low-risk investing without industry bets).

**Construction (INCLUDE, long-only):**
- **Universe:** liquid US large/mid caps, e.g. the top 500–1000 by market cap, with price > $5 and 60-day median dollar volume > $20M.
- **Signal:** σᵢ = standard deviation of daily log returns over the last 252 trading days, requiring at least 200 observations. Lower is better.
- **Optional Frazzini-Pedersen beta:** ρ from 5 years of overlapping 3-day log returns; σ from 1 year of daily log returns; β_TS = ρ·σᵢ/σₘ; shrink with β = 0.6·β_TS + 0.4·1.0.
- **Holdings:** buy the lowest-σ quintile, weighted equally or by inverse volatility. Cap each stock at 5% and each sector at 25%.
- **Rebalance:** monthly, with a buffer: enter in the bottom 20% by volatility, exit only when a stock leaves the bottom 30%.
- **Verdict:** long-only low-volatility = **INCLUDE**. Levered long-short BAB = **EXCLUDE** (needs leverage and shorting, and its performance is microcap-driven).

---

## 2. Value, quality/profitability, investment

**Evidence.**
- **Gross profitability.** Novy-Marx (2013): gross profits ÷ assets predicts returns about as well as book-to-market, and it's negatively correlated with value. That makes the two good complements.
- **Quality minus junk (QMJ).** Asness, Frazzini & Pedersen (2019): long high-quality, short junk earns significant risk-adjusted returns in the US and 24 other countries. Quality is defined from profitability, growth, safety and payout. Hou, Mo, Xue & Zhang (2019) argue that q-factors largely span QMJ. The premium is real, but how distinct it is from other factors is contested.
- **Investment (CMA / asset growth)** is in the Fama-French five-factor model.

**Has value recovered?** HML had a drawdown of about −55% through mid-2020. Arnott, Harvey, Kalesnik & Linnainmaa (2021) attribute it mostly to valuation compression and to book value missing intangibles, not to the premium disappearing.

**[KF calc]**, Fama-French 5-factor (2×3) data:

| Factor | 1963–1999 | 2000–2025 | 2007–2020 | 2021–2025 | Calendar years |
|---|---|---|---|---|---|
| HML (value) | +4.2%/yr, SR 0.47 | +2.4%, SR 0.20 | **−5.3%**, SR −0.53 | +8.4%, SR 0.57 | 2020 −30.6%, 2021 +22.3%, 2022 +31.6%, 2023 −11.0%, 2024 −6.2%, 2025 +7.4%, 2026 Jan–Oct +10.6% |
| RMW (profitability) | +2.1%, SR 0.37 | +4.6%, SR 0.46 | +2.8%, SR 0.51 | +5.0%, SR 0.53 | 2025 −12.7%, 2026 Jan–Oct −11.1% |
| CMA (investment) | +3.1%, SR 0.46 | +2.5%, SR 0.33 | −0.8%, SR −0.15 | +1.2%, SR 0.11 | 2022 +28.9%, 2023 −15.7% |

So value has **partly recovered** since 2021, but unevenly. Profitability had a bad 2025–26 after a long run as the steadiest factor. **No single factor is reliable year to year, which is the argument for combining them (section 4).**

**Free fundamental data.** SEC EDGAR XBRL APIs need no key, only a descriptive User-Agent header:
- `companyfacts` returns all facts for one company.
- `frames` returns one fact per filer per calendar period.
- Each fact carries `end`, `val`, `form`, `filed` and `frame` fields. There is also a nightly bulk `companyfacts.zip`.

Coverage is reliable from about 2009–2011 onward, when XBRL was phased in, so fundamental backtests only start around 2011.

**Point-in-time pitfalls (critical):**
- (a) Index every value by its **`filed`** date, not the period `end`. Make it usable one trading day after `filed`. The conservative academic convention is a 4–6-month lag.
- (b) Later 10-K/A or 10-Q filings restate earlier periods. Keep the *first-filed* value for backtests.
- (c) `frames` picks the "last filed" fact. That leaks restated values, so **don't use `frames` for backtests**. Use `companyfacts` filtered by `filed` date.
- (d) Tag heterogeneity: revenue can appear as `Revenues`, `RevenueFromContractWithCustomerExcludingAssessedTax` or `SalesRevenueNet`. Gross profit may need Revenues − CostOfRevenue.
- (e) Yahoo's current-constituents lists create survivorship bias. A historical-membership list is needed.

**Fallback with no fundamentals:** hold factor ETFs. That's not alpha, but it gives the exposures cheaply.

**Construction (INCLUDE-WITH-CAUTION; start live only after a point-in-time backtest from about 2011):**
- **Value composite:** average of cross-sectional z-scores of book-to-market (`StockholdersEquity` / market cap), earnings yield (trailing four quarters of `NetIncomeLoss` / market cap), and optionally cash-flow yield. Winsorize at 1/99%.
- **Quality:**
  - GP/A = (Revenues − CostOfRevenue, trailing four quarters) / `Assets`.
  - Optionally add ROE, low leverage (Liabilities/Assets) and low volatility from section 1.
- **Investment:** −(Assetsₜ / Assetsₜ₋₄q − 1).
- Financials and utilities have non-comparable balance sheets. Rank within sector or exclude them for GP/A.

---

## 3. Size

**[KF calc]:** SMB averaged +2.2%/yr (SR 0.21) over 1963–2025, but +0.6% over 2007–20 and **−4.7%/yr over 2021–25**.

- Alquist, Israel & Moskowitz (2018): size is among the weakest anomalies. It's concentrated in microcaps and January, and it has been weak since the early 1980s.
- Asness et al. (2018): the size premium reappears once you control for quality ("junk"). That supports small *quality* stocks, not size alone.
- Small and microcap stocks carry the highest spreads and borrow costs.

**Verdict: EXCLUDE** size as a standalone factor. Allow small/mid caps into the universe only above the liquidity floors.

---

## 4. Multi-factor combination, factor momentum, factor timing

**Combination.**
- Asness, Moskowitz & Pedersen (2013) find value and momentum negatively correlated and both present "everywhere". A 50/50 combination has a higher Sharpe than either alone.
- The JKP (2023) themes (value, momentum, quality, low risk) are the robust building blocks.
- **Use one composite score per stock (integrated), not separate sleeves.** The composite holds names that are good on several factors at once, and opposite trades between sleeves net out.

**Factor momentum.**
- Ehsani & Linnainmaa (2022): factors with positive returns over the past year keep earning their premium; those with negative returns don't. This "momentum in factors" subsumes much of individual-stock momentum.
- Gupta & Kelly (2019) report the time-series factor momentum (TSFM) portfolio across 65 factors at a Sharpe of about 0.84. It beats stock momentum, industry momentum and value on a standalone basis.
- **Free data suffices:** the Ken French library publishes monthly factor returns.

**Valuation-based factor timing.** Asness, Chandra, Ilmanen & Israel (2017) find that value-spread timing adds little once value is already in the portfolio, and it reduces diversification. **EXCLUDE.**

**Construction (INCLUDE):**
1. **Composite score per stock:**

   S = mean of z(value composite), z(GP/A), z(−asset growth), z(−σ₂₅₂), and z(12-1 momentum, whose spec comes from the momentum research file).

   - Equal weights. Drop missing components and average the rest.
   - Hold the top quintile (or top 50) of the liquid universe, equal-weighted or inverse-vol-weighted.
   - Monthly rebalance with a top-20%-enter / top-35%-exit buffer, at 5% per name and 25% per sector.
   - Target one-sided turnover below 20–30% a month.
2. **Factor-momentum overlay (INCLUDE-WITH-CAUTION):**
   - Each month, compute each factor's trailing 12-month return from Ken French data (HML, RMW, CMA, UMD) and from the bot's own low-vol long-short.
   - Multiply that factor's composite weight by 1.5 if the trailing return is > 0, and by 0.5 if it's ≤ 0. Renormalize.
   - Never set a weight to zero: whipsaws are frequent, and the long-only translation of the effect is untested.

---

## 5. Pairs trading and statistical arbitrage

**Evidence and decay.**
- Gatev, Goetzmann & Rouwenhorst (2006), distance method over 1962–2002:
  - Pairs are chosen by minimum sum of squared deviations between normalized prices over 12 months, then traded for 6 months.
  - A trade opens at a 2σ divergence and closes when prices converge.
  - Excess returns of about 11%/yr for top pairs.
- Do & Faff (2010): profitability has kept declining, apart from crisis periods such as 2008.
- Do & Faff (2012), with commissions, market impact and short fees included: about 30 bp/month for refined-industry pairs, and about 24 bp/month among the largest 30% of stocks.
- Rad, Low & Faff (2016), whole US market 1962–2014:

  | Method | Gross bp/month | Net bp/month |
  |---|---|---|
  | Distance | 91 | 38 |
  | Cointegration | 85 | 33 |
  | Copula | 43 | 5 |

  After 2009, trading opportunities for the distance and cointegration methods "reduced considerably".
- PCA stat-arb (Avellaneda & Lee 2010): Sharpe about 1.44 net over 1997–2007, but stronger before 2003. The 2009 draft gives about 0.9 for 2003–07. It needs daily rebalancing of residual mean reversion across hundreds of names, including shorts.

**Retail reality.**
- Every pair has a short leg, so the bot needs a margin account plus borrow fees, which spike exactly on the stocks that diverge.
- Turnover is high.
- Net edges of 5–38 bp/month, earned in samples that ended about 2014, will very likely be negative after 2026 retail spreads and borrow costs.
- Kalman-filter hedge ratios and cointegration tests improve the statistics, not the economics.

**Verdict: EXCLUDE** from live capital. At most, a paper-traded "experimental" module, distance method within GICS sub-industry on S&P 500 names, kept so the dashboard can show it decaying.

---

## 6. Machine learning return prediction

**Evidence.**
- Gu, Kelly & Xiu (2020): about 30,000 US stocks with 94 characteristics; out-of-sample test 1987–2016.
  - A neural network long-short decile strategy earns an annualized out-of-sample Sharpe of **1.35 value-weighted and 2.45 equal-weighted**, against 0.61 and 0.83 for OLS.
  - The dominant predictors are momentum, liquidity and volatility variants.
  - **Monthly turnover is about 110–150%** (the paper's Table 8).
- Avramov, Cheng & Metzker (2023): deep-learning profits come from **microcaps, distressed stocks and high limits-to-arbitrage periods**.
  - Excluding those stocks substantially reduces returns.
  - After reasonable trading costs, performance deteriorates further because of high turnover and extreme positions.
  - The signals still show some value in long positions and recent years.
- Meta-labelling (López de Prado 2018; Joubert 2022): a secondary classifier decides whether to take, and how to size, trades from a primary rule. The evidence is mostly practitioner work and synthetic data, with little independent peer-reviewed out-of-sample evidence on equities.

**Verdict: INCLUDE-WITH-CAUTION, as a research-mode ranker only.**
- **Model:** a gradient-boosted tree on about 20 price/volume features (returns at 1, 5, 21, 63, 126 and 252 days; σ; beta; max daily return; volume and turnover; distance from 52-week high) plus the section 2 fundamentals.
- **Restrictions:** liquid universe only. Predict 21-day forward return ranks.
- **Training:**
  - Purged and embargoed walk-forward cross-validation (a 21-day embargo).
  - Expanding window, retrained yearly.
  - The same buffer rules as section 4.
- **Promotion rule:**
  - The ML model only gets live weight if its walk-forward net-of-cost Sharpe beats the linear composite by a margin that survives a deflated-Sharpe / multiple-testing haircut.
  - Even then, blend it, e.g. 25% ML + 75% composite.
  - Meta-labelling may be used only as a position-sizing filter under the same test.

---

## 7. Sentiment, news and LLM signals

**Evidence.**
- Lopez-Lira & Tang (arXiv 2304.07619, v6 2025; reported as forthcoming in the *Journal of Financial Economics*): GPT-4 headline scores reach about 90% hit rates on the **non-tradable** initial reaction. They predict the subsequent drift mainly for **small stocks and negative news**, i.e. the short side of hard-to-trade names. Strategy returns **decline as LLM adoption rises**.
- Glasserman & Lin (2023): a "distraction effect" and look-ahead bias distort LLM backtests. Anonymizing headlines is a partial fix.
- Any backtest that uses an LLM trained after the backtest's dates is contaminated.

**Costs.** Real-time, point-in-time headline feeds aren't free, and free RSS or Yahoo news has no reliable history for backtesting. LLM API calls cost money per headline. The tradable effect sits in the expensive-to-trade segment.

**Verdict: EXCLUDE** from the core. An optional paper-only logger that scores today's headlines (forward test only, no backtest claims) is acceptable as an experiment.

---

## 8. Options-implied signals, short interest, insider trading

**Options-implied signals.**
- Cremers & Weinbaum (2010): stocks with relatively expensive calls beat those with expensive puts by about 50 bp/week, more so when options are liquid and the stock is illiquid.
- An, Ang, Bali & Cakici (2014): sorting on monthly changes in call implied volatility gives spreads of about 1%/month, persisting up to 6 months.
- **There is no free historical implied-volatility surface for individual stocks** (OptionMetrics is paid).
- **Verdict: EXCLUDE.**

**Short interest.**
- Rapach, Ringgenberg & Zhou (2016): aggregate short interest is a strong *market-level* predictor, with out-of-sample annual R² of about 13%.
- Boehmer, Jones & Zhang (2008, *Which Shorts Are Informed?*) find heavily shorted stocks underperform. Exploiting that needs shorting, and the return is concentrated in hard-to-borrow names.
- FINRA publishes short interest free twice a month, with a lag.
- **Verdict: EXCLUDE** as an alpha source. **INCLUDE-WITH-CAUTION** as a risk screen: drop the top short-interest decile from the long book.

**Insider trading.**
- Cohen, Malloy & Pomorski (2012): stripping out "routine" insiders (who trade in the same calendar month in past years) leaves "opportunistic" trades. Those earn about **82 bp/month value-weighted abnormal returns**; routine trades earn about zero.
- Form 4 filings are free on EDGAR (due within 2 business days).
- Gross purchase anomalies are well documented. Recent student and practitioner studies suggest much of the alpha shows up before or at disclosure, and that costs erode it. I couldn't verify a peer-reviewed post-2012 net-of-cost estimate.
- **Verdict: INCLUDE-WITH-CAUTION** as a small overlay:
  - Signal: open-market purchases (Form 4 transaction code P) by opportunistic insiders, i.e. no trade in the same month in each of the previous 3 years.
  - Act at the next open after the filing date.
  - Add +0.25 z to the composite score for 6 months, with a cluster bonus for ≥ 2 insiders.
  - Never use it as a standalone strategy.

---

## 9. Myths for a bot

**Leveraged ETFs.** Daily-reset funds compound path-dependently (Cheng & Madhavan 2009). Over a horizon T, the expected log return is roughly L·μ − (L²·σ²/2)·T, versus μ − (σ²/2)·T for the underlying, so the drag grows with L². A 3× fund on a 20%-vol index loses about (9 − 3)/2 · 0.04 ≈ 12%/yr relative to 3× the index in a sideways market. Add expense ratios and swap financing. **EXCLUDE** as a buy-and-hold instrument. A short-horizon tactical use isn't supported by this research either.

**Covered calls.** Israelov & Nielsen (2015) decompose them into passive equity, a volatility-risk premium (Sharpe near 1.0, but only about 10% of risk), and an **uncompensated equity-reversal bet** that is about a quarter of the risk. The option premium "income" is not free yield: you give up upside. **EXCLUDE** for the stock bot. A dedicated, risk-managed volatility-premium sleeve would need its own research and options data.

**Dividend capture.**
- Ex-day prices fall by slightly less than the dividend, but the gap is roughly what taxes and the bid-ask spread cost.
- Henry & Koski find only institutions with execution skill earn abnormal profits.
- US ordinary-income tax applies to non-qualified dividends: the 60-day holding requirement around the ex-date isn't met by capture trades.
- **EXCLUDE.**

---

## 10. Context: how retail active traders actually do

- **Taiwan.** Barber, Lee, Liu & Odean (2014), day traders over 1992–2006: **less than 1%** of the day-trader population can predictably and reliably earn positive abnormal returns net of fees. The top 500 by prior-year return earn about 38 bp/day after fees; the bottom-ranked lose about 29 bp/day.
- **Brazil.** Chague, De-Losso & Giovannetti (2019), everyone who started day-trading mini-index futures in 2013–15 and persisted more than 300 days:
  - **97% lost money**.
  - Only **1.1% earned more than the Brazilian minimum wage**, and only 0.5% more than a bank teller's starting salary.
  - In a companion stock study, 127 of 98,378 people earned more than R$100/day gross over more than 300 days.

**Implication for the final report:** the bot should be pitched as a *low-turnover, diversified factor tilt*. Its realistic goal is market-like returns with better risk, or a modest premium after costs, not beating the market by trading often. Any dashboard result showing Sharpe > 1.5 on daily-or-slower long-only US large caps should be treated as a probable bug or overfit.

---

## Summary table

| Technique | Evidence | Survives costs? | Decay | Data needs (free OK?) | Verdict | Construction |
|---|---|---|---|---|---|---|
| Low-vol long-only | Blitz-van Vliet 2007; [KF] VW low-σ quintile SR 0.57 vs mkt 0.46, CAPM α +2%/yr (1964–2025) | Yes (low turnover) | Persistent; recent α insignificant | Prices (yes) | **INCLUDE** | 252-day σ, lowest quintile, inverse-vol, 5%/25% caps, monthly, 20/30 buffer |
| BAB levered long-short | FP 2014, SR ≈ 0.85 | Net returns come from profitability/investment tilts | Construction-driven (NMV 2022) | Prices + leverage + shorting | **EXCLUDE** | n/a |
| Value composite | HML 1963–2025 SR 0.34; 2007–20 −5.3%/yr; 2021–26 partial rebound | Yes (low turnover) | Large drawdowns; post-2021 recovery | EDGAR XBRL from about 2011, point-in-time care | **INCLUDE-WITH-CAUTION** | z(B/M)+z(E/P), filed-date lag, sector-aware |
| Profitability/quality | Novy-Marx 2013; QMJ (AFP 2019); RMW SR 0.41 | Yes | Weak 2025–26 | EDGAR | **INCLUDE-WITH-CAUTION** | GP/A trailing 4 quarters, exclude financials |
| Investment | FF5 CMA SR 0.40 (1963–2025), 0.11 recently | Yes | Weak since 2007 | EDGAR | **INCLUDE-WITH-CAUTION** (composite only) | −asset growth year on year |
| Size | SMB SR 0.21; −4.7%/yr 2021–25 | No (microcaps) | Weak since 1980s | Prices | **EXCLUDE** | Liquidity floor only |
| Integrated multi-factor | AMP 2013; JKP 2023 | Yes with buffers | Diversifies decay | Prices + EDGAR | **INCLUDE** | Equal-weight z composite, top quintile, monthly, enter 20% / exit 35% |
| Factor momentum overlay | Ehsani-Linnainmaa 2022; Gupta-Kelly 2019 SR ≈ 0.84 | Yes (monthly, only reweights) | Not documented | Ken French (yes) | **INCLUDE-WITH-CAUTION** | Weight ×1.5 / ×0.5 on sign of 12-month factor return |
| Value-spread factor timing | Asness et al. 2017: adds little | n/a | n/a | — | **EXCLUDE** | — |
| Pairs / cointegration / Kalman | GGR 2006 ≈ 11%/yr gross; RLF 2016 net 33–38 bp/month to 2014 | Marginal to no (shorting, borrow) | Strong; fewer opportunities after 2009 | Prices | **EXCLUDE** (paper-only experiment) | GGR distance, ±2σ |
| PCA stat-arb | Avellaneda-Lee 2010 SR 1.44 to 2007, ≈ 0.9 for 2003–07 | No at retail | Strong | Prices, daily shorts | **EXCLUDE** | — |
| ML ranker | GKX 2020 VW SR 1.35 OOS (1987–2016), turnover 110–150%/month | Mostly no (ACM 2023) | Gains sit in microcaps | Prices + EDGAR | **INCLUDE-WITH-CAUTION** (research gate) | GBM, purged walk-forward, ≤ 25% blend |
| Meta-labelling | Mostly practitioner work | Unknown | — | — | **INCLUDE-WITH-CAUTION** (sizing filter, gated) | Secondary classifier |
| LLM/news sentiment | Lopez-Lira & Tang: small stocks, decaying | No (small, short side) | Fast | Paid feeds and LLM API | **EXCLUDE** (forward-log only) | — |
| Options-implied | CW 2010; AABC 2014 | Plausible | — | Paid IV data | **EXCLUDE** | — |
| Short interest | RRZ 2016 (aggregate) | Needs shorting | — | FINRA, bi-monthly | **Screen only** | Drop top short-interest decile from longs |
| Insider (opportunistic) buys | CMP 2012, 82 bp/month VW | Uncertain | Likely | EDGAR Form 4 (yes) | **INCLUDE-WITH-CAUTION** (overlay) | +0.25 z for 6 months, next-open entry |
| Leveraged ETFs | Cheng-Madhavan 2009 | — | — | — | **EXCLUDE** | — |
| Covered calls | Israelov-Nielsen 2015 | — | — | — | **EXCLUDE** | — |
| Dividend capture | Henry-Koski; ex-day literature | No | — | — | **EXCLUDE** | — |

---

## References

- Alquist, R., Israel, R., Moskowitz, T. (2018). Fact, Fiction, and the Size Effect. *Journal of Portfolio Management* 45(1). https://www.aqr.com/-/media/AQR/Documents/Whitepapers/Fact-Fiction-and-the-Size-Effect.pdf
- An, B.-J., Ang, A., Bali, T., Cakici, N. (2014). The Joint Cross Section of Stocks and Options. *Journal of Finance* 69(5), 2279–2337. https://www.nber.org/papers/w19590
- Arnott, R., Harvey, C., Kalesnik, V., Linnainmaa, J. (2021). Reports of Value's Death May Be Greatly Exaggerated. *Financial Analysts Journal* 77(1). https://people.duke.edu/~charvey/Research/Published_Papers/P149_Reports_of_values.pdf
- Asness, C., Chandra, S., Ilmanen, A., Israel, R. (2017). Contrarian Factor Timing is Deceptively Difficult. *Journal of Portfolio Management* 43(5), 72–87. https://www.aqr.com/Insights/Research/Journal-Article/Contrarian-Factor-Timing-is-Deceptively-Difficult
- Asness, C., Frazzini, A., Israel, R., Moskowitz, T., Pedersen, L. (2018). Size Matters, If You Control Your Junk. *Journal of Financial Economics* 129(3), 479–509. https://www.aqr.com/insights/research/working-paper/size-matters-if-you-control-your-junk
- Asness, C., Frazzini, A., Pedersen, L. (2014). Low-Risk Investing Without Industry Bets. *Financial Analysts Journal*. https://www.aqr.com/-/media/AQR/Documents/Insights/Journal-Article/FAJ-LowRisk-Investing-Without-Industry-Bets.pdf
- Asness, C., Frazzini, A., Pedersen, L. (2019). Quality Minus Junk. *Review of Accounting Studies* 24(1), 34–112. https://doi.org/10.1007/s11142-018-9470-2
- Asness, C., Moskowitz, T., Pedersen, L. (2013). Value and Momentum Everywhere. *Journal of Finance* 68(3), 929–985. https://doi.org/10.1111/jofi.12021
- Avellaneda, M., Lee, J.-H. (2010). Statistical Arbitrage in the US Equities Market. *Quantitative Finance* 10(7), 761–782. https://math.nyu.edu/~avellane/AvellanedaLeeStatArb071008.pdf
- Avramov, D., Cheng, S., Metzker, L. (2023). Machine Learning vs. Economic Restrictions: Evidence from Stock Return Predictability. *Management Science* 69(5), 2587–2619. https://pubsonline.informs.org/doi/10.1287/mnsc.2022.4449
- Baltussen, G., Blitz, D., van Vliet, P. (2020). The Volatility Effect Revisited. *Journal of Portfolio Management* 46(2). https://pure.eur.nl/en/publications/the-volatility-effect-revisited/
- Barber, B., Lee, Y.-T., Liu, Y.-J., Odean, T. (2014). The Cross-Section of Speculator Skill: Evidence from Day Trading. *Journal of Financial Markets* 18, 1–24. https://escholarship.org/uc/item/7k75v0qx
- Blitz, D., van Vliet, P. (2007). The Volatility Effect: Lower Risk Without Lower Return. *Journal of Portfolio Management*, Fall, 102–113. https://papers.ssrn.com/abstract=980865
- Boehmer, E., Jones, C., Zhang, X. (2008). Which Shorts Are Informed? *Journal of Finance* 63(2). Related version: https://www.newyorkfed.org/medialibrary/media/research/conference/2010/cb/Boehmer_Jones_Zhang1.pdf
- Chague, F., De-Losso, R., Giovannetti, B. (2019). Day Trading for a Living? Working paper. https://ideas.repec.org/p/spa/wpaper/2019wpecon47.html
- Chen, A., Zimmermann, T. (2022). Open Source Cross-Sectional Asset Pricing. *Critical Finance Review* 11(2), 207–264. Free predictor returns for cross-checking. https://papers.ssrn.com/abstract=3604626
- Cheng, M., Madhavan, A. (2009). The Dynamics of Leveraged and Inverse Exchange-Traded Funds. *Journal of Investment Management* 7(4), 43–62. https://joim.com/dynamics-leveraged-inverse-exchange-traded-funds
- Cohen, L., Malloy, C., Pomorski, L. (2012). Decoding Inside Information. *Journal of Finance* 67(3), 1009–1043. https://www.nber.org/papers/w16454
- Cremers, M., Weinbaum, D. (2010). Deviations from Put-Call Parity and Stock Return Predictability. *JFQA* 45(2), 335–367. https://econpapers.repec.org/RePEc:cup:jfinqa:v:45:y:2010:i:02:p:335-367_00
- Do, B., Faff, R. (2010). Does Simple Pairs Trading Still Work? *Financial Analysts Journal* 66(4), 83–95. https://rpc.cfainstitute.org/research/financial-analysts-journal/2010/does-simple-pairs-trading-still-work
- Do, B., Faff, R. (2012). Are Pairs Trading Profits Robust to Trading Costs? *Journal of Financial Research* 35(2), 261–287. https://strathprints.strath.ac.uk/41722/
- Drechsler, I., Drechsler, Q. (2014). The Shorting Premium and Asset Pricing Anomalies. NBER WP 20282. https://www.nber.org/papers/w20282
- Ehsani, S., Linnainmaa, J. (2022). Factor Momentum and the Momentum Factor. *Journal of Finance* 77(3), 1877–1919. https://www.nber.org/papers/w25551
- Frazzini, A., Israel, R., Moskowitz, T. (2018). Trading Costs. Working paper. https://papers.ssrn.com/abstract=3229719
- Frazzini, A., Pedersen, L. (2014). Betting Against Beta. *Journal of Financial Economics* 111(1), 1–25. https://research-api.cbs.dk/ws/portalfiles/portal/60082899/lasse_heje_pedersen_et_al_betting_against_beta_publishersversion.pdf
- French, K. Data Library (accessed 2026-12-20; CRSP through 2026-10). https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html
- Gatev, E., Goetzmann, W., Rouwenhorst, K. G. (2006). Pairs Trading: Performance of a Relative-Value Arbitrage Rule. *Review of Financial Studies* 19(3), 797–827. https://www.nber.org/papers/w7032
- Glasserman, P., Lin, C. (2023). Assessing Look-Ahead Bias in Stock Return Predictions Generated by GPT Sentiment Analysis. arXiv:2309.17322. https://arxiv.org/abs/2309.17322
- Gu, S., Kelly, B., Xiu, D. (2020). Empirical Asset Pricing via Machine Learning. *Review of Financial Studies* 33(5), 2223–2273. https://www.nber.org/papers/w25398
- Gupta, T., Kelly, B. (2019). Factor Momentum Everywhere. *Journal of Portfolio Management* 45(3), 13–36. https://www.aqr.com/insights/research/working-paper/factor-momentum-everywhere
- Henry, T., Koski, J. — dividend-capture execution evidence, as cited in: https://alphaarchitect.com/2017/10/12/dividend-capture-strategy-trade-execution-matters/
- Hou, K., Mo, H., Xue, C., Zhang, L. (2019). NBER WP 26060 (q-factors vs QMJ). https://www.nber.org/system/files/working_papers/w26060/w26060.pdf
- Hou, K., Xue, C., Zhang, L. (2020). Replicating Anomalies. *Review of Financial Studies* 33(5), 2019–2133. https://ideas.repec.org/a/oup/rfinst/v33y2020i5p2019-2133..html
- Israelov, R., Nielsen, L. (2015). Covered Calls Uncovered. *Financial Analysts Journal* 71(6), 44–57. https://www.aqr.com/Insights/Research/Journal-Article/Covered-Calls-Uncovered
- Jensen, T. I., Kelly, B., Pedersen, L. H. (2023). Is There a Replication Crisis in Finance? *Journal of Finance* 78(5), 2465–2518. https://www.nber.org/system/files/working_papers/w28432/w28432.pdf
- Joubert, J. F. (2022). Meta-Labeling: Theory and Framework. *Journal of Financial Data Science* 4(3), 31–44. Citation not verified against the publisher. https://en.wikipedia.org/wiki/Meta-Labeling
- López de Prado, M. (2018). *Advances in Financial Machine Learning*. Wiley.
- Lopez-Lira, A., Tang, Y. (2023, rev. 2025). Can ChatGPT Forecast Stock Price Movements? Return Predictability and Large Language Models. arXiv:2304.07619. https://arxiv.org/abs/2304.07619
- McLean, R. D., Pontiff, J. (2016). Does Academic Research Destroy Stock Return Predictability? *Journal of Finance* 71(1), 5–32. https://econpapers.repec.org/RePEc:bla:jfinan:v:71:y:2016:i:1:p:5-32
- Novy-Marx, R. (2013). The Other Side of Value: The Gross Profitability Premium. *Journal of Financial Economics* 108(1), 1–28. https://www.nber.org/papers/w15940
- Novy-Marx, R., Velikov, M. (2016). A Taxonomy of Anomalies and Their Trading Costs. *Review of Financial Studies* 29(1), 104–147. https://www.nber.org/papers/w20721
- Novy-Marx, R., Velikov, M. (2022). Betting Against Betting Against Beta. *Journal of Financial Economics* 143(1), 80–106. https://mysimon.rochester.edu/novy-marx/research/BABAB.pdf
- Rad, H., Low, R. K. Y., Faff, R. (2016). The Profitability of Pairs Trading Strategies: Distance, Cointegration and Copula Methods. *Quantitative Finance* 16(10), 1541–1558. https://randlow.github.io/2016_QF_PairsTrading.pdf
- Rapach, D., Ringgenberg, M., Zhou, G. (2016). Short Interest and Aggregate Stock Returns. *Journal of Financial Economics* 121(1), 46–65. https://econpapers.repec.org/RePEc:eee:jfinec:v:121:y:2016:i:1:p:46-65
- SEC. EDGAR Application Programming Interfaces (XBRL companyfacts / frames). https://www.sec.gov/search-filings/edgar-application-programming-interfaces
