# 04: Costs, broker APIs and real-world deployment (US stocks and ETFs)

*Researcher notes, compiled 2026-12-20. Fees change often. Every number has a source and a date. Anything I could not confirm against a primary source is marked **[unverified]**, and you should check it on the broker's live page before using it for real money. This is not tax or legal advice.*

---

## 1. Regulatory fees (apply at every US broker)

| Fee | Current value | Side | Status / date | Source |
|---|---|---|---|---|
| **SEC Section 31 fee** | **$20.60 per $1M of sale proceeds** (0.206 bps) | Sells only | Effective 2026-04-04. It was $0.00 from 2025-10-01 to 2026-04-03 while the FY2026 appropriation was pending. It stays at $20.60 until the SEC announces a FY2027 rate, 60 days after the FY2027 appropriation passes. | [FINRA Info Notice 3/17/26](https://www.finra.org/rules-guidance/notices/information-notice-20260317), [Nasdaq ETA2026-18](https://www.nasdaqtrader.com/TraderNews.aspx?id=ETA2026-18), [Cboe notice](https://www.cboe.com/notices/content/?id=59053) |
| **FINRA Trading Activity Fee (TAF)** | **$0.000195/share, max $9.79/trade** | Sells only | **Paused 2026-10-01 to 2026-12-31** (rate $0.00). Resumes **2027-01-01** at $0.000195 / $9.79. SR-FINRA-2026-020 holds these rates through 2028-12-31. I verified this in the filing text. | [SR-FINRA-2026-021 (PDF)](https://www.finra.org/sites/default/files/2026-09/SR-FINRA-2026-021.pdf) |
| **CAT fee** | $0.000001 per executed equivalent share (CAT Fee 2026-1, 2026-05-01 to 2026-12-31) plus the Historical CAT Assessment 1A at $0.000002. Brokers that pass both through charge **≈$0.000003/share** (Webull lists exactly this). | Both sides | Billed to brokers. Alpaca, IBKR, Webull and moomoo pass it to customers. | [FINRA Rule 6897](https://www.finra.org/rules-guidance/rulebooks/finra-rules/6897-0), [Fed. Register 2026-05-15](https://www.federalregister.gov/documents/2026/05/15/2026-09732/self-regulatory-organizations-financial-industry-regulatory-authority-inc-notice-of-filing-and), [Dollars Ahead CAT survey](https://dollarsahead.com/finra-cat-fee/) |

**The rounding trap.** Alpaca rounds the SEC fee and the TAF **up to the next cent on every order** ([Alpaca support](https://alpaca.markets/support/regulatory-fees)), so every sell costs at least $0.01 for SEC plus $0.01 for TAF. On a $50 fractional sell that is 4 bps, about 20 times the nominal rate. The cost model should apply `ceil_to_cent()` per order, not a flat rate.

---

## 2. Broker commissions, API access and margin (US residents)

| Broker | Stock/ETF commission (API) | API | Paper/sandbox | Margin rate (smallest tier) | Notes |
|---|---|---|---|---|---|
| **Alpaca** | $0, plus regulatory pass-through | REST and websocket, official `alpaca-py` SDK, 200 req/min per account ([support](https://alpaca.markets/support/usage-limit-api-calls)) | Yes, free, unlimited | 6.25–6.50% standard, 4.75–5.0% "Elite" (≥$100k). Sources conflict: the Oct-2026 schedule shows 6.50% ([docs](https://docs.alpaca.markets/docs/margin-and-short-selling)) | Fractional from $1 notional, ≈2,000+ names. MOO/MOC via `opg`/`cls`. $0 borrow on easy-to-borrow names. |
| **IBKR Pro, Tiered** | $0.0035/sh (≤300k sh/mo) falling to $0.0005; **min $0.35/order, max 1% of value**, plus exchange, clearing and regulatory fees | TWS/IB Gateway socket API (`ib_async`), Client Portal Web API, FIX | Yes (paper account) | BM+1.5%, ≈**5.64%** on the first $100k (BM 4.14% on 2026-12-10) | [IBKR stock commissions](https://www.interactivebrokers.com/en/pricing/commissions-stocks.php). The exact exchange and clearing pass-throughs are **[unverified]** because the page blocked automated fetch. Budget ≈$0.0005–0.003/sh extra. |
| **IBKR Pro, Fixed** | $0.005/sh, min $1.00, max 1% of value, all fees included | same | same | same | Simpler. Better for small orders of many shares. |
| **IBKR Lite** | $0 for US-listed stocks/ETFs (MOO/MOC orders and sub-$1 stocks are charged) | **No API access** | n/a | BM+2.5%, ≈6.64% | You need Pro for a bot. |
| **Charles Schwab** (ex-TD Ameritrade) | $0 online | Trader API – Individual, free. OAuth2: ~30-min access token, **7-day refresh token, so you must log in manually every week** | **No sandbox or paper** | Base 10.25% (changed 2026-09-18) + spread ≈ **12.3%** for small debits ([Schwab](https://www.schwab.com/margin/margin-rates-and-requirements), [Dollars Ahead Dec-2026](https://dollarsahead.com/margin-rates-by-broker/)) | Approval takes a few days. `schwab-py` community SDK. ~120 req/min **[unverified]**. |
| **Tradier** | Lite $0/mo: $0.35/trade. Pro $10/mo: $0 stock commissions **[unverified, third-party]** | REST and streaming, free to account holders | Sandbox with 15-min delayed data | n/a **[unverified]** | Mainly options-focused ([Tradier pricing summary](https://finance.dev/guides/tradier-pricing)). |
| **tastytrade** | $0 stocks/ETFs | Documented REST API with a cert sandbox (`api.cert.tastyworks.com`). The official Python SDK repo was archived in March 2026. | Yes (resets daily) **[unverified]** | 11% tiered, or **flat 6.75%** for new accounts from 2026-10-23 ([tastytrade](https://tastytrade.com/newsroom/news/tastytrade-introduces-flat-margin-rate/)) | |
| **Webull** | $0 | OpenAPI, paper environment added July 2026, <90 req/min **[unverified]** | Yes **[unverified]** | 8.74% standard, 5.45% Premium | |
| **Robinhood** | $0 (PFOF) | **No general stock trading API.** There is a crypto API, and a 2026 "agentic trading" MCP beta **[unverified]**. | No | 5.50% (Gold) | Not suitable. Unofficial scrapers break the ToS. |

Margin figures are from Dollars Ahead as of 2026-12-13 unless noted. The Fed raised the funds target to **4.00–4.25%** on 2026-12-09 ([Advisor Perspectives](https://www.advisorperspectives.com/dshort/updates/2026/12/09/feds-interest-rate-decision-december-9-2026)), and broker benchmark rates follow it.

**Small accounts.** Commission minimums matter a lot for small orders. On IBKR Fixed, a $50 order costs $0.50 after the 1% cap, which is 100 bps. On IBKR Tiered the $0.35 minimum is 70 bps of $50. On Alpaca the same order costs about 4 bps (fees rounded up to the cent). **Under roughly $25k, use Alpaca or another $0-commission broker, and enforce a minimum trade size or no-trade band (e.g., skip rebalances smaller than $100 or 0.5% of NAV).**

---

## 3. Spreads, price improvement and market impact

### 3.1 Evidence
- **SPY** spread cost from the NBBO midpoint is ≈**0.07 bps** (mid-2026). IVV and VOO are ≈0.17–0.18 bps ([State Street](https://www.ssga.com/us/en/institutional/insights/spy-liquidity-flexibility-to-navigate-any-market)). ETF.com lists full quoted spreads of SPY 0.32 bps, QQQ 0.41 bps and IWM 0.69 bps (undated). The **average across ~2,200 ETPs is 48 bps**, which shows how expensive thin ETFs are ([ETF.com](https://www.etf.com/sections/news/why-trading-spreads-matter-etfs)).
- **S&P 500 stocks:** the effective full spread averages ≈2.7 bps (Hagströmer, 2015 data; [HEC](https://www.hec.edu/sites/default/files/documents/overestEspr-v12.pdf)). Trading the whole index costs ≈4.5 bps in spread ([Nasdaq](https://www.nasdaq.com/articles/sampling-sp-500-minimize-spreads)).
- **Frazzini, Israel & Moskowitz (2018), "Trading Costs"**, uses $1.7T of AQR live executions. Average impact is just under **9 bps** for large caps and ≈**19 bps** for small caps. The median is ≈6 bps and the dollar-weighted mean ≈15 bps. About 85% of the impact is permanent. Annual implementation cost is 4.8 bps for an S&P 500 portfolio and 12.4 bps for the Russell 2000. Their main finding is that **naive linear cost models overstate real costs by roughly 10×** ([SSRN 3229719](https://papers.ssrn.com/abstract=3229719), [Alpha Architect summary](https://alphaarchitect.com/2018/08/14/the-best-research-paper-ever-written-on-trading-costs/)).
- **Square-root law:** impact ≈ **Y·σ_daily·√(Q/ADV)**, with Y of order 1 and exponent 0.4–0.7 ([Tóth et al. 2011, PRX](https://www.arxiv.org/abs/1105.1694)). Almgren, Thum, Hauptmann & Li (2005) fit a **3/5 power** for temporary impact and a near-linear permanent term ([Risk 18(7)](https://www.cis.upenn.edu/~mkearns/finread/costestim.pdf)).
- **Chen & Velikov (JFQA 2023):** after effective spreads and post-publication decay, the average published anomaly earns ≈4 bps/month, and combinations earn ≈20 bps/month. Costs alone can erase most single-factor edges ([Fed FEDS 2020-039](https://www.federalreserve.gov/econres/feds/files/2020039pap.pdf)).
- **Retail routing and PFOF:** Schwarz, Barber, Huang, Jorion & Odean (J. Finance 2025) placed 85,000 simultaneous market orders across 5 brokers. Price improvement differed by about 3–8 ¢/share, driven by **wholesalers giving different prices to different brokers, not by PFOF levels**. Fractional-share fills also varied widely ([SSRN 4189239](https://papers.ssrn.com/abstract=4189239), [WashU summary](https://olin.washu.edu/about/news-and-media/news/2022/10/study-finds-astonishing-differences-in-brokers-pricing-of-stock-trades.php)). In practice, retail marketable orders in liquid names often fill *inside* the quoted spread. Modelling the full half-spread is therefore slightly conservative, which is the right direction for a model.

### 3.2 Auction orders (MOO/MOC)
- **Alpaca:** `time_in_force=opg` builds market- or limit-on-open orders. These are rejected between 09:28 and 19:00 ET, and orders after 19:00 queue for the next day. `cls` builds on-close orders, rejected between **15:50** and 19:00 ET. Both route to the primary listing exchange's auction ([Alpaca orders docs](https://docs.alpaca.markets/docs/trading-on-alpaca/orders/)). Users report partial MOO fills, and paper trading does *not* simulate auction prices.
- **IBKR:** MOO/MOC is supported in the API. Lite charges commission on on-open and on-close orders.
- **Evidence:** Goyal, Jegadeesh & Wu (JFQA 2026) find **price impact is smallest in the closing auction**, about 10% of daily volume. Anomaly long-short costs come to 9–21 bps/yr excluding microcaps ([JFQA](https://jfqa.org/2026/01/08/price-impact-in-closing-auctions-opening-auctions-and-continuous-markets-a-benchmark-for-cost-of-trading-on-anomalies/)). Euronext measured close-auction impact at 2–3× lower than continuous trading ([FinanceFeeds](https://financefeeds.com/euronext-researches-trading-costs/)).
- **Recommendation:** a daily-close strategy should compute signals around 15:30–15:45 ET and submit **MOC before 15:50**. That trades at the official close, which is the price a close-to-close backtest assumes. The alternative, computing after the close and trading the next open, adds **overnight gap risk** and slippage of the signal price against the fill price.

### 3.3 Short selling
- **Borrow fees:** D'Avolio (JFE 2002) found that 91% of loaned stocks are general collateral at ≈**17 bps/yr** value-weighted. The 9% "specials" average ≈4.3%/yr ([AQR copy](https://www.aqr.com/insights/research/journal-article/the-market-for-borrowing-stock)). Retail brokers add a markup.
- **Alpaca:** $0 borrow fee on easy-to-borrow (ETB) names. Hard-to-borrow (HTB) names need a locate and pay the HTB rate/360 daily, and Friday shorts are charged for 3 days. Shorting needs ≥$2,000 equity. Shorts that flip from ETB to HTB overnight are cancelled before the open ([Alpaca margin & shorting](https://docs.alpaca.markets/docs/margin-and-short-selling)). Fractional shares cannot be shorted.
- **Short rebate:** retail accounts usually receive **no rebate** on short proceeds. IBKR pays some interest on short-sale proceeds for larger balances **[unverified]**. Model 0.
- **Uptick rule:** Reg SHO Rule 201 bans short sales at or below the national best bid after a stock falls 10% in a day, so a market short can be rejected.

---

## 4. Pattern Day Trader rule, settlement and cash accounts

- **The PDT rule has been abolished at the FINRA level.** The SEC approved the FINRA Rule 4210 amendments (SR-FINRA-2025-017) on 2026-04-14. They took effect on **2026-06-04** under Regulatory Notice 26-10. They remove the PDT designation, the day-trade count and the **$25k minimum**, and replace them with a real-time intraday margin standard. Brokers may **phase in until 2027-10-20**, so some still enforce $25k. E*TRADE implemented the change on 2026-06-09. The $2,000 minimum margin equity and maintenance margin are unchanged ([FINRA RN 26-10](https://www.finra.org/sites/default/files/2026-04/Regulatory-Notice-26-10.pdf), [WilmerHale](https://www.wilmerhale.com/en/insights/client-alerts/20260423-sec-approves-amendments-to-finra-rule-4210-replacing-day-trading-margin-requirements-with-a-modernized-intraday-margin-standard)). A once-daily rebalancer that holds overnight was never really affected. **Check your own broker's implementation status.**
- **Settlement is T+1** (since 2024-05-28). In a **cash account**, buying with unsettled proceeds and then selling before those funds settle is a **good-faith violation**. Three violations in 12 months bring a 90-day settled-cash-only restriction (Reg T). **Recommendation:** run the bot in a margin account, even at 1.0× leverage, to avoid GFVs, or have the cash-account bot spend only settled cash.

---

## 5. Taxes as a cost (US focus, brief international notes)

- **US rates:** short-term gains (held ≤1 year) are taxed as ordinary income at up to 37%. Long-term gains in 2026 are taxed at 0% up to $49,450, 15% up to $545,500 and 20% above that (single filers; Rev. Proc. 2025-32 via [Kiplinger](https://www.kiplinger.com/taxes/irs-updates-capital-gains-tax-thresholds)). The **3.8% NIIT** applies above $200k/$250k MAGI, and state tax comes on top.
- **Wash-sale rule:** a loss is disallowed if you buy a substantially identical security within 30 days before or after the sale. The loss is added to the basis of the replacement shares, so it is deferred, not destroyed. A daily rebalancer triggers this constantly. Brokers track it only for identical CUSIPs within the same account, so you must handle cross-account cases, including IRAs, where a wash sale makes the loss **permanently** lost.
- **§475(f) mark-to-market:** this turns gains and losses into ordinary income, **removes the wash-sale rule and the $3k capital-loss limit**, and is hard to revoke. You need *trader tax status*, which is a facts-and-circumstances test of substantial, regular and continuous trading, and the election must be filed by the original due date of the *prior* year's return (2027 election due by 2027-04-15) ([IRS Topic 429](https://www.irs.gov/taxtopics/tc429)). Whether a once-a-day bot qualifies is uncertain, so ask a CPA.
- **Tax-drag illustration** (my own arithmetic, 10%/yr pre-tax, 20 years):
  - **High-turnover**, all short-term at 32% + 3.8% NIIT: after-tax 6.42%/yr, so $1 grows to **$3.47**.
  - **Annual realization at long-term 15%**: 8.5%/yr, so $1 grows to **$5.11**.
  - **Buy-and-hold, taxed only at the end** at 15%: $1 grows to **$5.87** (9.25%/yr).
  - **Tax drag of a daily strategy vs buy-and-hold is about 2.8 percentage points per year.** A daily strategy has to beat buy-and-hold by that much pre-tax just to break even in a taxable account. The dashboard should show pre-tax and an optional "after-tax (ST rate X%)" line.
  - **Running it in an IRA/Roth** avoids the drag but allows no shorting and only limited margin.
- **Non-US residents:** US dividends are withheld at 30% by default, or typically 15% with a treaty W-8BEN (UK, Canada, Australia, most of the EU). Non-residents generally pay **no US capital-gains tax** on stock trades ([IRS W-8BEN](https://irs.gov/instructions/iw8ben), [IBKR](https://www.interactivebrokers.com/campus/trading-lessons/tax-treaties/)).
- **UK:** CGT on shares is 18%/24% with a £3,000 annual exemption in 2026/27 ([gov.uk](https://www.gov.uk/guidance/capital-gains-tax-rates-and-allowances)). **A Stocks & Shares ISA makes it tax-free**, and Trading 212's API supports ISA accounts. There is no UK stamp duty on US shares.
- **Canada:** 50% inclusion rate. A TFSA can be tax-free, but frequent trading inside it risks CRA treating it as a business.
- **Australia:** 50% CGT discount after 12 months, which a daily strategy rarely earns. A replacement by indexation from 2027-07-01 has been reported **[unverified]**.
- **EU:** rules vary by country. Some, like Germany (Abgeltungsteuer ≈26.4%), apply a flat tax, so turnover costs little extra tax.

---

## 6. Hidden costs checklist

| Item | Typical value | Model default |
|---|---|---|
| Real-time data | Alpaca Basic is free (IEX only, 200 historical calls/min, last 15 min restricted). **Algo Trader Plus $99/mo** for full SIP ([Alpaca data docs](https://docs.alpaca.markets/us/docs/about-market-data-api)). IBKR: free non-consolidated Cboe One + IEX stream. NBBO bundle $10/mo, waived at $30/mo commissions **[unverified 2026]**. | $0 (daily bars from free or EOD sources are enough) |
| FX conversion (non-US) | IBKR: 0.2 bps manual conversion (min $2), ≈3 bps auto-convert. Trading 212 ≈0.15% **[unverified]**. Typical retail banks and apps 0.5–1.5%. | Apply to deposits and withdrawals, not per trade (hold USD) |
| Inactivity/minimums | IBKR: $0 (abolished 2021). Alpaca: $0. | 0 |
| Fractional quirks | Alpaca fractional orders are market-only during regular hours (limit allowed in extended hours), DAY only, no shorting. **IBKR APIs do not support fractional stock orders** ([IBKR FAQ](https://www.interactivebrokers.com/support/faq/content/fractional-trading-available-api-84637087)). | Floor to whole shares on IBKR |
| Overnight gaps, halts, LULD | Orders on halted names sit unfilled. MOC may not execute in a halted stock. | Reconcile and retry next session |
| Corporate actions | Splits, symbol changes, spin-offs, delistings, special dividends | Use adjusted data for signals and *raw* prices for order sizing |
| Cash drag / interest | Uninvested cash often earns little. IBKR pays interest above $10k **[unverified exact]**. | Earn the broker cash rate in the backtest only if verified |

---

## 7. Recommended default cost-model parameters

```yaml
cost_model:            # defaults for backtest + paper "live" simulation
  commission:
    alpaca:   {per_share: 0.0, per_order_min: 0.0}
    ibkr_tiered: {per_share: 0.0035, extra_fees_per_share: 0.0015,  # extra = exchange+clearing [unverified]
                  per_order_min: 0.35, max_pct_of_value: 0.01}
    ibkr_fixed:  {per_share: 0.005, per_order_min: 1.00, max_pct_of_value: 0.01}
  sec_fee_rate: 20.60e-6        # x sell notional; ceil to $0.01 per order (Alpaca)
  finra_taf: {per_share: 0.000195, max_per_trade: 9.79, sells_only: true}  # model ON (resumes 2027-01-01)
  cat_fee_per_share: 0.000003   # both sides, conservative (2026-1 + historical 1A)
  half_spread_bps:              # charged on every fill (market orders); see sec. 3.1
    mega_etf: 0.5               # SPY, QQQ, IWM, IVV, VOO, TLT, GLD
    liquid_etf: 2               # sector SPDRs, large factor ETFs, >$50M ADV
    sp500_large: 2              # top ~200 by ADV
    sp500_other: 4
    midcap: 8                   # S&P 400 / Russell mid
    smallcap: 20                # S&P 600 / Russell 2000
    illiquid: 50                # <$5M ADV stocks, thin ETFs (avg ETP full spread 48 bps)
  auction_half_spread_multiplier: 0.5   # MOC/MOO fills [estimate, sec 3.2]
  impact: {model: sqrt, Y: 0.75, exponent: 0.5, sigma: "20d daily vol", max_participation_adv: 0.01}
  borrow_fee_annual: {easy_to_borrow: 0.0025, hard_to_borrow: "exclude from universe"}  # 25 bps/yr GC; 0 at Alpaca ETB
  short_rebate_annual: 0.0
  margin_rate_annual: 0.065     # Alpaca standard; IBKR Pro ~0.0564; Schwab ~0.123
  cash_interest_annual: 0.0     # conservative
  min_trade_value_usd: 100      # no-trade band to dodge per-order minimums/rounding
  tax: {enabled: false, short_term_rate: 0.358, long_term_rate: 0.15}  # optional dashboard overlay
```

The tier defaults are chosen to be **≈1.5–2× the measured effective spreads** in §3.1. Retail price improvement and the Frazzini-Israel-Moskowitz evidence both suggest real costs come in lower, so these deliberately bias the backtest toward pessimism. For retail-sized orders (≪0.1% of ADV), impact is under 1–2 bps and the spread dominates. Impact only matters once the account reaches several million dollars, or in small caps.

---

## 8. Deployment

### 8.1 Broker recommendation by jurisdiction
- **US resident, starting out (<$100k): Alpaca.**
  - $0 commissions, free and unlimited paper trading, a clean official `alpaca-py` SDK, fractional shares, MOC/MOO through `cls`/`opg`, and $0 borrow on easy-to-borrow names.
  - The weak points are a higher margin rate than IBKR and a paper simulator that is optimistic (next bullet).
- **US resident, larger or more serious: IBKR Pro (Tiered).**
  - Cheapest margin (≈5.6%), broad markets, robust auctions and algos.
  - Costs: Gateway operations, no fractional shares via the API, and the per-order minimum.
- **Avoid as a primary broker:**
  - **Schwab:** weekly manual OAuth login, no paper account, ~12% margin.
  - **Robinhood:** no stock API.
- **UK:**
  - **IBKR UK** (US ETFs are still blocked for retail: the CCI regime replaced PRIIPs on 2026-04-06, but no US funds are FCA-recognised; [FCA PS25/20](https://www.fca.org.uk/publication/policy/ps25-20.pdf)). Use **UCITS ETFs** (e.g., CSPX/VUSA) or individual US stocks.
  - **Trading 212** if you want the bot inside a **tax-free ISA**. Its API is v0/beta, with market, limit and stop orders on live Invest/ISA accounts ([T212 help](https://helpcentre.trading212.com/hc/en-us/articles/14584770928157-Trading-212-API-key)). Expect rough edges with rate limits.
- **EU:** **IBKR** (Ireland or Luxembourg entity). PRIIPs blocks US-domiciled ETFs for retail, so use UCITS ETFs or single US stocks. **Saxo OpenAPI** works but costs more **[commissions unverified]**.
- **Canada / Australia:** **IBKR Canada / IBKR Australia**. Alpaca also accepts many international clients **[check country list]**. Hold USD to avoid repeated FX conversion.

### 8.2 Paper-trading realism
Alpaca paper trading fills at the NBBO (buys at the ask, sells at the bid) with no market impact. It randomly partial-fills about 10% of eligible orders to test your handling code. It does not model queue position, latency or price improvement, and auction orders don't fill at true open or close prices ([Alpaca paper docs](https://docs.alpaca.markets/docs/trading-on-alpaca/paper-trading/), [forum](https://forum.alpaca.markets/t/slippage-paper-trading-vs-real-trading/2801)). Users report 50–260 s fill delays in paper. **Treat paper P&L as an upper bound.** The dashboard's "live forward test" should apply our own cost model to paper fills rather than trust them as-is.

### 8.3 Frameworks (for a once-daily Python strategy)
- **Recommended:** a vectorized pandas/NumPy research backtester (our own, so the cost model above is exact), plus a **thin custom execution layer on `alpaca-py`** (or `ib_async` for IBKR). For a daily rebalance this is simpler and more transparent than an event-driven engine.
- **bt** (pmorissette) is a good fit for portfolio-weight rebalancing backtests.
- **vectorbt** (open source) is fast for parameter sweeps. Advanced features are in the paid **vectorbt PRO** (pricing **[unverified]**).
- **QuantConnect LEAN** is mature and runs locally in Docker via the LEAN CLI, with Alpaca and IBKR brokerages. It is heavier, and some local or live features are tied to paid plans ([LEAN CLI live docs](https://www.quantconnect.com/docs/v2/lean-cli/live-trading.md)).
- **NautilusTrader** is high-performance and event-driven (Rust core, v2.0 release candidates in Sept 2026). It is overkill for daily bars.
- **zipline-reloaded** (maintained by the community) fits daily equity research but has a clunky data-bundle setup.
- **backtrader:** popular but effectively unmaintained for years **[status unverified for 2026]**.
- **Lumibot:** an easy layer over Alpaca, IBKR and Tradier.
- **Freqtrade** is crypto-only. Not relevant.
- For IBKR, use **`ib_async`**, the successor to `ib_insync`. IBKR itself recommends it ([IBKR docs](https://www.interactivebrokers.com/docs/tws-api/doc/third-party-api-platforms/non-standard-tws-api-languages-and-packages/ib-insync-and-ib-async)). IB Gateway **restarts daily by design** and needs periodic re-authentication. **IBC** (the auto-login tool) reportedly retired on 2026-09-01 **[unverified]**, so plan for weekly manual 2FA or a maintained fork.

### 8.4 Data sources
| Source | Cost | Survivorship-free? | Notes |
|---|---|---|---|
| yfinance (Yahoo) | Free | No | Unofficial scraper with frequent `YFRateLimitError` since 2025 ([GitHub #2422](https://github.com/ranaroussi/yfinance/issues/2422)). Yahoo terms allow personal use only. Fine for prototyping and dashboard demos, not as the sole live source. |
| Stooq | Free EOD | No | Good fallback for daily bars and indices. |
| Alpaca data | Free IEX / $99 SIP | No (current symbols) | Use for live signals near the close and for corporate-action-aware bars. |
| **Norgate Data** | Silver/Gold/Platinum/Diamond tiers. Platinum ≈$630/yr **[third-party, unverified]** | **Yes** (Platinum+: delisted + historical index constituents) | The best retail option for honest backtests ([Norgate](https://norgatedata.com/stockmarketpackages.php)). |
| Sharadar SEP/SF1 (Nasdaq Data Link) | Price behind login **[unverified]** | Yes | Prices and fundamentals. |
| Massive (formerly Polygon.io, renamed 2025-10-30) | Free 5 calls/min. Starter ≈$29/mo, Advanced ≈$199/mo **[third-party]** | Partly | [Massive blog](https://massive.com/blog/polygon-is-now-massive) |
| Tiingo | Free / Power ≈$30/mo **[unverified]** | Partial | Clean EOD. |
| EODHD | ≈$100/mo All-In-One **[unverified]** | Has delisted | |
| CRSP (WRDS) | Academic only | Yes | The gold standard, but not available to retail. |

**A backtest on today's S&P 500 members (from yfinance) is survivorship-biased.** The report must say so, or the bot should use Norgate/Sharadar or an ETF-only universe, which has a much smaller bias.

### 8.5 Where to run it and scheduling
- **Home PC is fine for a once-daily bot** if you have:
  - a UPS
  - BIOS "power on after AC loss" enabled
  - OS auto-login and auto-start of the service
  - sleep and hibernation disabled
  - Windows Update active hours set
- **A $5–20/mo VPS** (any US-East region) removes ISP and power risk, and is the better choice for IBKR Gateway. In both cases the bot must be **idempotent and safe to skip**: if it misses the window, it does nothing and alerts you rather than trading late.
- **Calendar:**
  - Use `exchange_calendars` (XNYS) or `pandas_market_calendars` for holidays and **early closes** (13:00 ET on the day after Thanksgiving, Christmas Eve and usually July 3), and cross-check against Alpaca's `/v2/calendar` and `/v2/clock`.
  - Schedule in `America/New_York` with `zoneinfo`, never in fixed UTC, because the US and EU switch daylight saving on different dates.
  - Example: run at 15:35 ET, submit MOC by 15:45, reconcile at 16:30.

### 8.6 Security
- Create **trading-only API keys**. Never enable withdrawal or transfer permissions; Alpaca and IBKR API keys can't withdraw anyway.
- Use **separate paper and live keys**, with live keys in the OS keyring (`keyring` library) or a `.env` file that has `chmod 600` and is in `.gitignore`.
- Turn on **2FA on the broker login**. Never commit keys and rotate them quarterly.
- **IP-restrict** where the broker supports it. Run the bot under a non-admin user.
- Keep the **dashboard bound to localhost**, or put it behind authentication and a VPN such as Tailscale. Never expose an order-capable endpoint to the internet.

### 8.7 Operations
- **Supervision:**
  - Linux: `systemd` service with `Restart=on-failure`, plus a timer.
  - Docker: `restart: unless-stopped`.
  - Windows: Task Scheduler with "run whether user is logged on or not", or **NSSM** to run it as a service.
- **Alerting:** a Telegram bot or Discord webhook (free), plus email for daily summaries. Send a heartbeat every trading day, so silence itself is an alert.
- **Idempotent orders:** derive `client_order_id = f"{strategy}-{date}-{symbol}-{side}"`. Alpaca rejects duplicate client IDs, so a restarted process cannot double-submit. Before submitting, query open orders and today's fills.
- **Daily reconciliation:** compare broker positions and cash with the internal ledger. On a mismatch above a tolerance, **halt trading and alert**. Never "fix" it automatically by trading.
- **Partial fills and rejects:** poll or stream order updates. For MOC, leftover quantity is cancelled after the close, so record it and recompute tomorrow. Retry rejects only on transient errors (429s and 5xx with exponential backoff that respects `X-RateLimit-Reset`). Never retry business rejects such as insufficient buying power or HTB.
- **Kill-switches:**
  - max daily loss
  - max gross exposure
  - max order notional
  - max orders per run
  - a "flatten and stop" command
- **Logging:** structured JSON logs and an SQLite or Parquet ledger of signals, orders and fills. These feed the dashboard's live-vs-backtest tracking.

### 8.8 Legal
- **US:** trading your own money with your own algorithm in your own brokerage account requires **no registration**. SEC and FINRA register firms and people acting for *others*. Managing other people's money, selling signals for pay or pooling funds can trigger investment-adviser, CTA or broker rules.
- **Anti-manipulation rules apply to everyone:** no spoofing, layering or wash trading.
- **EU/UK:** MiFID II Art. 17 algorithmic-trading obligations fall on *investment firms* and venue members. A retail client trading through a broker is the broker's client, not an algo-trading firm ([ESMA Art. 17](https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mifid-ii/article-17-algorithmic-trading)). This is my reading **[verify with local counsel if in doubt]**.
- **Broker ToS:** Alpaca, IBKR, Tradier and tastytrade explicitly provide APIs for personal automation. Screen-scraping brokers that have no API (Robinhood stocks, Wealthsimple) breaches their terms.

---

## 9. Bottom line for the build
1. **Model costs per order:**
   - regulatory fees rounded up to the cent
   - half-spread by liquidity tier
   - square-root impact
   - commission schedule chosen in the dashboard (Alpaca / IBKR Tiered / IBKR Fixed)
2. **Daily strategy on liquid ETFs and large caps:** all-in trading cost ≈ **2–5 bps per side**.
3. **Small caps:** ≈ **20–30 bps per side**. Turnover discipline (no-trade bands, monthly or weekly rebalancing of slow signals) is worth more than any fee optimisation.
4. **Taxes are the largest single "cost"** of a high-turnover strategy for a US taxable account (≈2–3 pp/yr). Show it explicitly.
5. **Start on Alpaca paper, then Alpaca live with small capital** (MOC orders, margin account at 1× leverage), and graduate to IBKR Pro when capital or margin needs justify it.
