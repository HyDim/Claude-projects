# 13 (quant): Can a chip and AI-infrastructure pie reliably beat the S&P 500?

*Quant notes, started 2026-12-22. Prices run through the 21 December 2026 close. This is research, not investment advice.*

*Section 2 (pre-registration) was written before any walk-forward result was computed. The only later edit there corrects the name count from 60 to 57. Everything I added after seeing results is marked "post hoc".*

---

## 0. The short version

- **Every point-in-time rule beat SPY over 2012–2026, by about 13–14 points a year.** The headline rule (M2: the top two names by momentum in each of 11 layers) made 28.9% a year against SPY's 14.5%. The bootstrap 90% interval for its excess return is +5.6 to +24.9 points, and its deflated Sharpe on active return is 0.98 after 57 trials (60 by the end). On paper that clears the bar I set in advance.
- **That result mostly measures one call made with hindsight: being in semiconductors and AI infrastructure from 2012.** Equal-weighting every name on the list (NEW) did as well as the momentum rules (28.8% against 28.9%). Over 2012–2026 the selection rule added nothing; the list did all the work. Semiconductors (SMH) were the best of 16 sector ETFs over the period, 7 points a year ahead of the next one.
- **The same rules on the same list made 2.6% a year over 2001–2011, against SPY's 1.5%, with a 70% drawdown.** The 90% interval for excess return in that decade is −7.5 to +12.3 points, and the chance that it was zero or worse is about 40%. SMH lost 4.3% a year. That list was also chosen in 2026, so the real 2001 investor, holding names like Nortel, JDSU and Conexant, would have done worse.
- **About a third of the 2012–2026 edge is beta.** The pies run at beta 1.3–1.6 to SPY. Holding SPY at 1.4x would have made about 19% a year. After adjusting for beta, alpha is about 9 points a year (t ≈ 2.1), and its deflated Sharpe is 0.89, which misses the 0.95 bar.
- **The hindsight bias is large.** A chip pie built from today's knowledge (H-a) made 40.2% a year over 2012–2026, 11.3 points more than the point-in-time rule on the same theme. A pure oracle made 41.8% (+12.9). Over 2001–2011 the gap was 6.6 points. On top of that, curating the list today adds about 2 points a year that even the point-in-time rules keep (base list vs extended list with faded names).
- **These pies are not "reliable" in the drawdown sense.** From the 22 June 2026 peak to 20 November 2026 the point-in-time pie fell 43% while SPY fell 12%, and on 21 December it was still 31% below its peak. In the July–August 2024 AI sell-off it fell 25% against SPY's 8%, and in the 2025 tariff scare 35% against 19%. Its worst drawdown was 43% over 2012–2026 (the 2026 fall) and 70% over 2001–2026.
- **Power generation and data centres diversify chips; grid and cooling only partly do.** After removing the market, generation's monthly correlation with chip design is 0.08 and data centres' is 0.01. Grid and cooling's market-adjusted correlation with networking is 0.48, and their raw correlation has risen to 0.75 since 2022. Grid and cooling now trade as part of the AI trade.
- **Verdict: no point-in-time rule shown here can be called reliably better than the S&P 500.** The 2012–2026 statistics pass, but they cannot see the biggest bias, which is choosing this sector today. The out-of-sample decade (2001–2011) shows no reliable edge. A pie like this is a high-beta sector bet that has paid off well for 15 years. If you hold it, hold it as a satellite.
- **A two-ETF version is nearly as good.** The researcher's baseline of 70% SMH and 30% XLU made 22.5% a year over 2012–2026 with a Sharpe of 0.90 and a 35% drawdown. M2's Sharpe is only 0.06 higher, short of the 0.10 margin the researcher set for picking stocks over ETFs (section 10).
- **Recommendation: 70% S&P 500, 30% pie.** In 2012–2026 the 70/30 mix made 18.9% a year against SPY's 14.5%, and its maximum drawdown was the same as SPY's (−33% vs −34%). Over 2001–2026 it made 11.5% against 8.8%, also with SPY's drawdown (−55%). If the bet fails, 70/30 costs you much less than an all-in pie. The January 2027 pie is in section 7.

### Main results, 2012-01-03 to 2026-12-21 (costs included)

