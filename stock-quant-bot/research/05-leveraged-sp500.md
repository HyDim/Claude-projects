# 05: Beating the S&P 500 with leverage

*Researcher notes, written 2026-12-21. Data runs through the 18 December 2026 close (the Ken French file ends 30 October 2026). This file builds on research/01 §4–5 (volatility targeting, the 200-day filter), research/03 §B1 (Kelly) and research/04 (costs, brokers). It does not repeat them. Every citation below was opened during this work unless it is marked **[not opened]**. This is research, not investment or tax advice.*

---

## 0. The short version

- **Leverage on the S&P 500 mostly buys risk, not risk-adjusted return.** In every sample we tested, holding a constant 1.5x, 2x or 3x position had a slightly *lower* Sharpe ratio than holding the index, because the borrowing costs more than T-bills. Constant leverage raised the long-run growth rate a little, but it left you exposed to a near-total wipe-out (2x: −88% in 2000–09; 3x: −98%). In a 20-year block bootstrap, a constant 2x position drew down more than 75% in about half the paths.
- **The published "Leverage for the Long Run" numbers are inflated by about 5 points a year at 2x and about 10 points at 3x.** Gayed and Bilello (2016) charge only a 1% fee for leverage, with no interest on the borrowed money, and trade at the same close that produces the signal. Pre-1990 index data also has strong day-to-day autocorrelation, which flatters both daily-reset leverage and same-day trend signals. Once you add realistic financing, a one-day lag and costs, the 2x 200-day rule falls from 19.2% to 13.8% a year (1928–2015) and the 3x rule falls from 27.6% to 17.2%.
- **A trend-gated 2x rule still beat the index in long history and after publication, but the edge is not statistically reliable.** We call it LRS-2x. It holds a daily 2x S&P 500 fund when the index is above its 200-day average and T-bills otherwise, using the bot's existing 1% band and two-day confirmation. Its excess return over the index was:
  - +4.7 pp/yr over 1927–2026 on CRSP data;
  - +2.7 pp/yr over 1999–2026 on SPY with next-open execution;
  - +2.7 pp/yr over 2016–2026, after the paper was published;
  - +2.6 pp/yr over 2011–2026 for a euro investor using real UCITS prices.

  It runs at 1.2–1.7x the index's volatility. Its maximum drawdown ranged from much smaller than the index's (−38% vs −55% over 1999–2026) to somewhat larger (−42% vs −34% for the euro investor over 2011–2026). Even so, the 95% interval on the excess return is about −3 to +9 pp/yr, and the deflated Sharpe ratio after our 28 trials is about 0.04.
- **Volatility targeting gave almost no lift.** The full-history Sharpe gain was about +0.06 (Harvey et al. 2018 report a similar size). Since 1999 the gain was nil, and since 2010 it was negative. Volatility targeting is a useful risk dial, as research/01 already concluded, but it is not a source of extra return.
- **Realistic forward expectation for LRS-2x: 0 to +3 pp/yr over the S&P 500, before tax.** Tracking error is about 19% a year, so ten years of live results would still leave a ±6 pp/yr standard error. You will not know for a decade whether it worked. In a taxable account in a flat-tax country like Germany, the rule realises gains about once a year, and that alone can wipe out a 2 pp pre-tax edge.
- **Recommended pre-registered spec (§8):** LRS-2x on the Xtrackers S&P 500 2x Leveraged Daily Swap UCITS ETF (DBPG on Xetra), with the risk-off leg in a EUR overnight-rate ETF (XEON). The 1.5x version (50% SXR8 + 50% DBPG) is the conservative dial. It does not use margin or 3x products.

---

## 1. The question

The user wants a strategy that beats the S&P 500 by a significant margin, using leverage where the evidence justifies it. The user is a euro-based retail investor running a daily-bar bot at home. The existing bot is long-only, gross ≤ 1.0, and it already rejected leveraged ETFs because of volatility drag (REPORT.md). That verdict is re-examined here.

Sub-questions:
1. Does leverage improve *risk-adjusted* returns, or only scale risk?
2. Do trend filters (Gayed & Bilello; Faber) or volatility targeting (Moreira & Muir; Harvey et al.) make leverage pay?
3. What does leverage actually cost (margin vs. the financing inside 2x/3x ETFs)?
4. What can an EU retail investor legally buy, and does Yahoo have usable data for it?
5. How bad are the tails (1929, 1987, 2008, 2020, 2022)?

---

## 2. What the literature says

### 2.1 Daily-reset leveraged ETFs: the maths of "volatility drag"

- **Avellaneda & Zhang (2010), *SIAM J. Financial Math.* 1:586–603.** They give an exact formula for a daily-rebalanced fund with leverage β. Ignoring costs and in continuous time:
  `L_T/L_0 = (S_T/S_0)^β · exp(−(β²−β)/2 · ∫σ²dt + financing terms)`.

  The fund's return equals β times the index's log-return, minus a drag proportional to **(β²−β)/2 × realised variance**. At 16% volatility that drag is 2.6%/yr for 2x and 7.7%/yr for 3x. They tested the formula on 56 leveraged ETFs (quarterly horizons, 2008–09) and found "excellent agreement". Their conclusion: leveraged ETFs "may be unsuitable for buy-and-hold investors". (Preprint opened: math.nyu.edu/~avellane/LeveragedETF20090515.pdf.)
- **Cheng & Madhavan (2009), *J. Investment Management* 7(4).** They describe the fund's return as path-dependent (it contains an option-like element) and show that the funds' end-of-day rebalancing adds to volatility near the close. I opened the journal listing; the full text sits behind a login. The often-quoted "retail investors hold for 15 days on average" figure is second-hand and **[not verified]**.
- **Implication.** Drag is not a fixed "decay". It depends on realised variance and on autocorrelation. In calm, trending markets a daily-reset 2x fund can earn *more* than 2x the index. In choppy, volatile markets it earns much less. That is why combining leverage with a regime filter is the natural idea.

### 2.2 Constant leverage, lifecycle leverage, Kelly

