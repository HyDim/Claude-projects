# 09 — Copying politicians and corporate insiders

Researcher brief for the stock-quant-bot. Written 2026-12-21.

The question, in the user's words: *"can we do anything with the public information of heads of state and lawmakers and what they buy … what they hold buy or sell comes a few months after they do it as open info but can you double check that or if we can somehow find a person with likely insider knowledge and copy them depending on success rate … switching to the most reliable insider to coast through their profits."*

Everything here uses **public, legally required disclosures only**: congressional and executive-branch Periodic Transaction Reports, and SEC Form 4 filings. We never seek or use non-public information.

Numbers labelled **[own calc]** I computed for this brief from (a) all 83 SEC quarterly Insider Transactions Data Sets (2006 Q1 to 2026 Q3), (b) all 6,038 electronically filed House PTRs from the House Clerk (2014–2026), (c) Yahoo daily prices for the NANC/GOP ETFs and SPDR sector ETFs, and (d) the bot's own `data/prices` panel with point-in-time S&P 500 membership. Code and intermediate files are in the session scratchpad (`/tmp/claude-0/s/245975284587/scratchpad/research-insiders/`), not in the repo. Every other number comes from a source I fetched and read; where I could only read an abstract or a secondary summary, I say so.

---

## 1. The short answer

1. **The delay is real, but it's about a month, not "a few months".** US members of Congress, the President, Vice President and senior executive-branch officials must report a stock trade within 30 days of being notified of it and **no later than 45 days after the trade** (STOCK Act, 5 U.S.C. § 13105(l); House Ethics guide; OGE 278-T guide). In the House PTRs I parsed, the **median trade-to-filing lag is 28 days**, the 75th percentile is 40 days, and **18% of stock transactions were filed after the 45-day deadline** (some by a year or more) **[own calc]**. Amounts are reported only as ranges ($1,001–$15,000, $15,001–$50,000, …), and mutual funds and ETFs are exempt.
2. **Copying Congress has not worked since disclosure became fast enough to copy.** The famous "senators beat the market by 12% a year" result (Ziobrowski et al. 2004) covers 1993–98, when trades were only disclosed annually, so it was never tradable. Every study of the STOCK Act era finds no edge for the average member (Belmont et al. 2022; Chen & Sacerdote 2026). My own replication on 8,333 House purchases (2014–2026): buying on the disclosure date and holding 3 months earned **−0.6% a year versus the equal-weight S&P 500 (t = −0.6)**. Even the impossible version, buying on the trade date itself, earned only +0.2% a year (t = 0.2). The delay costs about 0.8 points a year, but there was almost nothing to lose in the first place.
3. **The live test agrees.** The two ETFs that copy congressional trades from their disclosures, NANC (Democrats) and GOP (Republicans, formerly ticker KRUZ), launched February 2023. Since then, NANC's alpha against SPY is **+0.1% a year (t = 0.05)**, and against a sector-matched benchmark it is −1.2% (t = −0.7). It is a tech-tilted S&P 500 fund. GOP has lagged SPY by 3.4 points a year **[own calc]**.
4. **The one politician result that does look strong can't be copied.** Wei & Zhou (NBER w34524, 2025) find members who become congressional *leaders* outperform matched peers by 47 percentage points a year after taking the post. That rests on about 20 people, it's measured from trade dates (as far as the public summaries say), and those trades reach the public 1–6 weeks later. It's a governance finding, not a strategy.
5. **Heads of state elsewhere give nothing usable.** The UK MPs' register lists holdings over £70,000 or 15% of a company, updated within 28 days, with no trade dates or prices. The European Parliament's declarations list interests, not dated trades. Neither supports a trading signal.
6. **The better version of the idea is corporate insiders.** Officers and directors must file Form 4 within **2 business days** of a trade, with exact shares, price and date, free on EDGAR. The academic evidence for copying their open-market purchases is strong in the broad market (Lakonishok & Lee 2001; Jeng, Metrick & Zeckhauser 2003; Cohen, Malloy & Pomorski 2012). **But in our S&P 500 universe the edge is small and has faded.** All officer/director purchases, copied the day after filing and held 3 months, earned +1.6% a year over the equal-weight universe for 2006–2026 (t = 1.55), and **+0.6% (t = 0.5) since 2012**. Cohen-Malloy-Pomorski "opportunistic" purchases held 6 months earned **+4.3% a year (t = 2.2)** over the full sample, but almost all of that came in 2009–2010. Since 2012 it's +1.5% (t = 0.8).
7. **"Find the most reliable insider and follow them" does not persist in a robust way.** Across 6,782 repeat purchases, an insider's past track record did **not** predict their next trade: the Spearman correlation is −0.04, and the Fama-MacBeth slope is −0.07 (t = −1.4). The same test on House members also fails. One variant, following only insiders in the top 10% by track record, shows +10% a year (t = 2.5). But neighbouring cut-offs give −1.3% to +13.5%, the results are non-monotonic, they rest on about 6 stocks at a time, and they were found after about 75 tried configurations. I read it as noise until it survives a forward test.

**Bottom line:** don't build the politician-copying strategy. If anything from this area goes into the bot, it should be a small, pre-registered, paper-traded **opportunistic-insider-purchase sleeve** (spec in §9). Expect roughly 0–2% a year of excess return in S&P 500 names, not the 6–10% in the papers. Most of that historic edge lives in small caps, which the bot doesn't trade.

---

## 2. Disclosure rules and the real delays (verified)

