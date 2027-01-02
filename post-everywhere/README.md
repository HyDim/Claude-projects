# Post everywhere

Pick a video, press one button, and it goes to YouTube, TikTok and Instagram. The app runs on your own computer and posts through [Buffer](https://buffer.com).

## Set it up once

1. **Turn Instagram into a creator or business account.** It's free, in the Instagram app's settings. With a personal account, Buffer can only send your phone a reminder. Buffer also says Instagram has to be linked to a Facebook Page.
2. **Make a free Buffer account** and connect your YouTube channel, TikTok and Instagram there. The free plan covers three accounts.
3. **Make a key** in Buffer under [Settings, API](https://publish.buffer.com/settings/api). Tick every permission. Without `assets:write`, videos can't upload.
4. **Install [Node.js](https://nodejs.org)**, version 20 or newer.
5. **Start the app.** Double-click `start.bat` on Windows, or run `./start.sh` on Mac and Linux. Then paste the key into the page that opens.

The key is saved in `.post-everywhere` in your home folder, outside this repo. Don't paste it into a chat or commit it.

## Post a video

1. Choose a video. The app lists everything in `../money-fair-shorts/videos`, and you can add other files or change the folder in Settings.
2. Check the title and text. For Money Fair videos they are filled in from `POSTS.md`.
3. Pause the video on a good frame and press **Use the frame showing now** to set the TikTok and Instagram cover.
4. Post now, set a time, or save drafts in Buffer.

Until you've posted something, the app starts on **Save as drafts in Buffer**. Nothing goes public, and you can check all three posts in Buffer and publish them there.

## What it does when something goes wrong

| What happens | What the app does |
|---|---|
| One network refuses the video | The other two still go out. You can retry only the one that failed. |
| You post the same video again | It stops and asks first, even after a restart. It also asks if you still have drafts of it. It only knows about posts made with this app. |
| Buffer doesn't confirm a post | It says "Check in Buffer" and doesn't offer a retry, because the post may already be out. |
| A set time passes before a post is sent | It asks before posting right away instead. |
| The connection drops during a big upload | It carries on from where it stopped. |

## Let Claude post for you

Buffer has a [connector for Claude](https://developers.buffer.com/guides/integrations/claude.html). In Claude, open Plugins, add Buffer and approve access. Then you can ask Claude to draft, schedule or publish a video. This app doesn't see those posts, so it can't warn you about repeats.

## Limits

- **Covers:** you can pick a frame, but the networks don't accept a separate cover image this way. To use the ones in `../money-fair-shorts/brand/`, add them in each app.
- **Free plan:** three accounts, and up to 10 scheduled posts waiting per account.
- **Set times:** Buffer publishes scheduled posts, so your computer can be off.
- **File size:** up to 1 GB for Buffer. Instagram's own limit is 300 MB.
- Buffer holds the permission to post to your accounts. You can remove it at any time in Buffer or in each network's settings.

## Why it goes through Buffer

TikTok only lets apps it has audited post publicly, and its [guidelines](https://developers.tiktok.com/doc/content-sharing-guidelines) turn away tools made for posting to your own account. A home-made app could only post privately there. Buffer has already been approved by all three networks. Rules checked on 22 December 2026.

## For developers

```sh
npm test       # 33 tests against a pretend Buffer
npm run demo   # try the page with pretend accounts at http://127.0.0.1:8791
```

There is nothing to install. The app uses only what comes with Node. The fonts are Bungee and Rubik, under the licences in `public/fonts/`.