- **Ayres & Nalebuff, "Diversification Across Time"** (Yale Law Olin WP 413; SSRN 1687272; opened). Using US stock data from 1871, they argue that young savers should hold leveraged equity, capped at 2:1, and de-lever as they age. For the same mean outcome this gives 21% lower dispersion of retirement wealth and, historically, a +37% certainty-equivalent gain (CRRA = 4). Their argument rests on **diversifying across time**, because future wages are an unhedged asset. It says nothing about market timing. It assumes that the leveraged money is a small share of lifetime wealth and that the investor can sit through deep losses.
- **Kelly.** The growth-optimal fraction is `f* = (μ − r_borrow)/σ²` (research/03 §B1). Our estimates are in §4.7. On CRSP 1927–2026, f* ≈ 2.4 with a 95% interval of [1.3, 3.5], so half-Kelly is about 1.2x. With a forward equity premium of 4–5% (plausible at today's valuations), f* ≈ 1.1–1.45 and **half-Kelly is 0.55–0.75x, which means no leverage at all**. Rotando & Thorp (1992, *Amer. Math. Monthly* 99(10)) are widely quoted as estimating f* ≈ 1.17 for the S&P 500. **[not opened; the 1.17 figure is via Wikipedia]**
- **Takeaway.** Leverage beyond about 1.5x on a single equity index is only growth-optimal if you believe in a high equity premium. Estimation error in μ dominates (MacLean, Thorp & Ziemba 2010, in research/03).

### 2.3 Leverage rotation with a moving-average filter (Gayed & Bilello 2016)

- **Paper:** "Leverage for the Long Run: A Systematic Approach to Managing Risk and Magnifying Returns in Stocks", 2016 Charles H. Dow Award (CMT Association PDF opened: docs.cmtassociation.org/dow-award/2016-gayed-bilello.pdf; SSRN 2741701 per CXO Advisory). The paper itself is dated March 2016.
- **Rule.** Hold the S&P 500 total-return index at 1.25x/2x/3x (daily reset) when it is above its 200-day SMA. Otherwise hold T-bills. Sample: October 1928 to October 2015.
- **Their Table 8:**

  | Strategy | CAGR | Volatility | Max DD |
  |---|---|---|---|
  | Buy & hold | 9.1% | 18.9% | −86.2% |
  | 2x LRS | 19.1% | 24.9% | −78.7% |
  | 3x LRS | 26.8% | 37.3% | −92.2% |
  | 2x constant | 13.7% | 37.8% | −98.8% |
  | 3x constant | 15.3% | 56.7% | −99.9% |

  Their reported Sharpe ratios are 0.30 for buy-and-hold, 0.51 for 2x LRS and 0.27 for 2x constant. They count about 5 trades a year, and the LRS "outperforms in 80% of rolling 3-year periods".
- **Key assumptions (read in the PDF):**
  - "We will also assume … a leverage fee of 1% per year, which approximates the current expense ratio for the largest leveraged ETFs."
  - There is **no interest charged on the borrowed half**, although real leveraged ETFs pay roughly the T-bill rate plus a spread on it.
  - The moving average is computed from closes, and there is no stated execution lag.
  - Switching costs are ignored (CXO Advisory: "before costs … not directly investable").
- **Post-publication.** I found no peer-reviewed out-of-sample test. A QuantConnect implementation (SSO/SHY, 5 years) reports Sharpe 0.555 vs. SPY 0.524. Our own post-2016 test is in §4.4.

### 2.4 Moving-average timing in general (research/01 §5, not repeated)

- **Faber (2007/2013)** finds that the 10-month SMA roughly halves the drawdown.
- **Zakamulin (IRF 2018)** finds that after realistic costs and without look-ahead, the net Sharpe gain is only **7–12%**. The gains come almost entirely from severe, slow bear markets (1930–31, 1973–74, 2001–02, 2008), and there was no significant outperformance in the second half of his sample.
- Whipsaws hurt in V-shaped crashes (1987, 2020). Our results agree (§4).

### 2.5 Volatility targeting

- **Moreira & Muir (2017, *JF* 72(4))** scale monthly exposure by 1/variance and report a +25% Sharpe for the market and an alpha of about 4.9%/yr. This needs up to about 2x leverage in calm months. (NBER w22208; the NBER page returned 403 to my fetch, so the numbers come from research/01, where they were verified.)
- **Harvey, Hoyle, Korgaonkar, Rattray, Sargaison & Van Hemert (2018, *JPM* 45(1)).** PDF opened. For US equities over 1927–2017, the excess-return Sharpe "improves from 0.40 (unscaled) to between 0.48 and 0.51 (volatility scaled)", whatever the estimator. Volatility of volatility and left-tail events fall a lot. Their exposure is uncapped and scaled to 10% full-sample volatility. They show that the mean return barely varies across volatility quintiles, which is the condition under which scaling by volatility helps.
- **Cederburg, O'Doherty, Wang & Yan (2020, *JFE*)**: real-time volatility-managed strategies do not systematically beat unmanaged ones (research/01).
- **Liu, Tang & Zhou (2019), "Volatility-Managed Portfolios: Does It Really Work?", *JPM* 46(1):38–51.** I confirmed the bibliographic details via search; the WUSTL profile page returned 403. They report that the Moreira–Muir market strategy has look-ahead bias. Once corrected, its maximum drawdown is about 68–93% and it beats the market only during the financial crisis.
- **Bongaerts, Kang & van Dijk (2020, *FAJ*)**: adjusting only in *extreme* volatility states works better than continuous targeting (research/01).
- **How much leverage does volatility targeting imply?** If the target equals the index's long-run volatility (18%), exposure averages about 1.25x, runs at 1.5–2x in calm years such as 2017 (σ̂ ≈ 7–9%) and drops to about 0.25–0.5x in crises.

### 2.6 Leverage aversion and betting against beta

- **Frazzini & Pedersen (2014), "Betting Against Beta", *JFE* 111(1):1–25.** Investors who cannot borrow bid up high-beta assets, so levered low-beta portfolios earn positive alpha. This holds in US equities, 20 international markets, Treasuries, credit and futures.
- **Asness, Frazzini & Pedersen (2012), "Leverage Aversion and Risk Parity", *FAJ*** (AQR page opened). The same leverage-aversion argument explains why risk parity beats the market portfolio. It amounts to "lever the safe assets, don't overweight the risky ones".
- **Critique: Novy-Marx & Velikov (2018 WP; later published), "Betting Against Betting Against Beta"** (PDF opened). BAB's performance comes from non-standard procedures that "effectively, but non-transparently, equal weight stock returns". For each dollar in BAB, about $1.05 goes to stocks in the bottom 1% of market cap. The returns that remain after costs come from profitability and investment tilts.
- **Relevance to the bot.** The theory says that levering a *low-volatility* portfolio should beat levering the index (same expected return, less drag, since drag ∝ σ²). The bot's low-vol sleeve had a Sharpe of 0.75 vs. SPY's 0.74 over 2010–26 (REPORT.md), so on that evidence a levered low-vol sleeve would not obviously beat a levered index. It is also harder to implement, because it needs margin, and there is no UCITS product for it. **Not pursued here**; it is listed as future work in §9.

### 2.7 Investor behaviour

- Gayed & Bilello's own argument is behavioural: "almost nobody holds through large drawdowns". A −59% (2x) or −77% (3x) drawdown in 2020, which really happened to SSO and UPRO (§4.6), is where retail investors capitulate.
- Gempesaw (2024, *European Financial Management*) finds that retail investors hold leveraged and inverse ETFs markedly longer than non-retail traders do. **[abstract seen via search; Wiley page returned 403]**

---

## 3. What failed or is disputed

| Claim | Status |
|---|---|
| "Daily-reset leveraged ETFs inevitably decay to zero" | **False as stated.** A constant 2x position grew faster than 1x over 1927–2026 (11.6% vs 9.8% CAGR, net of realistic costs, §4.3). It is true in volatile, mean-reverting regimes (2000–09: 2x returned −7.4%/yr). |
| Gayed & Bilello's 2x LRS 19% CAGR and 3x 27% CAGR | **Overstated by about 5 and 10 pp/yr** (missing interest on borrowing, no lag, old-data autocorrelation; §4.2). The direction of the result (LRS beats buy-and-hold over 100 years) survives. |
| Trend filter protects against crashes | **Only against slow bears.** The rule was fully invested at 2x on 19 Oct 1987 under next-day execution (−35% in a day, CRSP) and through most of February 2020. |
| Volatility targeting raises Sharpe (Moreira & Muir; Harvey) | **Small and unstable.** We get +0.06 Sharpe over 100 years, but nothing since 1999 and −0.08 since 2010. This is consistent with Cederburg et al. and Liu, Tang & Zhou. |
| Leverage-aversion alpha (BAB) | **Disputed** (Novy-Marx & Velikov). Not usable at index level. |
| Kelly says lever up | Only if the equity premium is ≥ 6% (§4.7). At plausible forward premia, half-Kelly is ≤ 1x. |

---

## 4. Our replication

### 4.1 Data and method

**Data sources:**
- **SPY** (Yahoo, 1993–2026; local data/prices matches it to 1e-6) for the 1x leg, signals, and the overnight/intraday split.
- **^SP500TR** (gross total-return index, 1988–2026) as the base for synthetic leveraged funds.
- **Ken French daily Mkt** (CRSP value-weighted, 1926–Oct 2026) as a 100-year proxy for the S&P 500 total return.
- **T-bills:** Ken French RF, extended with ^IRX after October 2026.
- **Actual funds:** SSO, UPRO, SPXL, and the UCITS funds DBPG.DE, XS2D.L, XS2L.MI, 3USL.L, 3USL.MI, CL2.PA, 18MF.DE, SXR8.DE, CSPX.L, XEON.DE.
- **FX:** EURUSD=X.

**Synthetic daily-reset fund:** `r_L = L·r_TR − (L−1)·r_f − drag_L/252`. The drag was calibrated on real funds (§4.1a): 1.7%/yr for 2x and 2.5%/yr for 3x. It covers the expense ratio plus the swap spread on the borrowed part.

**Execution and timing:**
- Signals use data up to the **close of day t**. Trades fill at the **open of t+1** (SPY era).
- The synthetic fund's opening price is the previous close × (1 + L × SPY's overnight return).
- For CRSP data, which has no opens, trades fill at the **close of t+1**.

