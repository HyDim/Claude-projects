# Scripts, numbers and sources

The spoken words live in [`script.json`](script.json). All nine videos describe past results. None of them is a forecast or advice.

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

## 4. The joke coin

> A joke coin just landed on a big crypto exchange. Everyone's shouting about it. Too late to buy? We checked twenty-three of them. Buy one day after the listing. Wait three months. Fifteen lost money. Ten of those lost more than half. And two doubled! Those are the two you hear about. The coin in the middle was down forty-four percent. And seventeen of the twenty-three did worse than plain Bitcoin. So when everyone is shouting about a coin, ask: who bought it before me?

| Number | Meaning |
|---|---|
| 23 coins | Every meme coin in our list with a spot listing on one large exchange and three months of prices after it, July 2019 to October 2025. Bought at the close one day after listing, held 90 days, before fees |
| 15, 10 and 2 | 15 lost money, 10 lost at least half (the tenth lost 56%, the eleventh 46%), 2 doubled |
| −44% | The median. The average was −12%, pulled up by the few winners |
| 17 of 23 | Did worse than Bitcoin over the same 90 days |

With only 23 coins the exact shares could easily have come out differently. The coin sizes and order on screen follow the real results, but no coin is named. More in [research/11](../stock-quant-bot/research/11-memecoins.md).

## 5. The €100 under the mattress

> You hid a hundred euros under the mattress, ten years ago. Nobody touched it. So why did it shrink? The note still says one hundred. But look what it buys. Fill a basket for a hundred euros in twenty fifteen. Ten years later, the same basket costs a hundred and thirty. So your hundred now fills only seventy-seven percent of it. Prices rose about two and a half percent a year. You barely notice. It's a mouse, taking one crumb at a time. Cash is still great for next month's rent. But for money you won't touch for years, ask: what will it still buy?

| Number | Meaning |
|---|---|
| €100 to €130 | Euro-area consumer prices rose 29.5% from December 2015 to December 2025 (Eurostat HICP, all items, index 100.03 to 129.56) |
| 77% | 100 ÷ 129.5 |
| 2.5% a year | The yearly rate is 2.6% |

The sign on the shelf shows the real index for each December. Prices in Bulgaria rose more, 44% over the same ten years, so €100 worth of money there kept about 69% of what it bought. The voice says "about two and a half percent".

## 6. Right seven times out of ten

> This trader is right seven times out of ten. And still loses money. The rule is popular. Buy the dip, sell the bounce. We tested it with a hundred euros, on twelve years of real prices. Seven in ten trades made money. Nice shooting. But every buy costs one euro. And every sell costs one more. That's about seventeen euros a year. So the trader loses fourteen euros a year. With no fee at all? Up two. And just holding the fund, doing nothing? Up fifteen. So before you trade, ask: what does one click cost?

| Number | Meaning |
|---|---|
| 7 in 10 | 67% to 70% of trades made money, depending on whether you buy at the close or the next morning |
| €17 a year | 8.3 trades a year, €1 to buy and €1 to sell |
| −€14, +€2, +€15 | Average yearly result on a steady €100: with the €1 fees (−€14.2), with no fee (+€2.4) and holding the fund (+€14.8) |

The rule is RSI(2): buy when the last two days fell sharply, sell on the rebound. Tested on an S&P 500 fund traded in euros, 2014 to 2026, with 0.07% lost to the price gap on each side. From [research/06](../stock-quant-bot/research/06-small-account-short-term.md), table 6.2.

## 7. Copying politicians by snail mail

> US politicians have to tell you which stocks they buy. So, can you just copy them? There's a catch. The report comes by snail. Half of them took four weeks or longer. And almost one in five came after the legal deadline. We copied them anyway. Over eight thousand purchases by members of the House, since twenty fourteen. Each one held for three months. Against the average big stock, we ended up a bit behind. A little over half a percent a year. Blame the snail? No. Even with no delay at all, the gain was close to zero. So before you copy someone famous, ask: are they good, or just famous?