| Pie | Kind | CAGR | Sharpe | Max DD | Worst year | Beta | From-2022 CAGR |
|---|---|---|---|---|---|---|---|
| ORACLE (top 10 by realised return) | hindsight | 41.8% | 1.12 | −50% | −37% | 1.62 | 40.3% |
| H-a chips only | hindsight | 40.2% | 1.12 | −49% | −35% | 1.58 | 35.8% |
| H-b AI infra, six layers | hindsight | 33.3% | 1.08 | −41% | −12% | 1.40 | 45.4% |
| H-c core oligopolies | hindsight | 27.4% | 0.97 | −37% | −19% | 1.31 | 23.2% |
| **M2 base (headline rule)** | point in time | **28.9%** | 0.96 | −43% | −20% | 1.40 | 36.9% |
| LIV2 base (inverse-vol layers) | point in time | 27.9% | 0.98 | −41% | −18% | 1.34 | 36.1% |
| VC2 base (vol cap) | point in time | 27.6% | 0.96 | −41% | −20% | 1.36 | 33.5% |
| NEW base (all names equal) | point in time | 28.8% | 0.96 | −45% | −24% | 1.42 | 30.9% |
| M2 extended (with faded names) | point in time | 27.8% | 0.92 | −47% | −19% | 1.41 | 35.5% |
| CORE base | point in time | 24.3% | 0.85 | −47% | −20% | 1.38 | 20.3% |
| SMH | benchmark | 27.1% | 0.88 | −45% | −34% | 1.48 | 25.7% |
| QQQ | benchmark | 19.2% | 0.87 | −35% | −33% | 1.16 | 12.1% |
| SPY | benchmark | 14.5% | 0.79 | −34% | −18% | 1.00 | 10.6% |

### Excess CAGR over SPY: is it distinguishable from zero?

| Pie | 2012–2026 excess | 90% CI | P(excess ≤ 0) | 2001–2011 excess | 2001–2026 excess (90% CI) |
|---|---|---|---|---|---|
| M2 base | +14.4 | +5.6 to +24.9 | 0.003 | +1.2 (CI −7.5 to +12.3, P ≤ 0 = 0.41) | +8.2 (+1.6 to +16.1) |
| NEW base | +14.3 | +5.7 to +24.7 | 0.002 | +1.2 | +8.2 (+1.3 to +15.8) |
| VC2 base | +13.2 | +5.3 to +22.4 | 0.001 | +6.3 | +10.1 (+4.2 to +16.7) |
| SMH | +12.7 | +4.0 to +22.5 | 0.007 | −5.7 | +4.0 (−2.8 to +11.4) |
| QQQ | +4.7 | +1.0 to +8.8 | 0.020 | −1.5 | +1.9 (−1.9 to +5.9) |

The bootstrap assumes the future looks like a reshuffled past. It cannot tell you that the past was a lucky sector, which is the main risk here.

### Hindsight bias (CAGR of hindsight pie minus the M2 point-in-time rule)

| Window | H-a chips | H-b AI infra | H-c core | ORACLE |
|---|---|---|---|---|
| 2012–2026 | +11.3 | +4.4 | −1.5 | +12.9 |
| 2022–2026 | −1.1 | +8.5 | −13.7 | +3.4 |
| 2001–2011 | +6.6 | +5.7 | +3.6 | n/a |

The list itself carries a further bias of about 1 to 2 points a year over 2012–2026 (base list against the extended list that includes faded names: M2 28.9% vs 27.8%, NEW 28.8% vs 26.8%) and about 4 points over 2001–2026 (equal-weighted list 17.0% vs SMH 12.7%).

---

## 1. Question and data

The user wants a pie of chip and AI-infrastructure stocks (power, compute, parts) that avoids the megacap platforms (MSFT, AMZN, AAPL, GOOG, META) and that beats the S&P 500. The questions here are whether any rule an investor could have followed at the time beat SPY with statistical confidence, and how much of the usual backtest edge comes from hindsight.

Data: Yahoo daily prices to 21 December 2026 for 57 candidates, 20 faded or minor names, SPY, QQQ, SMH, SOXX, XLU, XLI and 16 sector ETFs. T-bill rates come from `data/rf_daily.csv`, which ends 30 October 2026 and is carried forward after that. The engine is a small Python script that drifts weights between January rebalances and charges 0.20% on every traded dollar. Section 9 has a cross-check against qbot.

---

## 2. Pre-registration (written before running the walk-forward)

### 2.1 Universe and layers

The candidate list is chosen today, in December 2026, by people who know how the AI build-out went. That is survivorship and look-ahead bias built into the universe itself, and no point-in-time rule run on it can fully remove that. Two universes are tested to see how much it matters:

- **Base**: the 57 names in the brief, in 11 layers.
- **Extended**: base plus 20 names that faded, stalled or never became AI winners (CRUS, SLAB, LSCC, RMBS, AMBA, SITM, NVEC, MTSI, PI, AAOI, UCTT, ICHR, ACLS, FORM, COHU, KLIC, AEHR, POWI, VICR, WOLF). Yahoo dropped QRVO and SWKS and has only post-bankruptcy WOLF prices (from September 2025), so the worst failures are still missing.

