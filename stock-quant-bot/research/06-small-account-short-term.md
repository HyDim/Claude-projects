# 06: A short-term strategy for a €100 account (EU retail)

*Researcher notes, compiled 2026-12-21. Prices through the close of 18 December 2026. Fees change often: every fee has a source and a check date, and anything I could not confirm on a primary page is marked **[unverified]**. The user's country is unknown, so tax notes are brief and per-country. This is not tax, legal or investment advice.*

Scratch code and raw outputs (not part of the repo): `/tmp/claude-0/s/245975284587/scratchpad/research-small/` (`code/lib.py` simulator, `code/run*.py` experiments, `PREREGISTRATION.md` written before any backtest, `out_main.md` full result grid).

---

## 1. The question

A European retail investor has **€100**, wants **short holding periods (days to a few weeks)** and wants the bot to place the trades. What actually works at that size after every cost, and what can €100 honestly be expected to make?

**Short answer.**

- **Short-term trading at €100 loses to buy-and-hold.** That holds even before fees for every rule I tested in euro terms, and it is ruinous at any broker that charges about €1 per order.
- The one short-horizon effect with solid post-publication evidence is **index short-term mean reversion (Connors RSI(2))**. It still earns about +0.4% per trade on the S&P 500 (t = 3.35 on 149 trades since 2009). But it is invested only about 11% of the time, so it makes far less money than simply holding.
- At a zero-commission broker it earned **€2.2 to €2.4 a year** on €100 (SXR8, 2014–2026). Holding the same ETF earned **€14.8 a year**.
- At €1 per order the same rule **loses about €14 a year** and wipes out the account within a few years.
- **Recommendation:** buy and hold an EUR-quoted S&P 500 UCITS ETF at a zero-commission broker, and add money monthly. The contribution rate matters far more than any strategy at this size.
- If the user still wants a short-term bot, §9 gives a pre-registered RSI(2) sleeve to **paper-trade first**, with kill criteria. On the evidence here its expected excess return over holding is zero or negative.

---

## 2. What €100 can realistically make

| Scenario | Annual € on €100 | Source |
|---|---|---|
| S&P 500 UCITS (SXR8) buy-and-hold, 2014–2026, in EUR | **+€14.8/yr** (14.8% CAGR, worst drawdown −34%) | my replication, §6 |
| …but 2014–2026 was exceptional | S&P 500 in USD +13.1%/yr. EUR/USD fell from 1.377 to 1.073, which added about 2 points a year for a euro investor | Yahoo `EURUSD=X` |
| Longer run, S&P 500 in EUR, 2004–2026 | +11.3%/yr, worst drawdown −51% | SPY ÷ EURUSD, my calculation |
| One-year outcomes for SXR8 (rolling, 2014–2026) | 5th percentile −4%, median +13%, 95th percentile +37%. Lost money in 10% of 12-month windows | my calculation |
| Planning assumption (equity premium, not a forecast) | about €5–8/yr nominal, with years of −30% to −50% possible | — |
| Best short-term rule tested, zero commission | **+€2 to €5/yr** (§6.2) | my replication |
| Same rules at €1/order (Trade Republic, Scalable FREE, Revolut outside the free allowance) | **−€8 to −€31/yr**; the account is ground down within a few years | §6.2 |

**What actually moves the result at this size is money added, not strategy.** At 7%/yr for 10 years:

| Plan | Invested | Ends at |
|---|---|---|
| €100 alone | €100 | €201 |
| €100 + €25/month | €3,100 | €4,528 |
| €100 + €100/month | €12,100 | €17,509 |

A perfect strategy that added 2 percentage points a year to €100 would earn €2 a year. A €25 monthly savings plan, which is free at Trade Republic, Scalable and Trading 212, adds €300 a year of capital.

---

## 3. Why tiny accounts are different

