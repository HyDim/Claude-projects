# Test plan

Two videos a day to find out which openings, formats and endings work. It starts on Sunday 27 December 2026. The plan for each month is a table in [`experiments/`](experiments/).

## Posting times

18:30 and 21:30 Sofia time: every day from Sunday 27 December to Friday 1 January, then Monday to Friday.

| Network | Posts a day |
|---|---|
| TikTok, Instagram | 2 |
| YouTube | 1, at 18:30 |

YouTube gets one because [Buffer's free plan sends one Short per channel every 24 hours](https://support.buffer.com/articles/temporary-youtube-shorts-limits-Ao73PFhXaG). A second one fails. Buffer calls the limit temporary, so check that page every Saturday. Until YouTube also gets two a day, its videos go out later than the table says.

- 18:30 is the time we already use.
- [Buffer's study of 1.8 million YouTube videos](https://buffer.com/resources/best-time-to-post-on-youtube/) found evenings best for Shorts on most days and early afternoons worst. 21:30 in Sofia is 19:30 in London and 14:30 in New York.
- We don't know yet which countries our viewers live in. If most are in the US, both times should move later.

## What we test until the end of January

The table has 52 videos. Six were made in the old style and don't count. In the first week each day pairs one of those with a new one. The other 46 are shared out evenly:

| | Choices, 11 or 12 videos each |
|---|---|
| Opening | Result, Clash, You, Question |
| Format | Story, Race, Guess, Quick |
| Ending | Loop, Twist, Rule, Question |

Each choice gets as many early posts as late ones, give or take one. Each opening is paired with each format and each ending two to four times. That way one lucky topic can't decide the result.

[VIDEO_PROMPT.md](VIDEO_PROMPT.md) explains the choices. Every video has its own topic. Posting one video again with a new opening would be a cleaner test, but [YouTube won't pay for content that looks made from a template](https://support.google.com/youtube/answer/1311392?hl=en). YouTube has announced a tool that tests several cuts of one Short. When we checked on 26 December 2026 it had no release date.

## How a winner is chosen

These rules were written before the first test video went out.

| Question | Decided by |
|---|---|
| Opening | "Stayed to watch" in YouTube Studio: the share of people who didn't swipe away |
| Format | YouTube views |
| Ending | Average share of the video watched, compared within the same format |
| Time | YouTube views, once YouTube gets both times |

`python tools/score.py experiments/2027-01.csv out/results.csv` does the sums. A choice wins only if both are true:

1. Shuffled results give a lead that big at most 1 time in 10.
2. It is ahead in the first half of the month and in the second half.

Otherwise the answer is "no clear winner" and the test goes on. Likes, comments, TikTok and Instagram are shown next to the result, but they don't decide it.

**What the test can show.** With two a day on YouTube, 34 of the 46 videos would be at least a week old on 28 January. In a simulation with 34 videos, the tool found a format that doubled the views about 2 times in 3. With all 46 it was about 4 times in 5. It usually missed smaller gains, and when nothing differed it still named a winner up to 1 time in 10. With one a day only about 14 would be old enough, which is too few to name a winner. So January gives first signs at best. February's review scores the complete January table again and counts for more.

## The routine

| When | What happens |
|---|---|
| Every Saturday | Check the week's posts and numbers. Load next week's videos into Buffer. Make the ten for the week after |
| 27th of the month | Ask for the YouTube Studio export |
| 28th of the month | Research competitors, score the month, write down what worked, plan the next month |

Videos less than a week old on the 28th are left out, then scored in the next review together with the rest of their month.

### The YouTube Studio export

Buffer doesn't show how many people stayed to watch on YouTube, how much they watched, or new subscribers. Once a month, on a computer: YouTube Studio, Analytics, Advanced mode, the Shorts, then "Export current view". Choose the past 90 days and add the columns for stayed to watch, average percentage viewed and subscribers. Screenshots work too.

Results stay out of this public repo. Only the conclusions go below.

### The monthly competitor check

1. Look for new studies and breakdowns of finance Shorts and 3D explainer channels from the past month.
2. For 5 to 10 channels, write down their best recent videos: opening line, format, length, ending and views, with a link.
3. Start with Zack D. Films (3D facts), Humphrey Yang (finance) and Animated Finance (the closest to us).
4. Take the structure, never the script, characters or shots.
5. Say what couldn't be checked. YouTube's channel pages come back empty from the cloud session, so view counts have to come from published reports or from screenshots.

### Planning the next month

- About 7 in 10 videos use what won. The other 3 in 10 try something new, including one idea from the competitor check.
- With no clear winner, repeat the test with new topics and drop only the weakest choice.
- If watch time or stayed to watch drops for two weeks running, go back to one video a day.
- If making ten good videos a week isn't possible, post fewer. Never post a weak one to fill a slot.

## What we learned

Nothing yet. The first review is on 28 January 2027.
