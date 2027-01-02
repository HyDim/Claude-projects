# 14 — Odd-lot priority in US issuer tender offers: can a small account collect it?

*Started 2026-12-22. Prices run through the 21 December 2026 close. This is research, not investment advice.*

*Section 2 (pre-registration) was written before any price was loaded and has not been edited. Anything added after seeing results is marked "post hoc".*

---

## 0. The short version

- **The main rule fails, and I would not build this.** Buying only when the guaranteed price is at least 15% above the market, and paying the 10% treaty withholding, found 2 trades in the 23 clean years (2001–2023). Together they made $736. That is about €28 a year for a €5,000 account and €5 a year for a €300 account.
- **The price gap is real, and US withholding tax takes most of it.** With nothing withheld, buying at a gap of 5% or more made money on 31 of 32 clean trades, a median of $84 each. With 10% withheld from the gross payment, the same 32 trades lost $896 in total. With 30% they lost about $9,150.
- **Under the rule I set in advance, the verdict is "only if the broker withholds nothing".** The no-withholding version clears all five tests, with €113 a year on €5,000 against a bar of €100. It drops to €99.5 once I charge the Canadian tax that the best trade (XBiotech) would probably have paid.
- **I found no evidence that a broker available to you would withhold nothing.** All three open offers say the withholding agent will generally take 30%, or the treaty rate with the right form. I found nothing from Interactive Brokers on this, or on how it marks odd lots. Trading 212 staff said in 2024 that it does not offer tender elections at all.
- **It stays small even when it works.** The size is capped at 99 shares. The no-withholding version averaged €20 a year on €300, €62 on €1,000 and €113 on €5,000, from about 1.4 trades a year.
- **The recent winner was one odd event.** Anebulo (ANEB) made $187 to $221 on 99 shares. Without it, the 2024–2026 trades made about $60 in three years.
- **Prices now move before you can act.** Between the last close quoted in the offer document and the first close after filing, about four fifths of the gap disappears for the median offer. That was already true in 2001–2007.
- **Nothing open today qualifies.** Seer is the closest: the floor is 5.7% above Monday's close, worth about +$2 on 99 shares with no withholding and −$18 at 10%.

### Main results, 99 shares per trade, all costs included

Clean years are 2001–2023. The last three columns are average euros per year for each account size.

| Trial | Gap | Withheld | Trades | Total | Median | Without best | 90% interval for the mean | €300 | €1,000 | €5,000 |
|---|---|---|---|---|---|---|---|---|---|---|
| **1 (main)** | 15% | 10% | 2 | +$736 | +$368 | +$252 | 252 to 484 (2 trades) | 5 | 17 | 28 |
| **2** | 5% | 0% | 32 | +$3,232 | +$84 | +$2,748 | 68 to 136 | 20 | 62 | 113 |
| 3 | 5% | 10% | 32 | −$896 | −$31 | −$1,379 | −69 to 14 | −7 | −12 | −26 |
| 4 | none | 0% | 346 | +$17,862 | +$26 | +$13,585 | 25 to 81 | −11 | 39 | 222 |
| 5 | none | 10% | 346 | −$74,719 | −$137 | −$78,996 | −262 to −172 | −143 | −397 | −1,396 |
| 6 (next open) | 15% | 10% | 3 | +$718 | +$235 | +$244 | 84 to 394 | 5 | 17 | 27 |
| 7 (next open) | 5% | 0% | 31 | +$3,026 | +$77 | +$2,553 | 65 to 132 | 20 | 61 | 106 |
| 8 | 50% | 30% | 0 | n/a | n/a | n/a | n/a | 0 | 0 | 0 |
| 9 (with OTC) | 15% | 10% | 2 | +$736 | +$368 | +$252 | as trial 1 | 5 | 17 | 28 |
| 10 (with OTC) | 5% | 0% | 33 | +$3,247 | +$83 | +$2,763 | 67 to 132 | 20 | 62 | 114 |