| Layer | Base names | Extra names (extended only) |
|---|---|---|
| design | NVDA AMD AVGO MRVL QCOM ARM ALAB CRDO | CRUS SLAB LSCC RMBS AMBA SITM NVEC MTSI PI |
| foundry_pack | TSM INTC GFS AMKR | |
| equipment | ASML AMAT LRCX KLAC TER ONTO ENTG MKSI | UCTT ICHR ACLS FORM COHU KLIC AEHR |
| eda | SNPS CDNS | |
| memory | MU WDC STX | |
| analog_power | MPWR ADI TXN ON NXPI MCHP | POWI VICR WOLF |
| networking | ANET CSCO CIEN COHR LITE FN CLS | AAOI |
| servers | SMCI DELL HPE | |
| grid_cooling | VRT ETN PWR GEV HUBB NVT MOD POWL | |
| generation | CEG VST NRG TLN CCJ BWXT | |
| datacenter | EQIX DLR | |

### 2.2 Point-in-time mechanics (fixed for every rule)

- Rebalance on the first trading day of each January, 2012 to 2026 (15 rebalances). The signal uses closes up to the last trading day of the previous year. Between rebalances the weights drift.
- Eligible: the first Yahoo price is at least 730 calendar days before the rebalance date, and the median daily dollar volume (close × volume) over the last 63 trading days is at least $10M. That is the market-cap/liquidity proxy. EDGAR share counts only exist for S&P 500 members, so they are not used.
- Momentum is 12-1: total return (adjusted close) from 252 to 21 trading days before the signal date.
- Volatility is the annualised standard deviation of the last 252 daily returns.
- A layer with no eligible names is skipped and its weight goes to the other layers.
- Costs on every rebalance, including the first purchase: 0.15% FX on each side plus 5 bp spread, so 0.20% of traded notional. SPY, QQQ and SMH are charged 0.20% once on purchase and then held.
- Returns use Yahoo adjusted closes (dividends reinvested). No taxes.

### 2.3 Rules (11 rules × 2 universes = 22 point-in-time trials)

| ID | Rule |
|---|---|
| M1, M2, M3 | Layers equal weight. Inside each layer, the top K = 1, 2, 3 names by 12-1 momentum, equal weight. |
| IV2, IV3 | As M2/M3, but names inside a layer weighted by inverse volatility. |
| VC2, VC3 | As M2/M3, but names with trailing volatility above 60% are dropped before ranking (volatility cap). |
| LIV2 | Top 2 by momentum per layer, names equal weight, layers weighted by inverse layer volatility. |
| LEW | Layers equal weight, every eligible name equal weight inside its layer. |
| NEW | Every eligible name equal weight, ignoring layers. |
| CORE | LEW restricted to the equipment, EDA, foundry_pack and grid_cooling layers. |

The headline rule, chosen now before seeing results, is **M2 on the base universe**. If several rules look good afterwards, the deflated Sharpe ratio in section 6 counts all of them.

### 2.4 Hindsight pies (upper bounds, built with today's knowledge)

- **H-a, chips only, no MSFT/AMZN/AAPL/GOOG/META**: NVDA 14, AVGO 12, TSM 12, ASML 8, AMD 8, AMAT 6, LRCX 6, KLAC 6, MU 6, MRVL 4, ARM 4, SNPS 4, CDNS 4, MPWR 3, ALAB 2, CRDO 1.
- **H-b, AI infrastructure, six layers at 1/6 each, names equal weight**: chips (NVDA AVGO TSM AMD MU), equipment and EDA (ASML AMAT LRCX KLAC SNPS CDNS), networking (ANET CIEN COHR LITE CLS FN), power and grid (ETN PWR GEV HUBB), generation (CEG VST NRG TLN CCJ), cooling (VRT MOD NVT).
- **H-c, core reliable oligopolies, four groups at 1/4 each**: equipment (ASML AMAT LRCX KLAC), EDA (SNPS CDNS), foundry (TSM), grid (ETN PWR HUBB GEV).
- **ORACLE**: the 10 base names with the highest realised 2012–2026 CAGR among those listed by 2012, equal weight. This is pure hindsight and marks the ceiling.

Hindsight pies are rebalanced each January to target weights. A name that is not yet listed has its weight spread across the listed names until it lists.

### 2.5 Tests

- Full period (2012-01-03 to 2026-12-21) and from 2022: CAGR, Sharpe (excess over T-bills), max drawdown, worst calendar year, beta to SPY on daily returns, every calendar year.
- Hindsight bias = hindsight pie CAGR minus point-in-time pie CAGR, same period.
- Stress windows against SPY: 2015-05 to 2016-02, 2018-09 to 2018-12, calendar 2022, July–August 2024.
- Correlation of layer returns (monthly).
- Stationary block bootstrap (mean block 63 trading days, 5,000 resamples, paired with SPY) for excess CAGR over SPY.
- Deflated Sharpe ratio (Bailey and López de Prado 2014) on each strategy's active return over SPY, with N = every configuration run in this note.
- 70/30 and 80/20 SPY/pie mixes, rebalanced each January.

The bar for "beats the S&P 500" is set now: a point-in-time rule must show a 90% bootstrap interval for excess CAGR over SPY that sits above zero **and** a deflated Sharpe on active return above 0.95. Anything less is reported as "not shown".

---

