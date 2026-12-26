# 08 — Earnings-announcement events from SEC EDGAR: premium, drift, and what survives in the S&P 500

Researcher brief for the stock-quant-bot, written 2026-12-21. Scope: event strategies the bot can build from data it already downloads (SEC EDGAR submissions, Yahoo daily bars), tested on the bot's own S&P 500 universe with its own cost model. Python replication code and intermediate files are in the session scratchpad (`/tmp/claude-0/s/245975284587/scratchpad/research-events/scripts/`); they are not part of the repo.

**Bottom line.**
1. **Post-earnings-announcement drift (PEAD), including the price-only "EAR" version, is dead in the S&P 500.** In our replication the top-EAR fifth drifts +0.20% over 60 trading days after 2012 (s.e. 0.17%). The long-short is 1.4%/yr with t 0.9, and net of costs it is negative. This matches Martineau (2022), Chordia et al. (2009) and Subrahmanyam (2025). Liquid stocks show the opposite pattern at the *next* announcement (Milian 2015), and we reproduce that. **Do not build it.**
2. **The earnings-announcement premium is still there, but it is small.** Stocks rise in the weeks before their *expected* announcement date. We predict that date from last year's 8-K Item 2.02 filing, so the signal needs no outside data and has no look-ahead. Holding expected announcers from 20 trading days before to 1 day after (W2) earned **+2.2%/yr over the equal-weight universe, 2005–2026 (Newey-West t 2.04)**, and +2.4%/yr after 2012 (t 1.78). Market beta is about zero, and placebo dates give nothing. Costs are 0.6–1.2%/yr, so the net edge is **≈ +1.0–1.8%/yr**. It does **not** pass the bot's deflated-Sharpe gate (DSR 0.71; 0.88 for the 7-day variant). Survivorship bias in our universe is a real caveat, though the effect is also positive in 2021–2026, when our coverage of index members is 86–98%.
3. **Recommendation:** pre-register the W2 premium sleeve (spec in §7) as a **small, low-correlation satellite**, about 20–30% of the equity allocation. Engine-test it, then paper-trade it to check the plumbing. Expect about +1%/yr after the usual post-publication haircut, not more. Same-calendar-month seasonality, pre-FOMC drift and the overnight/intraday "tug of war" are not better (§2.3).

---

## 1. The question, and why it fits this bot

Earnings releases are the largest scheduled firm-level information events. Two families of anomalies sit around them:

- **The announcement premium (before and at the event).** Stocks earn abnormally high returns in the days or weeks when they are scheduled to announce. The timing is predictable a year ahead, because firms announce in roughly the same week each year.
- **Post-announcement drift (after the event).** Prices keep moving in the direction of the earnings news for weeks after the release.

The bot is unusually well placed to test both without paid data:

- `data.sec.gov/submissions` lists every 8-K with its **Item codes** and an **acceptance timestamp to the second**. Item 2.02 ("Results of Operations and Financial Condition"), and its predecessor Item 12 (2003–2004), marks the earnings release. The timestamp tells us whether the release came before the open, during the session or after the close, which fixes the first tradable bar.
- `crates/core/src/data/edgar.rs` already fetches the submissions JSON for every company (it reads the SIC code from it) and keeps the predecessor-CIK table for reorganized filers. Collecting the events therefore costs about one extra request per company, for the older "files" pages.
- The engine already trades on the next open or the close, with auction-fill costs (`engine.rs`, `Execution::Open/Close`) and no-trade bands. That is all a daily event sleeve needs.

The strategy lab (`docs/STRATEGY_LAB.md`) ranks stocks at month end and holds for a month. The events here are daily and stock-specific, so they need a sleeve plus an event-study harness rather than a lab signal (§7.5).

---

## 2. Literature: effect sizes and post-publication evidence

Every source below was opened (full text, an official abstract, or an index record) during this session, except where marked. I quote the paper's own numbers.

### 2.1 The earnings-announcement premium

| Paper | Sample | Design | Effect | Large caps? |
|---|---|---|---|---|
| Chari, Jagannathan & Ofer (1988), *JFE* 21(1) | Quarterly announcements (abstract only) | Event study | Small firms: large positive abnormal returns around announcements. **Large firms: none** (abstract) | No effect |
| Ball & Kothari (1991), *Accounting Review* 66, 718–738 | — | Event study | Positive announcement-period returns (existence verified via LBS record; numbers not opened) | — |
| Frazzini & Lamont (2007), NBER w13090 (draft Dec 2006 read) | CRSP 1973–2004; also 1927–1972 | **Expected** month = month of the announcement 12 months earlier; value-weighted calendar-time portfolios | Announcers minus non-announcers **61 bp/month (~7%/yr), t > 5**. Subperiods 40–92 bp. 1927–1972: 38 bp/month. Last-year's-month rule hits the right month 80% of the time (93% for firms with 4 announcements in the prior year) | **Yes:** "large cap stocks earn a large and significant premium", stronger in larger stocks with the previous-year method. Premium rises with past announcement-period volume |
| Barber, De George, Lehavy & Trueman (2013), *JFE* 108(1), 118–138 (WP June 2011 read) | 46 countries, 1991–2010 | Expected annual-announcement month from the prior year | Global L-S **66.8 bp/month (8.0%/yr)**; US L-S 75.9 bp/month (9.1%/yr). Within-country regression: US 0.326%/month (≈3.9%/yr) | Smallest fifth beats largest by 48 bp/month, contrary to FL |
| Savor & Wilson (2016), *JF* 71(1), 83–138 (WP Dec 2011 read) | Compustat/CRSP, 1974–2009, weekly | **Actual** announcement week (not expected) | EW L-S **0.39%/week (t 14.3)**, CAPM α ≈ 20%/yr. VW 0.23%/week (t 5.7). 4-factor α 0.35 / 0.43 / 0.32 %/week in 1974–85 / 86–97 / 98–09. Risk-based explanation: announcers carry news about aggregate earnings | VW smaller but strong. Note: actual dates are only tradable if the date is published in advance |
| Engelberg, McLean & Pontiff (2018), *JF* 73(5), 1971–2001 | 97 anomalies | Daily | Anomaly returns are **6× higher on earnings-announcement days**, 50% higher on news days | — |
| Heitz, Narayanamoorthy & Zekhnini, "The Disappearing Earnings Announcement Premium", SSRN 3296537 (WP, 2025 version) | CRSP; pre/post 2004 | | **The US premium has disappeared since ~2004** and moved to 8-K filing dates after the 2004 Form 8-K reform. It is still present internationally (authors' abstract via the co-author's page; SSRN itself blocked automated access) | A separate study (unverified, search snippet only) reports that it persists for the 100 largest US firms |