### The pass bar

| Test | Trial 1 (main) | Trial 2 (nothing withheld) |
|---|---|---|
| 1. Net profit above zero, 2001–2023 | yes, +$736 | yes, +$3,232 |
| 2. Still above zero without the best trade | yes, +$252 | yes, +$2,748 |
| 3. Lower end of the 90% interval above zero | yes on paper, with 2 trades | yes, +$68 |
| 4. €5,000 account makes €100 a year and beats SPY | **no**, €28 (SPY on the same cash and days: €6) | yes, €113 (SPY: €50); **€99.5** after Canadian tax on XBiotech |
| 5. One qualifying offer a year, 2019–2023 | **no**, 1 in five years | yes, 8 in five years |

## 1. How the trade works

A company offers to buy back its own shares at a fixed price, or at a price it picks inside a range. If too many shares are tendered, it buys a fraction from everyone. SEC rule 13e-4(f)(3)(i) lets the company first take every share from holders of fewer than 100 shares who tender everything they own [full text]. The offer document has to grant that priority, and many do.

A small holder can therefore buy up to 99 shares below the offer's minimum price, tender them all, and expect to be taken in full. Larger holders can't, because they would be left with the unsold part. That is why the gap can stay open.

Three things can break it. The company can end the offer. It can lower its price while the offer is open, as Home Depot did in 2007 and Sunstone did in 2008. The payment can be taxed as a dividend on the full amount rather than on the profit.

## 2. Pre-registration (written 2026-12-22, before any price was loaded for this study)

**What had already been seen.** The coordinator ran a pilot on 2024 to 2026 and looked at offer prices against the first close after filing. Those three years are therefore "seen" and can only confirm. Offers filed from 2001 to 2023 are the clean test. Before writing this section I had only counted how many filings match the search phrases per year. I had loaded no prices and no offer terms outside the pilot's.

**Sample.** Every SC TO-I filing (initial and amendments) that EDGAR full-text search returns for "odd lot", "odd lots", "fewer than 100 shares", "less than 100 shares", "99 or fewer shares" or "odd lot priority", from 2001 to 21 December 2026. One row per offer. A new initial SC TO-I is a new offer, and amendments belong to the offer they amend. SC 13E3 filings with the same phrases are a second group, reported separately.

**Eligible offers.** All of these must hold, read from the offer document:
1. The offer is a cash offer by the issuer for its own ordinary shares or ADSs. Funds, REIT-style non-traded shares, preferred shares, notes, warrants, options and employee-only offers are out.
2. The shares trade on NYSE, NYSE American or Nasdaq. OTC-quoted shares go in a separate group.
3. The document gives holders of fewer than 100 shares who tender everything priority over proration.
4. There is no record date that shuts out someone who buys after the announcement.
5. The minimum price is stated in dollars.

**Entry.** Main: the first close after the filing date. Also reported: the next open after that close. Prices are unadjusted for later splits. A price series is accepted only if it matches a closing price quoted in the offer document to within 3%, or if I check it by hand.

**Entry rule.** The gap is (guaranteed minimum price ÷ entry price) − 1.
- **Main rule: enter only if the gap is at least 15%.** That covers 10% treaty withholding on the gross proceeds (costing 11% of the entry price at break-even) plus about 4% for commission, currency conversion and spread.
- Second rule: enter if the gap is at least 5%, for an investor from whom nothing is withheld.
- Comparison: enter every eligible offer.

**Position.** 99 shares, or as many whole shares as the account can pay for. Accounts of €300, €1,000 and €5,000, converted at that day's EUR/USD. Cash is tied up from entry to payment. When offers overlap, the earlier entry has the cash, and on the same day the larger gap goes first. No borrowing.

**Exit.** Paid at the final purchase price in the last amendment, five business days after the final expiry. The holder tenders at the price the offer determines, which counts as tendering at the minimum. If the final price can't be found, I use the minimum. If the offer is cancelled, the shares are sold at the first close after the cancellation is filed.

