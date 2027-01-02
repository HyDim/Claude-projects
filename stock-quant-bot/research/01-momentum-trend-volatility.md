# 01 — Price-based techniques: momentum, trend, volatility, calendar effects

Researcher brief for the stock/ETF bot (written 2026-12-20). Scope: techniques that use only daily OHLCV (Yahoo/Stooq) plus free factor data (Ken French library). The bot rebalances daily or less often, long-only by default.

**How to read this:** "IS" means in-sample and "OOS" means out-of-sample. Figures are as reported by the cited authors. Where I could not verify a number in the primary source I say so. Verdicts assume a retail account (≤ $1M), commission-free broker, so costs come mainly from spreads, slippage, regulatory sell fees, short-borrow fees and **taxes**. Taxes are often the largest drag for high-turnover strategies in a taxable account.

**Global caveat on decay.** McLean & Pontiff (2016) studied 97 published predictors. Returns were **26% lower out-of-sample** (pre-publication, after the original sample ended) and **58% lower post-publication**. Our default haircut for any published long-short anomaly should therefore be **~50% of the paper's gross premium** before costs.

---

## 1. Time-series momentum (TSMOM) / trend following on asset-class ETFs

**Evidence.**
- **Moskowitz, Ooi & Pedersen (2012), JFE.** Covers 58 futures (equity indices, bonds, FX, commodities), 1985–2009. The sign of an asset's past 12-month excess return predicts its next-month return. Each position is sized to 40%/σ (ex-ante σ = EWMA of squared daily returns, centre of mass 60 days). The equal-weighted diversified portfolio has **Sharpe > 1 (gross)**, "roughly 2.5× the equity market". An OOS check on older 1965–1985 data also shows a significant Sharpe (~1.1). The signal persists ~12 months, then partially reverses.
- **Hurst, Ooi & Pedersen (2017), JPM, "A Century of Evidence on Trend-Following Investing".** Covers 67 markets, 1880–2016. Signal: equal-weight blend of **1-, 3- and 12-month** TSMOM. Each market is risk-parity sized, and the portfolio is scaled to **10% ex-ante annual vol**, rebalanced monthly. Results are reported net of simulated transaction costs (historical costs scaled up using Jones 2002) and net of 2/20 fees. Returns were positive in every decade. The average single-market Sharpe is **≈0.4** (gross). The authors explicitly treat 1880–1984 as OOS relative to MOP. The strategy did well in 8–9 of the 10 worst 60/40 drawdowns, which averaged ~15 months peak-to-trough. It suffered drawdowns of up to **25%**, and lagging the signal one month hurts short lookbacks most.
- **Babu et al. (2020), JPM, "You Can't Always Trend When You Want".** Weak 2010s trend returns came from a *lack of large risk-adjusted moves*, not from loss of the edge.
- **Critique: Huang, Li, Wang & Zhou (2020), JFE, "Time series momentum: Is it there?".** Asset-by-asset predictive regressions show little evidence of TSMOM IS or OOS. The pooled t-stat is not reliable under bootstrap. TSMOM *strategy* profits are about the same as a strategy based on historical sample means, i.e. largely an always-long-risk-premia + vol-scaling effect. **Implication:** much of the benefit for a long-only ETF bot is risk management (crash avoidance), not alpha.
- **Faber (2007, updated 2013), "A Quantitative Approach to Tactical Asset Allocation".** Rule: hold the asset if month-end price > 10-month SMA, else cash, applied to 5 asset classes (US stocks, EAFE, 10y Treasuries, GSCI, REITs). Returns are equity-like with bond-like volatility and drawdowns. CXO notes robustness across 3–12-month SMAs (gross Sharpe). It also notes snooping risk in choosing 10 months for US stocks, since Faber knew Siegel's 200-day results. The 2008–2012 update is genuine OOS and behaved as designed: it was in cash for most of 2008.
- **Antonacci "Dual Momentum" / GEM (book 2014; paper ~2012).** Rule: SPY vs. ex-US equities by 12-month return (relative momentum). Hold the winner if it beats T-bills (absolute momentum), else aggregate bonds. An Advisor Perspectives analysis (2019) extends the test to 1950–2018, with OOS windows 1950–73 and 2012–18. GEM performed well, but 1,225 alternative specifications could not be statistically distinguished from it. The analysis says the original's IS edge "is most likely due to random luck". I found no independent post-2018 live record.
- **Keller & Keuning VAA (2017) / DAA (2018).** These add "breadth momentum" canaries: go defensive if *any* (VAA) or some (DAA: VWO, BND) canary has negative momentum. The momentum score is "13612W" (weighted 1/3/6/12-month returns 12:4:2:1). The authors use a single IS/OOS split (DAA: optimise 1971–93, test 1994–2018). They report VAA-G12 OOS CAGR 12%, MaxDD −12%. CXO flags the short OOS windows and partly simulated data. Many tunable choices (universe, B, T, top-N, canaries) were made by the authors after seeing the data, and the work is self-published. **High overfitting risk.** I found no independent replication.

