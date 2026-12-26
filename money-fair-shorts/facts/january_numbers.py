"""Numbers behind videos 15 and 16. Usage: python facts/january_numbers.py SPY.csv GLD.csv gold_monthly.csv rf_daily.csv sp500_monthly.csv
SPY.csv and GLD.csv need date and adjclose (dividends included). gold_monthly.csv is github.com/datasets/gold-prices (Date, Price).
rf_daily.csv needs date and rf, the daily return of short US government bills. sp500_monthly.csv is github.com/datasets/s-and-p-500
(Shiller's monthly averages with dividends). Prices are not in this repo."""
import sys
import numpy as np, pandas as pd

rd = lambda f, c="date": pd.read_csv(f, parse_dates=[c]).set_index(c)
spy, gld = rd(sys.argv[1]).adjclose, rd(sys.argv[2]).adjclose
gold = rd(sys.argv[3], "Date").Price; rf = rd(sys.argv[4]).rf; sh = rd(sys.argv[5], "Date")
END = "2026-12-18"; spy, gld = spy[:END], gld[:END]

print("GOLD RACE: $100 from 4 January 1999 in gold and in the S&P 500 fund with dividends")
s = spy["1999-01-04":]; s = 100 * s / s.iloc[0]
# the metal's monthly average until the gold fund starts in November 2004, then the fund, which pays its own costs
g0 = gold["1999-01-01"]; early = 100 * gold["1999-01-01":"2004-10-01"] / g0; early.index = early.index + pd.Timedelta(days=14)
g = pd.concat([early, 100 * gold["2004-11-01"] / g0 * gld / gld["2004-11"].mean()])
at = lambda x, d: x[:d].iloc[-1]; T = [[100, 100]] + [[round(float(at(g, f"{y}-12-31"))), round(float(at(s, f"{y}-12-31")))] for y in range(1999, 2027)]
print("  [gold, stocks] at the start and at each year end 1999-2026:", T, "| last day", s.index[-1].date())
print("  years gold led at year end:", [1998 + i for i, (a, b) in enumerate(T) if a > b])
tr = (sh.SP500 + sh.Dividend.ffill() / 12) / sh.SP500.shift(1); top = gold["1980-01-01"]; back = gold["1980-02-01":][gold["1980-02-01":] > top].index[0]
print(f"  gold, monthly average: January 1980 ${top:.0f}, next above it in {back.date()}, lowest in between ${gold['1980-02-01':back].min():.0f} in {gold['1980-02-01':back].idxmin().date()}")
print(f"  $100 in stocks with dividends over the same stretch: ${100 * tr['1980-02-01':back].prod():.0f} | prices of everyday goods x{sh['Consumer Price Index'][back] / sh['Consumer Price Index']['1980-01-01']:.2f}")
for y in (1980, 1990, 1999, 2005, 2010, 2016): print(f"  start January {y}, to November 2026: gold {100 * gold['2026-11-01'] / gold[f'{y}-01-01']:.0f}, stocks {100 * tr[f'{y}-02-01':'2026-11-01'].prod():.0f}")

print("ALL AT ONCE: $1,200 today, or $100 a month for 12 months with the rest in short US government bills. Value after the 12th payment month")
def race(px, bill, name, n=12):  # bills are rounded to 0.01% a day in this file, so the waiting cash is approximate
    r, b = px.pct_change().shift(-1), bill.shift(-1); R, B = r.values, b.values; out = []
    for i in range(len(px) - n):
        lump = 1200.0; inv = 0.0; cash = 1200.0
        for k in range(n):
            inv += 100; cash -= 100; j = i + k; lump *= 1 + R[j]; inv *= 1 + R[j]; cash *= 1 + B[j]
        out.append((px.index[i], lump, inv + cash))
    o = pd.DataFrame(out, columns=["t", "lump", "drip"]).set_index("t").dropna(); w = o.lump > o.drip
    print(f"  {name}: {len(o)} starts {o.index[0].date()} to {o.index[-1].date()} | all at once ahead {w.mean():.1%} | typical ${o.lump.median():.0f} against ${o.drip.median():.0f}, average gap ${(o.lump - o.drip).mean():.0f}")
    q = o.lump - o.drip; print(f"    worst for all at once: {q.idxmin().date()} ${o.lump[q.idxmin()]:.0f} against ${o.drip[q.idxmin()]:.0f} | best: {q.idxmax().date()} ${o.lump[q.idxmax()]:.0f} against ${o.drip[q.idxmax()]:.0f} | when it lost, typical gap ${-q[~w].median():.0f}; when it won ${q[w].median():.0f}")
    print(f"    starts where money was lost after a year: all at once {(o.lump < 1200).mean():.0%}, monthly {(o.drip < 1200).mean():.0%}")
    if len(o) == 324: print("    every start, 1 = all at once ahead:", "".join("1" if x else "0" for x in w))
    w3 = {f"{a}s": f"{w[str(a):str(a + 9)].mean():.0%}" for a in range(o.index[0].year // 10 * 10, 2030, 10)}; print("    by decade:", w3)
m = spy.resample("MS").first(); bm = (1 + rf).resample("MS").prod() - 1
race(m, bm.reindex(m.index).ffill(), "S&P 500 fund, first trading day of each month")
idx = (tr.fillna(1)).cumprod(); race(idx["1926-07-01":"2026-11-01"], bm.reindex(idx["1926-07-01":"2026-11-01"].index).ffill(), "Shiller monthly averages")
