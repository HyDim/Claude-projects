# Test plan

> **Stopped early.** On 30 December 2026 the user decided to rebrand after 14 January, so this test ends with 14 counted videos instead of 46. That is too few to name a winning opening, format or ending. The [channel plan](research/2026-12-channel-plan.md) has the next test and its rules. Posting times and the monthly routine below stay.

One video a day to find out which openings, formats and endings work. The first test video goes out on Sunday 27 December 2026. The order is a table in [`experiments/`](experiments/).

## Posting times

Every day, weekends included, the same video everywhere: TikTok and Instagram at 18:30 Sofia time, YouTube at 19:00.

- [Buffer's study of 1.8 million YouTube videos](https://buffer.com/resources/best-time-to-post-on-youtube/) found evenings best for Shorts on most days and early afternoons worst.
- We don't know yet which countries our viewers live in. If most are in the US, the time should move later.
- We planned two a day and dropped it on 26 December 2026. [Buffer's free plan sends one YouTube Short per channel every 24 hours](https://support.buffer.com/articles/temporary-youtube-shorts-limits-Ao73PFhXaG), and a second one fails.

## What we test until 15 February

The table has 52 videos. Six were made in the old style and don't count. The other 46 are shared out evenly:

| | Choices, 11 or 12 videos each |
|---|---|
| Opening | Result, Clash, You, Question |
| Format | Story, Race, Guess, Quick |
| Ending | Loop, Twist, Rule, Question |

Each opening is paired with each format and each ending two to four times. That way one lucky topic can't decide the result.

[VIDEO_PROMPT.md](VIDEO_PROMPT.md) explains the choices. Every video has its own topic. Posting one video again with a new opening would be a cleaner test, but [YouTube won't pay for content that looks made from a template](https://support.google.com/youtube/answer/1311392?hl=en). YouTube has announced a tool that tests several cuts of one Short. When we checked on 26 December 2026 it had no release date.

## How a winner is chosen

These rules were set before the first test video went out. Openings, formats and endings are all decided by YouTube views, because Buffer reports those without anyone having to export anything.

`python tools/score.py experiments/2027-01.csv out/results.csv` does the sums. A choice wins only if both are true:

1. Shuffled results give a lead that big at most 1 time in 10.
2. It is ahead in the first half of the videos and in the second half.

Otherwise the answer is "no clear winner" and the test goes on. Likes and comments are shown next to the result, but they don't decide it.

**What the test can show.** A video counts once it is a week old.

| Review | Test videos old enough | What it can say |
|---|---|---|
| 28 January | 21 of 46 | Probably too few to name a winner. Look for problems |
| 28 February | all 46 | Verdict |

In a simulation with all 46 videos, the tool found a choice that doubled the views about 8 times in 10. It usually missed smaller gains, and when nothing differed it still named a winner about 1 time in 10.

## The routine

| When | What happens |
|---|---|
| 26 December | Five videos made: one for 27 December, four for 7 to 10 January |
| Every day | Check yesterday's post, research something new, make one video, fill Buffer's free slots |
| 28th of the month | Check the numbers, research competitors, write down what worked, plan the next month's openings, formats and endings |

All of it runs by itself.

The topics in the table are suggestions. A better find replaces one, but the date, opening, format and ending of that row stay, so the test stays balanced. [VIDEO_PROMPT.md](VIDEO_PROMPT.md) says when a find is good enough.

Videos less than a week old on the 28th are left out, then scored in the next review together with the rest of their month.

### The YouTube Studio export (optional)

Buffer doesn't show how many people stayed to watch on YouTube, how much they watched, or new subscribers. The review runs without them. If someone wants to add them, on a computer: YouTube Studio, Analytics, Advanced mode, the Shorts, then "Export current view". Choose the past 90 days and add the columns for stayed to watch, average percentage viewed and subscribers. Screenshots work too.

Results stay out of this public repo. Only the conclusions go below.

### The monthly competitor check

1. Look for new studies and breakdowns of finance Shorts and 3D explainer channels from the past month.
2. For 5 to 10 channels, write down their best recent videos: opening line, format, length, ending and views, with a link.
3. Start with Zack D. Films (3D facts), Humphrey Yang (finance) and Animated Finance (the closest to us).
4. Take the structure, never the script, characters or shots.
5. Do the same for popular money videos in China (Douyin and Bilibili), up to 10 of them. Write the round down in [`ideas/`](ideas/) and put the best 2 or 3 questions on open days in the table. The first round is [December 2026](ideas/2026-12-china.md).
6. Say what couldn't be checked. YouTube's channel pages come back empty from the cloud session, so view counts have to come from published reports or from screenshots.

### Planning the next month

- About 7 in 10 videos use what won. The other 3 in 10 try something new, including one idea from the competitor check.
- With no clear winner, repeat the test with new topics and drop only the weakest choice.
- Until there is a verdict, keep the openings, formats and endings of the table.
- A video goes out every single day. Keep at least five days filled in Buffer, so one hard day of research doesn't leave a gap.

## What we learned

The openings, formats and endings were never decided, because the test stopped early. The first review, on 28 January 2027, looks at the last money films and the first side quests.