**Costs:** 1 bp per trade for SPY, 3 bp for US leveraged ETFs, 10 bp for UCITS leveraged ETFs, 3 bp for SXR8. Margin (variant S1) costs T-bill + 1.5%, the IBKR Pro USD rate. T-bills earn the risk-free rate.

**Metrics:**
- **Sharpe:** annualised mean daily excess return over its standard deviation.
- **Underwater:** the longest stretch below a previous peak, in years.
- **Turnover:** traded value as a fraction of NAV per year.

Code is in the scratchpad (`scripts/`, about 600 lines). It is not committed.

**Pre-declared variants (fixed before the first backtest).** Leverage is via margin (S1), daily-reset funds (S2, S3, S5, S6), or a daily-reset fund mixed with cash (S7–S9).

| ID | Rule |
|---|---|
| S0 | SPY 1x buy & hold (benchmark) |
| S1 | 1.5x SPY on margin, rebalanced at a 5% drift |
| S2 | 2x constant (daily reset) |
| S3 | 3x constant (daily reset) |
| S4 | 200-day SMA: 1x when above, T-bills when below |
| S5 | 200-day SMA: 2x or T-bills (Gayed & Bilello rule) |
| S6 | 200-day SMA: 3x or T-bills |
| S7 | Volatility target 18%, exposure capped at 2x, held as 2x fund + cash |
| S8 | S7 gated by the SMA200 trend filter |
| S9 | Volatility target 27%, cap 3x, SMA-gated, held as 3x fund + cash |

The volatility estimate is the research/01 blend: √(½ EWMA(half-life 20 days) variance + ½ × 63-day variance). Rebalancing happens when exposure drifts by 0.2. **Added after the first run (counted as trials):** S7b/S8b/S9b, which hold SPY for the first 1x of exposure and a leveraged fund only for the top-up. This cuts the fund's drag.

#### 4.1a What leverage really costs (calibration)

All-in drag is measured against the frictionless benchmark `L × gross TR − (L−1) × T-bill`, using monthly data and log terms:

| Fund | Listing | Fee (TER/ER) | 2013–2026 | 2017–2026 | Notes |
|---|---|---|---|---|---|
| SSO (ProShares 2x) | NYSE, USD | 0.89% | 1.66% | 1.69% | US-domiciled; **not buyable by EU retail** (PRIIPs) |
| UPRO (ProShares 3x) | NYSE, USD | 0.91% | 2.42% | 2.51% | same |
| SPXL (Direxion 3x) | NYSE, USD | ~0.9% | 2.46% | 2.41% | same |
| **DBPG / XS2L / XS2D** (Xtrackers S&P 500 2x Lev. Daily Swap 1C, LU0411078552) | Xetra EUR / Milan EUR / LSE USD | 0.60% | 1.89–1.91% | 1.64–1.74% | UCITS fund, unfunded swap, EUR 519m (justETF 2026-12-21) |
| 3USL (WisdomTree S&P 500 3x Daily Leveraged, IE00B7Y34M31) | LSE USD / Milan EUR | 0.75% | 3.4–4.2% | 4.0–4.2% | **ETP (collateralised note), not a UCITS fund**; EUR ~144m |
| CL2 / 18MF (Amundi MSCI USA Daily 2x Leveraged, FR0010755611) | Paris / Xetra EUR | 0.50% | n/a* | n/a* | UCITS, EUR 1,142m, PEA-eligible (Amundi factsheet) |
| CSPX / SXR8 (iShares Core S&P 500, 1x) | LSE / Xetra | 0.07% [not re-verified] | 0.45–0.47% | 0.34–0.44% | 1x reference. Most of its "drag" is the 15% US dividend withholding that Irish funds suffer, against a gross-dividend index. |

\*CL2 leverages the **euro** return of MSCI USA. Its tracking error against a "2x euro return" model is 8.2%/yr, compared with 11.7% against a "2x dollar return, 1x FX" model. It therefore carries **2x the USD/EUR currency risk** and borrows in EUR. DBPG and 3USL fit the "1x FX" model better (7.0% vs 9.4% tracking error), so they give 2x the S&P in USD plus ordinary 1x dollar exposure. The tracking errors are large because the European close (17:30 CET) falls mid-way through the US session.

**Reading:**
- A 2x fund costs about **1.7–1.9%/yr more than borrowing at the T-bill rate**. That is about the same as 1x of IBKR margin at T-bill + 1.5% plus a 0.1–0.4% fee.
- A US 3x fund costs about 2.5%/yr. The European 3x ETP costs about **4.2%/yr**, which is expensive.
- **Yahoo's UCITS data is dirty.** The cleaning rule (|daily log return| > 0.5) fixed 23 bad prints in DBPG.DE (mostly 2010–12), 19 in CL2.PA (prices quoted 300x off), and one 20:1 consolidation in 3USL.MI that Yahoo left unadjusted. The bot's downloader must run this kind of sanity filter before trading these funds.

**Validating the synthetic series:** over 2009–2026, the synthetic 2x/3x funds track the real SSO/UPRO with a monthly tracking error of 0.6–1.1%/yr, a beta of 0.998–0.999 and a daily correlation of 0.996–0.998. The drag is in-sample by construction. The episode drawdowns match too: real SSO in 2020 was −59.3% vs. synthetic −59.2%, and real UPRO in 2020 was −76.8% vs. synthetic −76.8%.

### 4.2 Replicating Gayed & Bilello, then making it realistic (CRSP proxy, Oct 1928 – Oct 2015)

**Replication under their assumptions** (1% fee, no financing, same-close execution, no costs):

| Strategy | Our result | Their result |
|---|---|---|
| Buy & hold | 8.9% CAGR, max DD −84.1% | 9.1%, −86.2% |
| 2x constant | 14.0% | 13.7% |
| 3x constant | 16.9% | 15.3% |
| **2x LRS** | **19.2%**, volatility 22.3%, max DD −59.6% | 19.1%, 24.9%, −78.7% |
| **3x LRS** | **27.6%** | 26.8% |

The replication matches on CAGR. Differences come from CRSP vs. S&P data and their Sharpe definition.

**Then each unrealistic assumption is removed in turn (SMA200 rule):**

| Step | 2x CAGR / Sharpe / MaxDD | 3x CAGR / Sharpe / MaxDD |
|---|---|---|
| G&B assumptions | 19.2% / 0.76 / −59.6% | 27.6% / 0.80 / −77.4% |
| + borrowed part pays the T-bill rate | 16.6% / 0.66 / −59.6% | 22.1% / 0.67 / −77.4% |
| + calibrated fund drag instead of the 1% fee | 16.1% / 0.64 / −59.8% | 20.8% / 0.64 / −77.7% |
| + trade at the next close (1-day lag) | 14.0% / 0.55 / −67.6% | 17.4% / 0.56 / −84.3% |
| + 3 bp per trade | **13.8% / 0.55 / −67.9%** | **17.2% / 0.55 / −84.4%** |