**Post-publication.** McLean & Pontiff (2016) find returns 26% lower out of sample and 58% lower after publication across 97 anomalies. The premium was published in 1988–2007. HNZ say it is gone in the broad US cross-section, so it is a live question whether anything is left in large caps. §5.1 answers that for our universe: something is left, but less than half the classic size.

### 2.2 Post-earnings-announcement drift

| Paper | Sample | Signal | Effect | Post-publication / large caps |
|---|---|---|---|---|
| Bernard & Thomas (1989), *JAR* 27 (suppl.), 1–36; (1990) *JAE* 13(4), 305–340 | (not opened) | SUE (seasonal random walk) | Commonly summarized as ≈4% per quarter for extreme SUE deciles (≈18%/yr). *Secondary summary; the original tables were not opened* | Drift strongest in small firms |
| Chan, Jegadeesh & Lakonishok (1996), *JF* 51(5), 1681–1713 | NYSE/AMEX/Nasdaq | SUE, **CAR around the last announcement**, analyst revisions | Past return and past earnings surprise each predict drifts. No reversal for the earnings measures | — |
| Brandt, Kishore, Santa-Clara & Venkatachalam (2008), WP "Earnings Announcements are Full of Surprises" | Compustat/CRSP **1987–2004** | **EAR** = 3-day (−1,+1) return minus the size/BM benchmark | EAR5 − EAR1: **3.27% over 60 trading days, 4.07% over 120, 7.55% over 240**. No reversal. The EAR spread at the announcement itself is ≈19.5% | Top 1,000 firms: "considerably reduced, yet far from eliminated" |
| Hou, Xue & Zhang (2020), *RFS* 33(5), "Replicating Anomalies" (NBER w23394 version read) | 1972–2014, NYSE breakpoints, VW deciles | Abr = CAR(−2,+1) | **Abr1 0.74%/month (t 5.85)**, Abr6 0.30 (t 3.24), Abr12 0.22 (t 2.84). The edge is in the first month | One of the few survivors in their replication |
| Chordia, Goyal, Sadka, Sadka & Shivakumar (2009), *FAJ* 65(4), 18–32 | 1972–2005 | SUE | L-S 90 bp/month overall, but **0.04%/month in the most liquid decile** vs 2.43% in the least liquid. **Costs eat 70–100% of paper profits** | Dead in liquid stocks |
| Milian (2015), *JAR* 53(1), 175–220 | Firms with listed options | Prior EA return | The autocorrelation of announcement returns **turned negative**: top-decile prior EA return underperforms bottom-decile by **1.59% at the next announcement** | Reversal in easy-to-arbitrage stocks |
| Martineau (2022), *CFR* 11, 613–646 | I/B/E/S 1984–2019 | Analyst SUE | "**For large stocks, PEAD have been non-existent since 2006**". Microcaps since 2016. Announcement-day price responses to surprises are 6× (non-micro) larger than in 1984–90 | Dead |
| Kettell, McInnis & Zhao (2022), WP | | SUE | The decline is explained by falling persistence of earnings news, not only by arbitrage | — |
| Subrahmanyam (2025), SSRN 5930255, via *UCLA Anderson Review* | 2001–2024 | EAR-based drift factor (as in Dickerson-Julliard-Mueller, *JFE* in press) | All stocks t 2.18; **excluding microcaps t 1.43** | Not significant outside microcaps |

### 2.3 Alternatives, briefly

- **Same-calendar-month seasonality** (Heston & Sadka 2008, *JFE* 87(2), 418–445; Keloharju, Linnainmaa & Nyberg 2016, *JF* 71(4), 1557–1590). Per the KLN abstract, a same-calendar-month long-short earned 13%/yr from 1963 to 2011. KLN (2021, *JFE* 139(1), 138–161) show it is offset by **seasonal reversals** in the other months. Chang, Hartzmark, Solomon & Soltes (WP 2014, "Being Surprised by the Unsurprising") tie part of it to predictable earnings seasonality, which links it to the premium. **Our test (one trial):** top-fifth excess +1.9%/yr (t 1.93) 2005–2026, +1.2%/yr (t 1.12) after 2012. L-S after 2012 is 0.8%/yr (t 0.40). The ranking is rebuilt every month, so turnover is high (not measured here). **Not better.**
- **Pre-FOMC drift.** Covered in `research/01`: Lucca & Moench (2015) found it; Kurov, Wolfe & Gilbert (2021) found it gone after 2015. It is a market-timing trade on SPY only, so it doesn't use EDGAR. **Excluded.**
- **Overnight/intraday "tug of war"** (Lou, Polk & Skouras 2019, *JFE* 134(1), 192–213). Momentum and reversal profits come entirely overnight or entirely intraday, with opposite signs. Exploiting it means a MOC buy and a MOO sell on the same names every day, about 500 one-way trades of the book a year. At the bot's 3–5 bp per side that is 15–25%/yr of costs. **Not viable for a retail bot.**