## 3. Results: hindsight pies (upper bounds)

All figures include the 0.20% cost on each traded dollar and reinvest dividends (Yahoo adjusted close). Full-period numbers are in the table in section 0.

Calendar-year returns, % (2026 runs to 21 December):

| Year | H-a | H-b | H-c | ORACLE | M2 base | M1 base | LEW base | NEW base | CORE base | M2 ext | SPY | QQQ | SMH |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2012 | 6 | 10 | 25 | 14 | 26 | 20 | 20 | 16 | 20 | 25 | 16 | 18 | 8 |
| 2013 | 57 | 46 | 24 | 71 | 32 | 38 | 38 | 43 | 26 | 29 | 32 | 37 | 33 |
| 2014 | 35 | 13 | 22 | 38 | 21 | 22 | 20 | 21 | 21 | 21 | 13 | 19 | 30 |
| 2015 | 11 | −3 | −3 | 3 | −3 | −6 | −5 | −3 | −5 | −5 | 1 | 9 | 0 |
| 2016 | 86 | 57 | 34 | 80 | 30 | 40 | 34 | 42 | 31 | 33 | 12 | 7 | 36 |
| 2017 | 53 | 40 | 45 | 48 | 41 | 27 | 39 | 40 | 39 | 41 | 22 | 33 | 38 |
| 2018 | −5 | −2 | −10 | −4 | −13 | −10 | −6 | −6 | −10 | −17 | −5 | 0 | −9 |
| 2019 | 79 | 41 | 70 | 82 | 48 | 49 | 49 | 53 | 63 | 48 | 31 | 39 | 64 |
| 2020 | 78 | 49 | 72 | 67 | 41 | 38 | 41 | 44 | 58 | 41 | 18 | 48 | 56 |
| 2021 | 61 | 44 | 41 | 60 | 43 | 39 | 41 | 44 | 42 | 43 | 29 | 27 | 42 |
| 2022 | −35 | −12 | −19 | −37 | −20 | −20 | −23 | −24 | −20 | −19 | −18 | −33 | −34 |
| 2023 | 98 | 89 | 56 | 95 | 63 | 70 | 67 | 66 | 70 | 56 | 26 | 55 | 73 |
| 2024 | 56 | 72 | 33 | 36 | 50 | 47 | 34 | 37 | 15 | 50 | 25 | 26 | 39 |
| 2025 | 63 | 75 | 44 | 103 | 65 | 70 | 57 | 60 | 32 | 70 | 18 | 21 | 49 |
| 2026 | 39 | 28 | 17 | 58 | 45 | 49 | 41 | 37 | 22 | 39 | 8 | 11 | 30 |

What stands out:

- **H-a (chips only)** is the pie most people would build today, and it has the biggest hindsight premium. It holds NVDA, AVGO and TSM at 38% combined, and those three were among the best large stocks of the period. Since 2022 it has not beaten the point-in-time rule (35.8% vs 36.9%) and its 2022 loss was −35%.
- **H-b (six layers including power)** had by far the mildest bad years (worst −12%) because utilities and power names held up in 2022. It is also the pie that most depends on knowing about the 2023–2025 power trade: it holds CEG, VST, TLN, GEV and VRT, all of which were obscure or not yet listed as AI plays before 2023.
- **H-c ("core reliable" oligopolies)** is the only hindsight pie that lost to the point-in-time rule, by 1.5 points a year over 2012–2026 and 13.7 points since 2022. Equipment and EDA are excellent businesses, but they were not where the AI money went after 2022.
- **ORACLE** (NVDA, AVGO, MU, MPWR, AMD, STX, LRCX, KLAC, TSM, AMAT, equal weight) is only 1.6 points better than H-a. A chip fan's pie built today is close to the best possible pie built today.

## 4. Results: point-in-time rules (the honest test)

Twenty-two configurations were run as pre-registered: 11 rules on two universes. The main results are in section 0; `report.py` in the scratch folder prints all 22 for both windows.

- **The rule barely matters.** Across the 11 rules on the base list, 2012–2026 CAGR ranges from 24.3% (CORE) to 28.9% (M1/M2), and from 27.3% to 28.9% if CORE is left out. Plain equal weight of the whole list (NEW) made 28.8%. Momentum picking inside layers did not add return over equal weighting the list; it did cut the worst year slightly (−20% against −24%).
- **Inverse-vol layers and the volatility cap cut drawdowns a little** (−41% vs −43%) for about 1 point a year of return in 2012–2026. In 2001–2011 the volatility cap (VC2) was the one rule that did clearly better: 7.8% a year against 2.6% for M2, probably because it held fewer of the most volatile names (its beta was 1.05 against 1.30). That is a post-hoc observation from one decade.
- **Adding faded names costs 1 to 2 points a year.** On the extended list, M2 made 27.8% and NEW made 26.8%. The faded names I could get prices for are small, and many fail the $10M liquidity screen, so this understates the real effect.
- **CORE (equipment, EDA, foundry and grid only)** was the weakest rule, 24.3%, but still well ahead of SPY.
- **Costs are small.** M2 turns over about 85% of the portfolio a year (counting buys and sells), which costs about 0.17% a year at 0.20% per traded dollar. M1 costs 0.30% a year; NEW and LEW cost about 0.06%.
- **Sector choice (post hoc).** I added a check on whether a 2012 investor would even have picked this sector. A rule that holds the single best sector ETF by 12-1 momentum among 16 US sector ETFs held SMH in 5 of 15 years and made 25.3% a year. A top-three version made 17.5%. Semiconductors finished first of the 16 sector ETFs over 2012–2026 (SMH 27.0%, then XLK 20.3%, IGV 16.6%; median about 13.4%). Momentum would often have pointed you to semiconductors, but it would also have put you in energy for 2022–2023 and financials for 2025, and in biotech or software for most of 2012–2016.