**Costs, fixed now.** $1.00 commission per trade; $2.00 for each currency conversion, one in and one out; half the spread on every market trade, set at 0.5% of price for shares at $10 or more, 1% from $2 to $10, and 2% below $2. No corporate-action fee unless a published one turns up. A tender exit has no commission and no spread.

**US withholding on gross proceeds.** 10% treaty rate in the main case for US issuers. Also 0% (the broker accepts a certificate that the holder sold everything) and 30%. Foreign issuers get 0% US withholding.

**Missing prices.** If Yahoo has no prices, the event is out of the main result. The closing price quoted in the document is used for a separate bounded estimate, because that price usually comes before the announcement and so overstates the gap.

**Trials.**

| # | Gap needed | Withholding | Entry | Shares |
|---|---|---|---|---|
| 1 (main) | 15% | 10% | first close | listed |
| 2 | 5% | 0% | first close | listed |
| 3 | 5% | 10% | first close | listed |
| 4 | none | 0% | first close | listed |
| 5 | none | 10% | first close | listed |
| 6 | 15% | 10% | next open | listed |
| 7 | 5% | 0% | next open | listed |
| 8 | 50% | 30% | first close | listed |
| 9 | 15% | 10% | first close | listed and OTC |
| 10 | 5% | 0% | first close | listed and OTC |

Anything added later counts as a further trial and is marked "post hoc".

**Pass bar.** Trial 1 passes only if all five hold:
1. Net profit is positive over the clean years, 2001 to 2023.
2. It stays positive in the clean years with the single best event removed.
3. The lower end of the 90% bootstrap interval for mean net profit per event (resampling events) is above zero in the clean years.
4. The €5,000 account earns at least €100 a year on average over the clean years, and more than the same cash would have made in SPY over the same days.
5. At least one offer a year qualified on average over 2019 to 2023, so there is something to trade.

If Trial 1 fails and Trial 2 clears the same five tests, the verdict is "only if the broker withholds nothing", which stands or falls on what section 7 can verify.

## 3. Data, and what was lost

**Offers.** EDGAR full-text search and the quarterly form indexes gave 691 issuer offers that mention odd lots and looked like share offers. After I read the terms out of each document:

| Outcome | Offers |
|---|---|
| Used in the results (366 listed, 13 OTC) | 379 |
| Qualify, but no price series I could validate (141 listed, 37 OTC) | 178 |
| Not listed, or listing unknown | 61 |
| Record date shuts out new buyers | 31 |
| No odd-lot priority | 26 |
| Preferred shares, Canadian-dollar prices, funds, duplicates and similar | 13 |
| Still open today | 3 |

**Prices.** Yahoo's own API refused my requests all day (HTTP 429). I used a public copy of Yahoo's data on Hugging Face, plus four older public price sets. A series counts only if it matches a close quoted in the offer document to within 3%, or if I checked it by hand. For newly listed companies there is no earlier close to match, so those nine rest on the raw price alone.

**The lost offers.** For 141 listed offers, all from 2001–2023, I found no usable prices. That is 29% of the clean listed sample. Most date from 2001–2008 and belong to companies that were later bought or delisted. They tend to be small, and small companies had the wider gaps, so my totals are probably too low. A bound (post hoc):

| €5,000 account, a year | Results as reported | Lost offers added, 40% of the quoted gap left at entry | Lost offers added, bought at the pre-offer close (impossible in practice) |
|---|---|---|---|
| Trial 1 | €28 | €31 | €68 |
| Trial 2 | €113 | €164 | €320 |

The 40% figure is generous, since the median offer I could price kept 22%. None of the lost offers with a gap dates from 2019 or later, so trial 1 fails tests 4 and 5 even under the impossible bound.