**Why the one-day lag costs so much historically.** The first-order autocorrelation of daily CRSP returns by era is shown below. From 1950 to 1989 it was +0.16 to +0.20, largely stale-price (non-synchronous trading) artefacts. Those artefacts make a signal at the close very predictive of the next day, and they flatter daily-reset leverage, which buys after up days. Neither effect is tradeable today: SPY's daily autocorrelation since 2010 is −0.10.

| Era | Lag-1 autocorrelation |
|---|---|
| 1927–49 | +0.08 |
| 1950–69 | +0.16 |
| 1970–89 | +0.20 |
| 1990–2009 | −0.03 |
| 2010–26 | −0.10 |

**This is a reason to discount every pre-1990 leveraged backtest, ours included.**

### 4.3 Main results, 1999–2026 (SPY data, next-open execution, costs)

Full sample, 1999-01-04 to 2026-12-18:

| Variant | CAGR | Vol | Sharpe | Max DD | Worst yr | Underwater (yrs) | Avg exposure | Turnover/yr | Cost/yr |
|---|---|---|---|---|---|---|---|---|---|
| S0 SPY 1x | 8.4% | 19.2% | 0.41 | −55.2% | −36.8% (2008) | 6.6 | 1.00 | 0.0 | 0.00% |
| S1 1.5x margin | 9.6% | 28.9% | 0.39 | −73.8% | −53.3% | 13.1 | 1.50 | 0.4 | 0.00% |
| S2 2x constant | 9.3% | 38.4% | 0.37 | −88.4% | −67.7% | 14.6 | 2.00 | 0.0 | 0.00% |
| S3 3x constant | 7.0% | 57.7% | 0.37 | −98.2% | −86.0% | 19.3 | 3.00 | 0.0 | 0.00% |
| S4 SMA200 1x | 6.7% | 11.8% | 0.43 | −24.1% | −13.2% | 4.4 | 0.75 | 6.9 | 0.07% |
| S5 SMA200 2x (G&B) | 9.2% | 23.6% | 0.40 | −44.7% | −26.8% | 6.8 | 1.50 | 6.9 | 0.21% |
| S6 SMA200 3x | 10.7% | 35.4% | 0.41 | −64.0% | −41.9% | 7.8 | 2.25 | 6.9 | 0.21% |
| S7 VT18 cap2 (2x + cash) | 8.2% | 18.7% | 0.40 | −45.3% | −28.2% | 6.1 | 1.26 | 0.7 | 0.02% |
| S8 VT18 cap2 + SMA | 7.0% | 15.2% | 0.39 | −23.9% | −12.3% | 4.3 | 1.06 | 4.2 | 0.12% |
| S9 VT27 cap3 + SMA | 8.8% | 22.9% | 0.39 | −36.2% | −18.7% | 4.4 | 1.59 | 4.2 | 0.13% |
| S7b VT18 cap2, SPY core + top-up | 8.8% | 18.6% | 0.44 | −43.9% | −25.4% | 5.7 | 1.26 | 3.4 | 0.06% |
| S8b VT18 cap2 + SMA, core + top-up | 7.3% | 15.2% | 0.41 | −22.8% | −12.5% | 4.4 | 1.06 | 9.0 | 0.14% |
| S9b VT27 cap3 + SMA, core + top-up | 8.9% | 22.9% | 0.40 | −34.9% | −20.0% | 4.5 | 1.59 | 8.8 | 0.15% |

Sub-periods, shown as CAGR / Sharpe / Max DD:

| Variant | 1999–2009 | 2010–2026 |
|---|---|---|
| S0 SPY 1x | 0.8% / 0.01 / −55% | 13.6% / 0.74 / −34% |
| S1 1.5x margin | −2.6% / 0.00 / −74% | 18.1% / 0.72 / −47% |
| S2 2x constant | −7.4% / −0.02 / −88% | 21.5% / 0.69 / −59% |
| S3 3x constant | −18.3% / −0.02 / −98% | 27.0% / 0.70 / −77% |
| S4 SMA200 1x | 4.0% / 0.14 / −21% | 8.4% / 0.61 / −24% |
| S5 SMA200 2x | 3.8% / 0.15 / −45% | 12.7% / 0.55 / −43% |
| S6 SMA200 3x | 2.3% / 0.15 / −64% | 16.2% / 0.56 / −58% |
| S7b VT18 cap2 | 2.6% / 0.07 / −44% | 13.0% / 0.66 / −27% |
| S8b VT18 + SMA | 3.8% / 0.12 / −21% | 9.6% / 0.55 / −23% |
| S9b VT27 cap3 + SMA | 3.1% / 0.11 / −34% | 12.6% / 0.54 / −35% |

**Reading:**
- **Constant leverage.** Over the whole sample the Sharpe is slightly below the index's. The outcome depends entirely on the regime: catastrophic in 1999–2009, spectacular in 2010–2026. The same leverage gives two opposite stories depending on the start date.
- **The plain G&B rule (S5) only matched SPY.** It gave 9.2% vs 8.4% with the same Sharpe. It won in 1999–2009 and lost in 2010–2026, mainly from whipsaws: 6.9 switches a year, with 2015 at −19%, 2018 at −12% and 2022 at −31%.
- **Volatility targeting barely helped.** S7b improved the Sharpe by 0.03. Adding the trend gate (S8b) made the ride smoother but lost return.

### 4.4 The recommended rule (LRS-2x, bot filter) and its sensitivity

The bot's index filter was fixed in research/01 §5 before this work: risk-on after **2 consecutive closes above 1.01 × SMA200**, risk-off after **2 consecutive closes below 0.99 × SMA200**. It cuts switches from 6.9 to 2.5 a year. **I chose it after seeing the sensitivity table below.** I accept that choice because it was pre-declared elsewhere and lowers costs and taxes, but its 100-year effect is neutral (14.5% vs 14.7%), so treat its 1999–2026 advantage as partly luck.

LRS sensitivity, SPY data, next open, 1999–2026 (the 2010+ column shows CAGR / Sharpe):

| Rule | L = 1.5: CAGR / Sharpe / MaxDD | L = 2: CAGR / Sharpe / MaxDD | L = 2, 2010+ | Switches/yr |
|---|---|---|---|---|
| SMA200, no band (G&B) | 8.1% / 0.41 / −34% | 9.2% / 0.40 / −45% | 12.7% / 0.55 | 6.9 |
| SMA150 | 7.4% / 0.38 / −49% | 8.2% / 0.37 / −61% | 13.0% / 0.57 | 9.4 |
| SMA250 | 7.9% / 0.39 / −36% | 8.7% / 0.38 / −45% | 10.4% / 0.46 | 5.8 |
| **SMA200, 1% band, 2-day confirm (bot rule)** | **9.6% / 0.49 / −29%** | **11.1% / 0.48 / −38%** | **14.8% / 0.63** | **2.5** |
| Faber 10-month SMA at month end | 9.5% / 0.47 / −36% | 10.8% / 0.45 / −46% | 10.0% / 0.44 | 1.5 |
| CRSP 1927–2026: SMA200 no band | 12.6% / 0.61 / −55% | 14.7% / 0.59 / −68% | — | 5.4 |
| CRSP 1927–2026: bot rule | 12.5% / 0.59 / −57% | 14.5% / 0.57 / −70% | — | 1.9 |

**Robustness warning.** Changing only the filter details (band, length, month-end vs. daily) moves the 1999–2026 CAGR of the 2x rule between 8.2% and 11.1%. Over 2011–2026 for a euro investor (§4.5) it moves between 13.5% and 17.9%. The rule's recent edge is fragile to parameters. Over 100 years it is not.

**R1 = LRS-2x with the bot rule; R2 = the 1.5x dial (50% SPY + 50% 2x when risk-on):**

