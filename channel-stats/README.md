# Channel stats

Reads the numbers of your YouTube, Instagram and TikTok channels when you ask, prints them, and stops. Nothing keeps running, and it can't post or change anything.

## With Claude

Open this repo in Claude Code and type `/analytics`, or ask "how are my videos doing?". If Buffer is connected to Claude, this works without any keys.

## On your computer

You need Node 22 or newer. There is nothing to install.

1. Copy `.env.example` to `.env` in this folder.
2. Make a key at [publish.buffer.com/settings/api](https://publish.buffer.com/settings/api) and paste it after `BUFFER_API_KEY=`. Tick only the permissions that read, including insights.
3. From the repo folder, run:

```
node channel-stats/stats.mjs
```

| Option | What it does |
|---|---|
| `--days 7` | How far back to look. The default is 30 |
| `--only youtube` | One channel, or several: `youtube,tiktok` |
| `--json` | Everything, for AI and scripts |
| `--csv` | One line per video, for a spreadsheet |

From the second run on, you also see how many views came in since the last one.

## Numbers read right now

Buffer updates its numbers about once a day. Two optional keys skip Buffer and ask the service itself.

**YouTube** (free, no sign-in):
1. In [Google Cloud](https://console.cloud.google.com/apis/library/youtube.googleapis.com), make a project and turn on the YouTube Data API v3.
2. Under Credentials, create an API key and limit it to that API.
3. Paste it after `YOUTUBE_API_KEY=`. Without a Buffer key, fill in `YOUTUBE_CHANNEL_ID` too.

**Instagram** (needs a professional account):
1. At [developers.facebook.com](https://developers.facebook.com/apps), create a Business app and add Instagram.
2. Open **Instagram > API setup with Instagram business login** and click **Generate token** next to your account.
3. Paste it after `INSTAGRAM_TOKEN=`.

The token lasts 60 days. The script renews it when you run it more than a week after the last renewal, so run it at least every few weeks. Otherwise, generate a new one.

**TikTok** always comes from Buffer. TikTok only gives its numbers to an app you register with it.

If a live key stops working, the script uses Buffer's numbers and tells you why.

## Good to know

- Buffer only knows videos posted through it, and stops updating a video 30 days after posting (90 for YouTube).
- `-` means the number isn't known. It doesn't mean 0. Buffer also writes 0 for likes, comments, shares or saves a service left out, so an odd 0 there may be unknown too.
- New views compare with your last check from the same source. After a live key stops or starts working, the first run has nothing to compare with.
- `.env` holds your keys and `state.json` holds the last reading and the renewed Instagram token. Git ignores both. Keep them private.

Tests: `node --test channel-stats/stats.test.mjs`