| Who | Form | Deadline | What is disclosed | What is exempt | Source |
|---|---|---|---|---|---|
| Members of Congress, senior congressional staff | Periodic Transaction Report (PTR) | Earlier of **30 days after notification** or **45 days after the trade**. No extensions for PTRs. Late fee $200 minimum, assessed after a 30-day grace period. | Asset, owner (self/spouse/child), type (P/S/partial S/exchange), trade date, notification date, **amount range** | Mutual funds, **ETFs**, index funds, Treasuries, TSP, transactions under $1,000 | [5 U.S.C. § 13105(l)](https://www.law.cornell.edu/uscode/text/5/13105); [House Ethics PTR memo, Jan 2023](https://ethics.house.gov/wp-content/uploads/2023/01/FINAL-PTR-Due-Date-Pink-Sheet.pdf); [House Ethics 2025 instruction guide](https://ethics.house.gov/wp-content/uploads/2026/07/7-8-2026-2025-Published-Instruction-Guide.pdf) |
| President, VP, executive branch above GS-15 (incl. cabinet) | OGE 278-T | Same 30/45-day rule; securities transactions over $1,000 | Same structure, value ranges | Mutual funds, ETFs (excepted investment funds), Treasuries, excepted/qualified trusts | [OGE 278-T guide](https://www.oge.gov/web/278eGuide.nsf/Form_278-T) |
| President, VP, senior officials (annual) | OGE 278e | **May 15** of the following year | Holdings, income, liabilities in ranges | — | [5 U.S.C. § 13103(d)](https://www.law.cornell.edu/uscode/text/5/13103) |
| Corporate officers, directors, 10% owners | SEC Form 4 | **2 business days** after the trade (since 29 Aug 2002, SOX § 403) | Exact shares, exact price, date, transaction code, holdings after; **10b5-1 plan checkbox** on filings since 1 Apr 2023 | — | [SEC Release 34-46421](https://www.sec.gov/rules/final/34-46421.htm); [Fed. Reg. 2022-27675](https://www.govinfo.gov/content/pkg/FR-2022-12-29/html/2022-27675.htm) ("Section 16 reporting persons will be required to comply with the amendments to Forms 4 and 5 for beneficial ownership reports filed on or after April 1, 2023") |
| UK MPs | Register of Members' Financial Interests, category 7 | Changes within **28 days** | Holdings **over 15% of a company or worth more than £70,000**; no trade dates, no prices | Unit and investment trusts | Register guide as mirrored by [UK Parliament ontology, category 7](https://ukparliament.github.io/ontologies/meta/relational/register-of-members-financial-interests/commons/categories/category-7) (I didn't open the official PDF) |
| MEPs | Declaration of private interests (Annex I, Rules of Procedure) | On taking office and when interests change | Interests and holdings, not dated trades | — | [TI-EU briefing](https://transparency.eu/wp-content/uploads/2024/07/Transparency-International-EU_briefing_MEP_financial_interests.pdf) (I couldn't confirm the 2023 thresholds from the primary text) |

Before 2012 there were no PTRs. Congress disclosed trades only in **annual** reports, filed by May 15 of the following year. That is the "few months" the user remembers, and it's why the pre-2012 studies measured what members earned, not what a copier could earn.

### 2.1 Measured lags **[own calc]**

**House, 33,760 stock transactions from 3,751 electronic PTRs, filed 2014–2026:**

| Percentile | 10% | 25% | 50% | 75% | 90% | 95% | 99% |
|---|---|---|---|---|---|---|---|
| Trade → filing, calendar days | 10 | 18 | **28** | 40 | 204 | 404 | 933 |

- Mean 79 days, pulled up by the late tail. **18.1% of transactions were filed more than 45 days after the trade, and 43.7% more than 30 days.** Only 6.8% were filed within a week.
- The median has been 25–33 days every year from 2014 to 2026. The share filed late swings between 9% (2019) and 37% (2014), and was 15% in 2024–26.
- The member-level median lag has quartiles of 17, 27 and 39 days, so no member files fast enough to make copying close to real-time.
- Coverage: I parsed 34,557 of 49,139 transaction lines. The rest are mostly assets without a ticker (T-bills, munis, private funds). Paper or scanned PTRs (57–423 a year) were not parsed.

**Form 4, 17,831 officer/director open-market purchases in S&P 500 members, 2006–2026:**
- Median lag 2 calendar days. **83% are filed within 4 calendar days**, and the 95th percentile is 43 days (late filers).
- EDGAR's `acceptanceDateTime` gives the exact public time. For example, an Apple Form 4 was accepted at 18:33 ET and dated the same day, because Forms 3, 4 and 5 count as filed that day up to 22:00 (Regulation S-T Rule 13(a)(4); I didn't re-check the rule text, but the example matches it). **Trade at the next open after acceptance.**

So a copier of a politician starts a month behind. A copier of an insider starts about two trading days behind.

---

## 3. Politicians: evidence before and after the STOCK Act

| Study | Sample | Finding | Tradable by a copier? |
|---|---|---|---|
| [Ziobrowski, Cheng, Boyd & Ziobrowski (2004), JFQA 39(4):661–676](https://ideas.repec.org/a/cup/jfinqa/v39y2004i04p661-676_00.html) | Senate, 1993–1998 | Mimicking purchases "beats the market by 85 basis points per month", sales lag by 12 bp/month (abstract, read from the PDF) | **No.** Annual disclosure, measured from trade dates |
| [Ziobrowski, Boyd, Cheng & Ziobrowski (2011), Business and Politics 13(1)](https://ideas.repec.org/a/cup/buspol/v13y2011i01p1-22_00.html) | House, 16,000+ trades, about 300 members, 1985–2001 | Purchases beat the market by 55 bp/month, "approximately 6% annually" | No, same reason |
| [Eggers & Hainmueller (2013), "Capitol Losses", J. Politics 75(2):535–551](https://www.mit.edu/~jhainm/Paper/Eggmueller_CapitolLosses.pdf) | Congress, 2004–2008, reconstructed portfolios | "No evidence of either informed trading or above-market portfolio returns … the average investor in Congress underperformed the market by 2-3% annually" (abstract) | n/a, finds no edge |
| Eggers & Hainmueller (2014), "Political Capital", QJPS 9(2):169–202 | Same | Members overweight local firms and campaign donors; those connected holdings do better than members' other stocks, but overall returns are poor | Not as a portfolio |
| [Belmont, Sacerdote, Sehgal & Van Hoek (2022), J. Public Econ. 207, 104602](https://ideas.repec.org/a/eee/pubeco/v207y2022ics0047272722000044.html) | Senate and House, 2012–2020 (STOCK Act era) | "No evidence of superior investment performance"; House purchases underperform by 26 bp over 6 months; even the 95th and 99th percentiles look like random stock picking | No edge to copy |
| [Chen & Sacerdote (2026), NBER w35041, "Capital in the Capitol"](https://ideas.repec.org/p/nbr/nberwo/35041.html) | All members and families, 2012–2023 | Portfolios "underperform or, at best, match market benchmarks after the STOCK Act"; trades track analyst recommendations and retail social-media sentiment | No |
| [Wei & Zhou (2025), NBER w34524, "Captain Gains on Capitol Hill"](https://ideas.repec.org/p/nbr/nberwo/34524.html) | Transaction-level, mid-1990s–2021 | Members who become **leaders** match peers beforehand, then "outperform them by 47 percentage points annually after ascension". Channels: party control, regulatory timing, government contracts, corporate access | Unclear. About 20 leaders trade both before and after ascension ([HLS Forum summary](https://corpgov.law.harvard.edu/2025/12/10/political-power-personal-portfolios-and-risks-for-corporate-governance/)); the public summaries don't say whether returns are measured from trade or disclosure dates; NBER full text was paywalled from here |

**Reading.** The large pre-2012 results were measured from trade dates in an era of annual disclosure, and later work disputes even those (Eggers & Hainmueller reinterpret the Ziobrowski samples too). Since the STOCK Act, the average member's trades look like an ordinary retail investor's. The leadership result is the only strong one. It covers a couple of dozen people, rests on one paper (a working paper, not yet peer-reviewed), and a copier would trade 1–6 weeks after each disclosure. Committee-membership effects show up in the political-capital literature as a tilt toward connected firms, not as copyable alpha.

### 3.1 Live out-of-sample test: NANC and GOP (formerly KRUZ) **[own calc]**

Both ETFs are Subversive / Unusual Whales funds, listed on Cboe on 7 February 2023 ([Cboe: GOP](https://www.cboe.com/us/equities/listings/listed_products/symbols/GOP/)). The Republican fund now trades as **GOP**, and Yahoo returns "no data" for KRUZ. Their expense ratio is 0.75% (ETFDB). Data: Yahoo daily adjusted closes, 8 Feb 2023 to 18 Dec 2026, 970 trading days. Alphas are daily CAPM regressions on excess returns with Newey-West t-statistics. The sector-style benchmark is a Sharpe (1992) returns-based fit on the 11 SPDR sector ETFs, with non-negative weights summing to 1. I fit it once in-sample (generous to the fund), and once out-of-sample by refitting monthly on the trailing 126 days.

| Fund | vs | CAGR fund | CAGR bench | Diff | Beta | Alpha/yr (t) | Tracking error |
|---|---|---|---|---|---|---|---|
| NANC | SPY | 18.2% | 17.2% | +1.0% | 1.08 | +0.1% (0.05) | 5.0% |
| NANC | QQQ | 18.2% | 23.2% | −5.1% | 0.78 | −0.9% (−0.34) | 7.2% |
| NANC | Sector style, in-sample (44% XLK, 16% XLC, 13% XLF, 11% XLY, 10% XLV, …; R² 0.94) | 18.2% | 20.0% | −1.9% | 0.98 | −1.2% (−0.66) | 4.3% |
| NANC | Sector style, OOS (from Jun 2023) | 18.9% | 19.9% | −1.1% | 0.97 | −0.4% (−0.19) | 4.5% |
| GOP | SPY | 13.8% | 17.2% | −3.4% | 0.85 | −1.1% (−0.28) | 8.8% |
| GOP | Sector style, in-sample (30% XLI, 28% XLK, 14% XLF, 9% XLU, …; R² 0.80) | 13.8% | 16.6% | −2.8% | 0.93 | −1.5% (−0.52) | 7.1% |
| GOP | Sector style, OOS | 17.1% | 17.1% | 0.0% | 0.91 | +1.2% (0.39) | 7.4% |

Calendar years: NANC +20.8% (2023, from 8 Feb), +26.8%, +18.5%, +4.7% (2026 to date); SPY +16.2%, +24.9%, +17.7%, +7.9%.

**Verdict:** almost four years live, net of a 0.75% fee, and no measurable alpha. NANC beat SPY only because it holds more tech; a tech-tilted index explains 94% of its daily variance. The Democrats-beat-Republicans story is a sector tilt in a tech bull market.

### 3.2 Replication: copy House trades from the disclosure date vs the trade date **[own calc]**

**Setup:**
- **Events:** stock transactions from electronic House PTRs, 2014–2026, matched to S&P 500 members in the bot's price panel on the entry date. That gives 8,333 member-stock-filing purchase events and 7,258 sale events.
- **Tradable version:** buy at the open of the first trading day after the PTR filing date.
- **Infeasible benchmark:** buy at the open of the day after the trade date.
- **Measurement:** abnormal return is buy-and-hold minus the equal-weight S&P 500 universe over the same window. Calendar-time portfolios are equal-weighted, with Newey-West t-statistics (10 lags) on daily excess returns and costs at 5 bp one way.

| Purchases, hold | Entry | Ann. excess vs EW universe (t) | Net of 5 bp | CAPM α vs universe (t) | Avg names |
|---|---|---|---|---|---|
| 1 month | Trade date (not tradable) | +0.04% (0.02) | −1.70% | +0.21% (0.12) | 43 |
| 1 month | **Filing date** | +0.15% (0.10) | −1.64% | −0.17% (−0.11) | 44 |
| 3 months | Trade date (not tradable) | +0.21% (0.21) | −0.28% | +0.33% (0.33) | 98 |
| 3 months | **Filing date** | **−0.62% (−0.63)** | −1.15% | −0.71% (−0.73) | 97 |
| 6 months | Trade date (not tradable) | +0.08% (0.10) | −0.15% | +0.17% (0.23) | 145 |
| 6 months | **Filing date** | −0.87% (−1.16) | −1.10% | −0.86% (−1.16) | 143 |

Event-level average 3-month abnormal return per purchase: +0.41% from the trade date and +0.37% from the filing date (hit rate 48.7%). **Sales don't predict underperformance either.** Stocks members sold returned +0.36% abnormal over 3 months from the filing date.

**"Copy the best-performing member", point-in-time:**
- **Track record:** a member's past purchases count only once their 3-month outcome, measured from the filing-date entry, is complete before the new filing date.
- **Persistence:** with at least 3 resolved past buys (n = 5,107), the Spearman correlation between past and next abnormal return is −0.01. The Fama-MacBeth slope is +0.62 (t = 1.97), but members with a positive record went on to earn less than those with a negative one (−0.11% vs +0.68%), so the slope isn't telling a consistent story.
- **Top members only:** copying only members in the top 25% or top 10% by shrunk track record (trailing-year breakpoints) gave +3.1% a year (t = 1.4) and +4.1% a year (t = 1.1), on 12–23 names. Not significant.

**Conclusion for Part A:** after the delay there is nothing to harvest. The delay itself destroys about 0.8 points a year (3-month horizon), but even the impossible trade-date copy barely beats an equal-weight index. This matches Belmont et al. (2022) and Chen & Sacerdote (2026). I did not test the Senate: eFD requires accepting its terms of use before searching (see §8), and I did not accept them on the user's behalf.

---

## 4. Data sources and their practicality

I tested each one from this machine on 2026-12-21 with User-Agent `qbot-research/0.1`. No personal data went into any request.

| Source | Reachable? | Format | Bot practicality |
|---|---|---|---|
| **House Clerk** `disclosures-clerk.house.gov/public_disc/financial-pdfs/{YEAR}FD.zip` | Yes (200) | ZIP with an XML index (`<FilingType>P</FilingType>`, `<FilingDate>`, `<DocID>`) | Index easy; PTRs are PDFs at `/public_disc/ptr-pdfs/{YEAR}/{DocID}.pdf`. Electronic ones (DocID 2xxxxxxx) parse with `pdftotext -layout` plus regex (about 70% of transaction lines yield a ticker). Older PDFs have font-mapping glitches ("aaPL"), and paper filings are scans |
| **Senate eFD** `efdsearch.senate.gov` | Yes (home page 200) | Searching needs a terms-acceptance POST with a CSRF token; electronic PTRs are HTML tables | Workable technically, but see the legal note (§8). Reports since 2012 |
| House/Senate Stock Watcher S3 datasets | **No (403)**, buckets no longer public | — | Dead |
| Quiver Quantitative API | 401 without a key | JSON | Paid. The pricing page showed only promo banners, so I couldn't confirm the tier price |
| Finnhub `/stock/congressional-trading` | 401 without a key | JSON | Paid tier; the pricing page didn't render the plan table |
| Capitol Trades web | 429 (rate-limited) | HTML | No official API |
| Unusual Whales | Not tested (needs a paid key) | API | Paid |
| **SEC Insider Transactions Data Sets** (`sec.gov/data-research/sec-markets-data/insider-transactions-data-sets`) | Yes | Quarterly ZIP, 2006 Q1 → 2026 Q3 (83 files, 888 MB): `SUBMISSION`, `REPORTINGOWNER`, `NONDERIV_TRANS`, … TSVs | Best for **backtests**. Published only after quarter end, so no use for live signals |
| **EDGAR submissions JSON** `data.sec.gov/submissions/CIK##########.json` | Yes | `filings.recent`: `form`, `accessionNumber`, `filingDate`, **`acceptanceDateTime`**, `primaryDocument` | Best for **live** per-company polling (500 companies a day is about 1 minute at 8 req/s) |
| **Form 4 XML** `sec.gov/Archives/edgar/data/{cik}/{accession-no-dashes}/{primaryDocument minus "xslF345X0n/"}` | Yes | `ownershipDocument` | Verified fields listed in §9 |
| EDGAR current feed `sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=4&output=atom`; daily index `sec.gov/Archives/edgar/daily-index/{YYYY}/QTR{q}/form.{YYYYMMDD}.idx` | Yes | Atom / fixed-width | Market-wide scan of each day's Form 4s |

---

## 5. Corporate insiders: the evidence

| Study | Sample | Key result |
|---|---|---|
| Seyhun (1986), JFE 16(2):189–212, "Insiders' profits, costs of trading, and market efficiency" | NYSE/AMEX | Significant abnormal returns after insider trades. But Seyhun (1986, 1988) "provides evidence that outsiders cannot make abnormal profits … by emulating insiders when transactions costs and lags are taken into account" (as summarized by [Masson & Madhavan](https://masson.economics.cornell.edu/docs/02Masson-Madhavan-InsiderTrading.pdf); the JFE full text wasn't accessible). Seyhun's 1998 book *Investment Intelligence from Insider Trading* is not verified here |
| [Lakonishok & Lee (2001), RFS 14(1):79–111](https://ideas.repec.org/a/oup/rfinst/v14y2001i1p79-111.html) | NYSE/AMEX/Nasdaq, 1975–95 | "Very little market movement is observed when insiders trade and when they report their trades"; cross-sectional predictability "is driven by insider's ability to predict returns in smaller firms"; "informativeness … is coming from purchases, while insider selling appears to have no predictive ability" |
| [Jeng, Metrick & Zeckhauser (2003), REStat 85(2):453–471](https://ideas.repec.org/a/tpr/restat/v85y2003i2p453-471.html) | 1975–96 | Purchases earn "abnormal returns of more than 6% per year"; sales do not |
| [Cohen, Malloy & Pomorski (2012), JF 67(3):1009–1043](https://ideas.repec.org/a/bla/jfinan/v67y2012i3p1009-1043.html) | 1986–2007 | Routine traders (same calendar month in each of the past 3 years) carry no information. **Opportunistic** trades earn "value-weighted abnormal returns of 82 basis points per month". The most informed are local, non-executive insiders at poorly governed firms |
| [Ali & Hirshleifer (2017), JFE 126(3):490–515](https://ideas.repec.org/a/eee/jfinec/v126y2017i3p490-515.html) | — | Insiders who made profits trading **before past earnings announcements** are opportunistic; following their trades earns "monthly four-factor alphas of over 1%", also on the short side. Opportunism is a persistent trait linked to misconduct |
| [Cline, Gokkaya & Liu (2017), Financial Management 46(4):919–964](https://papers.ssrn.com/abstract=2948387) | — | "Persistently Profitable" insiders, classified by profits on historical trades, keep predicting performance. Concentrated in management trades and in firms with weak governance and high information asymmetry (abstract) |
| [Alldredge & Blank (2019), J. Financial Research 42(2):331–360](https://ideas.repec.org/a/bla/jfnres/v42y2019i2p331-360.html) | Daily data | Insiders cluster trades with close colleagues; clustered purchases are followed by abnormal returns above 2% over the next month (abstract) |
| Brochet (2010), Accounting Review, "Information content of insider trades before and after the Sarbanes-Oxley Act" | Pre/post SOX | Market reactions to purchase filings are **larger** after SOX's 2-day rule (via [HLS Forum summary](https://corpgov.law.harvard.edu/2009/10/30/sox-and-insider-trades/)) |
| [Jagolinzer (2009), Management Science 55(2):224–239](https://ideas.repec.org/a/inm/ormnsc/v55y2009i2p224-239.html) | 10b5-1 plan users | Plans "appear to enable strategic trade"; plan sales tend to follow good performance and precede bad performance. The 2022 amendments added cooling-off periods and the Form 4 checkbox |

**What the literature implies for us:**
1. Purchases, not sales.
2. Opportunistic, not routine.
3. The effect is concentrated in **small firms** (Lakonishok & Lee) and poorly governed firms (Cohen-Malloy-Pomorski).
4. Copying after the filing is less profitable than the insider's own trade (Seyhun).
5. Expect post-publication decay. McLean & Pontiff's rule of thumb from doc 02 (haircut by 50% or more) applies.

The only evidence of individual skill *persistence* comes from Cline-Gokkaya-Liu and Ali-Hirshleifer. Both use broad CRSP samples, and Ali-Hirshleifer identifies skill from trades around earnings announcements, not from raw past returns.

---

## 6. Replication in the bot's universe **[own calc]**

**Data and rules:**
- **Source:** SEC insider data sets 2006 Q1–2026 Q3, original Form 4s only (amendments and Form 5s excluded), transaction code **P**.
- **Who counts:** the reporting owner must be an officer or a director. Pure 10% owners are excluded.
- **Universe:** the issuer must map (via the CIK in `data/fundamentals`, plus the predecessor table in `edgar.rs`) to a stock in the bot's price panel that is an S&P 500 member on the entry date.
- **Data checks:** I dropped purchases whose reported price is outside 0.6–1.6× our raw close on the trade date (2.1% of rows, mostly bad tickers). Zero-volume price rows are treated as bad data; this caught one reused ticker whose Yahoo history is garbage.
- **Sample:** 17,831 purchase rows, which become 7,946 stock-day events.

**Timing and measurement:**
- **Signal date:** the Form 4 filing date. Entry at the **next open**, never the trade date.
- **Benchmark:** the equal-weight S&P 500 universe, using open-to-close on the entry day and close-to-close total returns after.
- **Portfolios:** equal-weighted, calendar-time. Newey-West t-statistics on daily excess returns (10 lags). CAPM α and β are measured against the universe.
- **Costs:** 5 bp one way (the bot's half-spread tier for $100M–$1B ADV names, plus 1 bp slippage); turnover is one-sided, per year.

**Classifications:**
- CMP routine/opportunistic labels are point-in-time. They use only trades in **filings dated before 1 January of the signal year**, so they exist from 2009.
- A cluster means at least 3 distinct insiders bought within 30 days.
- A "fresh" signal means no insider purchase in that stock in the prior 90 days.

### 6.1 Main table (3-month hold unless stated)

| Variant | Events | Ann. excess (t) 2006–26 | Net 5 bp | α (t) | β | Ann. excess (t) **2012–26** | α (t) 2012–26 | Names | Turnover/yr |
|---|---|---|---|---|---|---|---|---|---|
| All officer/director buys, 1m | 7,942 | +1.2% (0.80) | −0.6% | −0.0% (−0.0) | 1.08 | −0.1% (−0.06) | −1.2% (−0.8) | 25 | 18× |
| All officer/director buys, 3m | 7,941 | +1.6% (1.55) | +1.1% | +0.6% (0.6) | 1.08 | +0.6% (0.49) | −0.4% (−0.4) | 63 | 5.2× |
| All officer/director buys, 6m | 7,865 | +1.3% (1.62) | +1.1% | +0.5% (0.7) | 1.07 | +0.5% (0.51) | −0.4% (−0.5) | 103 | 2.5× |
| CEO or CFO buys | 1,439 | +3.8% (1.61) | +3.2% | +2.2% (0.9) | 1.12 | +0.6% (0.24) | −0.6% (−0.2) | 12 | 6.2× |
| Other officers | 1,280 | +0.3% (0.14) | −0.4% | −1.0% (−0.4) | 1.12 | −2.8% (−1.12) | −3.5% (−1.4) | 12 | 6.9× |
| Directors only | 5,222 | +2.0% (1.63) | +1.4% | +0.7% (0.7) | 1.10 | +1.1% (0.91) | +0.2% (0.1) | 47 | 5.6× |
| **Opportunistic (CMP)**, 1m | 827 | +6.6% (1.59) | +4.9% | +5.1% (1.2) | 1.07 | +0.3% (0.07) | −1.1% (−0.3) | 4 | 17× |
| **Opportunistic (CMP)**, 3m | 827 | +4.4% (1.66) | +3.8% | +3.2% (1.2) | 1.08 | −0.4% (−0.14) | −1.5% (−0.6) | 10 | 6.2× |
| **Opportunistic (CMP)**, 6m | 817 | **+4.3% (2.17)** | +4.0% (t 2.0) | +3.3% (1.7) | 1.08 | +1.5% (0.82) | +0.5% (0.3) | 17 | 3.2× |
| Routine (CMP) | 446 | −2.0% (−0.54) | −2.5% | −3.9% (−1.1) | 1.17 | −7.3% (−1.91) | −8.3% (−2.2) | 4 | 5.3× |
| Cluster, ≥3 insiders in 30 days | 1,319 | −0.1% (−0.02) | −0.6% | −2.7% (−0.8) | 1.23 | −4.6% (−1.31) | −5.7% (−1.6) | 7 | 5.5× |
| Buy value ≥ $100k | 4,530 | +1.8% (1.22) | +1.3% | +0.4% (0.3) | 1.12 | +0.8% (0.51) | −0.5% (−0.4) | 40 | 5.9× |
| Fresh (no insider buy in prior 90 days) | 4,115 | +1.4% (1.38) | +0.8% | +0.6% (0.6) | 1.06 | +0.7% (0.57) | −0.3% (−0.3) | 49 | 6.6× |
| Fresh & opportunistic | 476 | +3.7% (1.33) | +3.0% | +2.7% (1.0) | 1.05 | +1.7% (0.62) | +1.0% (0.4) | 7 | 6.6× |
| Opportunistic CEO/CFO | 200 | −0.3% (−0.07) | −0.8% | −1.5% (−0.4) | 1.07 | −1.9% (−0.36) | −3.7% (−0.7) | 3 | 4.5× |

**Other checks:**
- **Signal vs insider timing:** the trade-date entry (what the insider got) vs the filing-date entry (what we can get) gives an average abnormal return per event of 0.37% vs 0.03% at 1 month, 0.64% vs 0.21% at 3 months, and 0.37% vs −0.09% at 6 months. **About two-thirds of the small edge is gone within the ~2 days before the filing.**
- **Sales** (90,825 events): 3-month abnormal return +0.00% (t = −0.7). Opportunistic sales: +0.00%. This agrees with Lakonishok & Lee: sales carry nothing here.
- **Size inside the S&P 500** (terciles of 60-day median dollar volume): the 3-month abnormal return is +0.49% in the least liquid third, −0.18% in the middle and +0.32% in the most liquid. No reliable gradient inside large caps.
- **10b5-1 checkbox (Apr 2023+):** plan-flagged purchases (128 events) averaged −19% over 3 months, but 86 of them are a single director buying one stock almost daily, so the figure means nothing. Non-plan purchases: +0.8% (t = 1.5).
- **By year:** the all-buys 3-month abnormal return was +9.6% in 2009 and between −4.3% and +1.6% in every other year. The full-sample results lean heavily on the 2009 rebound, when insiders bought beaten-down banks and cyclicals.

### 6.2 The candidate spec, by subperiod

Opportunistic, non-plan, 6-month hold. Classification exists only from 2009.

| Period | Ann. excess (t) | Net 5 bp (t) | Net 15 bp | α (t) | β | Names | Turnover | Vol | Tracking error |
|---|---|---|---|---|---|---|---|---|---|
| 2009–2026 | +4.9% (2.10) | +4.5% (1.95) | +3.8% | +3.1% (1.40) | 1.11 | 17 | 3.7× | 23.7% | 10.4% |
| 2009–2011 | +22.9% (2.24) | +22.2% | +20.9% | +18.2% (1.84) | 1.17 | 13 | 6.5× | 37% | 19% |
| **2012–2026** | **+1.3% (0.70)** | +1.0% (0.53) | +0.4% | +0.2% (0.12) | 1.08 | 18 | 3.1× | 20% | 7.4% |
| 2019–2026 | +2.1% (0.73) | +1.8% | +1.2% | +0.7% (0.28) | 1.10 | 20 | 3.0× | 24% | 8.5% |

Excess return by year (2012 onward): −9.8, −2.1, +0.1, +3.8, +9.0, +0.4, +1.6, +7.3, +4.5, −0.2, +6.1, +6.5, −3.4, −0.3, −4.3%. It was positive in 9 of 15 years, but it isn't significant and much of it is beta (1.08–1.11) in a rising market.

---

## 7. Does "follow the most reliable insider" persist? **[own calc]**

**Setup:**
- 11,237 insider-stock-filing purchase records from 3,725 insiders; 1,694 insiders bought at least twice.
- An insider's **track record** at filing date *f* is the mean 3-month abnormal return (from filing-date entry) of their earlier purchases *whose 3 months had fully elapsed before f*. Nothing unresolved, and nothing from the future, enters the record.

| Test | ≥1 past buy | ≥2 past buys | ≥3 past buys |
|---|---|---|---|
| Spearman(past mean AR, next 3m AR) | −0.043 (n = 6,782) | −0.061 (n = 5,243) | −0.065 (n = 4,428) |
| Fama-MacBeth slope, next AR on past mean AR | −0.065 (t −1.40) | −0.043 (t −0.66) | −0.067 (t −0.76) |
| Next 3m AR if past mean > 0 | −0.80% | −0.87% | −1.01% |
| Next 3m AR if past mean ≤ 0 | +1.13% | +1.17% | +0.92% |

**Past winners did *worse* next time.** That is mild mean reversion, not persistence. Many repeat buyers keep buying the same stock, so "past success" largely means "the stock already ran up".

**Portfolio versions** (3-month hold, calendar-time):

| Rule (point-in-time) | Events | 2006–26 excess (t) | α (t) | 2012–26 excess (t) |
|---|---|---|---|---|
| "Proven": ≥2 past buys, mean > 0 | 2,586 | +2.2% (1.12) | +1.6% (0.8) | −1.9% (−1.04) |
| "Proven strict": ≥3 past, hit rate ≥ 2/3, mean > 0 | 825 | +3.2% (1.19) | +2.6% (1.0) | −0.6% (−0.22) |
| "Unproven": ≥2 past, mean ≤ 0 | 2,660 | +2.1% (0.82) | +0.4% (0.2) | −0.9% (−0.43) |
| First-time buyers | 4,452 | +1.5% (1.07) | +0.2% (0.2) | −0.1% (−0.05) |
| Shrunk score (mean·n/(n+3)) ≥ trailing-year **median** | 3,087 | +2.1% (1.11) | +1.1% (0.6) | −1.5% (−0.95) |
| Score ≥ trailing-year **75th pct** | 1,684 | −1.3% (−0.36) | −3.3% (−0.9) | −2.6% (−1.22) |
| Score ≥ trailing-year **90th pct** ("switch to the most reliable") | 711 | **+10.0% (2.53)** | +7.6% (1.96) | +6.3% (1.74) |
| Score ≥ trailing-year **95th pct** | 416 | +13.5% (2.82) | +11.2% (2.39) | +10.5% (2.21) |

**Why I don't trust the top-decile rows:**
1. **Non-monotonic.** The median cut gives +2.1%, the 75th percentile −1.3%, then the 90th and 95th give +10% and +13.5%. A real skill effect should rise steadily with the cut-off.
2. **Concentrated and lumpy.** About 6 stocks are held at a time, volatility is 32% and tracking error 20%. Yearly excess was +56% in 2009, +45% in 2010 and +43% in 2023, and −16% in 2008. It does survive dropping the top 1 or 3 tickers (+10.4% and +9.6%) and de-duplicating repeated buys (+10.1%), so it isn't one stock.
3. **The event-level test disagrees.** The same events' average 3-month abnormal return is +1.6% with t = 1.5 (month-clustered), and the cross-sectional persistence slope is negative.
4. **Multiple testing.** I ran about 75 configurations in this brief: 34 insider variants, 12 track-record variants, 9 robustness checks and about 20 congressional ones. With N = 75, the expected maximum t under pure noise is about 2.45 (doc 03, §A3 formula). The best t-stats here (2.53, 2.82) sit right at that bar, and the 95th-percentile row was chosen after seeing the 90th.

**Conclusion:** past success at copying a particular insider (or a particular member of Congress) does **not** reliably predict future success in S&P 500 stocks. The literature's persistence results (Cline-Gokkaya-Liu, Ali-Hirshleifer) use the whole market, where small, opaque firms dominate, and Ali-Hirshleifer identify skill from pre-earnings-announcement trades, a sharper test than raw past returns. The top-decile rule is worth a forward paper test, at most, as a secondary arm of §9.

---

## 8. Legal and ethical notes

- **Insider filings (Form 4):** public by law, and copying them is ordinary, legal investing. The signal must be the *filing*, never any contact with the insider or the company. The bot must never act on anything that isn't in a public EDGAR filing.
- **Congressional and executive reports:** the Ethics in Government Act (5 U.S.C. § 13107(c), quoted on the Senate eFD landing page) makes it "unlawful for any person to obtain or use a report … for any commercial purpose, other than by news and communications media for dissemination to the general public", with civil penalties up to $10,000. Whether private trading counts as a "commercial purpose" is a legal question I can't settle. Commercial copy-trading products operate as media or data businesses. For this project:
  - research use is fine;
  - a live bot trading on these reports, and especially any product built on it, needs legal advice first;
  - given §3's results, there's no reason to take that risk.
- **Privacy:** member and insider names were kept out of every network request. The analysis files store hashed member IDs and SEC CIKs, not names.

---

## 9. Recommended pre-registered spec

Given the numbers, the honest recommendation is **not to build politician-copying**, and to treat insider-following as a **small experimental sleeve that has to prove itself in paper trading first**. If the user wants something from this area in the bot, the best-supported variant is below. Pre-register it as written, test it once, and don't tune the parameters afterwards.

### Signal: "Opportunistic insider purchase" (OIP)

- **Universe:** the bot's liquid S&P 500 members on the signal date (same membership and liquidity filters as the lab).
- **Qualifying transaction:**
  - original Form 4 (not 4/A), with `nonDerivativeTransaction/transactionCoding/transactionCode = "P"` and `transactionAcquiredDisposedCode = "A"`;
  - `reportingOwnerRelationship/isOfficer = 1` or `isDirector = 1` (pure 10% owners excluded);
  - `aff10b5One` not true (exclude plan purchases from 2023 onward);
  - reported price within 0.6–1.6× the prior close (data check).
- **Opportunistic** (Cohen-Malloy-Pomorski): using that owner's (`rptOwnerCik`) Form 4 transactions with code P or S in filings accepted before 1 January of the current year, the owner traded in each of the 3 previous calendar years, **and** there is no calendar month in which they traded in all 3 of those years. Recompute once a year on 1 January. Owners without 3 years of history are not eligible.
- **Timing:** the signal time is the Form 4 `acceptanceDateTime`. Buy at the **next regular-session open** after acceptance (MOO via Alpaca `opg`). Never use the transaction date.
- **Holding period:** 126 trading days (6 months), counted from the entry. A new qualifying purchase in a stock already held extends its exit date to 126 days after the new entry.
- **Sizing:** equal weight across held OIP names, each capped at 5% of the sleeve. The sleeve is a **10% satellite** of the default portfolio (heuristic). When fewer than 5 names are held, put the unused sleeve weight in the default portfolio rather than concentrating. Expect about 17 names on average and about 3–4× one-sided turnover a year.
- **Costs to assume:** the bot's cost model (about 5 bp one way for these names), stress-tested at 15 bp.
- **Expectation, written down now:**
  - **gross excess vs the EW universe of 0–2% a year; CAPM α ≈ 0; β ≈ 1.1; tracking error ≈ 8–10%;**
  - the 2009–2026 backtest's +4.9% is mostly the 2009–10 crisis rebound.
  - **Kill rule:** after 24 months of paper trading, if net excess is below 0 or the deflated Sharpe vs the default portfolio is below 0.5, drop it.
- **Optional second arm,** pre-registered and paper only: the "top-decile reliable insider" rule from §7. That means score = mean·n/(n+3) of resolved past 63-day abnormal returns, at or above the trailing-365-day 90th percentile of scores, with score > 0, held 63 days. It runs under the same kill rule. It's a hypothesis test, not an allocation.

### Data pipeline (exact endpoints and fields)

1. **History (backtest):**
   - **Downloads:** `https://www.sec.gov/files/structureddata/data/insider-transactions-data-sets/{YYYY}q{N}_form345.zip`. The newest quarters live under `/files/datastandardsinnovation/data/insider-transactions-data-sets/`; scrape the links from the data-sets page rather than hard-coding them.
   - **Tables:**
     - `SUBMISSION.tsv`: `ACCESSION_NUMBER, FILING_DATE, DOCUMENT_TYPE, ISSUERCIK, ISSUERTRADINGSYMBOL, AFF10B5ONE`;
     - `REPORTINGOWNER.tsv`: `RPTOWNERCIK, RPTOWNER_RELATIONSHIP, RPTOWNER_TITLE`;
     - `NONDERIV_TRANS.tsv`: `TRANS_DATE, TRANS_CODE, TRANS_SHARES, TRANS_PRICEPERSHARE, TRANS_ACQUIRED_DISP_CD`.
   - **Caveat:** the data sets give `FILING_DATE` only, not acceptance time, so a backtest must enter at the open after the filing *date*. Filings accepted after 17:30 ET carry that same day's date, so next-open entry is always after acceptance.
2. **Live:**
   - **Discovery:** poll `https://www.sec.gov/Archives/edgar/daily-index/{YYYY}/QTR{q}/form.{YYYYMMDD}.idx` once after 22:00 ET, or the Atom feed `https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=4&output=atom` during the day. Alternatively, poll `https://data.sec.gov/submissions/CIK{10-digit}.json` for the ~500 universe CIKs (`filings.recent.form == "4"`, with `acceptanceDateTime` and `primaryDocument`).
   - **Fetch:** `https://www.sec.gov/Archives/edgar/data/{cik}/{accession without dashes}/{primaryDocument with the "xslF345X0n/" prefix removed}`.
   - **Parse** `ownershipDocument`: `issuer/issuerCik`, `reportingOwner/reportingOwnerId/rptOwnerCik`, `reportingOwnerRelationship/{isDirector,isOfficer,officerTitle}`, `aff10b5One`, `nonDerivativeTable/nonDerivativeTransaction/{transactionDate/value, transactionCoding/transactionCode, transactionAmounts/{transactionShares/value, transactionPricePerShare/value, transactionAcquiredDisposedCode/value}}`.
   - **Rate and identity:** use the existing `edgar.rs` client (User-Agent from `QBOT_SEC_USER_AGENT`, 125 ms minimum gap).
3. **Storage:** a new `data/insiders/{TICKER}.json` (or one Parquet/SQLite table), keyed by accession number. Keep `acceptanceDateTime` alongside `filingDate`.

### How to validate in the bot

1. **Lab signal.** Add `oip` to `crates/core/src/strategies/signals.rs` as an *event* signal: score 1 if the stock has an active OIP holding window on day *t*, NaN otherwise. The lab's monthly quintile machinery suits ranked signals, so judge this one mainly with the lab's **engine backtest of the signal as a sleeve**, plus a daily-rebalanced calendar-time series like §6, rather than the top-minus-bottom spread.
2. **Same guardrails as the other signals.** The point-in-time universe, first-filed data and entry at the next open must all apply. Count this as **one** lab trial (plus one for the optional second arm) in the deflated-Sharpe log.
3. **Engine backtest 2009–2026,** with the cost model at 5 and 15 bp. Report it **separately for 2012–2026**. The promotion gate from doc 03 applies: DSR ≥ 0.95 and PBO ≤ 0.2. On this brief's evidence it will **not** pass, which is why paper trading comes next.
4. **Forward paper test** of at least 24 months on Alpaca paper, with the bot's own cost model applied to the fills (doc 04 §6). Decide using the kill rule above.

---

## 10. Limitations

- **Large caps only.** The bot's universe is the S&P 500. The insider literature's edge sits largely in small and poorly governed firms, so a null result here doesn't contradict the papers.
- **Survivorship.** Yahoo lacks most delisted stocks, so only about 300 of the 500 members of 2006 are in the panel, rising to 496 in 2026. The insider portfolios and the benchmark share the bias, but it can still flatter both.
- **CIK mapping.** It uses today's CIK-to-ticker map plus the bot's predecessor table. Purchases in companies that were acquired or renamed are partly missing.
- **House data.** Only electronically filed House PTRs are covered; paper filings and the Senate are not. Amount ranges were not used for weighting, and every trade gets equal weight.
- **Fees.** NANC/GOP returns are after their 0.75% fee. Gross alpha would be about 0.75 points higher, which is still not significant.
- **Paywalls.** NBER w34524 and w35041 full texts were behind a paywall from this machine. Their numbers come from the NBER abstracts on IDEAS and the HLS Forum summary.
