# The data

Counted on YouTube on 30 December 2026. We searched for recent Shorts, opened the channel behind each result and kept channels under 10,000 subscribers. For each one we read up to 48 of its latest listed Shorts.

| File | What it holds |
|---|---|
| `looks.csv` | One line per look and sample: channels, hits, the 95% range and the search words |
| `look-channels.csv` | The 854 rows behind it, one per channel and look, from 810 different channels |
| `subject-channels.csv` | The channels behind the subject comparison in the [virality paper](../../research/2026-12-virality-paper.md) |

A "hit" is a Short above 10,000 views among the channel's ten latest listed. Every percentage in the look table can be recounted from `look-channels.csv`: take one look and one sample, and count the rows where `best_views_latest_ten` is 10,000 or more.

**Subjects don't all recount exactly.** For most of the first 17 subject groups the paper leaves out off-topic titles. This file has every channel as found, so those groups come out a little different. The published figures are in [`subjects.csv`](../../research/subjects.csv).

**`titles_mentioning_pixel_or_retro`** counts how many of a channel's titles do that. The pixel-art check on the main page uses channels with two or more.

**`story_kind`** applies to the second odd-story sample only. We sorted those channels by title with the views hidden: `one person, one odd act`, `rule town`, `first person`, or `off topic`.

**Left out on purpose**

- The Money Fair's own numbers. The test plan keeps them out of this public repo.
- The 80 covers we compared by eye, because they are other people's artwork.

Limits: one day, one platform, and search decides what we see. Channels that grew past 10,000 subscribers are missing.