| Number | Meaning |
|---|---|
| Half, four weeks | The median time from trade to report is 28 days, from 6,038 electronic House reports, 2014 to 2026 |
| Almost one in five | 18% were filed after the 45-day deadline |
| 8,333 purchases | Purchases of S&P 500 stocks by House members, bought when the report came out and held for three months |
| −0.6% a year | Against an equal mix of all S&P 500 stocks, before costs (t = −0.6, so it could be chance) |
| Close to zero | +0.2% a year when bought on the trade date itself, which nobody outside could do |

House members only. The Senate isn't in the test. From [research/09](../stock-quant-bot/research/09-politician-and-insider-trades.md). The video names nobody and no party, and doesn't say anyone broke a law.

## 8. A hundred monkeys

> A hundred monkeys flip a coin every month. Heads, they own the stock market. Tails, they sit in cash. Ten years later, the best monkey turned a hundred dollars into two hundred and sixty-two. The market made a hundred and ninety-four. A genius! So you follow that monkey. Ten more years. The genius: two hundred and twenty-one. The market: three hundred and eighty-two. It was never skill. With a hundred monkeys, one of them always gets lucky. We ran this five thousand times, on real prices. The star beat the market again about one time in a hundred. So when someone shows you a winning record, ask: how many monkeys were there?

| Number | Meaning |
|---|---|
| $262 and $194 | The typical best of 100 monkeys after January 2007 to December 2016, and the S&P 500 with dividends |
| $221 and $382 | The same monkey over January 2017 to December 2026, and the S&P 500. A random monkey typically got $222 |
| 1 in 100 | The star beat the market again in 1.1% of 5,000 rounds |

Each month a coin flip puts the monkey in the S&P 500 or in US Treasury bills, with no costs. "Typical" means the median over 5,000 rounds. December 2026 is counted up to the last price we had. The code is in [`facts/more_numbers.py`](facts/more_numbers.py).

## 9. The triple-speed ride

> Three rides on one stock market. Normal. Double speed. Triple speed. Which one do you pick? A hundred dollars on each, in nineteen ninety-nine. Eleven years later. Normal: a hundred and nine. Double: forty-two. Triple: ten. Triple speed works on the way down, too. And when you lose ninety percent, you need ten times your money just to get back. Then came seventeen great years. Triple grew fifty-eight times over! The final score? Normal: nine hundred and fifty-nine. Double: a bit more. Triple: six hundred and four. So before you pick the fast ride, ask: how far can it fall?

| Number | Meaning |
|---|---|
| $109, $42, $10 | $100 from January 1999 to December 2009 in the S&P 500 with dividends, and in a fund that moves two or three times as much each day |
| 58 times | Triple grew from $10.35 to $604 between January 2010 and December 2026 |
| $959, $1,138, $604 | The whole stretch, January 1999 to 18 December 2026 |
| 90% and ten times | From $10 back to $100 |

These funds didn't exist in 1999, so the early years are a model: two or three times the daily return, minus interest on the borrowed part and 1.7% or 2.5% a year in costs. Double ended slightly ahead of normal after falling 89% on the way. Start in 2010 instead and both fast rides win easily. The code is in [`facts/more_numbers.py`](facts/more_numbers.py), and [research/05](../stock-quant-bot/research/05-leveraged-sp500.md) has more.

## 10. The night shift

> The stock market earned its money while you slept. The cat owns stocks by day. But the owl only owns them at night. We gave both a hundred dollars, back in nineteen ninety-nine. The cat now has ninety-nine. The owl? Nine hundred and sixty-six! So, be the owl? That means trading twice every day. Add a tiny fee each time, and the owl's pile melts away. The tortoise never trades. It has nine hundred and fifty-nine. It bought once, and went to bed. Because...

| Number | Meaning |
|---|---|
| $966 and $99 | $100 from January 1999 to 18 December 2026 in the S&P 500 with dividends, owned only from close to next open, or only from open to close |
| $959 | The same money, never sold |
| "melts away" | With 0.05% lost a day to costs, the night pile ends at $29. With 0.02% it ends at $237 |

Night beat day in 19 of 28 years. We didn't test why. The code for this and the next four is in [`facts/backlog_numbers.py`](facts/backlog_numbers.py).

## 11. The unlucky duck

