# 13: An AI-infrastructure pie without the platform giants

*Researcher notes, written 2026-12-22. Local prices run to the 21 December 2026 close. This file follows the pie backtester in docs/STRATEGIES.md ("Backtesting a Trading 212 pie") and NOTES.md. It does not backtest anything: a quant teammate runs the rules in §6 in parallel. The per-name drawdowns and correlations in §2 and §4 are descriptive statistics on single stocks and ETFs from `data/prices`, not pie results. Each source in §9 is marked **[full text]** (I opened and read the document), **[abstract]** (abstract, summary page or excerpt only) or **[secondary]** (press, vendor, newsletter or search snippet). This is research, not investment or tax advice.*

---

## 0. The short version

- **The user wants a pie of chip and AI-infrastructure suppliers, with Microsoft, Amazon, Apple, Alphabet and Meta left out.** Leaving them out takes away the platform names, but it does not take away their risk. Those five companies, plus Oracle, are the customers. Their combined 2026 capex guidance is about $700–740bn, and almost every layer in this file sells into it. At Arista, two unnamed customers took 26% and 16% of 2025 revenue. At Nvidia, two direct customers held 18% and 17% of receivables in October 2026. A supplier pie is a leveraged bet on how fast hyperscaler capex grows, more than on whether it exists.
- **The second half of 2026 is a live stress test, and it was severe.** The SOX index peaked on 22 June 2026, and by late November it was 37–42% lower. From May to December 2026, the drawdowns were:
  - semiconductor equipment, about 60% (AMAT, LRCX, KLAC, TER);
  - memory and storage, 51–75% (Micron, Sandisk, WDC, STX);
  - optics, about 60% (Ciena, Lumentum, Coherent, Corning);
  - the "AI power" names: Vertiv 56%, NRG 48%, GE Vernova 42%, Vistra 33%, Constellation 30%;
  - EDA (Synopsys, Cadence): 31–34%;
  - regulated utilities: 12–21% (Southern, Duke, NextEra);
  - SPY: 12%.

  Nvidia's CEO resigned on 12 November. On 4 December the company filed a late-filing notice that cited material weaknesses in internal control and a review of export-control compliance.
- **Spreading across layers helps less than it looks, because the power trade has joined the chip trade.** Over 2015–19, Vistra's and Vertiv's daily returns had a correlation of 0.25 and 0.07 with the semiconductor ETF (SMH). Over 2025–26 the figures were 0.58 and 0.75. For Constellation and NRG they were 0.52 and 0.56, and for Eaton 0.79. Regulated utilities went the other way: Southern −0.21, Duke −0.29. EDA fell to 0.5–0.6. If the pie needs a holding that does not fall with chips, the only one inside the theme is regulated utilities with data-centre load growth.
- **The literature says to expect a crash, though not necessarily a bad average return.**
  - Greenwood, Shleifer and You (2019): after an industry beats the market by 100% over two years, the chance of a 40% crash within two years is about 54%. Average returns afterwards are not unusually low. On 22 June 2026, SMH was up 114% net of SPY over two years and SOXX 125%. Micron was up 734% net.
  - Ben-David et al. (2023): newly launched thematic ETFs lose about 6% a year, risk-adjusted, over their first five years, because they buy stocks that are already overvalued. A hand-built pie formed today buys into the same attention spike.
  - Hoberg and Phillips (2010): after a boom, competitive industries see sharply lower cash flows and returns. In concentrated industries the effect is weak.
- **Picks and shovels did not protect investors in the closest analogue.** In the 1999–2002 telecom and fibre build-out, real investment in communications equipment fell only about 31% from its peak. Supplier shares fell 85–99%: Cisco −89%, Corning −99%, Ciena −98%. On a total-return basis, Cisco needed until August 2021 and Corning until September 2025 to regain their 2000 highs, and Micron until January 2022. The 2001–02 merchant-power bust took Mirant, Dynegy and Calpine down about 90%, and NRG and Mirant into bankruptcy. That bust is the analogue for today's independent power producers.
- **Recommendation, pending the backtest (§6):**
  - tilt toward the oligopolies: foundry (TSMC, 74% of foundry revenue in 3Q26), lithography and process control (ASML, KLA), and EDA;
  - keep memory, optics and servers small;
  - add 10% regulated utilities and 5% data-centre REITs as ballast;
  - cap each name at 10%;
  - choose names by a January rule that uses only past data, with a profitability screen, a seasoning period and a late-filing screen;
  - rebalance once a year.

  §6 pre-registers a "core" pie of about 21 names and a "broad" pie of about 42, along with eight trials. One of them (T8) is an honest two-ETF baseline: 70% SMH and 30% XLU, both of which have UCITS equivalents. If the stock pies do not beat it on Sharpe by 0.10 or more, use the ETFs.
- **Expect large drawdowns either way.** A pie that is 55% semiconductors will probably still lose 35–50% in a bust like 2022 or the second half of 2026. Diversifying across layers buys perhaps 10–15 points of shallower drawdown, and no more than that.

---

## 1. The question and the constraints

The user's current pie ("AI Powerhouse", 14 names including MSFT, GOOG, AMZN, AAPL, META and NVDA) made +240% from 3 January 2022 against +64% for SPY. It fell 37.6% in calendar 2022 and 42.6% at its worst. Micron, Broadcom and Arista made about half of the gain. The user asks for a pie that is:

1. built around chips and AI infrastructure, including the less obvious suppliers of power, compute, parts, networking, cooling, equipment and memory;
2. kept away from the big platforms (Microsoft, Amazon, Apple, Alphabet, Meta);
3. "reliable and promising".

I read "reliable" as a shallower drawdown and a smaller worst year than the current pie, and "promising" as a return well above SPY. §6 turns both into numbers before any backtest exists.

The pie runs on Trading 212 with a euro account, so the costs in docs/STRATEGIES.md apply: 0.15% FX on each buy and sell, no commission, and fractional shares. Pies allow at most 50 holdings.

---

## 2. The value chain, layer by layer

### 2.1 Where the money goes

Nobody publishes an audited split of AI capex by layer. Three sources give a rough picture:

- **McKinsey (April 2025)** estimates $5.2tn of AI data-centre investment by 2030. Of that, about 60% ($3.1tn) goes to "technology developers and designers" (chips and computing hardware), about 25% ($1.3tn) to "energizers" (generation, transmission, cooling, electrical equipment) and about 15% ($0.8tn) to "builders" (land, materials, construction). A later McKinsey piece puts only about 14% of AI-workload spending into power backup, distribution and cooling equipment, so the 25% includes generation and grid spending outside the data-centre fence. [secondary]
- **Dell'Oro** says GPUs and custom accelerators were about a third of total data-centre capex in 2025 and could reach about half of infrastructure spending by 2029. It reports 57% capex growth in 2025, forecasts more than $1tn of capex in 2026, and puts physical-infrastructure revenue (power and cooling equipment) at $14bn in 2Q26. Ethernet data-centre switch revenue passed $8bn in 3Q25. [full text of the press release; secondary for the DCPI figure]
- **Hyperscaler guidance for 2026**: Amazon about $200–220bn, Alphabet $180–205bn, Microsoft $170–190bn, Meta $125–145bn. That is $700–740bn in total. Microsoft attributed $25bn of its budget to higher memory prices. [secondary; trackers disagree on bases]

From these I put together a rough split. These are my own estimates for orientation. They are not data, and none of the rules in §6 depend on them.

| Layer | Rough share of AI data-centre capex, 2025–26 | How it gets paid |
|---|---|---|
| Accelerators (GPU, custom ASIC), including the HBM inside them | 35–45% | Direct |
| Rest of the server: CPUs, DRAM, SSD/HDD, boards, assembly | 10–15% | Direct |
| Networking, optics, cables, connectors | 5–10% | Direct |
| Power distribution, UPS, switchgear and cooling inside the building | 10–15% | Direct |
| Land, shell, construction | 10–15% | Direct |
| Generation and grid outside the fence | Not in hyperscaler capex; paid through PPAs and utility rate base | Indirect |
| Foundry, packaging, equipment, EDA, materials | Second order: paid out of chip makers' cost of goods and capex | Indirect |