**Checks by hand.** I read the final amendment of every trade with a gap of 5% or more. I viewed 18 random others against their documents, and found one wrong final price. I then compared every final price with the last amendments, corrected about 30 where the company had changed its price mid-offer, and filled in the country for 13 foreign issuers whose filings left it blank. For nine offers I never found the final price and used the minimum, as registered. None of the nine is a trade in trials 1, 2 or 3.

## 4. Results

### 4.1 How often it happens

| Period | Qualifying listed offers a year | Trades at 5%+ | Trades at 15%+ | Trial 2 total | Trial 3 total (10% withheld) |
|---|---|---|---|---|---|
| 2001–2006 | 24 | 8 | 0 | +$442 | −$652 |
| 2007–2011 | 21 | 3 | 1 | +$462 | +$175 |
| 2012–2015 | 26 | 11 | 0 | +$1,248 | −$558 |
| 2016–2018 | 16 | 2 | 0 | +$301 | −$23 |
| 2019–2023 | 16 | 8 | 1 | +$778 | +$162 |
| 2024–2026 (seen) | 7 | 3 | 3 | +$286 | +$245 |

Offers per year count priced and unpriced offers. Trades count priced ones only. Offers with the priority have become less common. About 9% of the clean priced offers had a 5% gap at the first close after filing, and 0.6% had 15%.

### 4.2 The trades that matter

All clean trades with a gap of 9% or more, and every seen trade. Net figures are for 99 shares.

| Filed | Company | Entry | Paid | Gap | Net, nothing withheld | Net, 10% if US issuer |
|---|---|---|---|---|---|---|
| 2001-04-16 | Peoples Holding | 21.00 | 23.00 | 9.5% | +$183 | −$45 |
| 2001-06-01 | Intelligent Systems | 4.75 | 5.25 | 10.5% | +$40 | −$12 |
| 2001-09-10 | LTC Properties | 5.18 | 5.75 | 11.0% | +$46 | −$11 |
| 2010-06-30 | Global Sources (Bermuda) | 8.01 | 9.00 | 12.4% | +$85 | +$85 |
| 2011-12-13 | Seaspan (Marshall Islands) | 12.34 | 15.00 | 21.6% | +$252 | +$252 |
| 2012-05-25 | JAKKS Pacific | 18.14 | 20.00 | 10.3% | +$170 | −$28 |
| 2012-11-30 | UTStarcom (Cayman) | 1.05 | 1.20 | 14.3% | +$8 | +$8 |
| 2013-11-13 | Bridgepoint Education | 17.72 | 19.50 | 10.0% | +$162 | −$31 |
| 2014-04-30 | Global Sources (Bermuda) | 8.88 | 10.00 | 12.6% | +$97 | +$97 |
| 2015-06-02 | Global Net Lease | 9.23 | 10.50 | 13.8% | +$112 | +$8 |
| 2015-06-26 | Global Sources (Bermuda) | 6.88 | 7.50 | 9.0% | +$50 | +$50 |
| 2016-02-05 | Fortress Investment | 3.79 | 4.75 | 12.1% | +$86 | +$39 |
| 2018-09-14 | Blue Bird | 25.65 | 28.00 | 9.2% | +$215 | −$62 |
| 2019-01-14 | Truett-Hurst | 2.19 | 2.40 | 9.6% | +$14 | −$10 |
| 2020-01-14 | XBiotech (Canada) | 24.94 | 30.00 | 20.3% | +$484 | +$484 before Canadian tax |
| 2025-04-08 | Presidio Property (seen) | 0.57 | 0.68 | 19.3% | +$5 | −$2 |
| 2025-12-22 | Anebulo (seen) | 1.19 | 3.50 | 194% | +$221 | +$187 |
| 2026-03-24 | Robin Energy (seen, Marshall Islands) | 2.32 | 3.00 | 29.3% | +$60 | +$60 |

