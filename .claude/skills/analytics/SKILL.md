---
name: analytics
description: Reads the user's own YouTube, Instagram and TikTok channel numbers on request and reports them. Use when they ask for their analytics, stats, views, followers, how a video or channel is doing, or which videos work best.
---

# Channel analytics

Read-only. Never create, edit or delete a post here.

## 1. Get the numbers

If `channel-stats/.env` exists, run from the repo root:

```
node channel-stats/stats.mjs --json
```

Options: `--days 7` (default 30), `--only youtube,instagram,tiktok`. `source` is `live` (read now) or `buffer` (up to a day old, see `readAt`). `notes` lists anything that went wrong: pass it on. `gained` is new views since the last check.

If there is no `.env`, or the script fails or leaves a channel out, read what is missing through the Buffer connector:

1. `get_account`, then `list_channels` for the organization.
2. `list_posts` with `status: ["sent"]`, `includeMetrics: true`, and `dueAt.start` set to the start of the period. Follow `pageInfo` until there are no more pages.

If neither is available, say so and point to `channel-stats/README.md`. Never make up or estimate a number.

## 2. Read them correctly

- With the connector, match the same video across channels by its opening words. The script has already done this in `videos`.
- Buffer writes 0 for "not reported". Treat 0 views as unknown when `metricsUpdatedAt` is within an hour of `sentAt`, and 0 reach or watch time as unknown when there are views.
- Buffer only knows videos posted through it.
- Only TikTok and Instagram give watch time here. Compare average watch time to the video's length when you know it.

## 3. Report

Answer the question asked first. Otherwise: one table with a row per video and a column per channel, totals per channel, how old each channel's numbers are, then at most three observations the numbers support. With few videos, say that a difference may be chance.