| Period | SPY CAGR / Sharpe / MaxDD | R1 | R2 |
|---|---|---|---|
| 1999–2026 | 8.4% / 0.41 / −55% | **11.1% / 0.48 / −38%** | 9.6% / 0.49 / −29% |
| 1999–2009 | 0.8% / 0.01 / −55% | 5.4% / 0.22 / −38% | 5.3% / 0.22 / −29% |
| 2010–2026 | 13.6% / 0.74 / −34% | 14.8% / 0.63 / −37% | 12.3% / 0.65 / −29% |
| Post-publication 2016-03 to 2026-12 | 14.7% / 0.73 / −34% | 17.4% / 0.68 / −37% | 14.5% / 0.70 / −29% |
| CRSP 1927–2026 (next close) | 9.8% / 0.45 / −84% | 14.5% / 0.57 / −70% | 12.5% / 0.59 / −57% |
| CRSP 1927–49 | 4.8% / 0.30 / −84% | 11.4% / 0.51 / −70% | 9.7% / 0.53 / −57% |
| CRSP 1950–79 | 10.7% / 0.62 / −48% | 15.3% / 0.73 / −39% | 13.1% / 0.76 / −27% |
| CRSP 1980–98 | 17.0% / 0.71 / −33% | 21.2% / 0.66 / −54% (1987) | 18.6% / 0.68 / −42% |
| CRSP 2010–26 | 14.0% / 0.75 / −34% | 16.1% / 0.67 / −33% | 13.3% / 0.69 / −26% |

**More statistics for R1 (1999–2026):**
- **Excess over SPY:** +2.7 pp/yr, 95% CI [−3.4, +9.2] (stationary bootstrap, 63-day blocks); P(excess > 0) = 0.79.
- **Active return:** tracking error 19.4%/yr; information ratio 0.18; probabilistic Sharpe (active > 0) = 0.82. The **deflated Sharpe ratio, allowing for our 28 configurations, is 0.04.** That assumes a 0.25 annual dispersion of trial Sharpe ratios, which is an assumption.
- **Behaviour:**
  - Time in the market: 75% (CRSP: 72%).
  - Switches: 2.5 a year, with a maximum of 7 in 2022.
  - Longest time underwater: 4.4 years, vs. 6.6 for SPY.
  - Worst year: 2022 at −30.6%. 2007 was −17.1% against SPY's +5.1%, and 2015 was −19.3% against +1.2%.
- **Rolling windows (heavily overlapping):** R1 beat SPY in 68% of 3-year windows, 82% of 5-year windows and 99% of 10-year windows. The worst 3-year shortfall was −11.6 pp/yr. For R2 the figures are 53%, 67% and 74%.
- **Calendar years, R1 vs SPY:**

  | Year | R1 | SPY | Year | R1 | SPY | Year | R1 | SPY |
  |---|---|---|---|---|---|---|---|---|
  | 2000 | −19.8 | −9.7 | 2008 | −1.1 | −36.8 | 2021 | +60.1 | +28.7 |
  | 2001 | +3.7 | −11.8 | 2013 | +70.2 | +32.3 | 2022 | −30.6 | −18.2 |
  | 2002 | −7.2 | −21.6 | 2015 | −19.3 | +1.2 | 2023 | +16.9 | +26.2 |
  | 2003 | +55.2 | +28.2 | 2017 | +45.3 | +21.7 | 2024 | +43.8 | +24.9 |
  | 2007 | −17.1 | +5.1 | 2019 | +33.6 | +31.2 | 2026 YTD | −4.9 | +7.9 |

### 4.5 For a euro investor, using real UCITS prices

The signal is SPY's state at the US close of t−1; trades fill at the European close of t. Costs: 3 bp for SXR8, 10 bp for DBPG and CL2. Cash is XEON (EUR overnight rate) unless noted. Returns are in EUR.

| Strategy | 2011-06 to 2026-12: CAGR / Vol / Sharpe / MaxDD | 2014-06 to 2026-12: CAGR / MaxDD | Trades/yr |
|---|---|---|---|
| SXR8 1x buy & hold | 15.3% / 16.1% / 0.93 / −33.8% | 14.7% / −33.8% | 0 |
| DBPG 2x buy & hold | 23.2% / 35.0% / 0.75 / −59.3% | 21.5% / −59.3% | 0 |
| CL2 2x buy & hold | 26.1% / 32.5% / 0.86 / −59.6% | 25.1% / −59.6% | 0 |
| LRS 2x DBPG, SMA200 no band | 13.5% / 27.8% / 0.57 / −40.2% | 11.4% / −39.8% | 5.2 |
| **LRS 2x DBPG, bot rule, EUR cash (R1-EU)** | **17.9% / 27.7% / 0.71 / −41.8%** | **16.4% / −30.8%** | 2.3 |
| LRS 2x DBPG, bot rule, USD T-bills when out | 18.6% / 28.0% / 0.73 / −43.7% | 16.7% / −29.4% | 2.3 |
| **LRS 1.5x SXR8 + DBPG, bot rule (R2-EU)** | **15.9% / 19.7% / 0.82 / −27.7%** | **14.4% / −22.5%** | 3.8 |
| LRS 2x CL2, bot rule | 19.7% / 25.2% / 0.82 / −33.6% | 19.6% / −33.6% | 2.3 |

The first EU run used the 2014-06 start, the plain SMA and the volatility-targeted variants. Those variants all *lost* to SXR8: EU8b made 9.6% a year and EU9b (with 3USL) 9.7%, against 15.6%. The 3x ETP leg was costly. Turnover was 12x a year and costs 1.2% a year.

For a euro investor, the S&P 500 already has a built-in hedge: the dollar tends to rise in crises (SXR8 fell −14% in 2022 while SPY fell −18%). Moving to EUR cash gives that hedge up. Holding USD T-bills when risk-off was 0.3–0.7 pp/yr better over 2011–2026. That gain is a dollar-trend result, not a robust edge.

### 4.6 Tails

**Worst single days** (CRSP, daily-reset leverage before financing):

| Day | 1x | 2x | 3x |
|---|---|---|---|
| 1987-10-19 | −17.4% (S&P price −20.5%) | −34.8% | −52.2% |
| 2020-03-16 | −12.0% | −24.0% | −36.0% |
| 1929-10-29 | −11.5% | −23.1% | −34.6% |

Since 1988, US market-wide circuit breakers halt trading for the day at −20%. That caps a one-day loss at about 40% for 2x and 60% for 3x, so a daily-reset fund cannot go to zero in a day. Several days in a row can still do enormous damage.

**Real fund drawdowns (Yahoo adjusted close):**

| Episode | SPY | SSO 2x | UPRO 3x |
|---|---|---|---|
| 2007–09 | −55.2% | −84.7% | n/a |
| Feb–Apr 2020 | −33.7% | −59.3% | −76.8% |
| 2022 | −24.5% | −46.7% | −63.9% |
| Feb–May 2025 | −18.8% | −35.2% | −48.9% |

**Does the trend filter save you on crash days?**
- *1929:* yes, under any rule. The index was already 7% below its SMA before 28 October.
- *1987:* the plain rule turned off at the 16 October close, but next-day execution still sat through Black Monday. The bot rule (2-day confirmation) was still risk-on, so it took the full 2x hit (about −35%).
- *2020:* the rule was risk-on until about 27 February and missed the first leg of the crash.

**Gap risk is the residual risk of this strategy.**

**20-year block bootstrap** of the 1999–2026 daily strategy returns (2,000 paths, 63-day blocks; it ignores signal path dependence, so read it as rough tail odds):

