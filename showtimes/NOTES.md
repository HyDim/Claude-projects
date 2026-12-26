# Showtimes: plan and decisions

Self-hosted scheduler for The Money Fair (YouTube, Instagram, TikTok). Replaces Buffer's UI and queue.

## What "done" means

- Queue any number of videos; per-platform caption, thumbnail, options and time.
- Posting slots, calendar with drag to reschedule, drafts, ideas, saved text, duplicate, post now, retry.
- Analytics read live when you press Refresh, plus saved readings so growth can be charted.
- An AI agent can run all of it (MCP and HTTP), because that is how the owner works.
- Never posts the same thing twice, including after a crash halfway through a post.
- Tests run against a local stand-in for all four APIs. Nothing in the tests touches a real account.

## How each platform posts (checked against official docs, 26 Dec 2026)

| Platform | Posts through | Why |
|---|---|---|
| YouTube | Data API, direct | Unaudited projects may now publish publicly. 100 uploads a day. |
| Instagram | Graph API, direct | Your own professional account needs no app review. 100 posts per 24h. Instagram downloads the video itself, so the app needs a public https address. |
| TikTok | Buffer API | TikTok's audit rejects tools for "account(s) you or your team manages", and an unaudited app can only post privately. Buffer is already approved. |

Any platform can use Buffer as a fallback, so the app works from day one with only a Buffer key.

Buffer's free plan holds 10 scheduled posts per channel. It documents this as "a queue capacity, not a
daily publishing limit". Showtimes keeps the full queue and hands posts over inside the hand-over window.

## Stats

- YouTube, Instagram and TikTok (own read-only API) are live. Buffer's copy refreshes once a day.
- TikTok live stats need a TikTok developer app. Whether its sandbox allows `video.list` without review is **not
  confirmed by the docs**. If it doesn't, TikTok stats fall back to Buffer's daily numbers.

## Decisions

- Node 22, no runtime dependencies: built-in http, SQLite and fetch. One process, one `data/` folder to back up.
- YouTube and Buffer posts are handed over up to 24h early, so they still go out if the app is off at posting time.
  Direct Instagram has no scheduling API, so the app must be running at that moment.
- A post found more than 6h late (app was off) is marked missed and not posted by surprise.
- Listens on 127.0.0.1 only, unless APP_PASSWORD is set.

## When an answer gets lost

A request can reach the platform while its answer never arrives. The target then stays `scheduled` and `progress` keeps
the traces (upload session, Buffer asset, Instagram container).

- Nothing changed since: the next try finds that copy and adopts it.
- The post was edited, moved, retried, drafted or deleted since: `progress.stale` is set. The scheduler finds the copy,
  takes it back, and only then sends the new version (`posts.untangle`). A copy that is already public is never deleted.
- `test/recovery.test.js` covers each of these per platform. Extend it when touching `scheduler.js` or a provider.

One account can have different names on Buffer and on the platform. When names do not match, the second channel does not
post until the owner says whether it is the same account.

## AI access

- `src/tools.js` defines each tool once. `/mcp` and `/api/tools/<name>` are two doors to the same functions.
- `/mcp` is written by hand to keep zero dependencies. It speaks MCP 2026-07-28 and falls back to the older
  `initialize` handshake (2025-03-26 to 2025-11-25). Checked with the Claude Code CLI and both official SDKs.
- Agents retry calls, so videos are fingerprinted and a repeat on the same channel is refused.
- No password means local use, so no key is needed and file paths work. With a password, a key is required and
  files must be uploaded, because a path would point at the server's disk.
- Keys can't reach connections, app keys or other keys.
- claude.ai web connectors sign in with OAuth, which is not built.

## Not built (ask first)

- Image and carousel posts, comment inbox, team accounts, other networks.
