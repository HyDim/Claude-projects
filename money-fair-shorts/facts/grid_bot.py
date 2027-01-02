"""The grid-bot test behind video 1. Usage: python facts/grid_bot.py prices.csv
The csv needs daily Bitcoin prices in euros with columns date, high, low, close. Prices are not in this repo."""
import sys
import numpy as np
import pandas as pd

d = pd.read_csv(sys.argv[1], parse_dates=["date"])
close, high, low = d.close.values, d.high.values, d.low.values
START, LEVELS, SELL_FEE, BUY_FEE = 100.0, 20, 0.0015, 0.0025


def run(first, last):
    """One grid, 20% either side of the starting price. Returns (profit the app shows, real profit)."""
    p0 = close[first]
    line = np.linspace(p0 * 0.8, p0 * 1.2, LEVELS + 1)
    stake, cash, held, shown = START / LEVELS, START, {}, 0.0
    for i in range(LEVELS):
        if line[i] >= p0 * 0.9999:  # levels above the price start with coins to sell
            held[i] = stake * (1 - BUY_FEE) / p0
            cash -= stake
    for t in range(first + 1, last + 1):
        for i in range(LEVELS):
            if i in held:
                if high[t] >= line[i + 1] and close[t - 1] < line[i + 1]:
                    got = held.pop(i) * line[i + 1] * (1 - SELL_FEE)
                    cash += got
                    shown += got - stake
            elif low[t] <= line[i] and close[t - 1] > line[i] and cash >= stake:
                held[i] = stake * (1 - SELL_FEE) / line[i]
                cash -= stake
    return shown, cash + sum(held.values()) * close[last] - START


n = len(close)
a, b = n - 366, n - 1
shown, real = run(a, b)
print(f"{d.date[a].date()} to {d.date[b].date()}: app shows {shown:+.0f}, account {real:+.0f}, holding {START * (close[b] / close[a] - 1):+.0f}")
starts = range(0, n - 366, 30)
runs = np.array([run(s, s + 365) for s in starts])
hold = np.mean([START * (close[s + 365] / close[s] - 1) for s in starts])
print(f"{len(runs)} start dates: bot {runs[:, 1].mean():+.0f} on average, holding {hold:+.0f}")
print(f"app showed a profit while the account was down in {np.mean((runs[:, 0] > 0) & (runs[:, 1] < 0)):.0%} of runs")