**Costs at retail scale.** Liquid asset-class ETFs (SPY, EFA, IEF, TLT, GLD, DBC, VNQ) have spreads of ~1–5 bp. Monthly rebalancing has turnover of roughly 1–4× per year. Costs are negligible (<0.1%/yr) except for **taxes** on short-term gains in taxable accounts.

**Decay.** Live CTA/trend returns were weak 2011–2019 (Babu et al. attribute this to an environment without big moves) and strong again in 2022. There is no sign of arbitrage-driven decay in the century study.

**Recommended parameterisation (long-only ETF sleeve).**
- Universe: SPY, (QQQ or IWM optional), EFA, EEM, IEF, TLT, TIP, GLD, DBC, VNQ, cash proxy BIL/SHV.
- Signal per asset: average of `sign(excess return)` over **21, 63, 126, 252** trading days, plus a **price > 200-day SMA** vote. The result is a score in [−1, 1]; map it to a weight in [0, 1] (negative → 0).
- Size: inverse-volatility (EWMA σ, 60-day COM, as in MOP). Scale the sleeve to a **10% annual vol target** with a cap of 1.0× gross (no leverage).
- Rebalance: weekly signal check. Trade only when the target weight changes by > 20% relative or > 2% of NAV absolute. Evaluate on daily close and execute next session (MOC or next open).
- Keep GEM and VAA/DAA as **benchmarks/comparison strategies** in the dashboard, not as the core.

**Verdict:** diversified multi-lookback TSMOM = **INCLUDE** (core risk-management sleeve). Faber 10-month SMA = **INCLUDE** (as one vote in the ensemble). GEM = **INCLUDE-WITH-CAUTION** (benchmark only). VAA/DAA = **EXCLUDE as core / benchmark only** (overfit risk).

---

## 2. Cross-sectional momentum in individual stocks (and fixes)

**Evidence.**
- **Jegadeesh & Titman (1993), JF.** Covers 1965–1989. Buying past 3–12-month winners and shorting losers earns significant returns over 3–12-month holding periods (classic 12-month formation, 1-month skip ≈ ~1%/month long-short, equal-weighted; exact figure not re-verified here). Jegadeesh & Titman's 1990s OOS follow-up found winners still beat losers by "about the same magnitude". Asness, Frazzini, Israel & Moskowitz (2014), "Fact, Fiction and Momentum Investing", cite momentum's presence in ~87 years of US data, more than 20 years of post-discovery OOS data (1991–2013) and 40 other countries. Almost half of the premium comes from the long side.
- **Crashes: Daniel & Moskowitz (2016), JFE.** Covers 1927–2013. The WML Sharpe is 0.71 vs. market 0.40, but returns are heavily negatively skewed. Crashes come in "panic states" (after market declines, high vol) during sharp rebounds. July–Aug 1932: losers +232% vs. winners +32%. Mar–May 2009: losers +163%. The bear indicator is a negative 24-month market return. In bear markets WML beta drops by −1.13. A dynamic strategy (weight ∝ forecast mean/variance; vol from GJR-GARCH blended with 126-day realized σ) roughly **doubles alpha and Sharpe**. This holds in every quarter-century subsample, in Europe, Japan and the UK, and across asset classes. A combined dynamic strategy reaches Sharpe **1.18**.
- **Vol scaling: Barroso & Santa-Clara (2015), JFE.** Covers 1927–2011. Scale WML by target σ / realized σ of the past **126 daily returns** (target ~12% annualized as in the paper). **Sharpe rises from 0.53 to 0.97**, and crashes are "virtually eliminated".
- **Residual momentum: Blitz, Huij & Martens (2011), JEF.** Rank on 12-1-month *residual* returns from a 36-month rolling Fama-French 3-factor regression, standardized by the residual σ. Sharpe is ≈ **2× total-return momentum**, mainly from lower volatility, and time-varying factor exposure is reduced. Later work (Ehsani & Linnainmaa) reports a US residual-momentum Sharpe of ~0.59 with a different specification.
- **Industry momentum: Moskowitz & Grinblatt (1999), JF.** Industry momentum explains much of stock momentum and is profitable after controlling for size, B/M and individual momentum. It is strongest at short horizons (1 month, no reversal) and lasts up to ~12 months.
- **52-week high: George & Hwang (2004), JF.** Covers 1963–2001. Nearness to the 52-week high (P/52wkHigh) dominates past-return momentum (~0.45%/month long-short in their comparison table) and does **not reverse** long-term. International evidence: profits in 18 of 20 markets, but there it does not dominate JT momentum; the two coexist.