### 4.1 The decade before (post hoc): 2001–2011

Run on the same base list, with the same rules and costs:

| Pie | CAGR | Sharpe | Max DD | Worst year | Beta |
|---|---|---|---|---|---|
| M2 base | 2.6% | 0.19 | −70% | −47% | 1.30 |
| VC2 base | 7.8% | 0.33 | −64% | −47% | 1.05 |
| LEW base | 3.1% | 0.21 | −67% | −49% | 1.31 |
| CORE base | 3.5% | 0.21 | −67% | −46% | 1.22 |
| H-a | 9.2% | 0.37 | −71% | −55% | 1.39 |
| H-b | 8.3% | 0.35 | −68% | −50% | 1.30 |
| H-c | 6.2% | 0.29 | −61% | −38% | 1.20 |
| SPY | 1.5% | 0.09 | −55% | −37% | 1.00 |
| QQQ | 0.0% | 0.08 | −70% | −42% | 1.13 |
| SMH | −4.3% | 0.03 | −75% | −47% | 1.26 |

M2 lost 43% in 2002 and 47% in 2008. Every pie in this table is flattered: the list only contains companies that survived to 2026, and SMH, the one honest point-in-time semiconductor basket here, lost money for 11 years. Run continuously from 2001 to 2026, M2 made 17.0% a year against SPY's 8.8%, with a 70% drawdown against SPY's 55%.

## 5. Hindsight bias

The tables in section 0 give the numbers. In plain terms:

1. **Picking the names with today's knowledge** is worth about 11 points a year over 2012–2026 for a chips-only pie (H-a 40.2% vs M2 28.9%) and about 13 points for a pure oracle. In 2001–2011 it was worth 6.6 points. Expect any chip pie someone shows you, built from today's winners, to overstate what you would have earned by roughly this much.
2. **Picking the list today** is worth another 1 to 2 points a year in 2012–2026 (base vs extended list) and about 4 points over 2001–2026 (equal-weighted list vs SMH). This bias stays inside the point-in-time results, so they are optimistic too.
3. **Picking the sector today** is the biggest one, and it cannot be measured with the data here. Semiconductors beat the median sector ETF by about 14 points a year over 2012–2026. Nothing in this analysis says the next 15 years will repeat that, and 2001–2011 shows a decade in which the same sector lost money.

## 6. Risk

### 6.1 Drawdowns in stress windows (worst peak-to-trough inside the window)

| Pie | May 2015–Feb 2016 | Sep–Dec 2018 | 2022 | Jul–Aug 2024 | Feb–Apr 2020 | Feb–Apr 2025 | May–Dec 2026 |
|---|---|---|---|---|---|---|---|
| H-a | −21% | −31% | −48% | −26% | −35% | −31% | −43% |
| H-b | −22% | −24% | −27% | −20% | −40% | −32% | −41% |
| H-c | −18% | −22% | −33% | −21% | −33% | −26% | −37% |
| M2 base | −20% | −27% | −32% | −25% | −32% | −35% | −43% |
| LIV2 base | −18% | −25% | −31% | −24% | −32% | −33% | −41% |
| VC2 base | −20% | −27% | −32% | −23% | −32% | −35% | −39% |
| LEW base | −19% | −23% | −34% | −23% | −33% | −32% | −43% |
| SPY | −13% | −19% | −24% | −8% | −34% | −19% | −12% |
| QQQ | −16% | −23% | −35% | −14% | −29% | −23% | −20% |
| SMH | −24% | −25% | −45% | −25% | −34% | −30% | −40% |
| XLU | | | | | | | −15% |

The pies fell harder than SPY in every window except the Covid crash, where most were close to SPY and H-b was worse. The second half of 2026 is the clearest case: SPY fell 12% while every pie lost 37% to 45%, and layering across power, grid and data centres saved at most 6 points against chips-only H-a (M2 and LEW fell exactly as much). In the summer-2024 sell-off SPY dipped 8% while every pie lost 20% to 26%. Layered pies (M2, LEW, H-b) did much better than chips-only H-a and SMH in 2022, because utilities, data centres and grid names fell less.