The full table, with accession numbers, is `events.csv` in the scratch folder. Its columns for shares accepted, proration and odd-lot shares were read by a script and only partly checked. Proration was found for 148 of the 379 priced offers.

### 4.3 Losses and cancelled offers

- Six of the 346 clean priced offers were cancelled, three of them in March 2020. MGM was the worst: a buyer who ignored the gap and held 99 shares lost $1,621.
- One of the 32 trades in trial 2 was cancelled. LTC Properties in 2002 lost $194, and it is the only losing trade there.
- ATI Physical Therapy (OTC, December 2024) had a 31% gap and cancelled when too few shares came in. It lost $109. A wide gap often means the market doubts the offer.
- Ignoring the gap is a bad idea at any tax rate. Trial 4 earns less than SPY on the same cash for all three account sizes, and its largest loss in 2024–2026 was $6,052 on Coca-Cola Consolidated, whose shares traded above the offer range.

### 4.4 How fast the gap closes

For 354 listed offers I have both a close quoted in the document and the first close after filing.

- The median share price had risen 4.7% by that first close.
- 83 offers had a 5% gap at the quoted close, and 29 of them still had one at entry. For 15% the numbers are 35 and 5.
- The median offer with a gap kept 22% of it. By period the figure ran from 12% to 33% with no steady trend, so I can't say prices react faster now than 20 years ago.
- About half the filings reached EDGAR before the 9:30 open, a fifth during trading and the rest after the close. Offers are often announced in a press release first, sometimes the evening before.
- Waiting a day costs little. Entering at the next open cut trial 2 from $3,232 to $3,026. Buying on the filing day itself (post hoc, 248 offers filed before 15:00 New York time) also changed little: the median price was 0.1% different.

### 4.5 Post hoc checks

- **Selling in the market before expiry, which avoids the withholding, earns nothing.** Buying the 32 trades of trial 2 and selling two sessions before expiry lost $125 in total, with an interval for the mean of −$37 to +$25. All the profit comes from being paid by the company.
- **Trading only foreign issuers at 5% and US issuers at 15%**, with 10% withheld from the US ones, gave 7 clean trades and $1,003, or €37 a year on €5,000. Nearly half is XBiotech before Canadian tax. This rule was chosen after seeing the table above, so treat it as an idea.
- **Canadian tax on XBiotech.** Canada treats a buyback above paid-up capital as a dividend. The Bulgaria–Canada treaty caps the tax at 15% [full text]. Using the paid-up capital in the document, that is about $345 on 99 shares. The trade's profit falls from $484 to about $139, and at the 25% rate without the treaty it loses about $91.

## 5. What crowding looks like

Odd-lot priority has limits when many people use it. Global Sources took 13,977 odd-lot shares in 2010, 517,868 in 2014 and 235,255 in 2015. Robin Energy took 339,775 odd-lot shares in 2026, a third of its offer.

Anebulo's document said that if odd-lot tenders passed 300,000 shares, the company would not prioritise them and would prorate everyone. Holders tendered 134,306. Larger holders were paid for about 3.5% of their shares. Had the limit been passed, a 99-share holder would have sold about 3 shares at $3.50 and kept the rest, worth about $1.10 each during the offer and $0.26 by November 2026.

## 6. What the literature says

- Lakonishok and Vermaelen (1990) found abnormal returns above 9% in under a week from buying before expiry and tendering [abstract].
- Kadapakkam and Seth (1994) found 1.36% to 1.74% on a related strategy [abstract].
- Peyer and Vermaelen (2009) still reported 8.6% for 1987–2001 [secondary].
- Gray (2005) argued that the earlier returns were overstated and that with 2% costs the trader would stay out [full text].
- Kadapakkam, Zhang and Yildirim (2020) found that the profits "have disappeared" in 2000–2015 [abstract].

These studies mostly cover traders who are prorated. The odd-lot version survived longer because it can't be scaled up. My results agree that the gap still exists for 99 shares, and that it is small.