1. **Fixed per-order fees dominate.** €1 on a €100 order is 100 bp per side, so 2% per round trip. Short-horizon equity edges are about 0.2–0.6% per trade gross (§6), so a €1 fee alone is 3–10× the edge. IBKR's €1.25 minimum on Xetra is worse (§4).
2. **Share prices are too big without fractions.** SXR8 costs €741 a share and CSPX $793, so €100 cannot buy one share. Fractional trading fixes this, but **IBKR does not support fractional orders through its API**. The only whole-share route is a low-priced share class: SPDR's SPYL is about €17, so €100 buys 5 shares with €15 left in cash.
3. **FX on every round trip.** Buying a USD line (CSPX on LSE) from a EUR account costs 0.15% per conversion at Trading 212, 0.35% at Lightyear and about 0.75% at eToro **[third-party]**. That is 30–150 bp per round trip, which kills any short-term rule (§6.3). **Fix: trade the EUR line on Xetra (SXR8, SPYL or VUAA).** The fund's USD exposure is unchanged, but no conversion fee is charged.
4. **UCITS ETF spreads and trading hours.** A US-equity UCITS ETF on Xetra is quoted by market makers who hedge in US instruments.
   - Spreads are tightest while the US cash market is open (15:30–17:30 CET) and wider at the 09:00 Xetra open, when they price off futures.
   - Deutsche Börse's published Xetra Liquidity Measure for the iShares Core DAX ETF is 2.7 bp round trip for a €100,000 order ([Xetra XLM page](https://www.cashmarket.deutsche-boerse.com/cash-en/trading/etfs-etps/xetra-liquidity-measure-etfs)). It lists no S&P 500 fund. Deutsche Börse's ETF whitepaper puts the average ETP spread at 23 bp in 2022 ([whitepaper](https://www.eurexchange.com/resource/blob/3776464/22e196c5f1f28a7835298cc8507ea975/data/etf-whitepaper.pdf)).
   - I could not find a published SXR8-specific spread, so I model **5 bp half-spread + 2 bp slippage per side** and stress it to 25 bp (§6.4).
   - Neo-brokers often route to a single venue (Lang & Schwarz, gettex, or their own systematic internaliser). Trading 212 says it routes "via its own Systematic Internaliser", where "Market Orders will be executed on the next price update", and that it applies no additional spread ([T212 EU order execution policy](https://www.trading212.com/legal-documentation/t212-de/common/Order-Execution-Policy_EN.pdf)).
5. **Taxes per trade.** These matter in a few countries:
   - Belgium's TOB is 0.12% / 0.35% / 1.32% per ETF transaction, depending on fund type and registration ([Curvo](https://curvo.eu/article/how-to-calculate-the-belgian-transaction-tax-of-an-etf), [Test-Aankoop](https://www.test-aankoop.be/invest/beleggen/fiscaliteit-and-rechten/dossiers/beurstaks-tob/beurstaks-etf-tob-belgie)). At 0.12% a side, a Belgian resident pays 24 bp per round trip, more than the RSI(2) edge after spread.
   - The French FTT (0.4%) and UK stamp duty apply to French and UK single stocks, not to Irish UCITS ETFs ([T212 fees page](https://helpcentre.trading212.com/hc/en-us/articles/11471996799517-What-are-the-fees-in-the-Invest-and-ISAs)).
6. **Minimum order sizes.** Trading 212 and Bitpanda allow orders from €1 ([Finder T212 review](https://finder.com/uk/trading-212-review), [Bitpanda Stocks](https://www.bitpanda.com/en-de/invest/bitpanda-stocks)). Savings plans start at €1 (Scalable) or €10 (Trade Republic, from its price list). None of these minimums binds at €100. The per-order fee is what binds.

---

## 4. Brokers and instruments (checked 2026-12-21)

**PRIIPs.** EU retail clients generally cannot buy US-domiciled ETFs (SPY, VOO), so the instrument must be a UCITS ETF or single stocks. IBKR's FAQ says this; the page blocked automated fetch, and research file 04 §8.1 covers it.

| Broker | Per-order fee (EU ETF, €100 order) | FX | Fractional | Public trading API | Notes / source |
|---|---|---|---|---|---|
| **Trading 212** (Invest, EUR base) | **€0** | 0.15% only when the instrument currency differs from the account currency. **€0 on SXR8 (EUR)** | Yes, from €1 | **Yes, beta.** Invest and Stocks ISA accounts only. Live and demo servers. Basic-auth API keys with optional IP restriction. Market, limit, stop and stop-limit endpoints. Market orders limited to 50 requests/min, limit orders 1 per 2 s. **"Orders can be executed only in the primary account currency"; multi-currency accounts not supported.** The order endpoints are **not idempotent** ("Sending the same request multiple times may result in duplicate orders"). Quantity is in units; the docs' example uses −10.5, but fractional precision through the API is **[unverified: test in demo]**. | [fees](https://helpcentre.trading212.com/hc/en-us/articles/11471996799517-What-are-the-fees-in-the-Invest-and-ISAs), [API docs](https://docs.trading212.com/api.md), [limitations](https://docs.trading212.com/api/section/general-information/api-limitations), [market order](https://docs.trading212.com/api/orders/placemarketorder.md), [limit order](https://docs.trading212.com/api/orders/placelimitorder.md). Older community posts said live trading was market-only **[unverified for current version]**. |
| **Trade Republic** | **€1.00** "Abwicklungskostenpauschale" per trade. Savings plans free (€10–€10,000 per execution) | "Währungsumrechnungsentgelt 0 €" | Yes (savings plans) | **None official.** Unofficial reverse-engineered clients exist; using them risks breaching the terms of service | [Preis- und Leistungsverzeichnis v11.2025](https://assets.traderepublic.com/documents/DE/FURTHER_INFORMATION_PRICE_LIST_20251125091224.pdf). Third-party sites report €2 for a chosen venue (July 2026) **[unverified]**. |
| **Scalable Capital** | FREE: **€0.99** per trade (PRIME ETF *buys* ≥€250 free). PRIME+ (€4.99/month): €0 from €250, else €0.99. gettex/Xetra venue: €1.99 | not stated | Savings plans from €1 | **None found** | [cost overview](https://de.scalable.capital/en/trading-costs) |
| **IBKR Pro** (Ireland) | Xetra tiered **0.05%, min €1.25** + exchange/clearing fees. Fixed: min €3.00. Fractional orders: min €1.25 | 0.03% advertised **[from site banner]** | Yes in apps, **not via API**: "fractional trading is supported via FIX/CTCI but not via API" | Yes (TWS/Gateway, Client Portal) | [IBKR European commissions](https://www.interactivebrokers.ie/en/pricing/commissions-stocks-europe.php) (fetched with curl), [fractional API FAQ](https://www.interactivebrokers.com/support/faq/content/fractional-trading-available-api-84637087) (blocked WebFetch; wording from search snippet). At €100, €1.25 is 1.25% a side, and with whole shares only the bot needs SPYL. |
| **Revolut** (EU) | 1–10 commission-free trades/month by plan, then **max(0.25%, €1)** (Standard to Metal) or 0.12% (Ultra) | by plan | Yes | None for retail trading found | [Revolut help, DE](https://help.revolut.com/en-DE/help/wealth/order-execution-fees-and-limits/commission-free-trading-allowance/) (search snippet; page returned 403 to WebFetch) |
| **Lightyear** | EU ETFs: "No execution or custody fees". EUR stocks €1 | **0.35%** | yes **[not stated on pricing page]** | **Agentic Investing MCP**: an AI can *draft* orders, but each must be approved in the app within 15 minutes, so no autonomous bot | [pricing](https://lightyear.com/en-eu/pricing), [MCP](https://lightyear.com/en-eu/mcp.md) |
| **eToro** | ETFs: "zero commission". Stocks: "$1 or $2 may apply" | Varies by club level, about 0.75% EUR to USD **[third-party]** | Yes | **Yes**: public API, read+write keys on real accounts "in all other eligible countries" (not Singapore) | [fees](https://www.etoro.com/trading/fees/), [API help](https://www.etoro.com/help/investing-and-trading/does-etoro-offer-an-api/), [API portal](https://api-portal.etoro.com/). UCITS S&P 500 availability in the EU **[unverified]** |
| **Bitpanda Stocks** | €1 flat per trade, plus a spread that may be raised by up to 0.5% **[marketing page]** | — | Yes, from €1 | None found for stocks | **These are derivative contracts, not shares** ("not shares, but a contract", [Bitpanda](https://www.bitpanda.com/en-de/invest/bitpanda-stocks)). Avoid for a bot. |
| **Alpaca** (US broker) | $0 | International wire | Yes | Yes | Alpaca Europe passported to 29 EEA countries on 2026-07-07 via WealthKernel Spain (CNMV no. 328), but this is **infrastructure for partner apps** ([Alpaca blog](https://alpaca.markets/blog/alpaca-completes-eea-passporting-to-29-countries-expanding-access-to-regulated-investment-services-across-europe.md)). Direct individual accounts for EU residents: the country list is on [this page](https://alpaca.markets/support/countries-alpaca-is-available) **[contents not retrievable; unverified]**. Not practical for €100 (wire fees). |

**Instrument shortlist (S&P 500, EUR quote on Xetra, accumulating):**

| Ticker (Xetra) | Fund | ISIN | TER | Approx. price | Data used |
|---|---|---|---|---|---|
| **SXR8** | iShares Core S&P 500 UCITS ETF USD (Acc), €143bn | IE00B5BMR087 | 0.07% | €741 | 2010–2026. Clean open/high/low/volume only **from 2014**: in 2010–2013, 23–85% of days had open = close and zero volume |
| **SPYL** | State Street SPDR S&P 500 UCITS ETF USD Unhedged (Acc), launched 2023-10-31 | IE000XZSV718 | 0.03% | €17 | Only from 2023-11. Same index, so SXR8 stands in for it in tests |
| VUAA | Vanguard S&P 500 UCITS ETF (Acc) | IE00BFMXXD54 **[ISIN not re-checked today]** | 0.07% **[not re-checked]** | €133 | Only from 2024-12 on Yahoo `.DE` |

Fund details for SXR8 and SPYL are from justETF ([SXR8](https://www.justetf.com/en/etf-profile.html?isin=IE00B5BMR087), [SPYL](https://www.justetf.com/en/etf-profile.html?isin=IE000XZSV718)).

**Bottom line on brokers for a €100 bot:** **Trading 212 is the only option found that has zero commission, fractional shares, an EUR S&P 500 line with no FX, and a public API with real-money orders.** Its API is a non-idempotent beta, so the bot must reconcile positions before every order (see file 04 §8.7). IBKR works only with whole SPYL shares and pays €1.25 or more per order. eToro is a possible second, if a EUR-quoted UCITS S&P 500 ETF is available there.

**Taxes (country unknown; brief):**

- **Germany.** Abgeltungsteuer 25% + 5.5% Soli = **26.375%** (+ church tax), with a **€1,000 Sparer-Pauschbetrag** since 2023 ([Sparkasse](https://www.sparkasse.de/geld-leichter-verstehen/k/kurz-erklaert-sparer-pauschbetrag.html), [DKB](https://www.dkb.de/finanzwissen/sparerpauschbetrag)). Equity ETFs get a 30% Teilfreistellung (§20(1) InvStG; the statute page was unavailable at fetch time, so this is **[unverified today]**). Accumulating ETFs also pay a Vorabpauschale. At €100, gains are tax-free in practice. German brokers withhold; foreign brokers mean declaring on Anlage KAP. A flat tax means turnover adds no tax drag beyond lost deferral.
- **Netherlands.** Box 3 taxes a *deemed* return of 6% on "other assets" at 36%, with a €59,357 allowance in 2026 ([SRA](https://www.sra.nl/nieuws/007901/2026/01/box-3-percentages-vrijstellingen-en-bedragen-2026)), so trading frequency doesn't matter and €100 sits far below the allowance.
- **Belgium.** TOB on every trade (above), plus a new 10% capital-gains tax on financial assets from 2026-01-01 ([globallawexperts summary](https://globallawexperts.com/belgium-2026-how-etfs-index-funds-and-pooled-investments-are-taxed-practical-guide-for-hnwis/), third-party).
- **Ireland.** ETF exit tax 38% (41% before Budget 2026; 35% announced from 2027) plus **8-year deemed disposal** ([KPMG IE](https://kpmg.com/ie/en/insights/tax/finance-bill-2026/investment-funds-life-assurance.html), [Irish Times](https://www.irishtimes.com/your-money/2026/09/06/irelands-etf-investors-face-another-wait-for-deemed-disposal-reform/)).
- **Others** (Italy, Spain, France, Austria) apply roughly 19–30% flat rates **[not verified here]**. Check locally.

---

## 5. Short-horizon anomalies: evidence and post-publication status

McLean & Pontiff (2016, *JF* 71(1):5–32) studied 97 published predictors: "Portfolio returns are 26% lower out-of-sample and 58% lower post-publication", which they attribute about 32 points of to publication-informed trading ([abstract checked in full text](https://www.gwern.net/doc/economics/2016-mclean.pdf)). Sullivan, Timmermann & White (2001, *J. Econometrics* 105:249–286) show that once you account for the hundreds of calendar rules searched, calendar effects are no longer significant ([EconPapers](https://econpapers.repec.org/RePEc:eee:econom:v:105:y:2001:i:1:p:249-286)). Both should temper every row below.

| Effect | Original evidence (verified) | After publication | My test (§6) | Survives €100 costs? |
|---|---|---|---|---|
| **Index short-term mean reversion** (RSI(2) / negative daily autocorrelation) | **Connors (2008 book, *Short Term Trading Strategies That Work*)**: buy when RSI(2) < 10 and the price is above its 200-day SMA, exit above the 5-day SMA ([StockCharts](https://chartschool.stockcharts.com/table-of-contents/trading-strategies-and-models/trading-strategies/rsi-2), [CXO critique: "backtests without transaction costs or data mining corrections"](https://cxoadvisory.com/technical-trading/a-few-notes-on-short-term-trading-strategies-that-work)). **Baltussen, van Bekkum & Da (2019, *JFE* 132(1):26–48)**: across 20 indexes in 15 countries, serial dependence "switches to negative since the 2000s", linked to indexing (futures, ETFs). Trading against MAC(5) earns a Sharpe of 0.63 (0.67 for the S&P 500) after March 1999, but "requires frequent rebalancing… might not be exploitable to many investors after accounting for transaction costs" ([paper](https://academicweb.nd.edu/~zda/Indexing.pdf)) | **Still there.** ^GSPC RSI(2) trades: 1970–2008 avg +0.40% (t 4.8); **2009–2026 avg +0.43% (t 3.35)**. SPY lag-1 autocorrelation: −0.07 (2000s), −0.04 (2010s), **−0.15 (2020–26)**. ^GSPC 1970–89: +0.13 | SPY 2000–26 alpha +2.9%/yr (t 2.9) after 1.5 bp. **SXR8 (EUR) 2014–26 alpha +0.2% (t 0.1)** | Only at zero commission, and even then it earns less than holding because it is in the market only 11% of the time |
| **Cross-sectional short-term reversal** (stocks) | Jegadeesh (1990, *JF*), monthly; Lehmann (1990, *QJE*), weekly. Existence and horizons confirmed via citing papers; full texts not opened. **Nagel (2012, *RFS* 25(7):2005–2039)**: reversal returns are the returns to liquidity provision and are "highly predictable with the VIX" ([NBER w17653](https://www.nber.org/papers/W17653)) | Research file 01 §3: "does not survive trading costs" at institutional size (Frazzini, Israel & Moskowitz 2018; de Groot et al. 2012) | not tested (single stocks; €100 cannot diversify) | **No** |
| **Turn of the month** | Ariel (1987, *JFE* 18:161–174); Lakonishok & Smidt (1988, *RFS* 1(4):403–425), 90 years of Dow data. **McConnell & Xu (2008, *FAJ* 64(2):49–64)**, 1926–2005: the US equity premium was earned only in the 4-day window (last day to day +3), 0.15%/day value-weighted, in 31 of 35 countries ([RePEc](https://ideas.repec.org/a/taf/ufajxx/v64y2008i2p49-64.html)). **Etula, Rinne, Suominen & Vaittinen (2020, *RFS* 33(1):75–111)**: pension-fund cash needs create selling at T−8..T−4 and gains at T−3..T+3. S&P 500, July 1995–2013: T−3..T−1 +0.11%/day, T+1..T+3 +0.13%/day, vs +0.04% on average; CRSP VW T−3..T+3 = +77 bp per month ([open-access PDF](https://acris.aalto.fi/ws/portalfiles/portal/40965155/hhz054.pdf)) | Maberly & Waggoner (2000, Atlanta Fed WP) found it gone in S&P futures after 1990 ([IDEAS](https://ideas.repec.org/p/fip/fedawp/2000-11.html)). Mine: the **classic T..T+3 window is gone since 2006** (excess +0.014%/day, t 0.33). The **wider T−3..T+3 window persists but is weaker**: 2006–26 +0.073%/day (t 2.08); 2014–26, after Etula's sample, +0.048%/day (t 1.22) | SPY 2000–26 alpha +4.2%/yr (t 2.6), 2010–26 +3.2% (t 1.7). **SXR8 (EUR) 2014–26 alpha −0.1% (t −0.05)** | No |
| **Overnight vs intraday** | Cliff, Cooper & Gulen (2008, SSRN 1004081): the US equity premium 1993–2006 was earned overnight. Lou, Polk & Skouras (2019, *JFE* 134(1):192–213): the overnight and intraday components pull in opposite directions; momentum is earned overnight ([LSE](https://eprints.lse.ac.uk/87481)) | Pattern persists. SPY overnight +2.0/+3.4/+4.0 bp a day vs intraday −1.4/+2.0/+2.0 bp (2000s / 2010s / 2020s) | Buy close, sell open: +9.0%/yr gross 2010–26 → **+1.1% after 1.5 bp per side** (SPY). On SXR8 at 7 bp: **−23%/yr** | **No**: about 500 trades a year |
| **Pre-holiday** | Ariel (1990, *JF* 45(5):1611–1626): pre-holiday returns 9–14× normal ([RePEc](https://ideas.repec.org/a/bla/jfinan/v45y1990i5p1611-26.html)). Ko & Yang (2024, *CFR*): insignificant for large firms after 1990 | Mine (^GSPC): 1970–87 excess +0.25%/day (t 4.3); 1988–2005 +0.02% (t 0.3); 2006–26 +0.10% (t 1.5) | 4–9 trades a year, avg +0.07% after costs on SPY | No |
| **Day of week** | French (1980, *JFE* 8(1):55–69): negative Mondays | Mine, SPY 2000–26: Mon +4.6 bp (t 1.2). No weekday is reliably different; the Monday effect has reversed | — | Not a strategy |
| **Pre-FOMC drift** | Lucca & Moench (2015, *JF* 70(1):329–371), 1994–2011: about 49 bp in the 24 hours before scheduled FOMC announcements (49 bp via [VoxEU summary](https://cepr.org/index%2Ephp/voxeu/columns/predictable-movements-asset-prices-around-fomc-meetings)) | **Kurov, Wolfe & Gilbert (2021, *FRL* 40)**: "essentially disappeared after 2015" (sample to Dec 2019) ([RePEc](https://ideas.repec.org/a/eee/finlet/v40y2021ics1544612320315956.html)) | not replicated (needs FOMC dates; already EXCLUDE in file 01) | No: 8 trades a year, effect gone |
| **Short-term time-series momentum** (index above its 21-day level) | Moskowitz, Ooi & Pedersen (2012) work at 1–12 months on diversified futures (file 01). On a single index at daily frequency it's a drawdown filter | — | SPY 2000–26 alpha +0.1% (t 0.07); SXR8 +2.0% (t 0.9) | Not reliably |

**Why mean reversion is the only one worth keeping on the list.** It has a mechanism that is still active and growing: indexing and ETF arbitrage (Baltussen et al.), and liquidity provision paid more when the VIX is high (Nagel). It has 18 years of out-of-sample history since the 2008 book, with an unchanged per-trade edge. And it is the only effect whose post-2009 trade t-statistic (3.35) clears the Harvey–Liu–Zhu bar of t ≈ 3. Its weakness for this user is structural: it is in cash about 89% of the time, while the equity premium is earned on all days.

---

## 6. Replication

**Set-up.** All rules and parameters were fixed in `PREREGISTRATION.md` before the first backtest: 8 rules, published default parameters, no search.

- **Signal and fills.** The signal uses the close of day t. Two fill assumptions:
  - **close t** stands in for a market order a few minutes before the close or closing auction. It is slightly optimistic.
  - **open t+1** is conservative and is what the Rust engine's `Execution::Open` does.
- **Prices.** SPY uses dividend-adjusted open and close (local data). SXR8.DE (accumulating, EUR) comes from Yahoo's chart API.
- **Cash.** Earns T-bills for SPY and **0 for SXR8**. Euro deposit rates were ≤0 until 2022 and about 2–3.5% after, so this costs the timing rules up to about 0.3–0.7 points a year from 2023 onward.
- **Sharpe.** Annualised from daily returns, net of the risk-free rate for SPY.
- **Simulator check.** At zero cost it reproduces SPY buy-and-hold exactly (959.16 vs 959.16).

### 6.1 Main grid (selected rows; full grid in `out_main.md`)

**SPY (USD reference), 1.5 bp per side, no commission:**

| Rule | Period | Fill | Trades/yr | Win | Avg trade | CAGR | Sharpe | MaxDD | Time in market |
|---|---|---|---|---|---|---|---|---|---|
| R0 buy & hold | 2000–26 | — | 0 | — | — | +8.0% | 0.40 | −55% | 100% |
| R1 RSI(2) | 2000–26 | close t | 7.6 | 75% | +0.51% | +5.6% | 0.59 | −15% | 10% |
| R1 RSI(2) | 2000–26 | open t+1 | 7.6 | 73% | +0.41% | +4.9% | 0.48 | −15% | 10% |
| R2 TOM T−1..T+3 | 2000–26 | close t | 12.0 | 56% | +0.24% | +4.3% | 0.32 | −18% | 19% |
| R2b TOM T−4..T+3 | 2000–26 | close t | 12.0 | 63% | +0.58% | +8.3% | 0.61 | −17% | 33% |
| R2b TOM T−4..T+3 | 2000–26 | open t+1 | 12.0 | 65% | +0.48% | +7.0% | 0.51 | −18% | 33% |
| R3 overnight | 2000–26 | close→open | 252 | 52% | +0.00% | −0.6% | −0.17 | −55% | 100% |
| R4 pre-holiday | 2000–26 | close t | 9.2 | 57% | +0.07% | +2.5% | 0.20 | −6% | 4% |
| R5 TSMOM 21d | 2000–26 | close t | 11.1 | 39% | +0.34% | +4.0% | 0.24 | −38% | 64% |
| R6 RSI(2) or TOM | 2000–26 | close t | 16.4 | 63% | +0.37% | +7.4% | 0.58 | −21% | 27% |
| R0 buy & hold | 2010–26 | — | 0 | — | — | **+13.6%** | **0.74** | −34% | 100% |
| R1 RSI(2) | 2010–26 | close t | 8.6 | 72% | +0.45% | +5.2% | 0.57 | −15% | 12% |
| R1 RSI(2) | 2010–26 | open t+1 | 8.6 | 71% | +0.38% | +4.5% | 0.46 | −15% | 12% |
| R2 TOM T−1..T+3 | 2010–26 | close t | 12.0 | 58% | +0.27% | +4.3% | 0.42 | −14% | 19% |
| R2b TOM T−4..T+3 | 2010–26 | close t | 12.0 | 66% | +0.60% | +8.5% | **0.75** | −14% | 33% |
| R3 overnight | 2010–26 | close→open | 252 | 53% | +0.01% | +1.1% | 0.02 | −30% | 100% |
| R5 TSMOM 21d | 2010–26 | close t | 10.6 | 44% | +0.70% | +7.5% | 0.61 | −19% | 68% |
| R6 RSI(2) or TOM | 2010–26 | close t | 16.8 | 64% | +0.39% | +7.7% | 0.68 | −21% | 29% |

(SPY timing-rule CAGRs include T-bill interest while out of the market.)

**SXR8.DE (EUR, Xetra), 2014–2026, €100 start, Trading 212 preset (€0 commission, 0 FX, 7 bp per side), cash 0:**

| Rule | Fill | Trades/yr | Win | Avg trade | CAGR | Sharpe | MaxDD | Time in market | Gross CAGR |
|---|---|---|---|---|---|---|---|---|---|
| **R0 buy & hold** | — | 0 | — | — | **+14.8%** | **0.91** | −34% | 100% | +14.8% |
| R1 RSI(2) | close t | 8.3 | 70% | +0.29% | +2.4% | 0.38 | −11% | 11% | +3.6% |
| R1 RSI(2) | open t+1 | 8.3 | 67% | +0.28% | +2.2% | 0.37 | −13% | 11% | +3.4% |
| R2 TOM T−1..T+3 | close t | 12.0 | 58% | +0.12% | +1.5% | 0.23 | −19% | 19% | +3.2% |
| R2b TOM T−4..T+3 | close t | 12.0 | 59% | +0.39% | +4.6% | 0.51 | −19% | 33% | +6.3% |
| R2b TOM T−4..T+3 | open t+1 | 12.0 | 60% | +0.40% | +4.6% | 0.50 | −18% | 33% | +6.3% |
| R3 overnight | close→open | 254 | 44% | −0.10% | **−23.3%** | −2.08 | −97% | 100% | +9.5% |
| R4 pre-holiday | close t | 4.3 | 50% | −0.03% | −0.2% | −0.08 | −5% | 2% | +0.4% |
| R5 TSMOM 21d | close t | 11.8 | 41% | +0.72% | +8.2% | 0.78 | −19% | 66% | +10.0% |
| R6 RSI(2) or TOM | close t | 17.4 | 65% | +0.25% | +4.2% | 0.47 | −17% | 28% | +6.8% |

With closes only (usable from 2012), SXR8 2012–2026 gives the same ranking: B&H +15.4% (Sharpe 0.97), RSI(2) +2.9% (0.48), TOM-wide +5.1% (0.58), TSMOM +8.0% (0.78).

### 6.2 Euros per year on a constant €100 stake (SXR8 2014–2026, no compounding)

This is what the user would see on €100, holding the stake at €100. Buy-and-hold earned about **€14.8 a year**.

| Rule | Fill | Trades/yr | Avg trade after spread | €/yr, T212 (€0) | €/yr, €1/order | €/yr, IBKR (≈€1.35) | Break-even stake at €1/order |
|---|---|---|---|---|---|---|---|
| R1 RSI(2) | close t | 8.3 | +0.29% | **+2.4** | −14.2 | −20.1 | €684 |
| R1 RSI(2) | open t+1 | 8.3 | +0.28% | +2.3 | −14.3 | −20.2 | €716 |
| R2 TOM T−1..T+3 | close t | 12.0 | +0.12% | +1.5 | −22.6 | −31.1 | €1,651 |
| R2b TOM T−4..T+3 | close t | 12.0 | +0.39% | +4.7 | −19.4 | −27.8 | €511 |
| R3 overnight | open | 254 | −0.10% | −25.7 | −534 | −712 | never |
| R4 pre-holiday | open t+1 | 4.3 | +0.06% | +0.3 | −8.4 | −11.4 | €3,285 |
| R5 TSMOM 21d | close t | 11.8 | +0.72% | +8.6 | −15.1 | −23.3 | €276 |
| R6 RSI(2) or TOM | close t | 17.4 | +0.25% | +4.3 | −30.6 | −42.8 | €804 |

"Break-even stake" is the order size at which a €1 fee per side only *breaks even*. Beating buy-and-hold needs far more. Compounded, every €1/order and IBKR run reached a drawdown of −96% to −99% within the sample.

### 6.3 FX and spread sensitivity (SXR8 2014–2026, close fill, €0 commission)

| Rule | 0 bp | 3 bp | 7 bp (base) | 15 bp | 25 bp per side | USD line + T212 FX (22 bp) |
|---|---|---|---|---|---|---|
| R0 buy & hold | +14.8% / 0.91 | same | same | same | same | +14.8% |
| R1 RSI(2) | +3.6% / 0.56 | +3.0% / 0.49 | +2.4% / 0.38 | +1.0% / 0.18 | −0.7% / −0.07 | −0.2% |
| R2b TOM T−4..T+3 | +6.3% / 0.69 | +5.6% / 0.61 | +4.6% / 0.51 | +2.5% / 0.31 | +0.1% / 0.06 | +0.8% |
| R5 TSMOM 21d | +10.0% / 0.93 | +9.2% / 0.87 | +8.2% / 0.78 | +6.2% / 0.61 | +3.7% / 0.39 | +4.4% |
| R6 RSI(2) or TOM | +6.8% / 0.73 | +5.6% / 0.62 | +4.2% / 0.47 | +1.3% / 0.18 | −2.2% / −0.18 | −1.2% |

Cells are CAGR / Sharpe. **Trading the USD line from a EUR account removes most of each rule's edge.** Use the EUR line.

### 6.4 Is anything better than holding? Alpha and Sharpe-difference tests (close fill)

Alpha is from regressing strategy excess returns on buy-and-hold excess returns, with Newey–West standard errors (5 lags). The Sharpe-difference interval is a stationary block bootstrap (mean block 20 days, 500 resamples).

| Sample | Rule | Alpha/yr | t | Beta | Sharpe(rule) − Sharpe(B&H), 95% CI |
|---|---|---|---|---|---|
| SPY 2000–26 | R1 RSI(2) | +2.9% | 2.94 | 0.11 | [−0.25, +0.53] |
| SPY 2000–26 | R2b TOM wide | +4.2% | 2.56 | 0.31 | [−0.12, +0.54] |
| SPY 2000–26 | R6 union | +3.7% | 2.45 | 0.26 | [−0.17, +0.50] |
| SPY 2010–26 | R1 RSI(2) | +1.8% | 1.27 | 0.15 | [−0.60, +0.28] |
| SPY 2010–26 | R2b TOM wide | +3.2% | 1.69 | 0.31 | [−0.44, +0.39] |
| SPY 2014–26 | R1 / R2b / R6 | +2.6% / +2.5% / +2.7% | 1.77 / 1.16 / 1.32 | — | — |
| **SXR8 2014–26 (EUR, T212)** | R1 RSI(2) | **+0.2%** | 0.09 | 0.16 | [−1.02, −0.06] |
| **SXR8 2014–26** | R2b TOM wide | −0.1% | −0.05 | 0.33 | [−0.93, +0.05] |
| **SXR8 2014–26** | R5 TSMOM | +2.0% | 0.91 | 0.42 | [−0.54, +0.32] |
| **SXR8 2014–26** | R6 union | −0.4% | −0.21 | 0.33 | [−0.95, −0.01] |

In USD over the long sample, RSI(2) and the wide TOM window carry real alpha (t ≈ 2.5–2.9). It weakens after 2010, and **in euros on the UCITS line over 2014–2026 it is about zero.** No rule's Sharpe is significantly above buy-and-hold anywhere. On SXR8, RSI(2), the classic TOM window and the RSI(2)-or-TOM union are significantly *below* it (bootstrap intervals entirely under zero).

Two plausible reasons the USD edge fails to transfer, my interpretation:

- **FX noise.** SXR8 in EUR carries EUR/USD moves, which have their own month-end flow patterns.
- **Timing mismatch.** SXR8's close (17:30 CET) falls at 11:30 ET, in the middle of the US session, so its daily bar doesn't line up with the US reversal cycle.

### 6.5 Exploratory, not pre-registered: signal source and fill time for SXR8 (2014–2026, 7 bp)

| Rule | Signal | SXR8 fill | CAGR | Sharpe | Alpha vs SXR8 B&H (t) |
|---|---|---|---|---|---|
| RSI(2) | SXR8 own close | same close | +2.4% | 0.38 | +0.2% (0.09) |
| RSI(2) | SPY close (22:00 CET) | next Xetra open 09:00 | +3.1% | 0.50 | +1.0% (0.62) |
| RSI(2) | SPY close | next Xetra close 17:30 | +1.1% | 0.20 | −1.0% (−0.66) |
| TOM wide | SXR8 / SPY-open / SPY-close | — | +4.6% / +4.4% / +4.0% | 0.51 / 0.48 / 0.45 | ≈ 0 |

Using the US close as the signal and filling at the next Xetra open looks best, but it was picked from three looks after seeing the data and its t is 0.6. I did not adopt it.

### 6.6 Timing a monthly savings plan (buy only; €25/month)

| Sample | First trading day | Mid-month | Close of T−4 | RSI(2)<10, else T−4 |
|---|---|---|---|---|
| SPY 2000–26 (final value vs first-day plan) | 0 | −0.13% | +0.19% | +0.25% |
| SXR8 2014–26 | 0 | −0.58% | −0.85% | −0.21% |

The effect is noise either way. **Don't bother timing contributions.**

### 6.7 Multiple testing

The pre-registered grid has 8 rules × 2 fills × 3 samples, about 45 headline configurations, times 5 cost presets. Sections 6.4–6.6 add about 25 more looks. With this many trials, a t below about 3 should be read as "not established":

- RSI(2) trade returns on the index clear that bar: t 4.8 before 2009 and 3.35 after.
- Its alpha versus buy-and-hold does not clear it (best t 2.9 on SPY 2000–26).
- Nothing clears it on the UCITS line in euros.

If these runs are ported to the engine, they should be added to `reports/trials.json` so the deflated Sharpe ratio counts them.

---

## 7. What doesn't work at €100, and why

- **Any broker with a fixed fee of about €1 per order.** 2% per round trip against a 0.2–0.6% edge per trade. Every rule ruined the account (§6.2). This rules out Trade Republic, Scalable FREE (below €250), Revolut beyond the free allowance, Bitpanda and IBKR (€1.25 minimum) for short-term trading at €100. Note this is no criticism of them for buy-and-hold: savings plans are free at Trade Republic and Scalable.
- **USD-line ETFs from a EUR account.** 0.15–0.75% FX per conversion (§6.3).
- **Overnight (close-to-open) trading.** Real gross effect, but about 500 orders a year. −23%/yr at 7 bp.
- **Classic turn-of-month, pre-holiday, day-of-week and pre-FOMC.** Faded after publication (§5). These are classic data-mining candidates (Sullivan, Timmermann & White 2001).
- **Single-stock short-term reversal.** It doesn't survive costs even for institutions (file 01 §3), and €100 can't diversify across stocks.
- **Leverage to fix the low time in market.** RSI(2) has a beta of 0.1–0.15, so it would need 5–8× leverage to match buy-and-hold's return. At €100 that means CFDs or leveraged ETPs: overnight financing, retail CFD loss statistics, PRIIPs restrictions, and research file 01's EXCLUDE on leveraged ETFs. Not pursued.
- **Timing savings-plan purchases.** Noise (§6.6).

---

## 8. What €100 should do instead (realistic alternative)

**Buy and hold SXR8 (or SPYL) at Trading 212 in a EUR Invest account, and add a fixed monthly amount.**

- This costs €0 commission, €0 FX and a TER of 0.07% (0.03% for SPYL).
- It expected about €5–8 a year per €100 over the long run, and earned €14.8 a year in 2014–2026.
- A free savings plan at Trade Republic or Scalable is equally good and needs no bot.

The bot's value at this size is discipline: automatic contributions, no panic selling, and logging, not alpha.

---

## 9. Recommended pre-registered spec

### Spec A (real money): core buy-and-hold with automated contributions

| Item | Value |
|---|---|
| Instrument | **iShares Core S&P 500 UCITS ETF (Acc), ISIN IE00B5BMR087, Xetra `SXR8`, EUR.** Whole-share alternative: **SPDR S&P 500 UCITS ETF (Acc), IE000XZSV718, Xetra `SPYL`, EUR, about €17** |
| Broker | Trading 212 Invest, **EUR base currency** (API orders must be in the primary account currency) |
| Signal | none |
| Orders | Initial €100 market buy. Then €X a month on the first Xetra trading day, between 15:45 and 17:15 CET (US market open, tighter spreads). Never sell on a signal |
| Sizing | 100% invested. Fractional, minimum €1 |
| Validation | none needed. Track against SXR8 total return; the gap should be the 0.07% TER plus spreads |

### Spec B (experimental, PAPER ONLY until the gates below pass): RSI(2) index mean-reversion sleeve

RSI(2) is chosen because it is the only short-horizon effect with a post-publication t above 3 and a live mechanism (§5). Expectations stated up front: **in euros on SXR8, 2014–2026, it returned +2.2 to 2.4%/yr against +14.8% for holding, with alpha ≈ 0.** Treat it as a learning and verification exercise, not an income source.

| Item | Value |
|---|---|
| Instrument | `SXR8` on Xetra (EUR), ISIN IE00B5BMR087. Use `SPYL` only if T212's API rejects fractional quantities, and record that as a deviation |
| Data | Daily Xetra bars from Yahoo `SXR8.DE`. **Use only 2014-01-01 onward**, because opens and volume before 2014 are unreliable. Calendar: **Xetra trading days**, not NYSE |
| Signal (at close t) | RSI(2) with Wilder smoothing (α = 1/2) on the close. Long if flat and RSI(2) < 10 **and** close > SMA(200). Exit if long and close > SMA(5). Otherwise keep the current state. Long or flat only; no shorts, no stops (Connors' defaults; nothing tuned) |
| Fill | **Next Xetra session**: T212 market order placed 09:05–09:15 CET. This matches the engine's `Execution::Open` and the "open t+1" rows in §6. Log the fill price against the official open and the previous close |
| Sizing | 100% of sleeve equity when long (fractional). 0% when flat (cash; T212 cash interest ignored). No leverage. Sleeve ≤ €100 |
| Cost preset to model | `trading212_eur`: commission 0. FX 0 for the EUR line, 15 bp per conversion for non-EUR lines. Half-spread 5 bp + 2 bp slippage per side; stress at 15 and 25 bp. SEC, FINRA and CAT fees 0. Fractional on, `min_order_notional` €1, borrow and margin off. Also run `eur1_per_order` (commission €1.00 per order, same spread) and `ibkr_xetra_tiered` (0.05%, min €1.25, + about €0.10 pass-through, whole shares) as comparisons |
| Benchmark | SXR8 buy-and-hold with the same preset |
| Numbers the engine must reproduce (SXR8, 2014-01-01 to 2026-12-18, €100, `trading212_eur`, open fill) | RSI(2): 8.3 trades/yr, 67% winners, avg trade +0.28%, CAGR +2.2%, Sharpe 0.37, MaxDD −13%, 11% time in market. Buy-and-hold: CAGR +14.8%, Sharpe 0.91, MaxDD −34%. With `eur1_per_order` the compounded sleeve should lose more than 90% (my simulator: −98% drawdown; it stops trading once equity is ≤ 3× the fee) |
| Paper-trade gates (journal replay) | Run ≥ 12 months **and** ≥ 10 round trips. **Kill** if the mean net trade after costs is < 0 after 10 trades, or the average fill is more than 15 bp worse than the official open. **Allow real money (≤ €100)** only if the mean net trade is > +0.2% and fills are within 10 bp. Never scale above the core holding unless live alpha versus SXR8 has t > 2 over ≥ 3 years |

**Validating Spec B in the bot's engine** (proposal; no repo files were changed by this study):

1. **Data.** Add `SXR8.DE` (and `SPYL.DE`) to `data/prices/` in the existing CSV schema. Yahoo needs `period1=0&period2=…`: `range=max` silently returns *monthly* bars. Accumulating fund, so adjclose = close. Drop bars before 2014.
2. **Calendar.** `calendar.rs` is NYSE-only. Add a Xetra calendar (or derive trading days from the bar dates) for Xetra-listed instruments.
3. **Cost preset.** Add `trading212_eur` and `eur1_per_order` to `costs.rs::presets()`, with all US regulatory fees set to zero. Currency labels can stay as they are: only returns are compared.
4. **Strategy.** Add `strategies/shortterm.rs` emitting a 0/1 weight on the instrument at row i, using data up to and including i. The engine fills at i+1 open, which is exactly the "open t+1" column.
   - A same-close (MOC) mode would need a new `Execution::SameClose`.
   - The existing `Execution::Close` fills at the *next* close, a one-day lag. That is a different rule; don't use it to stand in for "close t".
   - Set `rebalance_band = 0` for this sleeve so 0/1 switches are never skipped.
5. **Reconcile.** Run the engine on the same dates and check the numbers in the table above. Small differences can come from the 0.5% cash buffer, Wilder RSI seeding and the treatment of the first bar.
6. **Statistics.** Log every configuration from §6 (about 70) as trials, then compute the deflated Sharpe ratio. Expect it to be low.
7. **Paper trading.** Paper-trade through the existing journal and replay path, with the T212 broker bridge in dry-run mode.
   - Because the T212 API is **not idempotent**, the bridge must query positions and pending orders before every submit. It must never retry a market order blindly.

---

## 10. Sources opened or checked for this note (2026-12-21)

- Trading 212: [API docs](https://docs.trading212.com/api.md), [API limitations](https://docs.trading212.com/api/section/general-information/api-limitations), [market order](https://docs.trading212.com/api/orders/placemarketorder.md), [limit order](https://docs.trading212.com/api/orders/placelimitorder.md), [Invest fees](https://helpcentre.trading212.com/hc/en-us/articles/11471996799517-What-are-the-fees-in-the-Invest-and-ISAs), [EU order execution policy (search excerpt)](https://www.trading212.com/legal-documentation/t212-de/common/Order-Execution-Policy_EN.pdf)
- Trade Republic: [price list v11.2025 (PDF, text extracted)](https://assets.traderepublic.com/documents/DE/FURTHER_INFORMATION_PRICE_LIST_20251125091224.pdf)
- Scalable Capital: [trading costs](https://de.scalable.capital/en/trading-costs)
- IBKR: [European stock commissions](https://www.interactivebrokers.ie/en/pricing/commissions-stocks-europe.php) (fetched with curl). Fractional-API FAQ: [link](https://www.interactivebrokers.com/support/faq/content/fractional-trading-available-api-84637087) (403 to the fetch tool; wording from search snippet)
- Lightyear: [pricing](https://lightyear.com/en-eu/pricing), [MCP](https://lightyear.com/en-eu/mcp.md). eToro: [fees](https://www.etoro.com/trading/fees/), [API help](https://www.etoro.com/help/investing-and-trading/does-etoro-offer-an-api/). Revolut: [allowance help page](https://help.revolut.com/en-DE/help/wealth/order-execution-fees-and-limits/commission-free-trading-allowance/) (search snippet). Bitpanda: [Stocks page](https://www.bitpanda.com/en-de/invest/bitpanda-stocks). Alpaca: [EEA passporting](https://alpaca.markets/blog/alpaca-completes-eea-passporting-to-29-countries-expanding-access-to-regulated-investment-services-across-europe.md)
- justETF: [SXR8](https://www.justetf.com/en/etf-profile.html?isin=IE00B5BMR087), [SPYL](https://www.justetf.com/en/etf-profile.html?isin=IE000XZSV718). Deutsche Börse: [XLM](https://www.cashmarket.deutsche-boerse.com/cash-en/trading/etfs-etps/xetra-liquidity-measure-etfs)
- Papers (full text read): Etula, Rinne, Suominen & Vaittinen (2020) RFS, [PDF](https://acris.aalto.fi/ws/portalfiles/portal/40965155/hhz054.pdf); Baltussen, van Bekkum & Da (2019) JFE, [PDF](https://academicweb.nd.edu/~zda/Indexing.pdf); McLean & Pontiff (2016) JF, [PDF](https://www.gwern.net/doc/economics/2016-mclean.pdf)
- Papers (abstract or bibliographic record checked): McConnell & Xu (2008) FAJ, [RePEc](https://ideas.repec.org/a/taf/ufajxx/v64y2008i2p49-64.html); Nagel (2012) RFS, [NBER](https://www.nber.org/papers/W17653); Kurov, Wolfe & Gilbert (2021) FRL, [RePEc](https://ideas.repec.org/a/eee/finlet/v40y2021ics1544612320315956.html); Lou, Polk & Skouras (2019) JFE, [LSE](https://eprints.lse.ac.uk/87481); Sullivan, Timmermann & White (2001), [EconPapers](https://econpapers.repec.org/RePEc:eee:econom:v:105:y:2001:i:1:p:249-286); Ariel (1990) JF, [RePEc](https://ideas.repec.org/a/bla/jfinan/v45y1990i5p1611-26.html); Maberly & Waggoner (2000), [IDEAS](https://ideas.repec.org/p/fip/fedawp/2000-11.html); Lucca & Moench (2015), [EconPapers](https://econpapers.repec.org/RePEc:bla:jfinan:v:70:y:2015:i:1:p:329-371)
- Existence and details confirmed only via citing papers or search records, full text not opened: Jegadeesh (1990) JF; Lehmann (1990) QJE; Ariel (1987) JFE 18:161–174; Lakonishok & Smidt (1988) RFS 1(4):403–425; French (1980) JFE 8(1):55–69; Cliff, Cooper & Gulen (2008) SSRN 1004081; Connors (2008 book)
- Taxes: [Sparkasse](https://www.sparkasse.de/geld-leichter-verstehen/k/kurz-erklaert-sparer-pauschbetrag.html), [SRA box 3 2026](https://www.sra.nl/nieuws/007901/2026/01/box-3-percentages-vrijstellingen-en-bedragen-2026), [Curvo TOB](https://curvo.eu/article/how-to-calculate-the-belgian-transaction-tax-of-an-etf), [KPMG IE](https://kpmg.com/ie/en/insights/tax/finance-bill-2026/investment-funds-life-assurance.html)