The indirect layers matter for reliability. TSMC, ASML, KLA, Synopsys and Cadence are paid by many chip designers, phone makers, car makers and governments as well as by the AI build-out. A cut in hyperscaler capex reaches them later and in diluted form. A regulated utility recovers its grid investment through the rate base whether or not a given data centre runs at full load.

### 2.2 Layer profiles

Drawdowns below are peak-to-trough on dividend-adjusted closes from `data/prices`, within these windows: 2000–02 (Jan 2000–Dec 2002), 2008 (Jun 2007–Jun 2009), 2018 (Jun 2018–Jan 2019), 2022 (Nov 2021–Dec 2022) and 2026H2 (May–Dec 2026). A dash means the stock was not listed then.

**Chip design: GPUs, custom ASICs, networking silicon.** Dominant: NVIDIA (NVDA). Then Broadcom (AVGO, custom ASICs such as Google's TPU, plus Ethernet switch silicon), AMD and Marvell (MRVL, custom ASICs and electro-optics). Niche: Credo (CRDO, active electrical cables, IPO January 2022), Astera Labs (ALAB, PCIe and CXL retimers, IPO March 2024), Arm (ARM, CPU IP, IPO September 2023).
- Customer concentration: very high. The hyperscalers buy directly and through server makers. Nvidia's two largest direct customers held 18% and 17% of receivables at 25 October 2026 [full text, 10-Q].
- History: NVDA −90% (2000–02), −85% (2008), −56% (2018), −66% (2022), −50% (2026H2). AMD −93/−89/−49/−65/−38. MRVL −92/−76/−36/−61/−61. AVGO −24 (2018), −35 (2022), −39 (2026H2).
- Failure points:
  - export controls: the 16 November 2026 rule requires licences for advanced chips going to data centres in Indonesia, Malaysia, Singapore, Thailand and Brazil, and for China-headquartered firms using them abroad [secondary];
  - substitution: in-house ASICs replace merchant GPUs, and cheaper open models need less compute (cited in the July 2026 sell-off [secondary]);
  - governance: Nvidia's CEO resigned on 12 November 2026, and on 4 December the company filed a late-filing notice (NT 10-Q) citing material weaknesses and an export-compliance review [secondary];
  - valuation.

**Foundry and packaging.** Dominant: TSMC (TSM ADR). Its share of foundry revenue was a record 74% in 3Q26, against 69.9% for 2025 as a whole. Samsung had 5.4% and SMIC 5.1% [secondary, TrendForce via press]. TSMC also runs most of the CoWoS advanced packaging that AI accelerators need. Niche, US-listed: ASE Technology (ASX ADR) and Amkor (AMKR) for outsourced assembly and test. Intel (INTC) wants to be a foundry but made losses, and it fell 64% in 2026H2.
- Customer concentration: medium. Apple, Nvidia, AMD, Broadcom and Qualcomm all sit in TSMC's top customers, so TSMC is diversified across end markets but heavily exposed to Taiwan.
- History: TSM −85/−48/−23/−56/−34.
- Failure points: Taiwan (blockade, war or earthquake) is the largest single-point risk in the whole chain, and diversifying across layers does not hedge it because almost every other layer depends on TSMC wafers. ADR-specific risks are US delisting rules and Taiwan's 21% dividend withholding.

**Semiconductor equipment.** Dominant: ASML (lithography; it is the only maker of EUV tools and has never shipped one to China), Applied Materials (AMAT), Lam Research (LRCX) and KLA (KLAC, process control). Tokyo Electron is not US-listed. Niche: Teradyne (TER, test), Onto Innovation (ONTO), MKS (MKSI).
- Customer concentration: medium-high. The customers are a few foundry and memory makers (TSMC, Samsung, SK hynix, Micron, Intel, SMIC). China was 42% of ASML's system sales in 3Q25, 14% in 2Q26 and 23% in 3Q26 [secondary].
- History: AMAT −82/−64/−45/−55/−60. LRCX −88/−75/−39/−56/−60. KLAC −73/−75/−31/−40/−58. ASML −90/−64/−34/−56/−37.
- Failure points:
  - China export rules: a pending US bill, the MATCH Act, would ban DUV immersion tools and their servicing in China [secondary];
  - memory capex cuts, which come first in every down-cycle;
  - Chinese domestic substitutes (reports in July 2026 of DUV tools in mass production in Shanghai [secondary]).

  The moat is strong: the four leaders sell tools nobody else can make. The cyclicality is still severe, because tool orders follow the derivative of chip demand.

**EDA and IP.** Synopsys (SNPS) and Cadence (CDNS) had 31% and 30% of the EDA market in 2024, and Siemens EDA had 13% [secondary, TrendForce]. Arm (ARM) licenses CPU IP.
- Customer concentration: low. The customers are every chip designer, revenue is mostly multi-year subscriptions, and switching costs are very high.
- History: SNPS −55/−49/−23/−31/−31. CDNS −72/−89/−17/−30/−34. The EDA names fell the least of any semiconductor layer in both 2022 and 2026H2. Their correlation with SMH dropped to 0.51–0.61 in 2025–26.
- Failure points: China export rules (the US imposed EDA licences on 23–29 May 2025 and lifted them in early July 2025 as part of a rare-earth deal [secondary]), and valuation (EDA has traded at 40–60 times earnings for years).

**Memory and HBM.** In HBM revenue in 3Q26, SK hynix had 44%, Samsung 35% and Micron 21% [secondary, Counterpoint via press]. A year earlier SK hynix had 56%: Samsung caught up with HBM4. US-listed: Micron (MU) and, since July 2026, SK hynix ADRs (SKHY, Nasdaq; $26.5bn raised at $149 [secondary]). Storage: Sandisk (SNDK, spun off February 2025), Western Digital (WDC) and Seagate (STX).
- Customer concentration: high for HBM (Nvidia first of all), medium for commodity DRAM and NAND.
- History: memory is the textbook boom-bust layer. MU −90/−88/−53/−50/−51, and −98% from its all-time high. WDC −77/−75/−59/−55/−65. SNDK −75% in 2026H2 after +858% in the first half of the year. SIA puts total semiconductor sales at −12% in 2019 and −8.2% in 2023. WSTS forecast memory alone at about −35% for 2023 [full text, SIA release; secondary, WSTS].
- Failure points: price cycles driven by supply, a fight for HBM share (SK hynix lost 12 points of share in a year), and capex races.

**Optics and interconnect.** Coherent (COHR, formerly II-VI), Lumentum (LITE, spun off from JDSU in 2015), Ciena (CIEN), Corning (GLW, fibre), Fabrinet (FN, contract optical manufacturing), Amphenol (APH, connectors and cable assemblies) and Credo. Chinese module makers (InnoLight, Eoptolink) dominate 800G transceivers and are not US-listed.
- Customer concentration: high.
- History: this is the layer that wiped out investors last time. CIEN −98% (2000–02) and has still not regained its 2000 peak. GLW −99%. In 2026H2, CIEN −63, GLW −63, LITE −59, COHR −60. Amphenol is the exception: −61/−63/−22/−29/−21, because it is diversified across autos, defence and industrial markets and is very profitable.
- Failure points: technology substitution (co-packaged optics, a switch from copper to optics or back), price competition from Chinese makers, and inventory digestion.

**Networking.** Arista (ANET), Cisco (CSCO), Broadcom and Marvell (silicon), and Nvidia (InfiniBand, Spectrum-X). Back-end AI networks are more than two-thirds of Ethernet switch sales in AI clusters [full text, Data Center Frontier on Dell'Oro].
- Customer concentration: Arista's two largest customers were 26% and 16% of 2025 revenue, up from 20% and 15% [full text, 10-K XBRL note]. Third parties identify them as Microsoft and Meta.
- History: ANET −39 (2018), −38 (2022), −27 (2026H2), and in December 2026 it is back at its high. CSCO −89 (2000–02), −60 (2008), −30 (2026H2).
- Failure points: Nvidia bundling its own networking, and white-box switches at the largest buyers.

**Servers and racks.** Dell (DELL), Super Micro (SMCI), HPE, Celestica (CLS), Jabil (JBL) and Flex (FLEX). Taiwanese ODMs (Foxconn, Quanta, Wiwynn) build most hyperscaler servers and are not US-listed.
- Customer concentration: high (neoclouds, xAI, hyperscalers).
- History: SMCI −66 (2008), −57 (2018), −58 (2026H2), and −85% from its peak. DELL −53 in 2026H2.
- Failure points: thin margins (5–10% gross on AI servers), working capital and governance. SMCI filed late in 2017–19, was delisted from Nasdaq in 2019, and had its auditor resign in October 2024. This is the most competitive layer, and Hoberg and Phillips (2010) predict that competitive layers suffer most after a boom.

**Power equipment and grid.** Eaton (ETN; switchgear, UPS, power distribution), GE Vernova (GEV; gas turbines, grid; spun off April 2024), Hubbell (HUBB), Quanta Services (PWR; grid construction), nVent (NVT; enclosures and liquid-cooling manifolds), and electrical contractors EMCOR (EME) and Comfort Systems (FIX). Siemens Energy, Schneider, ABB, Hitachi and Prysmian are not on US exchanges, apart from OTC ADRs.
- Backlog: power-transformer lead times averaged 128 weeks in the second quarter of 2025, and Wood Mackenzie expects a 30% supply deficit in 2025 and marginal shortages through 2030 [secondary]. GE Vernova had 100 GW of gas-turbine backlog and slot reservations after 1Q26. It is reported as mostly sold out through 2030, with reservation deposits of about 20–25% [secondary].
- Customer concentration: low to medium. The customers are utilities, industry and data centres.
- History: ETN −32/−69/−27/−27/−33. PWR −97 (2000–02), −70 (2008). HUBB −27/−60/−32/−18/−25. GEV −42 in 2026H2.
- Failure points: these are the oldest businesses in the chain, and their backlogs are real. But the shares now price AI demand: ETN's correlation with SMH was 0.79 in 2025–26. The gas-turbine boom of 1998–2002 ended in cancellations, with about 46,000 MW of gas projects shelved or cancelled after November 2001 [secondary]. Long backlogs protect revenue but not the valuation multiple.

**Power generation: nuclear, gas, IPPs, uranium.** Constellation (CEG; largest US nuclear fleet; spun off from Exelon in February 2022; 20-year PPA with Microsoft to restart Three Mile Island unit 1), Vistra (VST), NRG, Talen (TLN; Susquehanna, deal with Amazon) and Cameco (CCJ; uranium).
- Customer concentration: hyperscaler PPAs are a growing share of these companies' value, but most of their revenue is still merchant power sold into wholesale markets.
- History: NRG went bankrupt in 2003 (local data starts at its relisting in December 2003). In the 2002 merchant-power bust, Mirant, Dynegy, Calpine and AES fell about 90% in a year [secondary, Fortune]. Recently: VST −33, CEG −30, NRG −48 in 2026H2. CEG and VST are down for 2026, and their correlation with SMH has risen to 0.5–0.6.
- Failure points: power prices, regulators blocking co-location deals (FERC pushed back on the original Talen–AWS co-location plan [secondary]), leverage, and the fact that the market now prices them as AI stocks.
- Speculative names: small modular reactor developers (OKLO, SMR, NNE) have no meaningful revenue. They are excluded (§6.4).

**Regulated utilities with data-centre load.** Southern (SO), Duke (DUK), NextEra (NEE), AEP, Dominion (D; Northern Virginia's "Data Center Alley"), Entergy (ETR) and Xcel (XEL). LBNL estimates that data centres used 4.4% of US electricity in 2023 and will use 6.7–12% by 2028 [secondary, DOE/LBNL release]. Load growth enters the rate base and earns an allowed return.
- History: SO −19/−30/−12/−23/−15. DUK −8 (2018), −24 (2022), −12 (2026H2). NEE −21 in 2026H2. XLU fell 52% in 2000–02 (the merchant-power and Enron era), so utilities are not risk-free.
- Failure points: interest rates (the 10-year Treasury was at 5.12% in mid-November 2026 [secondary]), regulators denying cost recovery, and wildfire liabilities. Their return comes from dividends more than from AI.

**Cooling and thermal.** Vertiv (VRT; power and thermal management, listed through a SPAC in February 2020), Trane (TT), Johnson Controls (JCI), Carrier (CARR), Lennox (LII) and Modine (MOD). Liquid cooling grew 85% year on year and is on pace for more than $2bn a year [full text, Dell'Oro via Data Center Frontier].
- History: VRT −70 (2022), −56 (2026H2), with a 2-year run-up of 757% net of SPY to mid-2024. TT −46/−78/−18/−40/−23. JCI −87 (2000–02).
- Failure points: the shift to liquid cooling could change which companies win, and Vertiv's valuation and correlation with chips (0.75) are both high.

**Data-centre REITs.** Equinix (EQIX) and Digital Realty (DLR). Iron Mountain (IRM) is partly data centres.
- Customer concentration: medium. Interconnection (EQIX) is diversified, while hyperscale leasing (DLR) is concentrated.
- History: EQIX −99% (2000–02, from its August 2000 IPO), −70 (2008), −39 (2022), −14 (2026H2). DLR −57 (2008), −48 (2022), −19 (2026H2).
- Failure points: interest rates, oversupply, and hyperscalers building their own sites. They are useful as ballast, because they fell least of the theme in 2026H2.

**Materials and process inputs.** Entegris (ENTG; filters, high-purity chemicals), Qnity Electronics (Q; spun off from DuPont in November 2025), Linde (LIN; industrial gases) and Air Products (APD). Shin-Etsu, SUMCO and JSR are not US-listed (OTC ADRs at most).
- Customer concentration: medium. The customers are fabs worldwide.
- Cyclicality: consumables follow wafer starts rather than capex, so this layer is milder than equipment.
- Failure points: memory and fab utilisation cuts.

### 2.3 What the layers have in common in a bust

| Window | Equipment | Memory | Compute silicon | EDA | Optics | Power equipment | IPPs | Reg. utilities | DC REITs | SPY |
|---|---|---|---|---|---|---|---|---|---|---|
| 2022 | −40 to −58 | −50 to −57 | −35 to −66 | −30 | −31 to −60 | −18 to −27 | −20 to −33 | −23 to −26 | −39 to −48 | −24 |
| 2026H2 | −58 to −60 | −51 to −75 | −38 to −61 | −31 to −34 | −59 to −63 | −25 to −42 | −30 to −48 | −12 to −21 | −14 to −19 | −12 |

Peak-to-trough within each window, by name, from local data. The ranges cover the names listed in §2.2 that existed then.

---

## 3. What the evidence says about the approach

### 3.1 Thematic baskets underperform after the theme becomes famous

Ben-David, Franzoni, Kim and Moussawi (RFS 2023) study US equity ETFs over 1993–2019. A portfolio of all specialised ETFs earns −3.2% a year risk-adjusted, after fees. Recently launched ones earn "about −6% annually in the first 5 years after inception", and the four-factor alpha is −5.88% a year. Broad ETFs are slightly negative and not statistically different from zero. Fees do not explain the gap: it "is driven by the overvaluation of the underlying stocks at the time of the launch". [full text]

This applies to a hand-built pie too. The paper's mechanism lies in the underlying stocks, not in the ETF wrapper. AI-infrastructure ETFs launched in 2024–26 (Defiance AIPO, iShares AI Infrastructure, VanEck PIKA, Xtrackers WIRE) are the kind of product the paper describes, and a pie of their holdings bought in late 2026 starts from the same valuations.

### 3.2 Industry run-ups predict crashes, not low average returns

Greenwood, Shleifer and You ("Bubbles for Fama", JFE 2019) look at every US industry that rose more than 100% over two years, in raw and net-of-market terms, from 1928 to 2014. There were 41 episodes. [full text of the 2016 working-paper version]
- Average returns afterwards roughly match the market: "Fama is correct".
- The chance of a 40% drawdown within two years rises with the run-up: "going from 50% industry net of market return in the previous 2 years to 100%, the probability of a crash rises from 19% to 54%", and to 81% at 150%.
- Crashes are more likely when the run-up comes with rising volatility, equity issuance, gains concentrated in younger firms, and acceleration.
- In their crash table, Fama–French "Electronic Equipment" (the industry that holds semiconductors) was flagged in December 1999 and then fell 75%. Utilities and Electrical Equipment, flagged in 1929, fell 54% and 55%. That is the electrification analogue.

Our numbers, from local data: on 22 June 2026, SMH's 24-month return was +154% (+114% net of SPY) and SOXX's +165% (+125% net). The SOX index then fell 37–42%. Micron (+734% net), GE Vernova (+504% net) and Vertiv (+256% net) were far past the 150% line. The paper predates 2026, so a rule based on it is fair to pre-register. T5 in §6 tests one.

### 3.3 Industry momentum is real, but it is a different strategy

Moskowitz and Grinblatt (JF 1999) find that an industry momentum effect accounts for much of individual stock momentum. It is strongest at short horizons and persists for up to a year. [abstract] Later work (Grundy and Martin 2001; Hoberg and Phillips 2018, using text-based industries) disputes how much of stock momentum industries explain. [secondary] For this pie, momentum is a possible way to choose names within a layer (T2, T3). It is not a reason to hold the theme. A theme you hold every year is not a momentum strategy, and momentum would have rotated out of semis in 2022.

### 3.4 Concentration and skew

Bessembinder (JFE 2018): over 1926–2016, the best-performing 4% of US-listed companies accounted for all of the net gain of the stock market over Treasury bills. 58% of stocks had lifetime returns below one-month Treasuries, and the most common lifetime return was −100%. He links this skew to why poorly diversified strategies tend to underperform. [secondary; the published paper was not opened] The user's own result fits this picture: three names (MU, AVGO, ANET) made about half the gain. A 21-name pie with a 10% cap per name is still concentrated by Bessembinder's standard. The cap limits how much one blow-up (SMCI in 2024, Nvidia's governance crisis in 2026) can cost. It also limits how much one winner can add.

### 3.5 Competitive industries bust harder

Hoberg and Phillips (JF 2010): "in competitive industries, high industry-level stock market valuation, investment, and financing are followed by sharply lower operating cash flows and abnormal stock returns." In concentrated industries these relations are weak and mostly insignificant. [abstract] Within the chain, foundry, lithography, process control and EDA are concentrated. Memory is somewhat less so, and HBM share moved 12 points in a year. Servers, optical modules and contract manufacturing are competitive. That is the main academic argument for the layer weights in §6.

### 3.6 Picks and shovels in past build-outs

- **Telecom and fibre, 1997–2002.** Couper, Hejkal and Wolman (Richmond Fed EQ 2003) report the following [full text]:
  - the Nasdaq telecom index rose from 198 (April 1997) to 1,230 (March 2000) and fell to 136 by May 2003;
  - real investment in communications equipment went from about $62bn a year (1Q96) to over $135bn (4Q00). It bottomed at under $93bn in 4Q01, which was 69% of the year-earlier level;
  - the authors call the boom and bust "in large part, a rational response to the changing fundamentals", not a bubble.

  So capex fell about 31% while supplier shares fell 85–99%. Total-return peak-to-trough, from local data: Cisco −89%, Corning −99%, Ciena −98%. From press, measured from their 2000 peaks: JDS Uniphase −88% by early 2001 and Nortel −85% to −98% depending on the end date [secondary]. Cisco regained its 2000 total-return high in August 2021, Corning in September 2025, Micron in January 2022 and Applied Materials in May 2017. SPY took until October 2006. Ciena has still not recovered. The suppliers sold real products into real demand, and their shares still lost almost everything because they were priced on the growth rate of capex.
- **Merchant power, 2000–03.** The California crisis and gas-turbine boom led to overbuilt gas capacity. Mirant, Dynegy, Calpine and AES fell about 90% in 2002, NRG (2003) and Mirant went bankrupt, and Calpine followed in 2005 [secondary]. This is the closest analogue for CEG, VST, NRG and TLN: generation sold at merchant prices, financed with debt, on top of a demand forecast.
- **Railways.** Odlyzko describes the British Railway Mania of the 1840s as one of the largest technology manias, in which investors lost heavily even though the railways got built. Campbell (2010) disputes that it was a bubble. [abstract] Pástor and Veronesi (AER 2009) model why innovative stocks show bubble-like price paths during technological revolutions, and find support in US railroad stocks over 1830–1861 and in the Nasdaq over 1992–2005. [abstract]
- **Electrification, 1920s.** In Greenwood, Shleifer and You's table, Utilities and Electrical Equipment were flagged in 1929 and then fell 54% and 55%. [full text] Samuel Insull's utility holding companies collapsed in 1932 (general knowledge, not checked here).

**Verdict:** I found no evidence that suppliers beat the application layer in past build-outs on a risk-adjusted basis. In both 1929 and 2000 the suppliers crashed with everyone else. The infrastructure got built and was useful, while the equity investors who financed it took the losses. Suppliers with oligopoly positions (Intel and Applied Materials in 2000) recovered faster than competitive ones (Ciena, JDSU, Nortel). The tilt in §6 is built on that difference.

### 3.7 Semiconductor cycles

The SOX fell about 82–84% in 2000–02, and 2008 took it below the dot-com low. It fell about 45% from January to October 2022 and 37–42% from June to November 2026 [secondary]. Annual industry revenue fell 12% in 2019 and 8.2% in 2023, and memory fell about 35% in 2023 [secondary/full text]. Tan and Mathews (J. Bus. Res. 2010) analyse semiconductor industry cycles in time and frequency domains [abstract]. I did not confirm their cycle length, so none is cited here.

---

## 4. Reliability: which layers to lean on

### 4.1 Moat against sensitivity to hyperscaler capex

| Layer | Moat | Customer concentration | Capex sensitivity | Typical bust drawdown | Lean |
|---|---|---|---|---|---|
| Foundry (TSMC) | Near-monopoly at the leading edge | Medium | Medium (many end markets) | −50 to −85 | Overweight, cap 10% (Taiwan) |
| Equipment (ASML, KLA, AMAT, LRCX) | Oligopoly, high switching costs | Medium-high | High, lagged | −55 to −90 | Overweight within semis |
| EDA (SNPS, CDNS) | Duopoly plus Siemens; subscription revenue | Low | Low | −30 (2022, 2026H2) | Overweight |
| Compute silicon (NVDA, AVGO, AMD) | Strong now; ASIC substitution risk | Very high | Very high | −35 to −90 | Market weight, capped |
| Memory (MU, SNDK, WDC, STX) | Oligopoly but commodity pricing | High (HBM) | Very high, boom-bust | −50 to −98 | Small |
| Optics (COHR, LITE, CIEN, GLW) | Weak; Chinese competition | High | Very high | −60 to −99 | Small, broad version only |
| Connectors (APH) | Diversified, very profitable | Low | Medium | −20 to −30 recently | Core |
| Networking (ANET, CSCO) | Good | High (ANET) | High | −27 to −40 | Core |
| Servers (DELL, SMCI, CLS) | Weak (competitive, low margin) | High | Very high | −53 to −85 | Broad only, small |
| Power equipment (ETN, GEV, HUBB, PWR) | Good, long backlogs | Low-medium | Medium, priced as high | −25 to −42 (2026H2) | Core |
| Cooling (VRT, TT) | Medium; technology shift | Medium | High (VRT) | −56 (VRT) | Core small |
| IPPs and nuclear (CEG, VST, NRG, TLN) | Scarce assets; merchant price risk | Rising | Medium-high now | −30 to −48 (2026H2); ~−90 (2002) | Small |
| Regulated utilities (SO, DUK, NEE) | Regulated rate base | Low | Low | −12 to −26 | Ballast, 10% |
| DC REITs (EQIX, DLR) | Interconnection network | Medium | Medium; rate-sensitive | −14 to −48 | Ballast, 5% |

### 4.2 Correlation has changed

Correlation of daily returns with SMH (local data):

| | 2015–19 | 2020–22 | 2023–24 | 2025–26 |
|---|---|---|---|---|
| SPY | 0.78 | 0.86 | 0.76 | 0.82 |
| XLU (utilities) | 0.14 | 0.47 | −0.01 | 0.20 |
| SO / DUK | 0.06 / 0.08 | 0.39 / 0.36 | −0.14 / −0.18 | −0.21 / −0.29 |
| NEE | 0.12 | 0.49 | 0.00 | 0.05 |
| CEG / VST / NRG | – / 0.25 / 0.26 | 0.34 / 0.34 / 0.44 | 0.37 / 0.35 / 0.31 | 0.52 / 0.58 / 0.56 |
| ETN / PWR / GEV | 0.56 / 0.41 / – | 0.61 / 0.54 / – | 0.58 / 0.56 / 0.49 | 0.79 / 0.68 / 0.67 |
| VRT | 0.07 | 0.52 | 0.57 | 0.75 |
| EQIX / DLR | 0.32 / 0.24 | 0.53 / 0.45 | 0.29 / 0.37 | 0.44 / 0.50 |
| SNPS / CDNS | 0.64 / 0.59 | 0.81 / 0.82 | 0.76 / 0.74 | 0.51 / 0.61 |
| ASML / TSM / KLAC | 0.77 / 0.74 / 0.73 | 0.89 / 0.83 / 0.90 | 0.82 / 0.81 / 0.87 | 0.84 / 0.88 / 0.88 |

The "AI power" names used to be diversifiers, and they are not any more. A pie built on 2015–22 correlations would overestimate how much power and cooling names reduce drawdown. Regulated utilities and, to a lesser degree, EDA and data-centre REITs are the remaining low-correlation pieces inside the theme.

### 4.3 What diversification can and cannot do

- Splitting the pie roughly 55% semis, 30% physical infrastructure and 15% utilities and REITs should cut the drawdown against an all-semis pie. In 2026H2 the semis fell about 40–60%, power and cooling 25–56%, and utilities and REITs 12–21%, so a rough blend lands somewhere around 35–45%. That is a guess, and T1 against T6 in §6 measures it properly.
- Per-name caps matter more than layer count when a single name blows up (SMCI 2024, Nvidia November 2026).
- Annual rebalancing forces sales of winners after a run-up. On Greenwood, Shleifer and You's numbers, that trims exposure where crash risk is highest. It also costs return when run-ups keep going.
- No mix of these layers hedges a Taiwan event or a 30% cut in hyperscaler capex. The only hedge is holding less of the theme.

---

## 5. Hindsight

The candidate list in §6.5 was written in December 2026, by someone who knows which suppliers became "AI plays". Two controls:

1. **Dates the market learned about each name.** The table gives the listing date and the approximate date each name became known as an AI play. S&P 500 entry dates (local `sp500_history.csv`) are a public, dated signal:
   - Super Micro: March 2024;
   - GE Vernova: April 2024;
   - Vistra: May 2024;
   - Comfort Systems: December 2025;
   - Vertiv, Lumentum and Coherent: March 2026;
   - Marvell and Flex: June 2026;
   - Bloom Energy and Everpure: September 2026.

   A name that joined the index in 2026 was, for most of the backtest, a mid-cap that few investors would have picked.
2. **A mechanical universe (T4).** It uses S&P 500 members at each rebalance date, mapped to layers by SEC SIC code, plus TSM and ASML, and no hand-picked names. The gap between T1 (named) and T4 (mechanical) estimates how much hindsight is in the named list.

Data traps for the quant:
- VRT's local history before 7 February 2020 is the SPAC (GS Acquisition Holdings), so treat it as unlisted before then.
- The DELL file starts in 2016 (the Class V tracking stock), and Class C began trading on 28 December 2018. Treat it as unlisted before then.
- `sp500_history.csv` reuses tickers: CEG (old Constellation Energy Group 1996–2012), Q (Qwest before 2011), SNDK (old SanDisk 2006–16) and DELL (old Dell to 2013).
- GE before April 2024 includes GE Vernova's businesses.
- NRG's price history begins at its relisting after bankruptcy (December 2003).

---

## 6. Pre-registered pie design

Written on 2026-12-22, before any backtest of these rules. Nothing below may be tuned after results are seen. Any change is a new, logged trial.

### 6.1 Rules

```text
AI-INFRASTRUCTURE PIE: PRE-REGISTERED RULES (research/13, 2026-12-22)

LAYERS (codes used below)
  L1  Compute silicon: GPUs, custom ASICs, network silicon
  L2  Foundry and packaging
  L3  Semiconductor equipment
  L4  EDA and IP
  L5  Memory and storage
  L6  Networking, optics, connectors
  L7  Servers, racks, EMS
  L8  Electrical equipment, grid, electrical construction
  L9  Cooling and thermal
  L10 Power generation: nuclear, IPPs, uranium
  L11 Regulated utilities (ballast)
  L12 Data-centre REITs (ballast)
  L13 Materials and process inputs
  Candidate names per layer: table in research/13 §6.5. Exclusions: §6.4.

LAYER WEIGHTS (fixed; % of pie)
  Layer           L1  L2  L3  L4  L5  L6  L7  L8  L9  L10 L11 L12 L13
  CORE  weight    15  10  15  10   5  10   0  10   5   5  10   5   0  = 100
  CORE  names k    2   1   3   2   1   2   0   2   1   2   3   2   0  = 21
  BROAD weight    12   8  12   8   6  12   5  10   7   6   6   4   4  = 100
  BROAD names k    4   2   5   3   3   5   3   4   3   3   3   2   2  = 42

ELIGIBILITY at each rebalance date D (first trading day of January),
using only data dated before D:
  E1 Seasoning: at least 252 trading days of price history before D.
  E2 Size: market cap at the last close before D >= threshold, where
       threshold = base x (SPY close before D / SPY close on 2026-12-21);
       base = $25bn (CORE), $10bn (BROAD).
       Market cap = close x latest shares outstanding from a filing
       with filing date < D. For 20-F/40-F filers without local data,
       use the shares in the latest annual report filed before D.
  E3 Profitability: net income > 0 AND operating cash flow > 0 over the
       last four reported quarters (or the last fiscal year for 20-F
       filers), using filings with filing date < D.
  E4 Governance: no NT 10-K, NT 10-Q or NT 20-F filed in the 365 days
       before D (checked against EDGAR form types).
  E5 Not on the exclusion list (§6.4). The five platform names are
       excluded in every variant.

SELECTION within each layer
  CORE (T1): rank eligible candidates by market cap (as in E2); take the
       top k. Equal weight within the layer.
  BROAD (T2): rank eligible candidates by 12-1 month total return
       (close 21 trading days before D over close 252 trading days
       before D); take the top k. Equal weight within the layer.
  Fewer than k eligible: the layer's weight is split equally over the
       eligible names. None eligible: the layer's weight goes pro rata
       to the other layers.

CAPS (applied at each rebalance, after selection)
  Per name: 10% (CORE), 6% (BROAD). Excess goes pro rata to the other
       names in the same layer; if all are capped, pro rata to the
       other layers.
  Per layer: the fixed weights above (no other layer cap needed).

REBALANCE
  Annual: back to target weights on the first trading day of January,
  with the universe recomputed. Between rebalances, holdings drift.
  Deposits and dividends go to underweight holdings (the backtester's
  `drift` behaviour). Delisting or takeover: proceeds go pro rata to
  the remaining holdings.
  Engine note: the pie backtester holds a fixed list. Run each calendar
  year as a separate pie with that year's selection, or extend the
  engine. Either way, charge trading212_usd costs on the January trades.

WINDOWS AND BENCHMARKS
  Window A: first rebalance 2011-01-03, end 2026-12-21 (fundamentals
            from XBRL filings exist from 2009-10).
  Window B: fresh start 2022-01-03, end 2026-12-21.
  Window C (T4 and T8 only, stress test): 2000-01-03 to 2010-12-31,
            with E3 replaced by "positive 12-month price return OR
            listed > 5 years" if fundamentals are missing, and E4
            skipped.
  $10,000, trading212_usd, no top-ups (as in docs/STRATEGIES.md).
  Benchmarks (not trials): SPY, QQQ, SMH, SOXX, XLU and the user's AI
  Powerhouse pie (Dec 2026 weights).

TRIALS (8; all reported, none dropped)
  T1  CORE, named list, market-cap selection, annual.      <- MAIN
  T2  BROAD, named list, 12-1 momentum selection, annual.
  T3  CORE weights and k, but 12-1 momentum selection.
  T4  CORE weights and k, MECHANICAL universe: S&P 500 members on
      date D (sp500_history.csv), mapped by SIC code (§6.3), plus TSM
      and ASML for L2/L3; L12 dropped and its 5% added to L11.
  T5  T1 plus a bubble brake: at each January rebalance, compute the
      24-month total return of SMH net of SPY. If > 100%, cut L1-L5
      to half their target weight and add the freed weight to L11.
      Same test for an equal-weight basket of the T1 L8-L10 names
      (as selected that January) with the freed weight added to L11.
  T6  T1 with no ballast: L11 and L12 removed, other weights scaled up
      pro rata to 100.
  T7  T1 rebalanced monthly (last trading day) instead of annually.
  T8  Honest ETF baseline: 70% SMH + 30% XLU, annual January
      rebalance. (UCITS equivalents exist; see §7.)

PASS BAR (decided now)
  P1 Reliability: in BOTH windows A and B, max drawdown at least 10
     points shallower than the AI Powerhouse pie, and worst calendar
     year at least 10 points better.
  P2 Promise: in BOTH windows, CAGR at least SPY + 3 points.
  P3 Worth the effort: Sharpe at least 0.10 above T8 in window A.
     If P1 and P2 pass but P3 fails, recommend T8 (two UCITS ETFs)
     over a stock pie.
  P4 Report, do not gate: top-3 share of gain, per-layer contribution,
     turnover, costs, and the T1-minus-T4 gap as a hindsight estimate.
  Trial count: equity family N = 13 (reports/trials.json) + 8 = 21.
  Report the deflated Sharpe at N = 21.

LIVE USE (January 2027 onward)
  Apply E1-E5 and the selection rule each January with that day's data.
  Do not override the rule for news, except E4, which already acts on
  late filings. Under E4, NVDA is ineligible on 2027-01-04 (NT 10-Q
  filed 2026-12-04).
```

### 6.2 Why these choices

- **Fixed layer weights instead of market-cap weights.** Market-cap weighting would put roughly 30–40% in NVDA, AVGO and TSM alone, which is the concentration the user wants to get away from. The weights tilt toward concentrated layers (Hoberg and Phillips), with 55% in semis in the core version. The core version has no servers, optics or materials, because those are the competitive layers.
- **Market cap selection in the core version.** It picks the incumbents in each layer, and those are the oligopolists. Momentum selection (T2, T3) picks last year's winners, which Greenwood, Shleifer and You link to crash risk after big run-ups. Momentum still has evidence behind it (Moskowitz and Grinblatt), so both are tested.
- **Seasoning of one year and a size floor.** They keep out IPOs and SPACs at peak attention (Ben-David et al.; Greenwood, Shleifer and You on young firms and issuance). They make CoreWeave-style 2025 IPOs, SK hynix ADRs (listed July 2026) and Qnity (November 2025) wait.
- **Profitability.** It removes pre-revenue nuclear, quantum and fuel-cell names without naming them. In some years it also removes Intel, Bloom, Lumentum or Vertiv. That is intended: a "reliable" pie should not hold loss-makers.
- **Late-filing screen.** Accounting and governance failures are a recurring way that hardware names blow up: Super Micro in 2017–19 and 2024, Nortel's restatements in 2004–07, Nvidia in late 2026. NT filings are dated and public, so the screen needs no hindsight.
- **Annual rebalance.** Trading 212 pies drift. One January rebalance a year keeps FX costs low (0.15% each way on the traded amount) and keeps the user's effort low. T7 checks whether monthly rebalancing is worth its cost.
- **The bubble brake (T5) is a test, not the main rule.** Greenwood, Shleifer and You show that crash probability rises but average returns do not fall, so a brake may cost as much as it saves.

### 6.3 SIC map for T4 (mechanical universe)

| Layer | SEC SIC codes (S&P 500 members on date D) |
|---|---|
| L1+L2 compute and foundry | 3674 (semiconductors); TSM added by name |
| L3 equipment | 3559, 3825, 3827; ASML added by name |
| L4 EDA | none by SIC (7372 is all software). Use SNPS and CDNS while they are S&P 500 members (both since 2017); otherwise L4 weight goes to L3 |
| L5 memory and storage | 3572 |
| L6 networking, optics, connectors | 3576, 3661, 3663, 3669, 3678, 3357 |
| L8 electrical equipment and construction | 3590, 3600, 3612, 3613, 3620, 3670, 1731 |
| L9 cooling | 3585, 3822, 3679 |
| L10 generation | 4911 or 4991 companies that are IPPs. Mechanical proxy: 4911/4931 members NOT in the L11 list. Simpler: CEG, VST, NRG while members |
| L11 regulated utilities | all other 4911 and 4931 members |

Exclude AAPL (3571 is not mapped, so it drops out anyway), MSFT, AMZN, GOOG, GOOGL, META and TSLA by name. SIC noise is accepted as part of the test: 3674 includes FSLR, ENPH and analogue chip makers, 3825 includes Veralto and 3600 includes Otis. That noise is what a mechanical rule costs.

### 6.4 Exclusions

| Name(s) | Reason |
|---|---|
| MSFT, AMZN, AAPL, GOOG/GOOGL, META | User's rule. They are the customers, so their capex risk is already in every layer. |
| TSLA, ORCL | Platform or customer side. Oracle's capex is debt-funded, and it buys AI capacity rather than supplying it. |
| CoreWeave (CRWV), Nebius (NBIS), other neoclouds | Customer side; debt-financed GPU leasing; recent IPOs. |
| Bitcoin miners turning into AI hosts (IREN, CIFR, WULF, CORZ) | Unprofitable or erratic profits, high leverage, single-customer leases. |
| Small modular reactor and advanced nuclear developers (OKLO, SMR, NNE) | Pre-revenue, losses, no licensed commercial plant. E3 excludes them anyway; listed here so nobody adds them by hand. |
| Quantum computing (IONQ, RGTI, QBTS) | Not infrastructure for today's AI; unprofitable. |
| Fuel cells other than via the rule (PLUG, FCEL) | Persistent losses. Bloom (BE) stays a candidate and E3 decides. |
| Leveraged or single-stock ETPs (SOXL, NVDL, etc.) | Daily-reset volatility drag (research/05). |
| Chinese AI and chip names (SMIC, Cambricon, InnoLight, Eoptolink) | Not US-listed or not on Trading 212; sanctions risk. |
| OTC ADRs (Tokyo Electron, Shin-Etsu, Siemens Energy, Schneider, ABB, Hitachi) | Thin OTC liquidity; mostly not offered on Trading 212. |

### 6.5 Candidate universe

"Listed" is the first US trading date that counts (local price file or IPO). "Known as AI play" is my approximate date for when the market widely treated the name as an AI-infrastructure stock (big re-rating, S&P 500 entry, or a hyperscaler deal). It is there so the quant can judge hindsight. Rows marked * have no local price file yet: fetch with `qbot download --tickers`.

| Ticker | Layer | Listed (US) | Known as AI play | Why it is here | Main risk |
|---|---|---|---|---|---|
| NVDA | L1 | 1999-01 | 2016 (data-centre GPUs); mass awareness May 2023 | Dominant accelerator and networking stack | Customer concentration; CEO exit and NT 10-Q (Nov–Dec 2026); export rules |
| AVGO | L1 | 2009-08 | 2023–24 (custom ASICs) | Custom ASICs (TPU) and Ethernet switch silicon | Customer concentration; VMware debt |
| AMD | L1 | 1999-01 | Dec 2023 (MI300) | Second GPU source; server CPUs | Execution against NVDA; China rules |
| MRVL | L1 | 2000-06 | 2023–24 | Custom ASICs, electro-optics DSPs | Losses in some years (E3); 2016 late filing |
| CRDO* | L1/L6 | 2022-01 | 2024 | Active electrical cables, SerDes | Small; one or two large customers |
| ALAB* | L1/L6 | 2024-03 | 2024 (IPO) | PCIe/CXL retimers and switches | Recent IPO; NVDA platform risk |
| TSM | L2 | 1997-10 (ADR) | 2023 | 74% of foundry revenue; CoWoS packaging | Taiwan; 21% dividend withholding |
| ASX* | L2 | 2000 (ASE ADR) | 2024 | Outsourced assembly and test | Taiwan; cyclical |
| AMKR* | L2 | 1998-05 | 2024 | US-listed advanced packaging | Low margins; cyclical |
| INTC | L2 | 1999-01 | n/a | Foundry ambition | Losses (E3 excludes while loss-making) |
| ASML | L3 | 1995 (NASDAQ) | 2023 | Only EUV maker | China rules; Dutch export policy |
| AMAT | L3 | 1999-01 | 2023 | Broadest equipment maker | China share; memory capex cuts |
| LRCX | L3 | 1999-01 | 2023–24 (HBM, etch) | Etch and deposition; memory exposure | Memory cycle |
| KLAC | L3 | 1999-01 | 2023 | Process control near-monopoly | China share |
| TER | L3 | 1999-01 | 2025 (GPU/HBM test) | Test equipment | Cyclical, robotics drag |
| ONTO* | L3 | 2019-10 (merger) | 2024 | Advanced-packaging inspection | Small; cyclical |
| MKSI* | L3 | 1999-03 | n/a | Subsystems, lasers | Debt; cyclical |
| SNPS | L4 | 1999-01 | 2023 | EDA leader; Ansys added 2025 | Valuation; China |
| CDNS | L4 | 1999-01 | 2023 | EDA; system simulation | Valuation |
| ARM* | L4 | 2023-09 | 2023 (IPO) | CPU IP in data-centre CPUs | Valuation (−61% from June 2026 high); SoftBank overhang |
| MU | L5 | 1999-01 | 2023–24 (HBM) | Only US HBM maker | Memory cycle (−98% from peak in history) |
| SKHY* | L5 | 2026-07 | 2023 (Korea listing) | HBM leader | Seasoning until July 2027; Korea |
| SNDK | L5 | 2025-02 | 2025 | NAND for AI storage | Spin-off; −75% in 2026H2 |
| WDC | L5 | 1999-01 | 2025 | HDD for AI data | Cycle |
| STX | L5 | 2002-12 | 2025 | HDD for AI data | Cycle; leverage |
| ANET | L6 | 2014-06 | 2023 | AI Ethernet switching | Two customers = 42% of revenue |
| CSCO | L6 | 1999-01 | 2025 | Networking incumbent | Slow growth |
| APH | L6 | 1999-01 | 2024 | Connectors and cable assemblies | Diversified (a plus); valuation |
| GLW | L6 | 1999-01 | 2024–25 | Fibre and connectivity | −99% in 2000–02; 2026H2 −63% |
| CIEN | L6 | 1999-01 | 2025 | Optical transport, data-centre interconnect | Never regained its 2000 peak |
| COHR | L6 | 1999-01 (II-VI) | 2024 | Optical transceivers, lasers | Debt; Chinese competition |
| LITE | L6 | 2015-07 | 2025 | Lasers, optical modules | Losses in some years (E3) |
| FN* | L6 | 2010-06 | 2024 | Optical contract manufacturing | One large customer (NVDA) |
| DELL | L7 | 2018-12 (Class C) | 2024 | AI servers | Thin margins; customer concentration |
| SMCI | L7 | 2007-03 | 2023 | AI servers, liquid-cooled racks | Governance (E4); margins |
| HPE | L7 | 2015-10 | 2024 | Servers, Juniper networking | Low growth |
| CLS* | L7 | 1998-06 | 2024 | EMS for hyperscaler switches and servers | Customer concentration |
| JBL | L7 | 1999-01 | 2024 | EMS, data-centre infrastructure | Low margins |
| FLEX | L7 | 1999-01 | 2025 | EMS, power and cooling products | Low margins |
| ETN | L8 | 1999-01 | 2023 | Switchgear, UPS, power distribution | Priced as AI (0.79 correlation with SMH) |
| GEV | L8 | 2024-04 | 2024 (spin-off) | Gas turbines (sold out about to 2030), grid | Short history; turbine-cycle precedent |
| HUBB | L8 | 1999-01 | 2024 | Grid and utility components | Utility capex cycle |
| PWR | L8 | 1999-01 | 2024 | Grid construction | −97% in 2000–02 |
| EME | L8 | 1999-01 | 2024 | Electrical and mechanical contractor | Project risk |
| FIX | L8 | 1999-01 | 2024 | Mechanical and electrical contractor | Project risk |
| NVT* | L8/L9 | 2018-05 | 2024 | Enclosures, liquid-cooling manifolds | Smaller |
| VRT | L9 | 2020-02 | 2023 | Power and thermal for data centres | 0.75 correlation with SMH; −70% in 2022 |
| TT | L9 | 1999-01 | 2024 | Chillers | HVAC cycle |
| JCI | L9 | 1999-01 | 2025 | Building cooling and controls | Restructuring |
| CARR | L9 | 2020-04 | 2025 | HVAC, data-centre cooling | Residential HVAC drag |
| LII | L9 | 1999-07 | n/a | HVAC | Mostly residential |
| MOD* | L9 | 1999-01 | 2024 | Data-centre cooling | Small; auto legacy |
| CEG | L10 | 2022-02 | 2024 (MSFT TMI deal, Sep 2024) | Largest US nuclear fleet | Merchant prices; FERC co-location rules |
| VST | L10 | 2016-10 | 2024 (S&P 500 May 2024) | Nuclear and gas, Texas | Merchant prices; leverage |
| NRG | L10 | 2003-12 | 2024 | Gas and retail power | Bankruptcy history (2003) |
| TLN* | L10 | 2024-07 (Nasdaq) | 2024 (AWS deal, Mar 2024) | Susquehanna nuclear | Single-site concentration |
| CCJ* | L10 | 1996 (NYSE) | 2024 | Uranium, Westinghouse stake | Uranium price; Canadian withholding |
| BE | L10 | 2018-07 | 2024–25 | On-site fuel cells for data centres | Losses in most years (E3) |
| SO, DUK, NEE, AEP, D, ETR, XEL | L11 | 1999-01 | 2024 (load-growth guidance) | Rate-base growth from data-centre load | Rates; regulators |
| EQIX | L12 | 2000-08 | n/a | Interconnection data centres | Rates |
| DLR | L12 | 2004-10 | 2024 | Hyperscale leasing | Rates; tenant concentration |
| IRM | L12 | 1999-01 | 2024 | Partly data centres | Mostly records storage |
| ENTG* | L13 | 2000-07 | n/a | Filters, high-purity chemicals | Leverage; cyclical |
| LIN | L13 | 2018-10 (merged listing) | n/a | Ultra-pure industrial gases | Mostly non-AI |
| Q | L13 | 2025-11 | 2025 | Semiconductor materials (ex-DuPont) | Seasoning until Nov 2026 |
| APD | L13 | 1999-01 | n/a | Industrial gases | Project write-downs 2025 |

My expectation for T1 in January 2027, before any run: L1 AVGO and AMD (NVDA out under E4); L2 TSM; L3 ASML, AMAT, LRCX or KLAC; L4 SNPS, CDNS; L5 MU; L6 CSCO, ANET or APH; L8 ETN, GEV; L9 one of TT or VRT; L10 CEG, VST; L11 NEE, SO, DUK; L12 EQIX, DLR. The quant's January 2027 run decides, not this list.

---

## 7. Trading 212 practicalities for an EU investor

- **FX fee.** 0.15% on every conversion, at the interbank rate. No FX fee on incoming dividends. [full text, Trading 212 UK costs disclosure] The pie backtester already charges 15 bp on buys and sells.
- **Regulatory fees.** The same disclosure lists the SEC fee (0.0008% of sale value) and the FINRA fee ($0.000166 per share sold) as charged on US share sales. That is the UK entity's document. NOTES.md lists confirmation of whether these pass through as an open item, and this points to yes, at least for UK clients. The EU entity's document was not checked.
- **US dividend withholding.** 30% without a W-8BEN and 15% with one for residents of most EU treaty countries. Trading 212 requires the form before you can buy US shares. [secondary, forum posts quoting the help centre; the disclosure says only "depends on your circumstances"] Other countries' rules apply to non-US companies:
  - TSM: Taiwan, 21%;
  - ASML: the Netherlands, 15%;
  - CCJ: Canada, 25%, or 15% with treaty relief;
  - ETN, TT, JCI and LIN are Irish plcs and can carry Irish dividend withholding.

  Most chip names yield under 1%, so withholding mostly matters for the utilities and REITs (3–4% yields).
- **ADR fees.** The depositary charges them on TSM, ASML and ASX, deducted from dividends or charged to the account. They are not charged by Trading 212. [full text, same disclosure]
- **Pie limits.** At most 50 slices. The broad version has 42 names.
- **Availability.** I could not query Trading 212's instrument list (the page returned 403). Most US-listed names and large ADRs in §6.5 are normally available. Check SKHY, ASX, TLN, ONTO and NVT in the app before relying on them.
- **UCITS ETFs as the honest baseline.** These are the products an EU investor can buy with a KID:

| ETF | ISIN | TER | Notes | Marker |
|---|---|---|---|---|
| VanEck Semiconductor UCITS | IE00BMC38736 | 0.35% | About 25 US-listed names, capped; same index family as SMH | [secondary, justETF] |
| iShares MSCI Global Semiconductors UCITS (Acc) | IE000I8KRLL9 | 0.35% | About 80 global names | [secondary, justETF] |
| Amundi MSCI Semiconductors | n/a | not confirmed | Same MSCI index as iShares | [secondary] |
| Amundi Global Memory Chips UCITS | LU2023678282 | 0.45% | Memory only | [secondary] |
| iShares AI Infrastructure UCITS (Acc) | n/a | 0.35% | Thematic, launched 2024–25 | [secondary] |
| Xtrackers WIRE (electrification, smart grid) | n/a | 0.35% | Power equipment | [secondary] |
| VanEck PIKA (electrification) | n/a | 0.55% | | [secondary] |
| First Trust GRID (smart grid) | n/a | 0.63% | | [secondary] |
| Boreas S&P AI Data, Power & Infrastructure | n/a | 0.49% | Small | [secondary] |
| Defiance AIPO (AI and power infrastructure) | IE000WUTBLT5 | 0.69% | About €54m | [secondary] |

A US utilities sector UCITS ETF can stand in for XLU in T8. I did not check one's TER in this session.

In terms of Ben-David et al., the thematic AI-infrastructure ETFs in this list are 2024–26 launches at peak attention. The two broad semiconductor ETFs cover the same exposure with a longer index history. If T8 wins on P3, the simplest implementation is VanEck Semiconductor UCITS plus a utilities UCITS ETF, rebalanced every January.

---

## 8. What is still open

- The backtest itself (§6). Expect the quant to need a per-year loop, because `pie` holds a fixed list.
- T4 needs a SIC lookup for every historical S&P 500 member, and `data/fundamentals` covers about 694 tickers. Members with no file drop out, and that should be reported.
- E3 for ADRs (TSM, ASML, ASX, ARM, SKHY): local fundamentals cover EDGAR XBRL filers only. TSMC and ASML were profitable in every year of window A, from their annual reports. That is general knowledge, not checked in this session, and is safe to hard-code with a note.
- E4 needs EDGAR form-type history (NT 10-K, NT 10-Q, NT 20-F) by CIK. Known events: SMCI (2017–19, 2024) and MRVL (2016) from memory, not checked in this session, and NVDA (December 2026, checked). The quant should pull the full list mechanically rather than rely on mine.
- Nvidia's governance situation is unresolved as of this writing: there is an interim CEO, the board investigation continues, and a 10-Q for the quarter to 25 October 2026 appears on EDGAR. E4 handles it mechanically for January 2027.
- I did not open the published Bessembinder paper, the McKinsey report or the Moskowitz–Grinblatt full text. Their figures are marked accordingly.

---

## 9. Sources

Markers say what I actually opened in this session.

**Papers**
- Ben-David, I., Franzoni, F., Kim, B. & Moussawi, R. (2023). Competition for Attention in the ETF Space. *Review of Financial Studies* 36(3), 987–1042. doi:10.1093/rfs/hhac048. [full text] (author-hosted copy via gwern.net)
- Greenwood, R., Shleifer, A. & You, Y. (2019). Bubbles for Fama. *Journal of Financial Economics* 131(1), 20–43. [full text of the November 2016 working-paper version, research.njit.edu]
- Hoberg, G. & Phillips, G. (2010). Real and Financial Industry Booms and Busts. *Journal of Finance* 65(1), 45–86. NBER w14290. [abstract]
- Moskowitz, T. & Grinblatt, M. (1999). Do Industries Explain Momentum? *Journal of Finance* 54(4), 1249–1290. [abstract]
- Bessembinder, H. (2018). Do stocks outperform Treasury bills? *Journal of Financial Economics* 129(3), 440–457. [secondary: W.P. Carey one-page summary and search snippets]
- Couper, E., Hejkal, J. & Wolman, A. (2003). Boom and Bust in Telecommunications. Federal Reserve Bank of Richmond *Economic Quarterly* 89(4), 1–24. [full text]
- Pástor, Ľ. & Veronesi, P. (2009). Technological Revolutions and Stock Prices. *American Economic Review* 99(4), 1451–1483. [abstract]
- Odlyzko, A. (2010). Collective hallucinations and inefficient markets: The British Railway Mania of the 1840s. [abstract]; Campbell, G. (2010), railway mania rebuttal. [abstract]
- Tan, H. & Mathews, J. (2010). Identification and analysis of industry cycles. *Journal of Business Research* 63(5), 454–462. [abstract]
- Grundy & Martin (2001); Hoberg & Phillips (2018), text-based industry momentum. [secondary]

**Industry, company and market data**
- Local `data/prices` (dividend-adjusted closes to 2026-12-21), `data/raw/sp500_history.csv`, `data/fundamentals/*.json` (SIC codes). Our calculations: drawdowns (§2), correlations (§4.2), two-year run-ups (§3.2), recovery dates (§3.6).
- NVIDIA Form 10-Q for the quarter ended 25 October 2026, SEC EDGAR. [full text, partly truncated]
- Arista Networks 2025 Form 10-K, XBRL note R9 (customer concentration). [secondary: search snippet of the SEC page]
- Dell'Oro Group, "Data Center Capex Surges 57 Percent in 2025…", 17 March 2026. [full text]
- Data Center Frontier, "From Silicon to Cooling: Dell'Oro Maps the AI Data Center Buildout". [full text]
- McKinsey, "The cost of compute: a $7 trillion race to scale data centers" (April 2025), and the October 2025 follow-up. [secondary: the site returned 503, figures from search snippets]
- Hyperscaler 2026 capex: American Compute tracker (December 2026), Yahoo Finance and Tom's Hardware (spring 2026). [secondary]
- TrendForce foundry ranking, 3Q26 (via TechPowerUp, Focus Taiwan, Taipei Times). [secondary]
- Counterpoint HBM shares, 3Q26 (via Korea Times). [secondary]
- TrendForce EDA shares 2024; EDA export curbs May–July 2025 (CNBC/NBC, SCMP, Tom's Hardware). [secondary]
- ASML China share of system sales (TechWireAsia, Motley Fool, SCMP, The Next Web). [secondary]
- Wood Mackenzie transformer lead times and deficits (via Power Magazine, EEPower). [secondary]
- GE Vernova backlog and slot reservations (company webcast transcript listing; Motley Fool, Industrial Info). [secondary]
- LBNL 2024 United States Data Center Energy Usage Report (DOE and Berkeley Lab releases). [secondary]
- SIA: global semiconductor sales −12% in 2019 and −8.2% in 2023; WSTS forecasts. [secondary]
- SOX history: 24/7 Wall St. (30 November 2026), Fortune (2 August 2026), Synovus (February 2023), quantflowlab. [secondary for all except the 24/7 Wall St. and Fortune articles, which I opened: full text]
- Nvidia CEO resignation, 12 November 2026 (TechCrunch and others); NT 10-Q of 4 December 2026 (24/7 Wall St., Finimize, investingLive); 16 November 2026 export rule and market moves (Kavi Market Brief, full text; other outlets secondary).
- Telecom-era drawdowns of JDSU and Nortel (Light Reading, Maclean's, CNN Money, Trefis). [secondary]
- Merchant-power bust 2001–03 (Fortune December 2002; ENR; Natural Gas Intelligence). [secondary]
- SK hynix ADR listing, July 2026 (Reuters via NST, Korea Times, Sedaily). [secondary]
- Constellation, Talen and Vistra power deals (Utility Dive, S&P Global, Power Engineering). [secondary]

**Trading 212 and ETFs**
- Trading 212 UK Ltd, Costs and Charges Disclosure (EN). [full text]
- Trading 212 community threads on the W-8BEN and the FX fee. [secondary]
- justETF semiconductor and AI ETF comparisons; Brokerchooser; ETF Stream (WIRE, PIKA, GRID, AIPO). [secondary]
