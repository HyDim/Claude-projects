"""Numbers behind videos 10 to 14. Usage: python facts/backlog_numbers.py SPY.csv BTC-EUR.csv
SPY.csv needs date, open, close, adjclose (dividends included), high, low. BTC-EUR.csv needs date, open, high, low, close. Prices are not in this repo."""
import sys
import numpy as np, pandas as pd

d = pd.read_csv(sys.argv[1], parse_dates=["date"]).set_index("date")
d = d[:"2026-12-18"]
tot = d.adjclose.pct_change().fillna(0)
day = d.close / d.open - 1
night = (1 + tot) / (1 + day) - 1
night.iloc[0] = 0

print("NIGHT SHIFT: S&P 500 fund with dividends, $100, day = open to close, night = close to next open")
for a in ["1999-01-05", "2000-01-03", "2006-01-03", "2010-01-04", "2016-01-04", "2020-01-02"]:
    n, y, t = (100 * (1 + x[a:]).prod() for x in (night, day, tot))
    cost = 100 * ((1 + night[a:]) * (1 - .0002) ** 1).prod()
    print(f"  from {a}: night {n:.0f}  day {y:.0f}  both {t:.0f} | night, 0.02% lost a day {cost:.0f} | 0.05% {100*((1+night[a:])*.9995).prod():.0f} | days {len(night[a:])}")
yr = pd.DataFrame({"night": (1 + night).groupby(night.index.year).prod() - 1, "day": (1 + day).groupby(day.index.year).prod() - 1})
print("  years night beat day:", (yr.night > yr.day).sum(), "of", len(yr)); print((yr * 100).round(0).astype(int).T.to_string())

print("UNLUCKY BUYER: $100 a year in the S&P 500 fund with dividends")
for a, b in [(1999, 2026), (2000, 2026), (2007, 2026)]:
    end = d.adjclose.iloc[-1]; g = [x for y, x in d.adjclose.groupby(d.index.year) if a <= y <= b]
    n = len(g); top = sum(100 * end / x.max() for x in g); low = sum(100 * end / x.min() for x in g); jan = sum(100 * end / x.iloc[0] for x in g)
    print(f"  {a}-{b}: paid in {100*n}, worst day {top:.0f}, best day {low:.0f}, first day {jan:.0f}")
    x = d.adjclose[str(a):]; units = 0; v = []
    tops = {q.idxmax() for q in g}; paid = 0; under = 0
    for t, p in x.items():
        if t in tops: units += 100 / p; paid += 100
        v.append((t, units * p, paid))
    v = pd.DataFrame(v, columns=["t", "v", "paid"]).set_index("t"); v = v[v.paid > 0]; r = v.v / v.paid
    print(f"    worst moment: {r.min():.2f} of money paid in on {r.idxmin().date()}; last day under water {r[r<1].index.max().date()}; share of days under water {(r<1).mean():.0%}")

print("TEN BEST DAYS: $100 in the S&P 500 fund with dividends")
for a in ["1999-01-05", "2000-01-03", "2007-01-03", "2010-01-04"]:
    r = tot[a:]; best = r.nlargest(10); worst = r.nsmallest(10); w20 = r.nsmallest(20).index
    f = lambda x: 100 * (1 + x).prod()
    near = [min(abs((b - w).days) for w in w20) for b in best.index]
    print(f"  from {a}: all {f(r):.0f}, without 10 best {f(r.drop(best.index)):.0f}, without 10 worst {f(r.drop(worst.index)):.0f}, without both {f(r.drop(best.index.union(worst.index))):.0f}, days {len(r)}")
    print("    best:", [(str(t.date()), round(100 * v, 1)) for t, v in best.items()], "| days to nearest of 20 worst:", near)
    ma = d.adjclose.rolling(200).mean().shift(1); below = (d.adjclose.shift(1) < ma)
    print("    best days that came while the price was below its 200-day average:", int(below[best.index].sum()), "| of 10 worst:", int(below[worst.index].sum()))