## 7. Can someone in Bulgaria actually do it?

### 7.1 Withholding tax decides the result

US law treats a company buying its own shares either as a sale (no US tax for a foreign holder) or as a dividend (30%, or the treaty rate, on the whole payment). Section 302 of the tax code decides which. Someone who sells every share they own normally counts as a seller. The withholding agent can't see that, so it usually withholds first.

- Seer, BARK and Gran Tierra all say the agent will generally withhold 30% of the gross payment unless a form supports a lower rate [full text].
- The US–Bulgaria treaty rate on ordinary dividends is 10%, or 5% for companies owning 10% or more [full text of the Senate report].
- Some brokers do accept a certificate that the holder has sold out. BMO InvestorLine publishes a form for it [full text], and an IRS private ruling describes a broker setting the tax aside and asking for a certificate within 60 days [full text]. I found no such form or policy at Interactive Brokers or any other broker that serves Bulgaria.
- A holder can ask the IRS for the money back with Form 1040-NR. That needs a US taxpayer number. I did not verify the time or cost.

**Worked example, Blue Bird 2018.** You buy 99 shares at $25.65 and pay $2,555 with costs. The company pays $28.00 a share, or $2,772.

| Withheld | Tax taken | Net result |
|---|---|---|
| 0% | $0 | +$215 |
| 10% (treaty) | $277 | −$62 |
| 30% (no treaty form) | $832 | −$617 |

At 10% withholding the minimum price has to be 11.1% above your entry price before any other cost. At 30% it has to be 42.9% above.

Bulgarian tax is left out of every figure. It would lower the profits further.

### 7.2 Interactive Brokers

- Elections for voluntary corporate actions go through the Corporate Actions Manager in the client portal. For US offers, instructions are due by 12:00 New York time on the day before expiry; later ones are best efforts [full text].
- The tool supports price elections in Dutch auctions. You must submit an election for each offer, because standing instructions aren't accepted [full text].
- There is no fee for voluntary corporate actions outside a few listed markets. US stock trades cost at least $0.35 or $1.00, and currency conversion at least $2.00 [full text]. My cost model matches.
- **Not verified:** whether IBKR passes on the odd-lot certification, whether it withholds at 10% or 30% for a Bulgarian client with a valid W-8BEN, and whether it accepts a Section 302 certificate. The odd-lot box is part of the letter of transmittal, so if the broker doesn't mark it you are prorated like everyone else.

### 7.3 Trading 212

A staff member wrote on 10 July 2024: "We do not currently provide access to tender offers. As such corporate events are not supported yet, we handle them by following the default market terms." [full text]. The default is to keep the shares, so the trade can't be done there. I found nothing newer.

### 7.4 Buying the shares

EU rules that stop retail investors buying US ETFs (the missing key information document) don't cover ordinary shares. The EU supervisors' Q&A says "Stocks are not PRIIPs" and Spain's regulator says shares held directly are out of scope [full text]. An individual offer can still exclude residents of some countries, and a broker can block very small or OTC shares. I did not test an account.

### 7.5 The odd-lot conditions

You must own fewer than 100 shares in total, counting every account, and tender all of them. Buying 99 shares in each of two accounts breaks the condition. In a Dutch auction you should tender at the price the company determines. That counts as tendering at the minimum, and choosing a higher price can leave you unsold.

## 8. Offers open on 22 December 2026

This is information, not advice. Net figures are for 99 shares at the 21 December close, paid at the minimum, with this note's costs.