**Pick:** the announcement premium is the only candidate with a decades-long, multi-country record that still shows up in our sample, uses data only EDGAR provides for free, and has costs that are manageable.

---

## 3. Data construction and its pitfalls

### 3.1 What we downloaded

- `https://data.sec.gov/submissions/CIK##########.json` for all 718 CIKs behind `data/fundamentals/*.json` (the current filers for the 694 tickers plus predecessor CIKs; 676 tickers turn out to have at least one earnings 8-K), and every older page listed in `filings.files[]` (`CIK##########-submissions-NNN.json`, same columnar layout). That was 1,803 files and 235 MB raw, with **0 failures** at ≤7 requests/s and the generic User-Agent `qbot-research/0.1`. The `recent` block holds the last 1,000 filings (Apple's starts in Oct 2015). The `files` pages reach back to 1994, so the older pages are **required**, not optional.
- Fields used: `form`, `items`, `filingDate`, `reportDate`, `acceptanceDateTime`, `accessionNumber`. For 10-Q/10-K, `reportDate` is the fiscal period end.

### 3.2 Which filings are earnings releases

- Item 12 (Regulation G, effective **28 Mar 2003**) and Item 2.02 (Form 8-K overhaul, effective **23 Aug 2004**, "substantively identical" to Item 12; SEC releases 33-8176 and 33-8400). Before March 2003, releases went out under Items 5, 7 or 9 and **cannot be identified from the item codes**. The usable event history therefore starts in **Q2 2003**, and expected-date strategies start in 2004–2005.
- Results: **58,276** earnings 8-Ks (2003-04-25 to 2026-12-18), about 2,300–2,800 a year. 8-K/A amendments are excluded.
- **Dedupe:** we drop any event within 5 trading days after a kept one for the same company. That leaves 56,506.
- **Non-earnings 2.02s exist.** Examples: Apple's Macworld revenue pre-announcements (10 Jan 2006, 15 Jan 2008), its Aug 2006 option-backdating restatement, and a Netflix Dec 2019 filing. We flag a **regular quarterly release** as the *latest* 2.02 accepted between period end + 7 days and the matching 10-Q/10-K filing date. That gives 52,265 regular events, about one per company-quarter.

### 3.3 Timing: the first tradable bar

`acceptanceDateTime` is real UTC: Apple's 4:30 pm ET releases show as 20:30Z in summer and 21:30Z in winter. We convert to America/New_York and set:

- accepted **before 09:30 ET** → reaction day `day0` = that date (or the next session if it isn't one). That is 47.0% of events.
- accepted **at or after 16:00 ET** → `day0` = next session. That is 42.9%.
- accepted **during the session** → `day0` = that date. That is 10.1%.

Pitfalls:

- **The 8-K can lag the press release.** The release goes out on the wire and the 8-K must be filed within 4 business days. The volume check below puts the abnormal-volume peak one day *before* our day0 in 6.7% of events. This makes our day0 late, never early, so it cannot create look-ahead. It only dilutes event-window measurements.
- **The 17:30 ET EDGAR cut-off.** After-hours acceptances can carry the next business day's `filingDate`. Always use `acceptanceDateTime`, never `filingDate`.
- **Ticker reuse and reorganizations.** We reuse edgar.rs's predecessor table, and predecessor filings stop at the successor's first filing.

### 3.4 Validation of the dates

- **Spot check, Q4-2019 season, eight companies.** JPM 14 Jan 2020 pre-open, MSFT 29 Jan after close, AMZN 30 Jan after close, NFLX 21 Jan after close, WMT 18 Feb pre-open, NVDA 13 Feb after close, XOM 31 Jan pre-open, GOOGL 3 Feb after close. All match the known release dates and sessions.
- **Abnormal volume** (volume / median of days −30..−6, regular events): median ratio by day −3..+3 = 1.04, 1.11, 1.42, **2.34**, 1.55, 1.31, 1.21. The 7-day volume peak falls on day0 for **69.8%** of events (−1: 6.7%, +1: 8.2%; a uniform spread would put 14% on each day). This share rises from about 58% in 2003–04 to 75–79% in 2023–25. Pre-open and post-close events score 70–72%, intraday 57%.
- **Mean |return|** is 4.42% on day0 vs about 1.5% on surrounding days.
- **Predictability of next year's date.** Expected date E = first session ≥ (last year's same-quarter day0 + 364 days), which keeps the weekday. Actual vs expected: within ±1 session **61.7%**, ±3 76.6%, **±5 92.3%**, ±10 97.1%. Signed error percentiles (5/25/50/75/95) are −4/0/0/+2/+5 sessions.

### 3.5 Prices, universe, survivorship

- Daily `adjclose` total returns. The opens are adjusted by the same factor.
- The universe on day *t* is S&P 500 members on *t* (`data/raw/sp500_history.csv`) that have prices and filings. The benchmark is the equal-weight return of that universe.
- **Survivorship is the biggest data caveat.** Coverage of actual index members is 56% in 2005, 66% in 2011, 78% in 2017, 86% in 2020, 93% in 2023 and 98% in 2026. Firms that later failed or were dropped probably had worse-than-average announcement-day returns, which biases day-0 returns *up*. The pre-announcement run-up, which is about half the premium, is less exposed. We therefore report 2021–2026 separately, where coverage is ≥86%.

---

## 4. Methods (pre-declared before running)

- **Abnormal return** = stock return − equal-weight universe return, same day.
- **Calendar-time portfolios**, equal-weighted, returns from close to close. "Excess" means minus the equal-weight universe. Annualized = daily mean × 252. t-stats are Newey-West with 10 lags on daily data; monthly sums give the same answer (W1: 0.33%/month, t 2.33).
- **(a) Premium.** Hold a stock on return days E−k1..E+1, with W1 = [−5,+1] and W2 = [−20,+1]. A sleeve is "active" when at least 10 names qualify. When idle it holds the universe, so excess is 0; we report the share of active days.
- **(b) EAR drift.** EAR = sum of abnormal returns over days day0−1..day0+1. The signal is known at the close of day0+1. Quintile breakpoints come from the trailing 252 sessions of EARs, so there is no look-ahead (the first 300 events are warm-up). We buy at the **open of day0+2** and hold H = 60 (main) or 20 trading days. Event sets: all 2.02s, or regular only. We report the long top-fifth vs the universe and the top-fifth minus bottom-fifth.
- **Costs.** (i) The bot's pessimistic model: half-spread by 20-day dollar ADV tier (`costs.rs`: 0.5/2/4/8/20/50 bp) plus 1 bp slippage. The average on the names traded here is 5.1 bp per side. (ii) "Realistic": 2.5 bp per side, about half the measured 2.7 bp effective full spread for S&P 500 names (research/04 §3) plus slippage. (iii) Engine-like MOC/MOO auction fills: 0.5 × half-spread + 1 bp ≈ 3 bp. For the premium we cost the **fixed-slice** implementation: each entry is a 1/avg-n slice held to exit, and two-sided turnover = 2 × entries / avg names.
- **Look-ahead guards.** The expected date E comes from an event at least 336 calendar days old. The "regular" flag uses that quarter's 10-Q filing date, which is about 30–45 days after the event and long before E. The EAR rank uses only past EARs. Trades come after acceptance plus one session close.

---

## 5. Replication results

### 5.1 Event time: is there still a premium?

Mean abnormal return, in basis points, summed over the window:

| Window (relative to the date) | Actual date, 2005–11 | Actual date, 2012–26 | **Expected** date, 2005–11 | **Expected** date, 2012–26 |
|---|---|---|---|---|
| −20..−2 / −20..−6 | 26.4 | 30.8 | 14.5 | 20.5 |
| −5..−1 / −5..+1 | 21.2 (−5..−1) | 14.4 (−5..−1) | 44.2 | 26.3 |
| day 0 | 37.5 | 18.8 | (incl. above) | (incl. above) |
| day +1 | −5.7 | 0.9 | — | — |
| total −20..+1 | — | — | **58.7** | **46.8** |
| events | 13,576 | 36,084 | 13,162 | 35,570 |

The premium is smaller than in the 1973–2004 literature (FL: 61 bp per announcement month) but not zero. About half of it accrues before the release, so it is not just good news. It shrank between the two periods, mostly on day 0.

### 5.2 Calendar-time premium strategies

| Strategy | Period | Active days | Avg names | Gross excess %/yr | NW t | 2-sided turnover/yr | Net, bot model (5.1 bp) | Net, realistic (2.5 bp) |
|---|---|---|---|---|---|---|---|---|
| **W1 [−5,+1]** | 2005–26 | 65% | 59 | **3.95** | **2.38** | 46.6× | 1.57 | 2.78 |
| | 2005–11 | 60% | 46 | 6.22 | 2.13 | 43.1× | 4.03 | 5.15 |
| | 2012–26 | 67% | 65 | 2.88 | 1.43 | 48.3× | 0.42 | 1.68 |
| | 2019–26 | 71% | 70 | 6.25 | 1.97 | 50.7× | 3.66 | 4.98 |
| **W2 [−20,+1]** | 2005–26 | 100% | 127 | **2.23** | **2.04** | 22.9× | 1.07 | 1.66 |
| | 2005–11 | 100% | 93 | 1.89 | 1.00 | 23.0× | 0.71 | 1.31 |
| | 2012–26 | 100% | 143 | 2.40 | 1.78 | 22.8× | 1.23 | 1.82 |
| | 2019–26 | 100% | 160 | 1.78 | 0.88 | 22.7× | 0.62 | 1.21 |

- **Long-short (announcers minus non-announcers, daily-rebalanced version):** W1 6.7%/yr (t 2.45; annualized over active days only), W2 3.0%/yr (t 2.17), 2005–2026.
- **Beta to the equal-weight universe:** 0.02–0.03. Tracking error is 9.1% (W1) and 5.5% (W2), so the gross information ratio is ≈0.5 (W1) and ≈0.4 (W2).
- **Execution:** with open execution instead of close (W1), 3.90%/yr, t 2.38, about the same. With engine-like auction costs (3 bp): W1 net ≈ 2.5% full / 1.5% post-2012; W2 net ≈ 1.5% / 1.7%.
- **Four-year blocks** (gross excess %/yr, t):

  | | 2005–08 | 2009–12 | 2013–16 | 2017–20 | 2021–26 |
  |---|---|---|---|---|---|
  | W1 | 4.1 (1.0) | 7.3 (2.1) | 1.2 (0.4) | 0.9 (0.3) | **5.5 (1.4)** |
  | W2 | −0.3 (−0.1) | 4.6 (1.9) | 4.9 (2.1) | −1.2 (−0.5) | **2.9 (1.3)** |

  The 2021–26 block is where survivorship coverage is 86–98%.
- **Calendar years, W1 daily-rebalanced:** 14 of 22 years positive, 7 negative, 1 flat. Worst years were 2018 (−15.7%) and 2025 (−6.3%).
- **Placebo:** moving E by −31, −21, +21 or +31 sessions gives −1.7, −2.0, +1.3 and −1.5 %/yr, all |t| ≤ 1.13. The effect is tied to the announcement calendar, not to the window mechanics.
- **Exploratory splits** (W1, in-season annualization, so compare them only with each other):
  - FL's high past announcement volume: 8.7%/yr (t 2.48) full, 3.7% (t 0.96) post-2012. Low volume: 0.1% / 3.0%. FL's volume story does not hold up after 2012.
  - Top-third ADV: 3.3% (t 0.94). Bottom two-thirds: 7.6% (t 2.14). More of the premium sits in the less-liquid S&P names, as in BDLT.

### 5.3 EAR drift (PEAD from prices)

35,852 events have an EAR after warm-up: 7,213 top fifth, 7,229 bottom. The mean EAR is +7.9% in the top fifth and −8.2% in the bottom.

**Cumulative abnormal return after entry (%, s.e.):**

| | +5 | +20 | +40 | +60 | +80 | n |
|---|---|---|---|---|---|---|
| 2005–11 top | −0.06 | 0.23 (0.20) | 0.38 | 0.51 (0.34) | 0.56 | 1,729 |
| 2005–11 bottom | 0.08 | 0.27 (0.26) | 0.24 | **0.67** (0.41) | 0.88 | 1,741 |
| 2012–26 top | 0.08 | 0.20 (0.10) | 0.20 | 0.20 (0.17) | 0.22 | 5,172 |
| 2012–26 bottom | 0.03 | −0.01 (0.11) | −0.07 | −0.08 (0.18) | −0.02 | 5,196 |

**Calendar-time portfolios** (MOO entry at day0+2; daily-rebalanced equal weight, bot cost model):

| Events, H | Period | Top-fifth excess %/yr (t) | L-S %/yr (t) | Turnover | Net top | Net L-S |
|---|---|---|---|---|---|---|
| all 2.02, 60 | 2005–26 | 1.47 (1.73) | 1.44 (1.00) | 14.8× | 0.58 | −0.35 |
| all 2.02, 60 | 2012–26 | 1.02 (1.15) | 1.39 (0.94) | 14.7× | 0.19 | −0.27 |
| all 2.02, 20 | 2012–26 | 1.53 (0.80) | 0.70 (0.23) | 51× | −1.30 | −4.92 |
| regular, 60 | 2012–26 | 0.99 (1.10) | 0.99 (0.65) | 14.9× | 0.15 | −0.70 |
| regular, 20 | 2012–26 | 2.26 (1.13) | 1.98 (0.64) | 51× | −0.59 | −3.73 |

**Milian's reversal, replicated.** Abnormal return at the *next* regular announcement (−1..+1), top-EAR fifth minus bottom-EAR fifth: −0.42% (t −1.61) in 2005–11 and **−0.30% (t −2.07) in 2012–26**. Top-EAR names drift up a little before the next release (+0.18% over days −6..−2, s.e. 0.05) and then give it back on the day.

**Verdict:** there is no economically meaningful drift in the S&P 500 after 2005, and none at all net of costs. This matches HXZ's finding that the price-reaction edge sits in the first month and in small, illiquid stocks.

### 5.4 Multiple testing, honestly

This study ran about 17 configurations: 3 premium windows, 4 exploratory premium splits, 8 EAR variants, the Milian check and the seasonality test. Placebos are not counted. They are highly correlated, but the count still matters.

- **Deflated Sharpe** (N = 16, variance of Sharpe ratios taken from the trial set, expected max annualized SR ≈ 0.29):
  - W1: PSR(0) 0.994, **DSR 0.88**.
  - W2: PSR 0.972, **DSR 0.71**.
  - Best EAR variant: DSR 0.53.

  The bot's promotion gate is DSR ≥ 0.95 (research/03 §A3). **Nothing here passes on our data alone.**
- **Bonferroni/Holm across 17 tests** needs t ≳ 2.98. The best premium t is 2.38.
- **The prior is not flat.** The premium has 35+ years of US evidence, a 46-country replication and two competing but serious explanations (risk: Savor-Wilson; attention or uncertainty: FL, BDLT, HNZ). That supports a small allocation backed by the prior more than the backtest t, but not a large one.
- **No lockbox is left.** We looked at 2005–2026 in full. The only clean out-of-sample test is live data from now on.

---

## 6. Costs, capacity and account size

- **Per-side cost.** The names held are mostly $100M–$1B ADV, so the bot model gives 4 bp half-spread + 1 bp ≈ 5 bp. Auction fills (MOC/MOO) cut the spread part in half.
- **Turnover.**
  - W2 trades 22.9× a year two-sided (about 2,000 entries a year, each about 1/140 of the sleeve), which costs 0.6–1.2%/yr.
  - W1 trades 46.6× (1.2–2.4%/yr) and leaves the sleeve idle 35% of days. Switching that capital to and from SPY/RSP costs about 0.1 bp per side.
- **Regulatory fees at Alpaca.** SEC and TAF are rounded up to the cent on every sell, so each sell costs at least $0.02. With W2 on a $10k account (≈$71 positions, ≈1,500–2,000 sells a year) that is about $35/yr, ≈0.35%. On $100k it is negligible.
- **Commission minimums.** IBKR Tiered's $0.35 minimum stays under 3 bp only if each order is at least $1,170. That means the sleeve itself needs ≥ **$165k for W2** (140 names) or ≥ **$70k for W1** (60 names). Below that, use Alpaca ($0 commission, fractional shares).
  - Caveat: Alpaca fractional orders are market orders only, during regular hours (research/04). They cannot use `cls`/`opg` auction orders, so small accounts pay the full half-spread (the 5 bp case).
  - At €100–$1k the sleeve is not practical: positions of about $1–7 would hit the per-order fee floor.
- **Capacity.** It is not a constraint for any retail size. At $10M the average order is about $70k, which is ≪1% of ADV for these names, so square-root impact stays below about 1 bp.
- **Taxes.** Every position is held for 7–22 sessions, so gains are short-term (ordinary income in the US). For a US taxable account, the after-tax edge is roughly the pre-tax edge × (1 − marginal rate) on the excess, and the beta part is also realized short-term. That is a real drag compared with a buy-and-hold core. It fits a tax-advantaged account better.

---

## 7. Recommended pre-registered spec: "Earnings-announcement premium sleeve" (EAP-W2)

Primary: W2. Secondary: W1, reported side by side, never mixed. Nothing below may be tuned after this document. Any change is a new, logged trial.

### 7.1 Signal and timing

1. **Events.** For each company: 8-Ks (form exactly `8-K`) whose `items` contain `2.02`, or contain `12` with acceptance between 2003-03-28 and 2004-08-22. Use `acceptanceDateTime` (UTC, converted to America/New_York). Drop any event within 5 sessions after a kept event.
2. **Reaction day.** day0 = the acceptance date if accepted before 16:00 ET and it is a session; otherwise the next session.
3. **Regular flag.** For each 10-Q/10-K (`reportDate` = period end P, `filingDate` = F), the regular release is the latest kept event with acceptance date in (P + 7 days, F]. Only regular events seed expected dates.
4. **Expected date.** For each regular event with reaction day d, E = first session ≥ d + 364 calendar days.
5. **Holding rule (W2).** Hold stock *i* over return days E−20 … E+1.
   - With `Execution::Close`: the target row decided at the close of day *t* contains *i* iff E−22 ≤ *t* ≤ E−1. The buy fills at the close of E−21 and the sell at the close of E+1.
   - With `Execution::Open`: the row at *t* contains *i* iff E−21 ≤ *t* ≤ E. Tested: it makes no material difference.
   - W1 is the same with −5 in place of −20.
6. **No update from the current quarter.** Do not change E if the company announces early or late this year. That is what was tested. (Exiting after an early release is a sensible later trial, untested.)

### 7.2 Universe and sizing

- **Universe:** S&P 500 members on decision day *t*, price ≥ $5, 20-day ADV ≥ $20M, at least one regular event seeding an E. Names that leave the index while held are sold at the next decision.
- **Weights:** equal weight 1/nₜ inside the sleeve. Use the engine's default bands (0.5% of equity, or 25% of the target weight) so that held names are not re-traded every day. If nₜ < 10 (W1 only), put the sleeve in RSP (or SPY).
- **Sleeve size:** 20–30% of the equity allocation, funded from the core equity slice and not added on top. It has beta ≈ 1, so it substitutes for passive equity. Use the bot's ERC sleeve combiner with clip [0.10, 0.50], with no leverage.
- **Accounts:** Alpaca for anything under about $165k (fractional, market-on-close-window orders). IBKR Tiered above that, with MOC orders.

### 7.3 Data pipeline (EDGAR endpoints and fields)

- **Endpoint:** `https://data.sec.gov/submissions/CIK{cik:010}.json`. edgar.rs already calls it for the SIC code. Also fetch each `filings.files[].name` from `https://data.sec.gov/submissions/`; the history is not complete without these.
- **Columns to keep:** `accessionNumber`, `form`, `items`, `acceptanceDateTime`, `filingDate`, `reportDate`. Keep 8-K rows with 2.02 or 12, and 10-Q/10-K/10-KT rows.
- **Store** them in `data/events/{TICKER}.json` (≈ 70 rows per company), merging predecessor CIKs exactly as in `PREDECESSORS` / `merge_predecessor`.
- **Volume:** about 1,800 requests once (≈4 min at 8/s), then one request per company per refresh.
- **Refresh:** weekly is enough. E needs only events at least 336 days old, so a stale feed cannot cause look-ahead. Its only cost is missing brand-new listings.
- **Config:** keep the User-Agent environment variable (`QBOT_SEC_USER_AGENT`) as edgar.rs does.

### 7.4 Validation in the bot's engine (in this order, with pass criteria fixed now)

1. **Rust event study** (`qbot events --study`). Reproduce §3.4 and §5.1 on the same universe:
   - share of volume peaks on day0 ≈ 70%;
   - E within ±5 sessions ≈ 92%;
   - expected-date AR(−20,+1) ≈ 47 bp after 2012.

   **Pass:** within ±10% of the numbers here, or a written explanation of the difference.
2. **Engine backtest, 2005-01-01 → latest.**
   - Runs: Alpaca and IBKR-Tiered presets × $10k / $100k / $1M × `Execution::Close` and `Execution::Open`.
   - Report: net CAGR, excess vs an equal-weight S&P member benchmark and vs SPY, Sharpe, max drawdown, turnover, costs. Separately for 2005–11, 2012–26 and 2021–26.
   - Log every run in the lab's trial record, so the DSR count includes these 17 trials and the 14 earlier lab signals.
   - **Pass (primary W2, $100k Alpaca, Execution::Close):** net excess vs EW universe ≥ +1.0%/yr with NW t ≥ 1.5 over 2005–26, **and** > 0 in 2021–26.
3. **Placebo in the engine.** Shift E by ±21 and ±31 sessions. **Pass:** every placebo's net excess < the real sleeve's, and |t| < 1.5.
4. **Portfolio test.** Default portfolio vs default portfolio with 25% of equity moved into EAP-W2.
   - **Pass:** Sharpe not lower, and max drawdown not more than 1 percentage point worse.
5. **Paper trading for 6–12 months.** This checks the plumbing, not the edge (§5.4: one year of a 5% tracking-error sleeve cannot confirm a 1–2% edge).
   - **Pass:** E within ±3 sessions for ≥ 75% of actual releases; realized cost per side ≤ 1.5× model; every decision logged with a timestamp earlier than the fill; no position held on day *t* for a company whose E came from an event less than 300 days old.
6. **Kill and review rules (live):**
   - Review if 36-month rolling net excess < −5%/yr. That is about 2σ below expectation with 4–5% tracking error.
   - Kill if the date hit rate drops below 60%, which would mean data trouble.
   - Kill if cost per side exceeds 2× the model.

### 7.5 What *not* to do, and later trials worth logging

- **Do not build EAR/SUE drift sleeves** for the S&P 500 (§5.3).
- **Do not make the premium a monthly lab ranking.** The lab's month-end quintiles blur a 7–22-session window and cannot express it.
- **Optional dashboard aid:** a binary lab signal, "expected to announce next calendar month" (the FL monthly version), for comparison.
- **Later trials, one at a time and each logged:**
  - (a) exit when the actual release comes early;
  - (b) overlap with the lab's low-volatility top fifth (Engelberg et al.: anomaly returns concentrate on announcement days);
  - (c) skip names in last quarter's top-EAR fifth (Milian reversal; −0.30% at the next release);
  - (d) date accuracy from a published earnings calendar instead of the 364-day rule.

---

## 8. Risks

- **Survivorship (data).** Our universe misses 44% of 2005's index members and 14% of 2020's. Reported excess for early years is likely overstated, mainly on day 0. 2021–26 (≥86% coverage) is still positive: W2 +2.9%/yr (t 1.3), W1 +5.5% (t 1.4). Fixing this needs delisted price histories (CRSP or a paid vendor).
- **Decay and crowding.** The premium shrank from about 59 to 47 bp per event between 2005–11 and 2012–26. HNZ argue it has moved to 8-K filing dates in general. A further 50% haircut leaves +0.5–1%/yr net.
- **Concentrated seasons.** The sleeve loads on whichever sectors report that week: banks in mid-January, April, July and October, and retailers late in each season. Returns cluster in reporting seasons. A bad season, such as 2018 (W1 −15.7%), can hit hard.
- **Event risk.** W2 holds about 140 names through their releases, so day-0 moves (mean |return| 4.4%) add idiosyncratic noise. Diversification across about 140 names keeps it manageable (tracking error 5.5%).
- **Date model failures.** Fiscal-calendar changes, mergers, 53-week years (+7-day shift) and companies that stop furnishing 2.02s all degrade accuracy quietly. That is why the live hit-rate monitor in §7.4.5 is there.
- **Implementation.** Alpaca fractional orders can't use auctions, so small accounts pay the full spread. The EDGAR User-Agent policy: set `QBOT_SEC_USER_AGENT` on the user's machine.
- **Multiple testing.** See §5.4. Treat the edge as plausible, not proven.

---

## References (all opened or index-verified 2026-12-21 unless marked)

- Ball, R., Kothari, S. P. (1991). Security returns around earnings announcements. *The Accounting Review* 66(4), 718–738. https://www.london.edu/faculty-and-research/academic-research/s/security-returns-around-earnings-announcements (record only)
- Barber, B., De George, E., Lehavy, R., Trueman, B. (2013). The earnings announcement premium around the globe. *JFE* 108(1), 118–138. https://econpapers.repec.org/RePEc:eee:jfinec:v:108:y:2013:i:1:p:118-138 ; WP (June 2011) read: https://en-coller.tau.ac.il/sites/nihul_en.tau.ac.il/files/media_server/Recanati/management/seminars/account/barber.pdf
- Bernard, V., Thomas, J. (1989). Post-earnings-announcement drift: delayed price response or risk premium? *JAR* 27, 1–36. https://econpapers.repec.org/RePEc:bla:joares:v:27:y:1989:i::p:1-36 (record only; effect size from secondary sources)
- Bernard, V., Thomas, J. (1990). Evidence that stock prices do not fully reflect the implications of current earnings for future earnings. *JAE* 13(4), 305–340. https://econpapers.repec.org/RePEc:eee:jaecon:v:13:y:1990:i:4:p:305-340 (record only)
- Brandt, M., Kishore, R., Santa-Clara, P., Venkatachalam, M. (2008). Earnings announcements are full of surprises. Working paper, Jan 2008. https://quantpedia.com/www/Earnings_Announcements_are_Full_of_Surprises.pdf (SSRN 909563)
- Chan, L., Jegadeesh, N., Lakonishok, J. (1996). Momentum strategies. *JF* 51(5), 1681–1713. https://econpapers.repec.org/RePEc:bla:jfinan:v:51:y:1996:i:5:p:1681-1713
- Chang, T., Hartzmark, S., Solomon, D., Soltes, E. (2014 WP). Being surprised by the unsurprising: earnings seasonality and stock returns. https://img.nber.org/conferences/2014/BEf14/Chang_Hartzmark_Solomon_Soltes.pdf
- Chari, V., Jagannathan, R., Ofer, A. (1988). Seasonalities in security returns: the case of earnings announcements. *JFE* 21(1), 101–121. https://minneapolisfed.org/research/staff-reports/seasonalities-in-security-returns-the-case-of-earnings-announcements
- Chordia, T., Goyal, A., Sadka, G., Sadka, R., Shivakumar, L. (2009). Liquidity and the post-earnings-announcement drift. *FAJ* 65(4), 18–32. https://econpapers.repec.org/RePEc:taf:ufajxx:v:65:y:2009:i:4:p:18-32
- Engelberg, J., McLean, R. D., Pontiff, J. (2018). Anomalies and news. *JF* 73(5), 1971–2001. https://econpapers.repec.org/RePEc:bla:jfinan:v:73:y:2018:i:5:p:1971-2001
- Frazzini, A., Lamont, O. (2007). The earnings announcement premium and trading volume. NBER WP 13090. https://www.nber.org/papers/w13090 ; draft read: https://pages.stern.nyu.edu/~afrazzin/pdf/The%20earnings%20announcement%20premium%20and%20trading%20volume%20-%20Frazzini%20and%20Lamont.pdf
- Heitz, A., Narayanamoorthy, G., Zekhnini, M. The disappearing earnings announcement premium. Working paper. https://papers.ssrn.com/sol3/papers.cfm?abstract_id=3296537 (abstract via https://sites.google.com/view/moradzekhnini/home ; SSRN blocked automated access)
- Heston, S., Sadka, R. (2008). Seasonality in the cross-section of stock returns. *JFE* 87(2), 418–445. https://econpapers.repec.org/RePEc:eee:jfinec:v:87:y:2008:i:2:p:418-445 (record only)
- Hou, K., Xue, C., Zhang, L. (2020). Replicating anomalies. *RFS* 33(5), 2019–2133. NBER version read: https://conference.nber.org/conf_papers/f102921/f102921.pdf
- Keloharju, M., Linnainmaa, J., Nyberg, P. (2016). Return seasonalities. *JF* 71(4), 1557–1590. https://econpapers.repec.org/RePEc:bla:jfinan:v:71:y:2016:i:4:p:1557-1590
- Keloharju, M., Linnainmaa, J., Nyberg, P. (2021). Are return seasonalities due to risk or mispricing? *JFE* 139(1), 138–161. https://econpapers.repec.org/RePEc:eee:jfinec:v:139:y:2021:i:1:p:138-161
- Kettell, L., McInnis, J., Zhao, W. (2022 WP). Why has PEAD declined over time? The role of earnings news persistence. https://business.columbia.edu/sites/default/files-efs/imce-uploads/CEASA/Events%20Page/PEAD_Declined_over_time.pdf
- Lou, D., Polk, C., Skouras, S. (2019). A tug of war: overnight versus intraday expected returns. *JFE* 134(1), 192–213. https://econpapers.repec.org/RePEc:eee:jfinec:v:134:y:2019:i:1:p:192-213
- Martineau, C. (2022). Rest in peace post-earnings announcement drift. *Critical Finance Review* 11, 613–646. https://cfr.ivo-welch.info/published/papers/martineau2021rest.pdf
- McLean, R. D., Pontiff, J. (2016). Does academic research destroy stock return predictability? *JF* 71(1), 5–32. (see research/02, research/03)
- Milian, J. (2015). Unsophisticated arbitrageurs and market efficiency: overreacting to a history of underreaction? *JAR* 53(1), 175–220. https://econpapers.repec.org/RePEc:bla:joares:v:53:y:2015:i:1:p:175-220
- Savor, P., Wilson, M. (2016). Earnings announcements and systematic risk. *JF* 71(1), 83–138. WP (Dec 2011) read: https://faculty.wharton.upenn.edu/wp-content/uploads/2012/04/Draft20111215p_edited.pdf
- SEC (2003). Conditions for use of non-GAAP financial measures (Regulation G; Form 8-K Item 12), Release 33-8176, effective 28 Mar 2003. https://www.sec.gov/file/and-33-8176
- SEC (2004). Additional Form 8-K disclosure requirements and acceleration of filing date, Release 33-8400, effective 23 Aug 2004. https://www.sec.gov/files/rules/final/33-8400.htm
- Subrahmanyam, A. (2025). Keeping it simple: how can post-earnings return drift exist and not exist simultaneously? SSRN 5930255. Summary read: https://anderson-review.ucla.edu/is-post-earnings-announcement-drift-a-thing-again
- Pre-FOMC drift (Lucca & Moench 2015; Kurov, Wolfe & Gilbert 2021): see research/01.