> This duck buys stocks on the worst day. Every single year. It always pays the highest price. But it never sells. A hundred dollars a year, for twenty-eight years. Then came the big crash. Almost half its money was gone. The duck kept going. Today, its twenty-eight hundred dollars are worth fourteen thousand seven hundred. A duck with perfect timing got only a third more. That's one country's past. It isn't a promise. Worry less about the day. More about staying.

| Number | Meaning |
|---|---|
| $100 a year, 28 years | One payment a year, 1999 to 2026, on the day the S&P 500 closed highest that year |
| "Almost half" | On 9 March 2009 the $1,000 paid in was worth $556 |
| $2,800 and $14,700 | Paid in, and worth on 18 December 2026 with dividends |
| "a third more" | Buying on each year's lowest close gave about $19,400 |

This is one market in one good stretch. Other countries have had much longer slumps.

## 12. The cheating robot

> This robot made seventy-seven thousand euros. By cheating. With just a hundred, it bought Bitcoin at every bottom. And sold at every top. But look what it's reading. Next week's newspaper! In real life, you only know it was the bottom days later. So we took the paper away. Same robot, same five years. Now its hundred euros became... eighty. Doing nothing? A hundred and five. Perfect arrows on a chart are easy. They can be drawn afterwards. Would you have spotted the trick? Yes or no?

| Number | Meaning |
|---|---|
| €77,000 | €100 in Bitcoin from January 2022 to December 2026, bought at every swing low and sold at every swing high, using the days before and after to spot them. Exactly €77,475 |
| €80 | The same rule, acting five days later, when you could really know |
| €105 | Holding the whole time |

A swing low here is the lowest close within five days on either side. There are no trading costs; with 0.2% a trade the honest robot ends at €55. Other swing sizes and start dates gave honest results both above and below holding, so €80 is one example. The cheating version won hugely every time. The chart in the video is a drawing, not real prices.

## 13. The safety button

> This button protects your money. It also ate most of it. Stocks fall five percent? Press it, and you're out. Safe! But then you have to buy a ticket back in. Most of the time, that ticket cost more. We tried seventeen versions of the button, on real prices. The middle one turned a hundred dollars into two hundred and sixty-nine. Staying on? Nine hundred and fifty-nine. Not one of them won. The falls did hurt a bit less. And a bigger button? Basically a coin flip.

| Number | Meaning |
|---|---|
| 17 versions | Sell when the S&P 500 fund closes 5% below its last top, then buy back after a set wait (12 lengths, 1 to 126 trading days) or after a rebound (5 sizes, 3% to 15%) |
| $269 and $959 | The middle result, and never selling, January 1999 to 18 December 2026. The best version got $828 |
| 65 in 100 | How often the price was higher when buying back in |
| 45% and 55% | The typical worst fall with the button, and without it |
| "a coin flip" | With a 10% or a 20% button, 8 of 17 versions beat staying in |

The result depends a lot on the rule for buying back. From three later start dates (2003, 2010, 2016) the 5% button lost to staying in 50 of 51 tries. This is about one broad fund. A single company can fall and never come back.

## 14. Ten days

> Miss ten days, and more than half this money disappears. Just ten days. But which ten? A hundred dollars, left alone, became nine hundred and fifty-nine. Take away the ten best days. Four hundred and sixteen. So the cat only wants the good days. Easy! But look where they hide. Eight of them came within a week of the worst days. Skipping the worst days would be even better. But they arrive together. So the tortoise just stays in its seat. Because if you...

| Number | Meaning |
|---|---|
| $959 and $416 | $100 from January 1999 to 18 December 2026 in the S&P 500 with dividends, with every day and without the ten best |
| Eight of ten | Best days that came within seven days of one of the twenty worst |
| "even better" | Without the ten worst days: $2,264. Without the ten best and the ten worst: $982 |

There were 7,033 trading days. Each tile in the wall is one of them.

## 15. Gold or stocks