**Costs.**
- **Novy-Marx & Velikov (2016), RFS:** anomalies with < 50% monthly turnover survive costs. Momentum's turnover is high; buy/hold spreads (buffer rules) are the most effective cost mitigation.
- **Frazzini, Israel & Moskowitz (2018), "Trading Costs":** uses actual institutional trades. Momentum's break-even fund size is ~$52bn (working-paper version), so it **survives costs** at institutional size.
- **Patton & Weller (mutual-fund implementation):** typical funds capture no momentum premium after implementation costs.
- At retail size, market impact is ~0. For S&P 500 names the spread is 1–5 bp. The binding constraints are short-term capital-gains tax and the **short side** (borrow fees, recalls, retail short-sale frictions). Long-only captures roughly half the premium (Asness et al. 2014) and carries full market beta.

**Decay.** Momentum is among the most robust anomalies post-publication (1991–2013 OOS). Its weakest episode is the 2009–2013 crash/recovery period. Apply the generic ~50% haircut to paper alphas.

**Recommended parameterisation (stock sleeve, long-only).**
- Universe: **point-in-time S&P 500** (see §8), price > $5, 60-day median dollar volume > $20M.
- Composite score (z-scored cross-sectionally, then averaged):
  - (a) **12-1 total return**: t−252 to t−21 trading days, skipping the most recent month.
  - (b) **residual 12-1 momentum**: FF3 regression on 36 months of monthly data (daily alternative: 252×3 days) from Ken French; sum of residuals over months t−12..t−2 divided by the residual σ.
  - (c) **P/52-week-high**.
  - (d) optional sector-relative adjustment: subtract the GICS-sector median or use sector ETFs.
- Hold the **top 10–20% (≈50–100 names), equal weight or inverse-vol weight**. **Buffer rule:** buy when in the top 10%; sell only when the name drops out of the top 25–30%.
- Rebalance **monthly**, ideally in 4 weekly tranches (see §7).
- Crash protection: scale sleeve exposure by `min(1, σ_target / σ̂_126d)` (Barroso–Santa-Clara), where σ_target ≈ the long-run median realized vol of the sleeve. Additionally halve momentum exposure in a **Daniel–Moskowitz panic state**: trailing 24-month market return < 0 AND 126-day market vol in its top quintile.

**Verdict:** 12-1 momentum **INCLUDE**. Residual momentum **INCLUDE** (best risk-adjusted variant). Vol-scaling of momentum **INCLUDE**. Daniel–Moskowitz panic overlay **INCLUDE-WITH-CAUTION** (few panic episodes, so a fitted mean-forecast model is easily overfit; use the simple rule above). 52-week-high **INCLUDE-WITH-CAUTION** (as a composite component). Industry momentum via sector ETFs **INCLUDE-WITH-CAUTION** (only ~11 SPDR sectors; I could not verify post-2000 sector-ETF evidence).

---

## 3. Short-term reversal (1-week / 1-month)

**Evidence.** Last week's or month's losers outperform winners (Jegadeesh 1990; Lehmann 1990). The strategy is short-volatility-like: payoffs spike after market sell-offs.
- **De Groot, Huij & Zhou (2012), JBF.** US data 1990–2009, daily/weekly rebalancing. The gross long-short weekly return is ~0.9% in the top 1,500 stocks. After costs it is **unprofitable on the 1,500-stock universe**; it earns **30–50 bp/week net only in the ~100 largest stocks** with turnover-limiting construction. The cost model assumes ~$1M institutional trades, and CXO notes it is likely not applicable to individuals.
- **Frazzini, Israel & Moskowitz (2018):** short-term reversal **does not survive trading costs** at reasonable size.
- Lou, Polk & Skouras (2019): reversal profits are earned entirely intraday/overnight with opposite-signed components. This makes daily close-to-close execution fragile.

**Retail costs.** Weekly turnover of ~100%+ means 50–100 round trips a year. Even at 3 bp/side that is ≥3–6%/yr in spreads, and all gains are short-term for tax.

**Verdict: EXCLUDE** as a strategy. Use the 1-month skip in momentum (above) to avoid buying names that just spiked. Optionally, delay *new* momentum buys whose 5-day return is in the top decile by one rebalance (tie-breaker only, not tested here).

---

## 4. Volatility targeting / volatility-managed portfolios