print("SAFETY BUTTON: sell everything x% below the last top (next day's close), buy back after some days or after a rebound. S&P 500 fund, $100")
A = d.adjclose.values
def stop(i0, x, wait=None, up=None):
    v, inn, top, act, sold, out, higher, k = 100., True, A[i0], None, 0., 0, 0, 0; peak = 100.; fall = 0.
    for i in range(i0 + 1, len(A)):
        p = A[i]
        if inn: v *= p / A[i - 1]; peak = max(peak, v); fall = min(fall, v / peak - 1)
        if act == "sell": inn = False; out += 1; sold = low = p; k = 0; act = None; continue
        if act == "buy": inn = True; higher += p > sold; top = p; act = None; continue
        if inn:
            top = max(top, p)
            if p <= top * (1 - x): act = "sell"
        else:
            k += 1; low = min(low, p)
            if (wait and k >= wait) or (up and p >= low * (1 + up)): act = "buy"
    return v, out, higher, fall
WAITS = [1, 2, 3, 5, 10, 15, 21, 30, 42, 63, 90, 126]; UPS = [.03, .05, .08, .10, .15]
for a in ["1999-01-04", "2003-01-02", "2010-01-04", "2016-01-04"]:
    i0 = d.index.get_loc(pd.Timestamp(a)); print(f"  from {a}: hold {100 * A[-1] / A[i0]:.0f}, worst fall {(d.adjclose[a:] / d.adjclose[a:].cummax() - 1).min():.0%}")
    for x in (.05, .1, .2):
        r = [stop(i0, x, wait=w) for w in WAITS] + [stop(i0, x, up=u) for u in UPS]; v = np.array([q[0] for q in r])
        print(f"    {x:.0%} button, {len(r)} versions: ahead of holding {(v > 100 * A[-1] / A[i0]).sum()}, lowest {v.min():.0f}, middle {np.median(v):.0f}, highest {v.max():.0f}, bought back higher in {100 * sum(q[2] for q in r) / sum(q[1] for q in r):.0f}% of exits, typical worst fall {100 * np.median([q[3] for q in r]):.0f}%, typical exits {np.median([q[1] for q in r]):.0f}")
        if x == .05: print("     ", [round(z) for z in v])

print("CHEATING ROBOT: buy at every swing low, sell at every swing high (5 days either side), Bitcoin in euros, no short selling, no costs")
b = pd.read_csv(sys.argv[2], parse_dates=["date"]).set_index("date")[:"2026-12-18"]
def robot(lag, a, k=5, cost=0.0):
    lo = b.low == b.low.rolling(2 * k + 1, center=True).min(); hi = b.high == b.high.rolling(2 * k + 1, center=True).max()
    s = pd.Series(np.nan, b.index); s[lo] = 1; s[hi] = 0
    pos = s.shift(lag).ffill().fillna(0); r = b.close.pct_change()
    held = pos.shift(1).fillna(0)[a:]; tr = held.diff().abs().fillna(0)
    return 100 * ((1 + held * r[a:]) * (1 - cost * tr)).prod(), int((tr > 0).sum())
for a in ["2017-01-01", "2020-01-01", "2022-01-01", "2024-12-19", "2025-12-19"]:
    print(f"  from {a}: hold {100*b.close.iloc[-1]/b.close[b.index < a].iloc[-1]:.0f} | sees the future {robot(0,a)[0]:.0f} | waits 5 days, as in real life {robot(5,a)[0]:.0f} | same with 0.2% cost {robot(0,a,cost=.002)[0]:.0f} / {robot(5,a,cost=.002)[0]:.0f} | trades {robot(5,a)[1]}")
    print("    other swing sizes:", {k: tuple(round(robot(l, a, k)[0]) for l in (0, k)) for k in (3, 7, 10)})

print("WAITING ROOM: how often $100 in the S&P 500 fund with dividends was down after")
p = d.adjclose
for n, name in [(1, "1 day"), (21, "1 month"), (252, "1 year"), (1260, "5 years"), (2520, "10 years"), (3780, "15 years")]:
    r = (p.shift(-n) / p - 1).dropna(); print(f"  {name}: down {(r<0).mean():.1%} of {len(r)} starts, worst {r.min():.0%}, middle {r.median():.0%}")