### 6.2 Do power and grid diversify chips?

Monthly correlations of equal-weighted layer returns, 2012–2026. "Raw" is the plain return. "Residual" subtracts SPY's return, which shows the part of each layer that is not just the market.

| Pair | Raw 2012–2026 | Raw 2022–2026 | Residual 2012–2026 |
|---|---|---|---|
| design vs equipment | 0.63 | 0.68 | 0.43 |
| design vs networking | 0.68 | 0.75 | 0.49 |
| design vs grid_cooling | 0.58 | 0.60 | 0.32 |
| networking vs grid_cooling | 0.69 | 0.75 | 0.48 |
| design vs generation | 0.41 | 0.42 | 0.08 |
| equipment vs generation | 0.33 | 0.34 | −0.03 |
| design vs datacenter | 0.30 | 0.42 | 0.01 |
| foundry vs equipment | 0.81 | 0.84 | 0.70 |
| eda vs memory | 0.38 | 0.39 | 0.04 |

- Power generation and data-centre REITs do diversify chips. Their residual correlation with chip design and equipment is about zero.
- Grid and cooling only partly diversify chips, and less so since 2022. Grid moves with networking (0.75 raw since 2022), which is what you would expect now that both trade on AI capex.
- Inside chips, foundry, equipment and memory are close to one asset (0.70–0.84). EDA behaves differently from memory and foundry.
- Every layer's raw correlation with SPY rose after 2022 (data centres from 0.41 to 0.64). In a broad sell-off, layering helps less than the full-period numbers suggest.

### 6.3 Bootstrap

Stationary block bootstrap, mean block 63 trading days, 5,000 resamples of paired daily returns (3,000 for the from-2022 window and 4,000 for the longer windows). Results are in the section 0 table. Since 2022 the intervals are wide: M2 +2.0 to +59.7 points, NEW −0.8 to +50.8, SMH −6.0 to +43.9, H-c −3.3 to +32.0.

### 6.4 Deflated Sharpe ratio

The deflated Sharpe (Bailey and López de Prado 2014) uses the spread of Sharpe ratios across trials and the number of trials, here 57 (section 8). I computed it on two return streams. Active return is pie minus SPY. Alpha is pie minus beta × SPY, both net of T-bills.

| Pie | Active IR | DSR (active) | Alpha Sharpe | DSR (alpha) |
|---|---|---|---|---|
| M2 base | 0.79 | 0.976 | 0.54 | 0.890 |
| NEW base | 0.81 | 0.980 | 0.54 | 0.889 |
| LIV2 base | 0.80 | 0.979 | 0.57 | 0.908 |
| VC2 base | 0.80 | 0.978 | 0.55 | 0.894 |
| M2 extended | 0.72 | 0.958 | 0.47 | 0.833 |
| SMH | 0.69 | 0.948 | 0.41 | 0.764 |

The deflation here is mild because all the trials hold much the same stocks, so their Sharpe ratios hardly differ. It does not count the one trial that matters most, which is picking this sector in 2026. Take the DSR as an upper bound.

### 6.5 Mixing with the S&P 500 (rebalanced each January, costs included)

| Mix | Window | CAGR | Sharpe | Max DD | 2022 drawdown |
|---|---|---|---|---|---|
| 100% SPY | 2012–2026 | 14.5% | 0.79 | −34% | −24% |
| 80% SPY / 20% M2 | 2012–2026 | 17.5% | 0.87 | −33% | −26% |
| 70% SPY / 30% M2 | 2012–2026 | 18.9% | 0.89 | −33% | −27% |
| 50% SPY / 50% M2 | 2012–2026 | 21.8% | 0.92 | −33% | −28% |
| 100% M2 | 2012–2026 | 28.8% | 0.96 | −43% | −32% |
| 80% SPY / 20% M2 | 2022–2026 | 16.0% | 0.61 | −26% | −26% |
| 70% SPY / 30% M2 | 2022–2026 | 18.6% | 0.67 | −27% | −27% |
| 100% SPY | 2001–2026 | 8.8% | 0.44 | −55% | |
| 80% SPY / 20% M2 | 2001–2026 | 10.6% | 0.50 | −55% | |
| 70% SPY / 30% M2 | 2001–2026 | 11.5% | 0.52 | −55% | |
| 100% SPY | 2001–2011 | 1.5% | 0.09 | −55% | |
| 70% SPY / 30% M2 | 2001–2011 | 2.2% | 0.13 | −55% | |

A 20–30% pie added 3 to 4 points a year in 2012–2026 without making the worst drawdown deeper, and even in the bad 2001–2011 decade it did not hurt. The 100% pie cost about 9 points of extra drawdown in 2012–2026 and 15 points over 2001–2026.

## 7. Recommendation

