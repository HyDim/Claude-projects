# Showtimes

Schedule and post videos to YouTube, Instagram and TikTok, set thumbnails and descriptions, and read your numbers when you want them. It runs on your own computer or server. The queue has no size limit.

AI tools can do everything the app can, through a built-in MCP server and a plain HTTP API.

## Try it

You need [Node.js](https://nodejs.org) 22.13 or newer. There is nothing to install.

```sh
npm run demo     # http://127.0.0.1:4401, pretend accounts, nothing is posted
npm start        # http://127.0.0.1:4400, the real one
```

[FFmpeg](https://ffmpeg.org) is optional. With it, videos added by an AI tool get a preview, and a frame can be used as the YouTube thumbnail. Videos you add in the browser don't need it.

## Connect your accounts

Open **Channels** in the app. Each platform has its steps there. Do them in this order:

1. **Buffer** (2 minutes). Paste one API key. Your three channels and everything already queued show up. Posting works from this point.
2. **YouTube.** Create a Google Cloud project and sign in. This gives direct posting, custom thumbnails and live numbers.
3. **Instagram.** Create a Meta app and paste a token. This gives live numbers. Direct posting and custom covers also need a public https address (see below).
4. **TikTok numbers.** Create a TikTok sandbox app and sign in. TikTok does not say whether a sandbox may read video numbers. If it refuses, the numbers keep coming from Buffer once a day.

| | Posts through | Thumbnail | Numbers |
|---|---|---|---|
| YouTube | YouTube, or Buffer | Any frame or your own image. Through Buffer: none | Live. Watch time lags a few days |
| Instagram | Instagram, or Buffer | Any frame or your own image. Through Buffer: a frame | Live. Some insights lag up to 48 hours |
| TikTok | Buffer | A frame | Live with the TikTok app, otherwise daily |

### Why TikTok goes through Buffer

TikTok only lets an app post publicly after an audit, and its rules turn down tools made for your own accounts. Buffer has passed that audit. Its free plan holds 10 scheduled posts per channel at a time, so Showtimes keeps the full queue and hands posts over shortly before they are due. This uses Buffer's documented API with your own key, but it depends on Buffer continuing to allow it. A free account may send 3,000 API requests in 30 days. Showtimes uses about a third of that with three channels.

### Limits the platforms set

YouTube allows 100 uploads a day through the API. Instagram allows 100 posts in 24 hours. No app can lift those.

## Use it from Claude or another AI

```sh
claude mcp add --transport http --scope user showtimes http://127.0.0.1:4400/mcp
```

If the platforms are already connected, that is all. Then ask for things like:

- "Schedule ~/videos/rent-vs-buy.mp4 on all three for the next free slot. Use the frame at 26 seconds as the thumbnail."
- "Move Friday's post to Saturday."
- "Refresh my numbers. Which videos did best this month?"

**Channels, AI access** shows the exact command for your setup. Once the app has a password, that command includes a key you create there. A key can run posts and read numbers. It cannot see or change your platform sign-ins, or make more keys.

Anything that can send HTTP works too. The tools are the same:

```sh
curl http://127.0.0.1:4400/api/tools                    # every tool and what it accepts
curl http://127.0.0.1:4400/api/tools/create_post \
  -H "Content-Type: application/json" \
  -d '{"video": "/home/me/clip.mp4", "caption": "Hello", "when": "2027-01-12 18:30", "youtube": {"title": "Hello"}}'
```

`when` takes `next_slot`, a date and time, `draft` or `now`. Posting the same video twice to one channel is refused unless you ask for it, so an agent that repeats a call does no harm.

If Showtimes runs on a server, a file path means nothing to it. Use a public web address, or upload the file first and use the id you get back:

```sh
curl -H "Authorization: Bearer $KEY" --data-binary @clip.mp4 "https://posts.example.com/api/media?name=clip.mp4"
```

Claude sessions that run in the cloud can't reach an app on your computer. They need it on a server.

## Keep it running

YouTube and Buffer receive each post up to a day early and release it on time, so your computer can be off at that moment. It does have to be on at some point in the day before. Two things need the app running at posting time: posting to Instagram directly, and first comments.

If the app was off and a post is more than 6 hours late, it is marked as missed and waits for you. It is never posted by surprise.

### On a server

Copy `.env.example` to `.env` and set `HOST=0.0.0.0`, a long `APP_PASSWORD`, and `PUBLIC_URL` to your https address. Put it behind something that handles https, such as Caddy or your host's own proxy. The app stores videos and its database in `data/`, so it needs a disk that survives restarts. Serverless hosts such as Vercel don't have one.

```sh
docker build -t showtimes .
docker run -d --restart unless-stopped -p 4400:4400 --env-file .env -v showtimes:/app/data showtimes
```

Run one copy only. Two copies on the same data would both try to post.

If you ever change `APP_PASSWORD`, everyone is signed out. API keys keep working until you delete them in Channels.

### Backups

Stop the app and copy `data/`. It holds the database, the videos and `secret.key`, which unlocks your saved sign-ins. Keep the copy private.

## Tests

```sh
npm test
```

The tests use local stand-ins for all four services, including lost connections and crashes halfway through a post. They never touch a real account.