**Evidence.**
- **Moreira & Muir (2017), JF.** Scale monthly exposure by 1/(previous month's realized variance, from daily returns). For the market portfolio: **alpha 4.9%/yr, appraisal ratio 0.33, +25% Sharpe** vs. buy-and-hold (spanning regressions). This requires leverage up to ~2× or more in calm periods.
- **Cederburg, O'Doherty, Wang & Yan (2020), JFE.** Covers 103 equity strategies. Spanning-regression alphas replicate, but **real-time** implementable versions **do not systematically beat** unmanaged portfolios: managed wins 53, unmanaged 50. The cause is structural instability in the regressions.
- **Harvey et al. (2018), JPM, "The Impact of Volatility Targeting".** Covers 60+ assets, ~1926–2017. For **equities and credit**, vol targeting raises Sharpe (US equities ~0.40 → ~0.48–0.51, insensitive to the estimator) and cuts **vol-of-vol (4.6% → 1.8%) and left-tail events**. For bonds, FX and commodities there is a negligible Sharpe effect but still tail reduction. The mechanism is the leverage effect: vol is high when equity returns are poor.
- **Bongaerts, Kang & van Dijk (2020), FAJ, "Conditional Volatility Targeting".** Plain vol targeting is unreliable across global equity markets and can *increase* drawdowns. Adjusting exposure **only in extreme vol states** improves Sharpe, drawdowns and tails, with **lower turnover and leverage**. This includes momentum factors.
- Wang & Yan (2021, JBF): **downside**-volatility scaling performs better in real time (89 of 94 anomalies have positive alpha).

**Costs.** For ETFs, daily vol-targeting with small adjustments costs little in spread but generates turnover and taxable events. Bands are essential.

**Recommended implementation.**
- Estimator: **EWMA of daily returns, half-life ~20 days** (λ≈0.966), blended 50/50 with **63-day** realized σ for stability. Optionally use the downside semi-deviation instead of σ.
- Target: **portfolio 10%** annualized (multi-asset), or **~15%** for an all-equity sleeve (close to long-run S&P vol, so average exposure is ~1).
- **Cap exposure at 1.0** (no leverage, retail). Apply it **conditionally**: reduce only when forecast σ > 1.25× target, and floor exposure at 0.25.
- Rebalance only if |new − current exposure| > 10 percentage points.

**Verdict: INCLUDE-WITH-CAUTION.** Include as a *risk overlay* (tail/drawdown control), not an alpha source. Use the conditional, de-risk-only, no-leverage form. Do not claim a Sharpe boost from Moreira–Muir in the report; Cederburg et al. show it is not robust in real time.

---

## 5. Index regime/trend filter (S&P 500 vs. 200-day MA)

**Evidence.**
- Faber's 10-month SMA (≈ 200-day) on the S&P 500 since 1900 cuts max drawdown roughly in half with similar CAGR (Faber 2007/2013, gross of tax).
- **Zakamulin.** With realistic costs (0.5%/switch in his tests) and look-ahead bias removed, MA timing benefits are "highly overstated". OOS 1930–2012: net Sharpe improvement of only **7–12%**, and only 3 of 8 strategy-index combinations beat buy-and-hold net. Gains come almost entirely from **severe bear markets** (1930–31, 1973–74, 2001–02, 2007–08). There was no significant outperformance in the second half of his sample. Glabadanidis's (2015) striking results were driven by look-ahead bias.
- **Whipsaw.** All MA rules produce many false signals. Fast V-shaped crashes (1987, Feb–Mar 2020) hurt: you exit near the bottom and re-enter higher. Hurst et al. note the same for sharp bear markets.
- Levine & Pedersen (2016), FAJ: MA crossovers and TSMOM are equivalent weighted averages of past returns, so the choice of filter matters less than implementation (costs, sizing).

**Costs.** SPY round-trip ~1–2 bp. A 200-day filter has historically switched ~1–3×/year, more in choppy years. Explicit cost is negligible at retail; the real costs are **whipsaw opportunity cost** and realized taxable gains.

**Recommended parameterisation.**
- Regime = 1 if SPY close > 200-day SMA **for 2 consecutive days** (or month-end evaluation, per Faber), else 0.
- Use it **not as all-in/all-out** but as one vote in the §1 ensemble, and as a gate that scales the stock-momentum sleeve: regime 0 → equity sleeve 50%, remainder to IEF/BIL.
- Add a 1% band around the SMA to cut whipsaws.

**Verdict: INCLUDE-WITH-CAUTION.** It is a drawdown reducer with modest net Sharpe gain, and it will lag buy-and-hold in V-shaped recoveries and long bull markets.

---

## 6. Calendar and event effects (status after 2015)

| Effect | Key evidence | Status post-2015 | Verdict |
|---|---|---|---|
| **Turn-of-the-month** (last trading day + first 3 of next month) | McConnell & Xu (2008, FAJ): 1926–2005, essentially all US excess return fell in the TOM window; not just small caps or the US | Mixed. Choi, Hong & Lou (2020 WP) still find it, mainly in equal-weighted indices. Other studies find it weakening or shifting earlier | **INCLUDE-WITH-CAUTION, scheduling only**: run sell-side rebalances after TOM day +3 and buys before the last trading day. No standalone in/out trading (taxes, weak recent evidence) |
| **Pre-FOMC drift** | Lucca & Moench (2015, JF): 1994–2011, ~80% of annual realized excess equity return came in the 24h before scheduled FOMC announcements | Kurov, Wolfe & Gilbert (2021, FRL): **disappeared after 2015** (sample to 2019). Ben Dor & Rosa (2019) dissent | **EXCLUDE** |
| **Overnight vs. intraday** | Cliff, Cooper & Gulen (2008): most US equity/ETF gains accrue overnight. Lou, Polk & Skouras (2019, JFE): **momentum profits accrue overnight** (stronger for large caps), reversal and other anomalies intraday, with opposite signs | Pattern reportedly persists, but a close-to-open round trip daily is too costly for retail (2 trades/day, spreads, short-term tax) | **EXCLUDE as strategy; INCLUDE as execution rule**: enter/exit momentum positions **at the close (MOC)**, not the next open (my inference from LPS) |
| **PEAD** | Bernard & Thomas (1989). Martineau (2022, CFR): **absent in large caps since ~2006**, in microcaps recently | Contested: two 2025 papers (e.g., Dickerson, Julliard & Mueller) claim it is alive; Subrahmanyam attributes the difference to design choices. Needs earnings dates/surprises, which are not in OHLCV | **EXCLUDE** (data not in scope; dead in large caps per Martineau) |
| **Pre-holiday** | Kim & Park (1994); Pettengill | Ko & Yang (2024, CFR): 1983–2019, insignificant for **large firms after 1990**, survives only in small firms | **EXCLUDE** |
| **January effect** | Haug & Hirschey (2006, FAJ): consistent in small caps through 2004, little in large caps | Later evidence points to decline; I found no strong post-2010 confirmation | **EXCLUDE** |

---

## 7. Multiple-lookback ensembles vs. a single lookback

- **Hurst et al. (2017)** combine 1-, 3- and 12-month signals; each works in every decade alone, and the blend is smoother. Lagging the signal hurts short lookbacks most.
- **Levine & Pedersen (2016)**: all trend filters are weighted sums of past returns. Averaging several horizons approximates a broader, more robust kernel and reduces dependence on any single parameter choice.
- **Specification risk:** the GEM analysis (Advisor Perspectives 2019) found 1,225 lookback variants statistically indistinguishable from the "optimal" one. Picking a single best lookback is curve-fitting; **averaging across the plausible set is the principled choice.**
- **Rebalance timing luck:** Hoffstein, Faber & Braun (2020). Otherwise identical smart-beta indices differ by **>100 bp/yr** purely from rebalance dates, with calendar-year gaps above 40% in one case. **Tranching** (N sub-portfolios rebalanced on staggered dates) cuts this luck by ~1/N.

**Recommendation.**
- Every trend/momentum signal in the bot = average over lookbacks {21, 63, 126, 252} days (TSMOM) or {50/200, 20/100 SMA crossover, 10-month SMA}.
- The stock-momentum sleeve uses **4 weekly tranches**: each tranche holds 25% of capital and rebalances monthly in a different week.
- The dashboard should report performance dispersion across tranche start dates as a robustness metric.

**Verdict: INCLUDE** (ensembles plus tranching are default design rules).

---

## 8. Survivorship bias and point-in-time universes

- **Problem.** Backtesting momentum on *today's* S&P 500 members uses future information: names that crashed, were delisted or were removed are excluded, and later winners that were small at the time are included early. The bias is generally upward for long-only stock selection. Momentum is especially exposed because current members partly *got into* the index by rising. I found **no verified published estimate** specific to S&P 500 momentum. A study of India's NIFTY Smallcap 250 found current-constituent backtests overstated returns by ~5 pp/yr (26.2% vs. 21.2%), which shows the order of magnitude. Index providers' own back-tests carry survivorship/look-ahead disclaimers.
- **Free point-in-time membership.** [`fja05680/sp500`](https://github.com/fja05680/sp500) (MIT): daily S&P 500 membership 1996→present. The 1996–2019 data come from Clenow's *Trading Evolved*, with later changes hand-curated against Wikipedia (stats dated 12-04-2026). Caveats:
  - Pre-2019 tickers are Norgate-style, not the ticker that traded then (e.g., HPQ vs. HWP).
  - Some suffix merges.
  - **Yahoo has no prices for delisted tickers.** The README recommends Norgate or EODData for those.
  - Alternatives: hanshof/sp500_constituents (1996→, CSV), WRDS/CRSP (institutional), FirstRate/EODHD (paid, from 2000).
- **Mitigation plan for the coder.**
  1. Use fja05680 membership to define the eligible universe **as of each rebalance date**.
  2. Fetch prices for every ticker ever in the index. For tickers Yahoo/Stooq lack, mark the position as **delisted at −30% (performance-related) or at the last known price (M&A)** when the name exits the index. This is a conservative convention and must be documented as an assumption.
  3. Report the % of member-days with missing prices, and run the backtest three ways: current constituents (biased upper bound), PIT with missing names dropped, and PIT with the delisting penalty. Show the gap on the dashboard.
  4. Start stock-level backtests in 1998 or later (membership plus price coverage). Use ETF/asset-class sleeves for long history; ETF data also carries mild survivorship from closed funds, which matters little for broad-index ETFs.
  5. Recommend paid Norgate (or similar) data before live deployment of the stock sleeve.

---

## Summary table

| Technique | Evidence (IS/OOS) | Survives retail costs? | Post-pub decay | Verdict | Recommended params |
|---|---|---|---|---|---|
| Multi-asset TSMOM / trend (ETFs) | MOP 2012 Sharpe >1 (futures, L/S); Hurst 1880–2016 positive every decade; Huang et al. 2020 critique | Yes (ETF spreads 1–5 bp, monthly–weekly turnover) | Weak 2010s, strong 2022; no arbitrage decay | **INCLUDE** | Avg sign of 21/63/126/252-day excess returns + 200d SMA vote; inverse-vol sizing (60d COM EWMA); 10% vol target, ≤1.0×; weekly check, 20% band |
| Faber 10-month SMA | Long history; 2008–12 OOS fine; snooping on "10" | Yes | Modest | **INCLUDE** (as ensemble vote) | Month-end close > 10-mo SMA |
| Dual Momentum GEM | 1950–2018 incl. OOS; spec-indistinguishable | Yes | Unknown live | **INCLUDE-WITH-CAUTION** (benchmark) | 12-mo SPY vs. EFA vs. BIL → else AGG, monthly |
| VAA / DAA | Author-only single split; short OOS | Yes | Unknown | **EXCLUDE as core** (benchmark only) | 13612W momentum, canaries |
| 12-1 stock momentum | JT 1993; OOS 1991–2013; 40 countries | Long-only yes with buffers; short side costly | ~50% haircut; crash 2009 | **INCLUDE** | PIT S&P 500, top 10–20%, buy top 10%/sell below top 30%, monthly, 4 tranches |
| Residual momentum | BHM 2011 Sharpe ≈2× raw | Yes | Limited data | **INCLUDE** | FF3 36-mo regression; 12-1 residual sum / resid σ |
| Vol-scaled momentum | B&SC 2015 Sharpe 0.53→0.97 | Yes | — | **INCLUDE** | Exposure = min(1, σ*/σ̂_126d) |
| Momentum-crash panic filter | D&M 2016 doubles Sharpe; intl robust | Yes | — | **INCLUDE-WITH-CAUTION** | Halve if 24-mo mkt ret < 0 & vol top quintile |
| Industry/sector momentum | M&G 1999 | Yes (sector ETFs) | Not verified | **INCLUDE-WITH-CAUTION** | 11 sector ETFs, 1–12-mo blend, top 3 |
| 52-week-high | G&H 2004; 18/20 intl markets | Yes | Moderate | **INCLUDE-WITH-CAUTION** (score component) | P / max(High, 252d) |
| Short-term reversal | Strong gross; net only top-100 stocks at inst. size | **No** | Yes | **EXCLUDE** | — |
| Vol targeting / vol-managed | M&M 2017 IS; Cederburg 2020 OOS fails; Harvey 2018 equity tail benefit | Yes with bands | OOS weak | **INCLUDE-WITH-CAUTION** (risk overlay) | EWMA HL 20d + 63d blend; target 10% (multi) / 15% (equity); conditional de-risk only; cap 1.0, floor 0.25; 10 pp band |
| SPX 200-day regime filter | Faber; Zakamulin net Sharpe +7–12%, from big bears only | Yes | — | **INCLUDE-WITH-CAUTION** | 2-day confirm, 1% band, scales equity sleeve to 50% |
| Turn-of-month | M&X 2008; mixed after | Only as scheduling | Weakening | **INCLUDE-WITH-CAUTION** (scheduling) | Buy before last day; sell after day +3 |
| Pre-FOMC drift | L&M 2015 | n/a | Gone post-2015 | **EXCLUDE** | — |
| Overnight vs. intraday | CCG 2008; LPS 2019 | No (as strategy) | — | **EXCLUDE** (use MOC execution) | Trade momentum at the close |
| PEAD | B&T 1989; Martineau 2022 dead in large caps | n/a (needs EPS data) | Contested | **EXCLUDE** | — |
| Pre-holiday / January | Ko & Yang 2024; Haug & Hirschey 2006 | n/a | Dead in large caps | **EXCLUDE** | — |
| Multi-lookback ensembles + tranching | Hurst 2017; L&P 2016; RTL 2020 | Yes | — | **INCLUDE** (design rule) | Lookbacks {21,63,126,252}; 4 weekly tranches |
| Survivorship control | fja05680 PIT list; no S&P momentum estimate | — | — | **MANDATORY** | PIT universe + delisting penalty + 3-way comparison |

---

## References

- Asness, C., Frazzini, A., Israel, R., Moskowitz, T. (2014). Fact, Fiction and Momentum Investing. *JPM*. https://www.aqr.com/Insights/Research/Journal-Article/Fact-Fiction-and-Momentum-Investing
- Babu, A., Hoffman, B., Levine, A., Ooi, Y.H., Schroeder, S., Stamelos, E. (2020). You Can't Always Trend When You Want. *JPM*. Summary: https://alphaarchitect.com/2020/04/trend-following-reality-you-need-trends-to-trend-follow/
- Barroso, P., Santa-Clara, P. (2015). Momentum Has Its Moments. *JFE* 116(1):111–120. https://papers.ssrn.com/sol3/papers.cfm?abstract_id=2041429 ; https://www.sciencedirect.com/science/article/abs/pii/S0304405X14002566
- Blitz, D., Huij, J., Martens, M. (2011). Residual Momentum. *J. Empirical Finance* 18(3):506–521. https://econpapers.repec.org/RePEc:eee:empfin:v:18:y:2011:i:3:p:506-521 ; https://core.ac.uk/download/18511704.pdf
- Bongaerts, D., Kang, X., van Dijk, M. (2020). Conditional Volatility Targeting. *FAJ* 76(4):54–71. https://core.ac.uk/download/328853217.pdf
- Cederburg, S., O'Doherty, M., Wang, F., Yan, X. (2020). On the Performance of Volatility-Managed Portfolios. *JFE* 138(1):95–117. https://www.lehigh.edu/~xuy219/research/COWY.pdf
- Cliff, M., Cooper, M., Gulen, H. (2008). Return Differences between Trading and Non-trading Hours: Like Night and Day. WP. Summary: https://www.cxoadvisory.com/calendar-effects/buy-at-the-close-and-sell-at-the-open
- Choi, J., Hong, Y., Lou, D. (2020 WP). Turn-of-the-month (AEA 2022 program). https://aeaweb.org/conference/2022/preliminary/paper/iQikdBKZ
- Daniel, K., Moskowitz, T. (2016). Momentum Crashes. *JFE* 122(2):221–247. https://www.nber.org/papers/w20439 ; https://business.columbia.edu/sites/default/files-efs/pubfiles/4607/mom11.pdf
- De Groot, W., Huij, J., Zhou, W. (2012). Another Look at Trading Costs and Short-Term Reversal Profits. *JBF* 36(2):371–382. https://ideas.repec.org/a/eee/jbfina/v36y2012i2p371-382.html ; https://www.cxoadvisory.com/technical-trading/short-term-reversal-and-trading-friction/
- Faber, M. (2007, upd. 2013). A Quantitative Approach to Tactical Asset Allocation. https://papers.ssrn.com/sol3/papers.cfm?abstract_id=962461 ; https://www.cxoadvisory.com/technical-trading/long-term-outperformance-from-trends-defined-by-moving-averages
- Frazzini, A., Israel, R., Moskowitz, T. (2018). Trading Costs. https://papers.ssrn.com/abstract=3229719 ; https://www.aqr.com/library/working-papers/trading-costs-of-asset-pricing-anomalies
- George, T., Hwang, C.-Y. (2004). The 52-Week High and Momentum Investing. *JF* 59(5):2145–2176. https://www.bauer.uh.edu/tgeorge/papers/gh5-paper.pdf
- Harvey, C., Hoyle, E., Korgaonkar, R., Rattray, S., Sargaison, M., Van Hemert, O. (2018). The Impact of Volatility Targeting. *JPM* 45(1):14–33. https://people.duke.edu/~charvey/Research/Published_Papers/P135_The_impact_of.pdf
- Haug, M., Hirschey, M. (2006). The January Effect. *FAJ* 62(5):78–88. https://ideas.repec.org/a/taf/ufajxx/v62y2006i5p78-88.html
- Hoffstein, C., Faber, N., Braun, S. (2020). Rebalance Timing Luck: The (Dumb) Luck of Smart Beta. https://www.thinknewfound.com/rebalance-timing-luck
- Huang, D., Li, J., Wang, L., Zhou, G. (2020). Time Series Momentum: Is It There? *JFE* 135(3):774–794. https://ink.library.smu.edu.sg/lkcsb_research/6521 ; https://alphaarchitect.com/2020/03/30/an-empirical-challenge-for-trend-following/
- Hurst, B., Ooi, Y.H., Pedersen, L.H. (2017). A Century of Evidence on Trend-Following Investing. *JPM*. https://www.aqr.com/Insights/Research/Journal-Article/A-Century-of-Evidence-on-Trend-Following-Investing ; https://fairmodel.econ.yale.edu/ec439/hurst.pdf
- Jegadeesh, N., Titman, S. (1993). Returns to Buying Winners and Selling Losers. *JF* 48(1):65–91. https://ideas.repec.org/a/bla/jfinan/v48y1993i1p65-91.html ; 1990s follow-up: https://www.nber.org/system/files/working_papers/w7159/w7159.pdf
- Keller, W., Keuning, J. (2017/2018). VAA / DAA (SSRN, self-published). Reviews: https://www.cxoadvisory.com/strategic-allocation/multi-class-momentum-portfolio-with-canary-crash-protection/ ; https://www.cxoadvisory.com/technical-trading/conservative-breadth-rule-for-asset-class-momentum-crash-protection/
- Ko, K., Yang (2024). Pre-holiday effect. *Critical Finance Review*. https://cfr.ivo-welch.info/published/papers/ko2021pre.pdf
- Kurov, A., Wolfe, M., Gilbert, T. (2021). The Disappearing Pre-FOMC Announcement Drift. *Finance Research Letters* 40. https://www.skidmore.edu/economics/documents/KurovWolfeGilbert-TheDisappearingPre-FOMC-Announce-Drift-200914.pdf
- Levine, A., Pedersen, L.H. (2016). Which Trend Is Your Friend? *FAJ* 72(3):51–66. https://research-api.cbs.dk/ws/files/60084063/lasse_heje_pedersen_et_al_which_trend_is_your_friend_publishersversion.pdf
- Lou, D., Polk, C., Skouras, S. (2019). A Tug of War: Overnight versus Intraday Expected Returns. *JFE* 134:192–213. https://personal.lse.ac.uk/polk/research/TugOfWar.pdf
- Lucca, D., Moench, E. (2015). The Pre-FOMC Announcement Drift. *JF* 70(1):329–371. https://www.newyorkfed.org/medialibrary/media/research/staff_reports/sr512.pdf
- Martineau, C. (2022). Rest in Peace Post-Earnings Announcement Drift. *CFR* 11:613–646. https://cfr.ivo-welch.info/published/papers/martineau2021rest.pdf ; debate: https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again
- McConnell, J., Xu, W. (2008). Equity Returns at the Turn of the Month. *FAJ* 64(2). WP: https://docs.lib.purdue.edu/ciberwp/43
- McLean, R.D., Pontiff, J. (2016). Does Academic Research Destroy Stock Return Predictability? *JF* 71(1). https://ivey.uwo.ca/media/3775549/pontiff.pdf
- Moreira, A., Muir, T. (2017). Volatility-Managed Portfolios. *JF* 72(4):1611–1644. https://www.nber.org/papers/w22208
- Moskowitz, T., Grinblatt, M. (1999). Do Industries Explain Momentum? *JF* 54(4):1249–1290. https://www.aqr.com/Insights/Research/Journal-Article/Do-Industries-Explain-Momentum
- Moskowitz, T., Ooi, Y.H., Pedersen, L.H. (2012). Time Series Momentum. *JFE* 104(2):228–250. https://fairmodel.econ.yale.edu/ec439/jpde.pdf ; data: https://www.aqr.com/insights/datasets/time-series-momentum-factors-monthly
- Novy-Marx, R., Velikov, M. (2016). A Taxonomy of Anomalies and Their Trading Costs. *RFS* 29(1):104–147. https://www.nber.org/papers/w20721
- Patton, A., Weller, B. (2019). What You See Is Not What You Get: The Costs of Trading Market Anomalies. https://public.econ.duke.edu/~ap172/Patton_Weller_MF_28nov18.pdf
- Wang, F., Yan, X. (2021). Downside Risk and the Performance of Volatility-Managed Portfolios. *JBF*. (via COWY critique summary above; not separately verified)
- Zakamulin, V. Revisiting the Profitability of Market Timing with Moving Averages (*IRF* 2018) and A Comprehensive Look at the Empirical Performance of MA Trading Strategies. https://econpapers.repec.org/RePEc:bla:irvfin:v:18:y:2018:i:2:p:317-327 ; https://papers.ssrn.com/abstract=2677212 ; https://www.cxoadvisory.com/technical-trading/net-performance-of-sma-and-intrinsic-momentum-timing-strategies
- Antonacci GEM robustness: https://files.advisorperspectives.com/articles/2019/05/06/global-equity-momentum-a-craftsmans-perspective
- Survivorship data: https://github.com/fja05680/sp500 ; https://github.com/hanshof/sp500_constituents ; NIFTY illustration: https://arxiv.org/pdf/2603.19380

**Unverified items (flagged).** The JT 1993 "~1%/month" magnitude; the Novy-Marx–Velikov momentum turnover figure (not quoted); the Hurst et al. Exhibit 1 aggregate net Sharpe (exhibit is an image, not extracted); Wang & Yan (2021) details; Ko & Yang first names. Parameter choices marked "recommended" are my synthesis, not taken from a single paper.
