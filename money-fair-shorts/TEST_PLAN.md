# Test plan

Two videos a day to find out which openings, formats and endings work. It starts on Monday 4 January 2027. The plan for each month is a table in [`experiments/`](experiments/).

## Posting times

Monday to Friday at 18:30 and 21:30 Sofia time, on YouTube, TikTok and Instagram.

- 18:30 is the time we already use.
- [Buffer's study of 1.8 million YouTube videos](https://buffer.com/resources/best-time-to-post-on-youtube/) found evenings best for Shorts on most days and early afternoons worst. 21:30 in Sofia is 19:30 in London and 14:30 in New York.
- We don't know yet which countries our viewers live in. If most are in the US, both times should move later.

## What we test in January

The month has 40 videos. The first, `fast-ride`, is in the old style and doesn't count. The other 39 are shared out evenly:

| | Choices, 9 or 10 videos each |
|---|---|
| Opening | Result, Clash, You, Question |
| Format | Story, Race, Guess, Quick |
| Ending | Loop, Twist, Rule, Question |

Each choice gets as many early posts as late ones, give or take one. Each opening is paired with each format and each ending two or three times. That way one lucky topic can't decide the result.

[VIDEO_PROMPT.md](VIDEO_PROMPT.md) explains the choices. Every video has its own topic. Posting one video again with a new opening would be a cleaner test, but [YouTube won't pay for content that looks made from a template](https://support.google.com/youtube/answer/1311392?hl=en). YouTube has announced a tool that tests several cuts of one Short. When we checked on 26 December 2026 it had no release date.

## How a winner is chosen

These rules were written before the first test video went out.

| Question | Decided by |
|---|---|
| Opening | "Stayed to watch" in YouTube Studio: the share of people who didn't swipe away |
| Format | YouTube views |
| Ending | Average share of the video watched, compared within the same format |
| Time | YouTube views |

`python tools/score.py experiments/2027-01.csv out/results.csv` does the sums. A choice wins only if both are true:

1. Shuffled results give a lead that big at most 1 time in 10.
2. It is ahead in the first half of the month and in the second half.

Otherwise the answer is "no clear winner" and the test goes on. Likes, comments, TikTok and Instagram are shown next to the result, but they don't decide it.

**What the test can show.** On 28 January only 27 of the 39 videos will be at least a week old. In a simulation with 27 videos, the tool found a format that doubled the views about half the time. With all 39 it was about 3 times in 4. It usually missed smaller gains, and when nothing differed it still named a winner about 1 time in 10. So January gives first signs. February's review scores the complete January table again and counts for more.

## The routine

| When | What happens |
|---|---|
| Every Saturday | Check the week's posts and numbers. Load next week's ten videos into Buffer. Make the ten for the week after |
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