| Company | Terms | Expires (New York) | Close 21 Dec | Gap to minimum | Net at 0% / 10% withheld | Catch |
|---|---|---|---|---|---|---|
| Seer (SEER) | $40M at $2.05–2.35, odd-lot priority | 29 Dec, 17:00 | $1.94 | 5.7% | +$2 / −$18 | IBKR instructions due 28 Dec, 12:00, and the purchase has to settle first. Shares closed at $1.43 before the offer, so a cancellation would hurt. At $2.35 the figures are +$32 / +$8 |
| Gran Tierra (GTE) | $80M at $9.95–10.95, odd-lot priority | 19 Jan, just after 23:59 | $9.84 | 1.1% | −$4 / −$102 | At 10% withheld it loses even at the top of the range (−$13) |
| BARK (BARK) | $5M at $9.50–10.50, odd-lot priority | 18 Feb, midnight | $9.62 | −1.2% | −$26 / −$120 | Already above the minimum. The offer is conditional on not causing a delisting |

None meets the 15% rule. Seer had a 12% gap at the first close after filing and meets the 5% rule, which only pays if nothing is withheld. PLAYSTUDIOS (MYPS) expired on 10 December.

## 9. Corrections to the pilot

| Pilot | What the documents show |
|---|---|
| INVE had a usable odd-lot offer | It has no odd-lot priority; the offer only prorates. The shares fell to about $2.19 after expiry |
| SQFT was profitable | The price and split adjustment hold up, and the gap was 19%. The profit is between −$2 and +$5 because the share costs $0.57 |
| ANEB earned about $230 | $221 with nothing withheld, $187 at 10%. The two filings are one offer, and the pilot missed the 300,000-share limit |
| YEXT was profitable | The gap was 4.0%: +$11 with nothing withheld, −$46 at 10% |
| RBNE didn't qualify | It did. The pilot matched an April amendment and a price not adjusted for a later reverse split. The first filing was 24 March, with a 29% gap and +$60 |
| ATIP price lookup failed | It had a 31% gap on the OTC market and the offer was cancelled |
| SEER and GTE counted as gains | Both are still open. Gran Tierra's gap is 1.1%, which doesn't cover costs |
| About $300 in total on 99 shares each | Closed listed offers in 2024–2026 with a 5% gap: $286 with nothing withheld, $245 at 10%. All but about $60 is Anebulo |

## 10. Limits and departures from the plan

- **Ten trials were registered, all are reported, and five post hoc checks were added (three in 4.5, the filing-day entry in 4.4 and the bound in section 3).** The main rule has only two clean trades, so its interval means little.
- **Repairs made after the first results.** I added nine newly listed companies, corrected about 30 final prices, and fixed the country for 13 foreign issuers. These changed trial 2 on €5,000 from about €103 to €113 a year and trial 1 from $587 to $736. The verdict was the same before and after.
- **The SC 13E3 group was not analysed.** I counted 120 initial filings with the search phrases, 101 of them with no nearby issuer tender offer by the same company. I'd expect most to be going-private deals, but I didn't read them, and I can't say whether that group is better.
- **The search has holes.** EDGAR's search returned errors for some queries, and two companies (MSC Industrial and Virtus Investment Partners, both 2016) were dropped by a name filter by mistake.
- Trials 4 and 5 may still contain a few preferred shares or misread terms. I read every document by hand only for gaps of 5% or more.
- The €5,000 account holds cash most of the time. I compared it with SPY only on the days the cash was in use.
- I didn't place an order or ask a broker.

## 11. What would change the answer

One written answer from Interactive Brokers decides it: "If I hold fewer than 100 shares and tender all of them in a US issuer tender offer, do you submit the odd-lot certification, and do you withhold tax for a Bulgarian resident with a W-8BEN, or accept a Section 302 certificate instead?"

If the answer is that they mark odd lots and withhold nothing, trial 2 is worth doing by hand. Expect one or two trades a year and roughly €60 to €110 a year. That doesn't justify a scanner. A free EDGAR alert for form SC TO-I would be enough. If they withhold 10%, drop it.

## 12. Sources (opened on 2026-12-22)

