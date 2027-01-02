"""Numbers behind videos 4 to 9 that come from prices. Usage: python facts/more_numbers.py SPY.csv rf_daily.csv
SPY.csv needs date, adjclose (dividends included). rf_daily.csv needs date, rf (daily US T-bill return). Prices are not in this repo."""
import sys, json, urllib.request
import numpy as np, pandas as pd

spy = pd.read_csv(sys.argv[1], parse_dates=["date"]).set_index("date").adjclose
rf = pd.read_csv(sys.argv[2], parse_dates=["date"]).set_index("date").rf.reindex(spy.index).ffill()
ret = spy.pct_change().fillna(0)

print("LEVERAGE: 100 put in, index fund against a fund that doubles or triples each day (T-bill interest on the borrowed part, 1.7% / 2.5% yearly drag)")
def lev(k, a, b):
    drag = {1: 0, 2: .017, 3: .025}[k]
    r = (k * ret - (k - 1) * rf - drag / 252)[a:b]
    v = 100 * (1 + r).cumprod()
    return v.iloc[-1], (v / v.cummax() - 1).min(), v.min()
for a, b in [("1999-01-05", "2009-12-31"), ("2000-01-03", "2009-12-31"), ("2010-01-04", "2026-12-18"), ("1999-01-05", "2026-12-18")]:
    print(" ", a, b, {k: tuple(round(x, 2) for x in lev(k, a, b)) for k in (1, 2, 3)})

print("MONKEYS: each month a coin flip decides, in the S&P 500 fund or in cash (T-bills). 100 monkeys, 10 years, then the same best monkey for 10 more. 5,000 rounds")
m = spy.resample("ME").last(); mr = m.pct_change(); mc = (1 + rf).resample("ME").prod() - 1
one, two = slice("2007-01", "2016-12"), slice("2017-01", "2026-12")
rng = np.random.default_rng(1)
def play(r, c, n):
    x = rng.random((n, len(r))) < .5
    return np.where(x, r, c)
A, B = (mr[one].values, mc[one].values), (mr[two].values, mc[two].values)
hold1, hold2 = np.prod(1 + A[0]), np.prod(1 + B[0]); best, after, beat1, beat2, n1, avg = [], [], 0, 0, [], []
for _ in range(5000):
    f = np.prod(1 + play(*A, 100), 1); g = np.prod(1 + play(*B, 100), 1); i = f.argmax()
    best.append(f[i]); after.append(g[i]); beat1 += f[i] > hold1; beat2 += g[i] > hold2; n1.append((f > hold1).sum()); avg.append(np.median(g))
print("  months", len(A[0]), len(B[0]), "| 100 in the fund:", round(100 * hold1), "then", round(100 * hold2))
print("  best of 100, typical:", round(100 * np.median(best)), "| beats the fund in", beat1 / 50, "% of rounds | monkeys ahead of the fund, average", np.mean(n1))
print("  the same monkey next, typical:", round(100 * np.median(after)), "| beats the fund in", beat2 / 50, "% | any monkey next, typical", round(100 * np.mean(avg)))

print("INFLATION: Eurostat HICP, all items, December to December")
for u in ["prc_hicp_midx?format=JSON&unit=I15&coicop=CP00&geo=EA&geo=BG&sinceTimePeriod=2015-12"]:
    q = urllib.request.Request("https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/" + u, headers={"User-Agent": "qbot-research/0.1"})
    j = json.load(urllib.request.urlopen(q, timeout=40)); T = j["dimension"]["time"]["category"]["index"]; G = j["dimension"]["geo"]["category"]["index"]; n = len(T)
    get = lambda g, t: j["value"].get(str(G[g] * n + T[t]))
    for g in G: a, b = get(g, "2015-12"), get(g, "2025-12"); print(" ", g, a, b, "prices up", round(100 * (b / a - 1), 1), "% | 100 buys what", round(100 * a / b, 1), "bought")