| Variant | Median CAGR | 5th pct | 95th pct | P(lose money) | P(DD > 50%) | P(DD > 75%) | P(beat SPY) |
|---|---|---|---|---|---|---|---|
| SPY | 8.5% | 1.7% | 14.8% | 0.02 | 0.29 | 0.01 | — |
| 2x constant | 9.5% | −4.7% | 23.5% | 0.13 | 0.97 | 0.49 | 0.59 |
| 3x constant | 7.2% | −14.4% | 29.6% | 0.30 | 1.00 | 0.93 | 0.45 |
| S5 SMA200 2x | 9.2% | 1.1% | 18.1% | 0.03 | 0.49 | 0.02 | 0.59 |
| S6 SMA200 3x | 10.6% | −1.6% | 24.6% | 0.08 | 0.95 | 0.29 | 0.65 |
| S7b VT18 cap2 | 8.7% | 2.6% | 15.4% | 0.01 | 0.13 | 0.00 | 0.59 |

### 4.7 Kelly and the arithmetic of leverage

**Kelly estimates** (`f* = (μ_excess − spread)/σ²`, with spread 0.8% for a fund):

| Sample | μ_excess | σ | f* | 95% CI | Half-Kelly |
|---|---|---|---|---|---|
| 1927–2026 | 7.8% | 17.1% | 2.38 | [1.26, 3.50] | 1.19 |
| 1990–2026 | 9.3% | 18.0% | 2.62 | [0.83, 4.41] | 1.31 |
| 2010–2026 | 13.3% | 17.6% | 4.01 | [1.30, 6.73] | 2.01 |

The 2010–2026 sample is the one that tempts people. With a forward equity premium of 3/4/5/6%, 17% volatility and a 0.8% spread, f* is 0.76/1.11/1.45/1.80.

**Expected log growth over T-bills for a daily-reset position:** `g ≈ L·μ − (L−1)·0.8% − fee − L²σ²/2`, with σ = 17%:

| μ_excess | L = 1 | L = 1.5 | L = 2 | L = 3 |
|---|---|---|---|---|
| 4% | 2.5% | 1.4% | 0.5% | −3.5% |
| 6% | 4.5% | 4.4% | 4.5% | 2.5% |
| 8% | 6.5% | 7.4% | 8.5% | 8.5% |

**Constant leverage only adds growth if the premium is about 6% or more.** A trend gate changes the picture only to the extent that it drops exposure when volatility is high, which lowers the σ² term. That is the only mechanism by which LRS "earns" its edge, and it is the same mechanism behind volatility targeting.

### 4.8 Multiple testing

I ran **28 distinct configurations**:
- 12 main variants;
- 1 extra EU volatility-target variant;
- 11 filter or length sensitivities;
- 3 EU implementation choices;
- 1 Faber variant.

The same 12 specs were re-run on CRSP and EU data; that is a different sample, not new trials. The bot's research log already holds 13 trials, so a conservative family-wide count is about 41.

Across 12 variants, no Sharpe ratio difference against SPY is significant after Holm correction:
- 1999–2026: every Holm-adjusted p = 1.
- 100-year CRSP sample: the best is S9b, with Sharpe diff +0.19, raw p = 0.03 and Holm-adjusted p = 0.30.

The 100-year CAGR difference for the trend-gated 2x and 3x rules has a bootstrap interval that excludes zero:
- S5: +4.9 pp, [0.7, 8.7];
- S9b: +6.1 pp, [1.5, 10.8].

Those intervals sit on the data whose autocorrelation flatters these rules (§4.2).

---

## 5. Costs and financing: which route to leverage?

| Route | Financing cost (Dec 2026) | EU retail? | Notes |
|---|---|---|---|
| **2x UCITS fund (DBPG)** | T-bill + ~1.7–1.9% all-in (incl. 0.60% TER), measured | Yes | No margin calls, loss capped at the stake, daily reset (drag ∝ σ²), swap counterparty (UCITS collateral rules) |
| 2x UCITS on MSCI USA in EUR (CL2) | EUR rate + spread (EUR rates were below USD for most of 2014–22, which helped CL2) | Yes; PEA-eligible in France | **2x FX exposure**; dirty Yahoo history |
| 3x ETP (3USL) | T-bill + ~4.2% all-in, measured | Yes | Collateralised note (issuer/collateral risk), small AUM, expensive. **Not recommended** |
| IBKR margin on SXR8/CSPX | EUR: BM + 1.5% = **4.111%** up to €90k; USD: BM + 1.5% = **5.640%** up to $100k (IBKR margin page fetched 2026-12-21) | Yes (IBKR Ireland) | About T-bill + 1.5%; margin calls; Reg-T-style 50% initial means ≤ 2x |
| S&P micro futures (MES) | Implied ≈ SOFR + a small basis **[not measured]** | Yes at IBKR (KID provided) | Cheapest financing, but ~$36k notional per contract; needs margin and roll management; too lumpy below ~€50k |
| CFDs | Typically benchmark + 2.5–3% **[not verified]** | Yes, ESMA 2018 limits: 20:1 for major indices, negative-balance protection | Expensive financing; broker counterparty |
| US 2x/3x ETFs (SSO/UPRO) | T-bill + ~0.8% per unit borrowed + 0.9% ER | **No** (PRIIPs/KID; research/04) | Research proxy only |

**Trading costs.** IBKR Ireland charges for Germany/Xetra (Tiered) **0.05% of trade value, minimum €1.25**, plus exchange fees (Fixed: 0.05%, minimum €3; page fetched 2026-12-21). At about 2.5 switches a year, which is about 5 one-way trades of 100% of NAV, R1 costs roughly **0.25%/yr** in commission plus spread at a 10 bp all-in cost. On a €1,000 account the €1.25 minimum is 12.5 bp per trade, which is still fine at this low turnover. DBPG's Xetra spread is not measured here; 10 bp all-in is an estimate.

**Taxes.** Every risk-off switch realises gains.
- *Example, German flat tax 26.375%:* a 13% pre-tax return realised every year nets 9.57%. SPY at 11% held for 20 years and taxed only at the end nets 9.55%. **A 2 pp pre-tax edge can vanish after tax** in a taxable account.
- *France:* CL2 inside a PEA avoids this.
- *Belgium:* the per-trade TOB makes switching costlier **[rate not verified]**.
- Whether DBPG qualifies for the German partial exemption (Teilfreistellung) is **[unverified]**.

Check your own country before going live.

---

## 6. EU implementation

**Instruments** (all Yahoo-available from 2010 unless noted; tickers tested with the chart endpoint on 2026-12-21):

| Role | Instrument | ISIN | Yahoo tickers | TER | Notes |
|---|---|---|---|---|---|
| 2x S&P 500 (primary) | Xtrackers S&P 500 2x Leveraged Daily Swap UCITS ETF 1C | LU0411078552 | **DBPG.DE** (Xetra, EUR), XS2L.MI (EUR, cleanest data), XS2D.L (USD) | 0.60% | Synthetic (unfunded swap), accumulating, Luxembourg, EUR 519m |
| 1x S&P 500 core (for the 1.5x dial) | iShares Core S&P 500 UCITS ETF (Acc) | IE00B5BMR087 **[ISIN not re-verified]** | **SXR8.DE** (EUR), CSPX.L (USD) | ~0.07% | Physical |
| Risk-off (EUR) | Xtrackers II EUR Overnight Rate Swap UCITS ETF 1C | **[ISIN not checked]** | **XEON.DE** | — | Earns about €STR. 2015–2021 returns were negative (−0.2 to −0.6%/yr) |
| Risk-off (USD), optional | iShares $ Treasury Bond 0-1yr UCITS ETF | **[ISIN not checked]** | IB01.L (USD) | — | Keeps the dollar exposure while out |
| Alternative 2x (France, PEA) | Amundi MSCI USA Daily (2x) Leveraged UCITS ETF Acc | FR0010755611 | CL2.PA, 18MF.DE | 0.50% | 2x on the EUR return (2x FX risk) |
| Not recommended | WisdomTree S&P 500 3x Daily Leveraged (ETP) | IE00B7Y34M31 | 3USL.L (USD), 3LUS.L (GBp), 3USL.MI (EUR) | 0.75% | ~4.2%/yr all-in drag; note, not UCITS fund |