The headline pre-registered rule (M2) applied with data to 21 December 2026, for the January 2027 rebalance. Each of the 11 layers gets 9%: 5% to the name with the higher 12-1 momentum and 4% to the second. The leftover 1% goes to DLR so the weights sum to 100.

```
AMD 5, MRVL 4, INTC 5, TSM 4, ENTG 5, AMAT 4, CDNS 5, SNPS 4, MU 5, STX 4, TXN 5, MPWR 4, LITE 5, ANET 4, DELL 5, HPE 4, POWL 5, PWR 4, TLN 5, VST 4, EQIX 5, DLR 5
```

Hold it as **30% of the equity money, with 70% in an S&P 500 fund.** For a euro investor that means a UCITS S&P 500 ETF quoted in euros, which avoids T212's 0.15% FX fee on the core. Rebalance once a year in early January, re-running the rule.

Things to know about this pie:

- **It holds no NVDA.** NVDA's 12-1 momentum to 21 December 2026 was −16%, last of eight names in the design layer. AVGO was fifth. The rule follows the data, and the backtest shows that which two names it picks barely matters: equal-weighting all 57 names did as well. If leaving NVDA out bothers you, the equal-weight version (NEW) is the honest alternative, but it needs 57 instruments and T212 pies allow 50.
- **The generation layer has negative momentum for every name** (TLN −4%, VST −25%, the rest −30% to −38%). The rule still holds the two least-bad names because every layer gets a slot. That is how the rule was set up, and it is the price of the layer diversification shown in 6.2.
- **A more defensive alternative (post hoc, not pre-registered as headline): VC2**, which drops names with trailing volatility above 60%. It did better in 2001–2011 (7.8% vs 2.6%) and slightly worse in 2012–2026 (27.6% vs 28.9%). Choosing it now, after seeing 2001–2011, is itself a selection. Its January 2027 weights, rounded: ASML 11, CSCO 11, TSM 11, ADI 6, AVGO 6, CDNS 6, DLR 6, EQIX 6, TXN 6, VST 6, GEV 5, PWR 5, QCOM 5, SNPS 5, TLN 5. ASML, TSM and CSCO are the only names under the cap in their layers, so each takes a full layer share. It holds nothing in memory or servers, where every name is above the cap.

**Expectation.** I would not plan on the 14 points a year this rule earned over 2012–2026. Remove the list bias (about 2 points), the beta you could get by holding more SPY (about 4–5 points), and the hindsight about the sector, which I cannot size, and a fair central guess for the pie's forward excess over SPY is somewhere between 0 and +5 points a year, with tracking error near 20 points a year. That is a judgment, not a measured number. At 30% of the portfolio, that becomes roughly 0 to +1.5 points a year on the whole.

## 8. Trial count

60 configurations were run and are counted (the DSR in 6.4 was computed at 57; three more trials move it by less than 0.002):

| Group | Count |
|---|---|
| Point-in-time rules × universes, 2012–2026 (pre-registered) | 22 |
| Hindsight pies, 2012–2026 | 4 |
| Sector-ETF momentum rotation (post hoc) | 2 |
| Point-in-time rules re-run on 2001–2011 (post hoc) | 9 |
| Hindsight pies re-run on 2001–2011 (post hoc) | 3 |
| Point-in-time rules run continuously 2001–2026 (post hoc) | 4 |
| SPY/pie mixes at 20%, 30%, 50% on M2, H-b and SMH, plus 2001–2026 mixes | 11 |
| qbot smoke test and engine cross-check | 2 |
| Teammate's T8 baseline, 70% SMH / 30% XLU (post hoc, section 10) | 1 |
| M2 and NEW re-run with corrected DELL and VRT listing dates | 2 |

## 9. Caveats

- **The universe is chosen today.** Every list-based number above, including the point-in-time rules, benefits from knowing which companies became AI suppliers. The extended list only partly corrects this: Yahoo has no prices for delisted or acquired names (Xilinx, Maxim, Linear, Mellanox, Inphi, Cypress, old Broadcom, Nortel, JDSU, Sun), has dropped QRVO and SWKS, and has WOLF only from its September 2025 relisting. Many of those were bought at a premium, so the missing names are not all losers, but the 2001-era list in particular is much kinder than reality.
- **Several "point-in-time" layers did not exist as AI themes in 2012.** Putting CEG, VST and TLN into a "generation" layer for AI data centres is a 2024 idea. The point-in-time rules choose names inside layers without hindsight; the layers themselves are hindsight.
- **Eligibility is crude.** Most price files start in January 1999, so for the 2001 rebalance I treated those names as listed for more than two years. ONTO's history starts at the 2019 Rudolph–Nanometrics merger. VRT's file starts with its SPAC shell in 2018 and DELL's with the Class V tracking stock in 2016. The correct listing dates are 7 February 2020 (VRT) and 28 December 2018 (DELL Class C), so my main run let M2 hold DELL from 2019 and VRT from 2021, two years early in each case. I re-ran M2 and NEW with those dates and the earlier rows removed: M2 went from 28.9% to 28.8% a year (max drawdown −43%, Sharpe 0.96, both unchanged) and NEW from 28.8% to 28.9%. The tables keep the original run; no conclusion changes. CEG's file starts at the 2022 spin-off, so the old Constellation Energy Group is not mixed in. GEV's file starts on 27 March 2024 (when-issued trading) rather than the 2 April listing, which does not affect any rebalance.
- **Execution.** Trades are assumed at the close before the first January session, on signals from two sessions earlier. T212 pies execute through the day, and fractional fills differ.
- **No tax** is modelled. Annual rebalancing realises gains, which matters in a taxable account.
- **Engine check.** My Python engine agrees with qbot on price returns. They differ on dividends: qbot's `--rebalance none` keeps dividends as cash, while my engine reinvests them through adjusted closes. On a 4-name test pie from 2012 that difference was 1.6 points a year (24.1% vs 22.5%). SPY matched to 0.1 point.
- **The bootstrap and the DSR both assume the past distribution holds.** Neither can price the risk that a sector which led for 15 years stops leading, which is the main risk of this pie.