> You have a hundred dollars in nineteen ninety-nine. Gold, or stocks? The mole takes the gold balloon. The tortoise takes stocks. The tortoise jumps ahead. Then comes a crash, and gold flies past! For years, it isn't even close. But then, the tortoise catches up! Today, stocks are at nine hundred and fifty-nine dollars. Gold? One thousand, one hundred and thirty-six! So, always gold? Start in nineteen eighty instead. Then gold needed twenty-seven years, just to get back to even. And the tortoise? Almost out of sight.

| Number | Meaning |
|---|---|
| $959 and $1,136 | $100 from January 1999 to 18 December 2026 in the S&P 500 with dividends, and in gold |
| "catches up" | Stocks were ahead again at the end of 2021, $586 against $582 |
| 27 years | Gold averaged $675 an ounce in January 1980. Its monthly average was next above that in April 2007 |
| "Almost out of sight" | $100 in stocks with dividends grew to about $2,860 over the same 27 years |

Gold is the monthly average price until November 2004 and then a gold fund after its own costs. Storing real gold costs extra. Gold's highest single day in 1980 ($850) was only passed in January 2008. The winner depends on the start: from January 1990 stocks were far ahead by November 2026 ($4,460 against $932), and from January 2005 they were about level ($935 against $901). Everyday prices rose 2.7 times between 1980 and 2007, so gold that was "back to even" still bought much less. The code for this and the next one is in [`facts/january_numbers.py`](facts/january_numbers.py).

## 16. All at once, or monthly

> All your money today, or a bit every month? The cat jumps in with twelve hundred dollars. The duck adds a hundred a month. The duck feels clever. What if prices fall tomorrow? So we raced them. Once for every month since nineteen ninety-nine. The cat won almost three races out of four! Stocks rose more often than they fell. And the duck's money was still waiting outside. But jump in right before the crash of two thousand eight? The cat lost two hundred and thirty-five dollars. The duck made money. If a crash would scare you out, split it.

| Number | Meaning |
|---|---|
| 238 and 86 | Starts in which $1,200 at once, or $100 a month for 12 months, was worth more at the 12th payment month. 324 starts, January 1999 to December 2025. That is 73.5% |
| -$235 and +$128 | Starting in September 2008: $965 against $1,328 |

The duck's waiting money earns interest in short US government bills. The typical results are close: $1,357 against $1,294, and the usual gap in one race was a bit under $80. Going back to 1926, with monthly average prices, all at once won 69% of 1,193 starts, from 50% in the 1930s to 87% in the 1990s. About one start in five lost money after a year either way. The races overlap, so 324 starts are not 324 separate tests.

## 17. The lucky coin

> Heads wins sixty percent of the time. And people still went broke. This was a real experiment. Sixty-one people. Twenty-five dollars each. Half an hour to bet. They all knew the odds. Most even worked in finance, or studied it. So how many lost everything? None? Six? Or seventeen? Seventeen! Some bet it all on one flip. And some even bet on tails. With small bets, almost everyone should have won the top prize. Two hundred and fifty dollars. How many of your twenty-five would you bet first?