Not found and not tested: a UCITS 2x S&P 500 product from Amundi/Lyxor. justETF's leveraged list (2026-12-20) shows only the three index products above.

**Broker.** IBKR (Ireland entity) with API access: an IBKR Pro account using TWS/IB Gateway or the Client Portal API (research/04). It can trade Xetra/Milan UCITS and has the cheapest margin if you ever need it. The bot's Alpaca bridge cannot trade UCITS funds.

**Execution.**
- **Timing:** the signal is known after the US close (22:00 CET). Trade the next morning on Xetra after the opening auction, or near the close.
- **Orders:** use a marketable limit order at about the iNAV mid ± 10 bp. Do not use plain market orders in UCITS leveraged funds outside market-maker hours.
- **Ticket size:** each switch is one ticket of 100% of NAV.

---

## 7. Risks (beyond the tables)

1. **Regime risk.** Trend-gated leverage loses to buy-and-hold in V-shaped markets (2015–16, 2018, 2020, 2022–23, the 2025 tariff shock) and wins in slow bears (2000–02, 2008). The last slow bear ended in 2009. Long stretches of underperformance against plain 2x or even 1x are normal: −17 pp in 2007, −20 pp in 2015, −12 pp in 2022, −9 pp in 2023.
2. **Gap or crash-day risk.** A 1987-type day while risk-on costs about 35% at 2x. The filter does not help.
3. **Parameter fragility in the recent sample.** The filter details are worth ±2–4 pp/yr (§4.4).
4. **Product risk.**
   - Swap counterparty: UCITS limits exposure to about 10% of NAV and requires collateral.
   - The fund could close or merge. Leveraged funds are sometimes closed after big losses, and a forced exit would realise a loss at the worst moment.
   - TER or swap-spread increases.
   - Dirty data could cause a false signal.
5. **Currency.** DBPG carries 1x USD exposure, CL2 2x. Holding EUR cash when risk-off changes your FX exposure on every switch.
6. **Behaviour.** The realistic failure mode is abandoning the strategy after a −30% year or a two-year lag behind the index. Decide the allocation so that a 45% drawdown of this sleeve is survivable without action.
7. **Taxes.** The rule realises gains frequently (§5).
8. **Model risk in our numbers.**
   - The synthetic history before 2009 uses a calibrated constant drag; real swap spreads moved with credit conditions, and 2008 spreads were wider.
   - Pre-1990 results are flattered by autocorrelation.
   - The bootstrap ignores path dependence.

---

## 8. Recommended pre-registered spec

**Name: `lrs2x` (trend-gated 2x S&P 500).** Status: candidate for paper trading. Do not run it with real money until the validation steps below pass.

| Item | Specification |
|---|---|
| Signal series | SPY adjusted close (USD), daily. ^SP500TR is an acceptable substitute. |
| Regime rule | `sma = SMA(adjclose, 200)`. **Risk-on** after 2 consecutive closes `> 1.01·sma`. **Risk-off** after 2 consecutive closes `< 0.99·sma`. Otherwise keep the previous state. Initial state: risk-off. This is the same filter as the bot's existing `index_filter` overlay (research/01 §5). |
| Positions (EU, primary) | Risk-on: **100% DBPG.DE** (fallback XS2L.MI). Risk-off: **100% XEON.DE**. |
| Positions (EU, conservative dial) | Risk-on: **50% SXR8.DE + 50% DBPG.DE** (1.5x). Risk-off: 100% XEON.DE. Rebalance the two legs only if either drifts more than 5 pp from 50%, checked weekly. |
| Research proxy (US data, long backtest) | Risk-on: synthetic 2x (`2·r_TR − r_f − 1.7%/252`) spliced to SSO from 2007. Risk-off: BIL/T-bill. |
| Timing | Evaluate after the US close of day t (signal uses data ≤ t). Trade at the next European session (Xetra), marketable limit at iNAV mid ± 10 bp. In the engine, use `Execution::Open` of t+1 on the EU panel. |
| Leverage cap | 2.0x notional, through the product only. **No margin, no 3x products, no CFDs.** The engine's `max_leverage` stays 1.0, because the fund weights sum to ≤ 1. |
| Rebalance band | None needed for the 2x version (the fund resets daily). 5 pp for the 1.5x version. |
| Kill switches | Skip trading and alert if: the latest bar is stale (> 1 session old); \|daily log return\| > 0.5 on any traded fund (data error); \|DBPG return − 2× SPY return in EUR\| over 5 days > 8 pp (tracking break); or the fund announces termination or a merger. |
| Sizing within the user's wealth | A satellite sleeve whose 45% loss is tolerable. The strategy does not decide this; the user does. |
| Data needed | SPY (Yahoo), DBPG.DE, XS2L.MI, SXR8.DE, XEON.DE, EURUSD=X; ^SP500TR + ^IRX/Ken French RF for synthetic history. **The downloader must apply the |log return| > 0.5 sanity filter** (§4.1a). |
| Cost model (new preset `ibkr_eu`) | Commission 0.05%, minimum €1.25/order (IBKR Tiered, Germany); no SEC/FINRA/CAT fees; half-spread 5 bp for DBPG and 1.5 bp for SXR8/XEON; impact ≈ 0 at retail size (ignore exchange volume for UCITS: liquidity comes from market makers, so do not let the ADV-based impact model price these funds off Xetra volume). |

**Validation in the bot's engine** (this spec is the only one to be tested; changing it later creates new trials):
1. **Build synthetic series** `SPX2X_SYN` (1993–2026, from ^SP500TR and T-bill) and check them against SSO's daily returns. Pass if monthly tracking error < 1.5%/yr and the drift difference < 0.3%/yr over 2009–2026. Splice them to DBPG for the EU panel.
2. **Run three backtests** with the same code path:
   - (a) US proxy 1999–2026: SPY + synthetic 2x + BIL, Alpaca or IBKR costs;
   - (b) EU actual 2011–2026: DBPG/SXR8/XEON with the `ibkr_eu` preset, in EUR;
   - (c) 1x benchmarks: SPY and SXR8 buy-and-hold.

   Report CAGR, volatility, Sharpe, max drawdown, worst year, longest time underwater, turnover and costs, both for the full period and for 1999–2009 and 2010–2026.
3. **Cross-check the engine against this document.** Expected results: (a) about 11.1% CAGR and −38% max drawdown; (b) about 17.9% CAGR and −42% max drawdown. A difference of more than 1 pp/yr means a bug.
4. **Statistics:** stationary-bootstrap CI of the CAGR difference vs. SPY/SXR8; deflated Sharpe of the active return with N = 41 trials; Monte Carlo drawdown distribution. Do not promote on the strength of these. They will not be significant, and that is expected.
5. **Paper-trade at least 6 months** in a separate live session (EUR panel), journaled like the other sessions. Pass criteria are about implementation, not returns:
   - signal state matches the backtest every day;
   - realised fills are within 15 bp of the modelled price;
   - no data-error trades.
6. **Report it as its own sleeve**, not merged into the ERC portfolio. The bot's volatility cap and index-filter overlays would double-count the regime rule, so turn them off for this session.

**Current state (close of 2026-12-18):** SPY adjusted close 727.39 vs SMA200 731.55 (ratio 0.994). The rule is **risk-off** and has been since the 20 November 2026 close (it was risk-on from 9 April 2026). A new paper session would start in XEON.

---

## 9. Expected excess return and its uncertainty

**Historical excess of R1 over the S&P 500:**

