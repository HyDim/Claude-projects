# Scripts, numbers and sources

The spoken words live in [`script.json`](script.json). All three videos describe past results. None of them is a forecast or advice.

## 1. The bot that pays you while you lose

> This machine pays you coins all day. And it can quietly eat your money. It's called a grid bot. It buys every small dip, sells every small bounce, and keeps a little profit each time. We simulated one. A hundred euros of Bitcoin, with the past year's real prices. The app would say: up seven euros. The account: down thirty-three. How? The app only counts the trades that won. The coins that sank are still in the tank. That year, just holding lost even more. But over a hundred and twenty-two start dates, the bot made twenty-three euros on average. Just holding made a hundred and thirty-five. So when a bot shows you a profit, ask: what's still in the tank?

| Number | Meaning |
|---|---|
| +€7, −€33, −€44 | Profit from finished trades, real result, and simply holding. €100 from 21 December 2025 to 21 December 2026 |
| 122 start dates | One-year runs starting every 30 days, back to 2016. The runs overlap |
| +€23, +€135 | Average real result per €100 for the bot and for holding. A few huge Bitcoin years lift the second number. The bot lost money in 24% of the runs, holding in 32% |

This was a simulation on past prices. Nobody's money was in it. The bot had 20 levels, 20% either side of the starting price, and paid 0.15% to 0.25% per trade. Real bots have other settings, and yours will give other numbers. The code is in [`facts/grid_bot.py`](facts/grid_bot.py). It uses daily Bitcoin prices in euros, so each level trades at most once a day; a real bot would trade more often. An earlier run in [research/18](../stock-quant-bot/research/18-hands-off-income.md) used other start dates, which is why its averages differ slightly (€68 and €396 on €300).

"The app only counts the trades that won" describes the finished-trade profit that grid bots put up front. Many apps also show the full result somewhere, often as "total profit". That is the figure to look for.

## 2. 100 ducks

> A hundred ducks. Every duck is a stock. In six months, how many will double? Three. And five lose half their value, or more. So you go for the wild ones. The stocks that jump around the most. Now nine double. Great! But nineteen lose half. Wild stocks do win big more often. They lose big twice as often as that. That's from seventy-three thousand real cases, since the end of twenty twenty-four. And that was a strong market. Most years, fewer double. So when someone shows you their golden duck, ask: how many sank?

| Number | Meaning |
|---|---|
| 3 and 5 | 3.3% of cases doubled and 5.2% lost at least half after six months |
| 9 and 19 | The same for the most volatile fifth: 9.1% and 19.1% |
| 73,000 cases | 73,160 pairs of a US stock and a month-end from December 2024 to May 2026. Stocks at $1 or more with at least $1 million traded a day. One stock appears many times |
| Strong market | In most years from 2010 to 2024 only 0.4% to 1.6% of stocks doubled in six months |

"Wild" means the biggest daily price swings over the previous three months. The calmest fifth almost never did either: 0.0% doubled and 0.3% halved. More in [research/17](../stock-quant-bot/research/17-double-in-six-months.md).

## 3. The boss just bought

> A boss just bought shares in their own company. Should you copy them? Let's race it. The gold horse is stocks that bosses and directors bought. Nearly fourteen hundred cases, since twenty twenty-five. The blue horse is similar stocks, on the same day. No boss needed. Six months later... Gold is up twelve point eight percent. And blue is up... twelve point eight percent. About six in a hundred doubled. On both sides. Copying the boss looked smart, because the stocks went up. But so did the ones just like them. So before you copy anyone, ask: compared to what?

| Number | Meaning |
|---|---|
| 1,391 cases | Purchases by officers and directors of US companies, from public SEC filings, bought the day after the filing or later, from January 2025. Routine and unclear filings were left out |
| 12.8% and 12.8% | Average six-month gain before costs. The comparison is the 20 stocks closest in price, trading volume and volatility on the same day |
| 6 in 100 | 6.3% and 5.8% doubled |

The difference was 0.1 points, with a likely range from −4 to +4. A small edge could still be hiding in there, but this test doesn't show one. The result is recorded in [research/17](../stock-quant-bot/research/17-double-in-six-months.md). [research/09](../stock-quant-bot/research/09-politician-and-insider-trades.md) is a separate, longer test on S&P 500 companies only. It found a small edge that could be luck.