| Number | Meaning |
|---|---|
| 61 people, $25, 30 minutes | The set-up in Haghani and Dewey, [Rational Decision-Making Under Uncertainty](https://arxiv.org/abs/1701.01427) (2016). The coin was simulated on a computer |
| 17 | 28% of the 61 went bust, which the study counts as ending with less than $2 |
| "all on one flip" | 18 of the 61 did it at least once |
| "almost everyone" | With steady bets of 10% to 20% of the money, 95% should have reached the $250 cap. That figure is worked out, not played |

In the real game 21% reached the cap. This is one small group of students and young finance workers, so it doesn't tell you how everyone bets. The flips and piles in the video are drawings, not anyone's actual game.

## 18. The oldest banknote

> Which of these banknotes will die first? The one? The ten? Or the hundred? The ten! It lasts less than six years. When American cash goes back to the central bank, every note gets checked. Too worn out? Into the shredder. The one makes it past seven. But the hundred lives for twenty-four. People often don't spend it. They keep it. And here's the strange part. There are more hundreds out there than ones. They're just hiding.

| Number | Meaning |
|---|---|
| 5.7, 7.2 and 24.0 years | Estimated life of a $10, a $1 and a $100 note, [Federal Reserve](https://www.federalreserve.gov/faqs/how-long-is-the-life-span-of-us-paper-money.htm), May 2025 |
| 19.9 and 15.2 billion | $100 and $1 notes in circulation at the end of 2025, [Federal Reserve](https://www.federalreserve.gov/paymentsystems/coin_currcircvolume.htm). The hundreds passed the ones in 2017 |

The $5 note is almost tied with the $10, at 5.8 years, and older estimates had it lowest. The video only compares the three notes it shows. The Federal Reserve says $100 notes are often used to store value. The notes in the video are plain coloured cards, not copies of real money.

## 19. The money at the bottom of the sea

> This money sank in the sea. Its owners stayed rich. On the island of Yap, big money was a stone wheel. Some were twelve feet wide. A storm took this one. Nobody ever saw it again. But everyone still agreed whose it was. So it was still good money, even though...

| Number | Meaning |
|---|---|
| 12 feet | "from a foot to twelve feet" across, in William Henry Furness, [The Island of Stone Money](https://archive.org/details/cu31924023500543) (1910), pages 93 to 98 |
| "still good money" | The same book: the family's stone lay on the sea floor for two or three generations, and its buying power was as good as if it leaned against their house |

Furness wrote down what people on Yap told him. Nobody alive then had seen the stone, so this is a told story, not a checked record.

## 20. One more bid

> They bid more than a hundred points, to win a hundred points. The catch: the loser pays too. Stop, and your bid is gone. One more looks cheaper. In a new study, one pair in seven averaged over a hundred. What would your last bid be?

| Number | Meaning |
|---|---|
| 100 points | The prize in every round of the study by Ferraz and Houf, [Descriptions of artificial opponents shape human competitive behaviour](https://arxiv.org/abs/2609.21439), version of 6 December 2026. Both bidders pay their own last bid and only the higher one wins |
| One pair in seven | 14.2% of 1,033 pairs had an average closing price above 100 over their 30 rounds. The closing price is the winning bid |
| Lose 120, or lose only 30 (sign) | Our own example with the study's rules. Stopping at 120 costs 120. Winning at 130 costs 130 minus the prize of 100. It only works if the other bidder then stops |
| 1,395 people (small print) | Everyone who took part, all from the UK, online, in February and March 2026 |

Most pairs stayed below the prize: the middle pair averaged 50. In 671 of the 1,033 pairs one side was a computer player. The points were worth very little (a penny for five) and nobody could end up owing money, so this doesn't show what people do with their own savings. The paper is a preprint. The seven towers in the video show the one in seven, not seven real pairs.

## 21. The price that got stuck

> Two world wars couldn't move this price. Five cents. The soda machines were stuck, too. Most of them took just one coin, the nickel. So the boss asked for a brand new coin. Seven and a half cents. The government didn't like it. They had already tested a trick, in Canada. Same machine, same price. But one coin in nine bought you nothing. So on average, everyone paid a little more. And that empty bottle even had a name. The official blank.

Everything comes from Levy and Young, ["The Real Thing": Nominal Price Rigidity of the Nickel Coke, 1886–1959](https://econ.biu.ac.il/sites/econ/files/shared/people/LevyDaniel/jmcb4.pdf), Journal of Money, Credit and Banking, 2004. We opened the full paper on 28 December 2026.

| Number | Meaning |
|---|---|
| 5¢ since 1886 | The price of one serving. It didn't move for over 60 years. New York went to 6 cents in 1950, and the last 5-cent ones were gone in 1959 (pages 767 and 774). The year counter in the video stops at 1945, when it was still 5 cents |
| Most took one coin | The authors say "a considerable majority" of the 400,000 machines in 1950 were likely nickel-only (page 784) |
| 7.5 cents, 1953 | The company's head asked the new president, who passed it on to the Treasury. Officials there "did not like the idea" (page 786) |
| 1 coin in 9, Canada, 1951 | Eight sodas for 45 cents. One nickel in nine got an empty bottle or no bottle, called an "official blank" (page 786). A company phone record from Toronto, September 1951, says it was tried in Canada, perhaps also in Chicago |
| 5.6 cents each (sign) | 45 divided by 8 is 5.625 |

Nobody knows how long the Canadian test ran, only that it was dropped. The machines were one reason for the stuck price. The paper also names an old contract with the bottlers and how handy it was to pay with one coin. We leave out the brand name.

## 22. The debt race

> You owe money on three cards. Which do you pay first? The owl attacks the highest interest. The mouse attacks the smallest. But look! The mouse has already finished two. On paper, the owl still wins. In our example, it saves about two hundred and seventy dollars. Then a study checked almost six thousand people in a real debt program. In its model, smallest first raised the chance to finish by about fourteen points over a random order. Maybe small wins keep you going. So, the big one, or the small one?

The study is Gal and McShane, [Can Small Victories Help Win the War? Evidence from Consumer Debt Management](https://www.blakemcshane.com/Papers/jmr_debt.pdf), Journal of Marketing Research, 2012. We opened the full paper on 29 December 2026.

| Number | Meaning |
|---|---|
| $500, $1,500 and $4,000 | Our own example, at 15%, 20% and 25% interest a year. $250 a month in total, at least $25 on each card, everything left over on one target |
| Month 3 and month 10 | When the mouse clears its first and second card. The owl clears its first in month 24 |
| Month 33 against month 34 | When the owl and the mouse are done |
| About $270 | $2,312 of interest for the mouse, $2,044 for the owl, a difference of $268.56. The code is in [`facts/debt_race.py`](facts/debt_race.py) |
| Almost 6,000 people | 5,943 clients of a US debt settlement firm who joined before 2007. The model uses the 4,169 who settled at least one debt |
| About 14 points | The authors simulated the chance to finish, one year in, for someone who always pays the smallest debt against someone who pays in random order (page 500 and Figure 6). The text says "14% more likely", but the figure plots a difference in probability, so we say points |

This doesn't prove that smallest first is better. Nobody was told at random which debt to pay, and the firm picked the order, not the client. These people had stopped paying their cards while the firm bargained the debts down, so they aren't like someone who pays every month. The study compares smallest first with a random order and with largest first, not with highest interest first. "Maybe" in the script is there because the authors only suggest motivation as the reason. With other balances and rates the owl's saving can be much bigger or smaller.

## 23. The magic nine

> The cheapest price lost. Same dress, three different price tags. Thirty-four, thirty-nine, or forty-four dollars. Which one sold the most? A real catalog mailed out all three, to customers picked at random. The cheap one and the expensive one almost tied. The winner? Thirty-nine, with twenty-one sold. Three bigger tests agreed. Prices ending in nine sold more. The trick worked best on brand new clothes. Maybe a nine just looks like a bargain. So round the price up, then decide.

The study is Anderson and Simester, [Effects of $9 Price Endings on Retail Sales: Evidence from Field Experiments](https://www.kellogg.northwestern.edu/faculty/anderson_e/htm/personalpage_files/Papers/Effects_of_9_Price_Endings_on_Retail_Sales.pdf), Quantitative Marketing and Economics, 2003. We opened the full paper on 30 December 2026.

| Number | Meaning |
|---|---|
| 16, 21 and 17 sold | The first of four dresses in the pilot test, at $34, $39 and $44 (page 94). Three versions of a US mail-order catalog went to separate random groups of customers |
| 54 dresses (small print) | 16 + 21 + 17 |
| +35%, +15%, +7% (signs) | The extra demand for a $9 ending in studies 1, 2 and 3. The versions went to 20,000, 31,250 and 90,000 customers each. The 7% is for items without a "Sale" sign (page 104) |
| +22% and +10% (signs) | Study 2: items new to the catalog against items it had sold before |

We picked the first dress in the table. Over all four, the $9 prices sold 66, the prices $5 lower sold 46 and the prices $5 higher sold 45. The cheapest price didn't come last for every dress: of the other three, it came last for one, tied for first for one and came second for one.

These are old tests from US clothing catalogs, so other shops may differ. The effect shrank as the tests got bigger, and in study 3 it only counts as clear once the price itself is taken into account. There were also signs that it is weaker next to a "Sale" sign, but the authors call that tentative. They don't know why it works, so the script says "maybe". The last line is our own advice, not a finding.