Scripts: `/tmp/claude-0/s/245975284587/scratchpad/aiinfra/` (common.py, rules.py, run.py, run2.py, run3.py, report.py, report2.py).

## 10. Cross-check with the researcher's note (research/13-ai-infrastructure.md)

The researcher's file appeared while I was finishing. Where the two overlap:

- **Agreement on power and grid.** The note finds that the "AI power" names became correlated with chips (VRT's daily correlation with SMH rose from 0.07 in 2015–19 to 0.75 in 2025–26, ETN to 0.79). My market-adjusted layer correlations say the same for grid and cooling. They differ for generation: over 2012–2026 my generation layer has almost no market-adjusted correlation with chip design (0.08), but the note's 2025–26 figures for CEG, VST and NRG (0.52–0.58 with SMH) show that has changed recently. Both files agree that regulated utilities and data-centre REITs are the steadier diversifiers. I did not test regulated utilities (SO, DUK, NEE) as a layer.
- **Agreement on the 2026 sell-off.** The note dates the SOX peak to 22 June 2026, and my pies peak the same day. It reports drawdowns of about 60% for equipment and optics and 30–56% for the power names; my layered pies fell 37% to 45%. It also reports the Nvidia CEO's resignation on 12 November and a late-filing notice on 4 December. That fits NVDA's −16% momentum and its absence from the January 2027 pie.
- **The researcher's honest baseline, T8 (70% SMH, 30% XLU), is hard to beat.** I ran it with the same costs and annual rebalancing. Over 2012–2026 it made 22.5% a year with a Sharpe of 0.90, a 35% maximum drawdown and a worst year of −23%. M2 made 28.9% with a Sharpe of 0.96 and a 43% drawdown. Over 2001–2011 T8 made −1.0% a year (SPY +1.5%). The note's pre-registered test says stock pies should beat T8's Sharpe by at least 0.10, or else use the ETFs. M2 beats it by 0.06, so under that test the two-ETF version wins. It also avoids hand-picking and can be bought as UCITS funds.
- **Hindsight.** The note dates when each name became known as an AI play (Vistra, GE Vernova and Super Micro joined the S&P 500 in 2024; Vertiv, Lumentum and Coherent in March 2026) and proposes a mechanical S&P-member universe (its T4) to measure list bias. I did not build that universe. My extended-list test is a weaker version of the same idea, and it found 1 to 2 points a year.
- **The note's pass bar applied to M2.** P2 (CAGR at least SPY + 3 points in both windows) passes: 28.9% against 14.5% over 2012–2026 and 36.9% against 10.6% from 2022. P3 (Sharpe at least 0.10 above T8) fails, 0.96 against 0.90. P1 compares drawdowns with the user's current "AI Powerhouse" pie, which I did not run. By the note's own rule, a P3 failure means recommending T8 over a stock pie.
- **The note's eligibility screens.** It requires positive net income and operating cash flow (E3) and excludes companies with a late-filing notice in the past year (E4). My rules have neither. E4 would exclude NVDA in January 2027 (NT 10-Q filed 4 December 2026); M2 already leaves it out on momentum. E3 would very likely exclude INTC, which M2 holds at 5% in the foundry layer; I did not check its last four quarters. If you adopt E3, replace INTC with the next foundry name by momentum, GFS (+8%), subject to the same profitability check.
- **Different pies.** The note leans toward foundry, lithography, process control and EDA with 10% utilities and 5% REITs as ballast. My H-c tests that "core" idea with hindsight names and finds it the weakest of the hindsight pies since 2022 (23.2% a year against 36.9% for M2), though also the one with the smallest 2026 drawdown (−37%). If the user's priority is "reliable" over "promising", the note's tilt and the T8 baseline are reasonable; neither is shown to beat SPY with confidence either.