Filings and rules:
- EDGAR full-text search, form indexes and filings, 2001–2026 [full text]: https://efts.sec.gov/LATEST/search-index , https://www.sec.gov/Archives/edgar/full-index/ . Open offers: Seer 0001193125-26-480850 and amendment 0001193125-26-495976, BARK 0001140361-26-047914 and amendment 0001140361-26-048361, Gran Tierra 0001193125-26-503422.
- SEC rule 13e-4 [full text]: https://www.law.cornell.edu/cfr/text/17/240.13e-4
- US–Bulgaria tax treaty, Senate Executive Report 110-16 [full text]: https://www.govinfo.gov/content/pkg/CRPT-110erpt16/html/CRPT-110erpt16.htm
- Canada–Bulgaria tax convention, Bill S-3, Schedule 4 [full text]: https://parl.ca/Content/Bills/362/Private/S-3/S-3_4/sche4E.html
- IRS private ruling 200552007 [full text]: https://www.stayexempt.irs.gov/pub/irs-wd/0552007.pdf
- BMO InvestorLine Section 302 form [full text]: https://www.bmoinvestorline.com/adviceDirect/pdfs/s302_tender_certification_en.pdf
- EU supervisors' PRIIPs Q&A [full text]: https://www.esma.europa.eu/sites/default/files/library/jc_2017_49_jc_priips_qa.pdf
- CNMV PRIIPs FAQ [full text]: https://internet.cnmv.es/docportal/Legislacion/FAQ/FAQPRIIPS_en.pdf

Brokers:
- IBKR Ireland, corporate action instructions [full text]: https://www.interactivebrokers.ie/en/trading/corp-action-instructions.php
- IBKR, voluntary corporate action FAQ [full text]: https://www.interactivebrokers.com/support/faq/content/information-regarding-voluntary-corporate-action-1163237894
- IBKR Ireland fees [full text]: https://www.interactivebrokers.ie/en/pricing/other-fees.php , https://www.interactivebrokers.ie/en/pricing/commissions-stocks.php , https://www.interactivebrokers.ie/en/pricing/commissions-spot-currencies.php
- Trading 212 community, staff answer [full text]: https://community.trading212.com/t/tendering-shares/72583

Papers:
- Lakonishok and Vermaelen (1990), Journal of Finance 45 [abstract]: https://ideas.repec.org/a/bla/jfinan/v45y1990i2p455-77.html
- Kadapakkam and Seth (1994), Journal of Finance 49 [abstract]: https://ideas.repec.org/a/bla/jfinan/v49y1994i1p291-306.html
- Peyer and Vermaelen (2009), Review of Financial Studies 22 [secondary]: https://ideas.repec.org/a/oup/rfinst/v22y2009i4p1693-1745.html
- Gray (2005), MPRA paper 8584 [full text]: https://mpra.ub.uni-muenchen.de/8584/1/MPRA_paper_8584.pdf
- Kadapakkam, Zhang and Yildirim (2020) [abstract]: https://scholarsmine.mst.edu/bio_inftec_facwork/359

Data:
- Prices: https://huggingface.co/datasets/defeatbeta/yahoo-finance-data (copy of Yahoo data, ODC-BY), public price sets on Kaggle, and a few direct Yahoo downloads.
- EUR/USD: ECB reference rates, https://data-api.ecb.europa.eu

**Not verified or not reachable.** IBKR's handling of odd lots and withholding; Bulgarian tax; the cost of a US refund claim; any Trading 212 change since July 2024. Yahoo's API (429), Stooq and Nasdaq's API refused or timed out.

## 13. Files

All in `/tmp/claude-0/s/245975284587/scratchpad/oddlot/`, which is temporary:
- `events.csv`: one row per offer, 691 rows, with the reason each was used or dropped.
- `final.py`, `merge.py`, `manual.json`: build the table and apply hand corrections.
- `sim.py`, `full.py`: the ten trials. `extra.py`, `post.py`: periods, lost offers, Canadian tax and post hoc checks.
- `full.out`, `extra.out`: the printed results behind the tables.