| Sample | Excess |
|---|---|
| CRSP 1927–2026 (flattered by pre-1990 autocorrelation) | +4.7 pp/yr |
| SPY 1999–2026 | +2.7 pp/yr |
| 2010–2026 | +1.2 pp/yr |
| Post-publication 2016–2026 | +2.7 pp/yr |
| EU real funds 2011–2026 | +2.6 pp/yr |

**Forward estimate.** Start from the structural part: (average exposure − 1) × equity premium − financing drag. That is 0.55 × 4–5% − ~1.3% ≈ +1 pp/yr. Add a timing effect of roughly ±1 pp/yr from the trend gate, which is positive in slow bears and negative in V-shapes. **Central estimate +1 pp/yr pre-tax, plausible range 0 to +3 pp/yr.** Volatility is about 24% (vs 17%), and drawdowns should be similar to or a little better than the index's in slow bears but worse on crash days.

**Uncertainty.** Tracking error is about 19%/yr, so a 10-year live record carries a standard error of about ±6 pp/yr on the mean excess. **No realistic track record will prove or disprove the edge.** Adopt the strategy only if you accept it for its structure: more equity exposure when markets are calm and trending, none in slow bears. Do not adopt it for its backtest.

**Honest answer to "significant leverage over the S&P 500":** the evidence supports using leverage *conditionally*, roughly 1.5–2x when the trend is up, and never constantly at 3x. Expect it to add a little return for a lot more variability. It does not beat the S&P 500 on a risk-adjusted basis in any statistically defensible way. If the goal is simply *more return* and you can tolerate about −60% drawdowns, constant 2x historically delivered more growth than LRS in 2010–2026, but less in every sample that contained a slow bear market. Constant 3x is not defensible.

**Future work (not done here):**
- Levered low-volatility stocks (Frazzini–Pedersen logic). This needs margin and point-in-time data.
- A conditional volatility brake (Bongaerts et al.) on top of LRS, as a new pre-registered trial.
- The futures route (MES) for accounts above about €50k.

---

## References (verification status)

- Asness, C., Frazzini, A., Pedersen, L.H. (2012). Leverage Aversion and Risk Parity. *FAJ*. https://www.aqr.com/Insights/Research/Journal-Article/Leverage-Aversion-and-Risk-Parity (opened)
- Avellaneda, M., Zhang, S. (2010). Path-dependence of leveraged ETF returns. *SIAM J. Financial Math.* 1:586–603. https://epubs.siam.org/doi/10.1137/090760805 ; preprint https://math.nyu.edu/~avellane/LeveragedETF20090515.pdf (preprint opened)
- Ayres, I., Nalebuff, B. Diversification Across Time. Yale Law School Olin WP 413 / SSRN 1687272. https://ianayres.yale.edu/sites/default/files/files/Diversification%20Across%20T%20ime(1).pdf (opened; journal version not checked)
- Bongaerts, D., Kang, X., van Dijk, M. (2020). Conditional Volatility Targeting. *FAJ* 76(4). (verified in research/01)
- Cederburg, S., O'Doherty, M., Wang, F., Yan, X. (2020). On the Performance of Volatility-Managed Portfolios. *JFE* 138(1). https://www.lehigh.edu/~xuy219/research/COWY.pdf (verified in research/01)
- Cheng, M., Madhavan, A. (2009). The Dynamics of Leveraged and Inverse Exchange-Traded Funds. *J. Investment Management* 7(4). https://www.joim.com/the-dynamics-of-leveraged-and-inverse-exchange-traded-funds/ (listing opened; full text behind a login)
- CXO Advisory. Leveraging the U.S. Stock Market Based on SMA Rules. https://www.cxoadvisory.com/volatility-effects/leveraging-the-u-s-stock-market-based-on-sma-rules/ (opened)
- ESMA (2018). Product intervention measures on CFDs. https://www.esma.europa.eu/press-news/esma-news/esma-agrees-prohibit-binary-options-and-restrict-CFDS-protect-retail-investors (search-verified; whether it is current in 2026 is not checked)
- Frazzini, A., Pedersen, L.H. (2014). Betting Against Beta. *JFE* 111(1):1–25. https://www.nber.org/papers/w16601 (bibliographic details via search; findings standard)
- Gayed, M., Bilello, C. (2016). Leverage for the Long Run. Charles H. Dow Award. https://docs.cmtassociation.org/dow-award/2016-gayed-bilello.pdf (opened; Tables 7–8 and the cost assumptions read) ; SSRN 2741701 (403 to automated fetch)
- Gempesaw, D. (2024). Retail ETF investing. *European Financial Management*. https://onlinelibrary.wiley.com/doi/10.1111/eufm.12471 (abstract via search only)
- Harvey, C., Hoyle, E., Korgaonkar, R., Rattray, S., Sargaison, M., Van Hemert, O. (2018). The Impact of Volatility Targeting. *JPM* 45(1). https://people.duke.edu/~charvey/Research/Published_Papers/P135_The_impact_of.pdf (opened; the 0.40 → 0.48–0.51 quote checked)
- Interactive Brokers. Margin rates (fetched 2026-12-21): https://www.interactivebrokers.com/en/trading/margin-rates.php ; European stock commissions: https://www.interactivebrokers.ie/en/pricing/commissions-stocks-europe.php
- justETF profiles (fetched 2026-12-21): https://www.justetf.com/en/etf-profile.html?isin=LU0411078552 ; https://www.justetf.com/en/etf-profile.html?isin=FR0010755611 ; leveraged list https://www.justetf.com/en/how-to/invest-in-leveraged-etfs.html
- Liu, F., Tang, X., Zhou, G. (2019). Volatility-Managed Portfolio: Does It Really Work? *JPM* 46(1):38–51. https://profiles.wustl.edu/en/publications/volatility-managed-portfolio-does-it-really-work/ (bibliographic details and abstract via search; page returned 403)
- Moreira, A., Muir, T. (2017). Volatility-Managed Portfolios. *JF* 72(4). https://www.nber.org/papers/w22208 (verified in research/01)
- Novy-Marx, R., Velikov, M. (2018 WP). Betting Against Betting Against Beta. https://mysimon.rochester.edu/novy-marx/research/BABAB.pdf (opened)
- QuantConnect. Leveraged ETFs with Systematic Risk Management. https://www.quantconnect.com/learning/articles/investment-strategy-library/leveraged-etfs-with-systematic-risk-management (opened)
- Rotando, L., Thorp, E. (1992). The Kelly Criterion and the Stock Market. *Amer. Math. Monthly* 99(10). **[not opened; the 1.17 figure is second-hand]**
- WisdomTree S&P 500 3x Daily Leveraged product page. https://www.wisdomtree.com/ch/products/equities/wisdomtree-sp-500-3x-daily-leveraged (via search)
- Zakamulin, V. (2018). Revisiting the profitability of market timing with moving averages. *IRF*. (verified in research/01)
- Data: Ken French Data Library (F-F_Research_Data_Factors_daily, CRSP 202610); Yahoo Finance chart API (fetched 2026-12-21).

### Trials log (for the deflated Sharpe ratio)

1. **Main set (12):** S1–S9, S7b, S8b, S9b.
2. **EU:** 1 new spec (EU9b-cap2).
3. **Sensitivity (11):**
   - SMA150, SMA250, SMA210, and the bot rule (1%/2d), each at 1.5x and 2x (8). The plain SMA200 at 2x is S5, so it is not counted again.
   - Plain SMA200 at 1.5x (1).
   - Faber month-end rule at 1.5x and 2x (2).
4. **EU implementation (3):** USD T-bills as the risk-off asset, 1.5x SXR8 + DBPG, CL2 instead of DBPG.
5. **G&B replication runs:** not counted (they reproduce a published spec).

**Total: 28** in this study; **41** together with the bot's existing 13.
