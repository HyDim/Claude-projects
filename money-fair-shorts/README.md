# The Money Fair

**From 15 January 2027 the channel is [Weird Side Quests](weird-side-quests/README.md), with new stories and a new look.** This page covers the 23 money films. The last one goes out on 14 January.

Twenty-three short 3D cartoons about money. Most show what we found while testing trading ideas for [qbot](../stock-quant-bot/); the rest come from published studies and records. They are vertical (1080 × 1920), have captions and a voice-over, and are ready to post as Reels, Shorts or TikToks.

| Video | Length | What it teaches |
|---|---|---|
| [`grid-bot.mp4`](videos/grid-bot.mp4) | 41 s | A grid bot's app can show a profit while the account is losing money |
| [`hundred-ducks.mp4`](videos/hundred-ducks.mp4) | 34 s | Wild stocks double more often, and lose half about twice as often as that |
| [`copy-the-boss.mp4`](videos/copy-the-boss.mp4) | 35 s | Stocks that company bosses bought did no better than similar stocks |
| [`joke-coins.mp4`](videos/joke-coins.mp4) | 29 s | Most meme coins lost money in the three months after a big listing |
| [`mattress-money.mp4`](videos/mattress-money.mp4) | 33 s | Cash loses buying power slowly enough to miss |
| [`seven-of-ten.mp4`](videos/seven-of-ten.mp4) | 33 s | Small fees can turn a rule that is usually right into a loss |
| [`snail-mail.mp4`](videos/snail-mail.mp4) | 37 s | Copying politicians' reported trades didn't beat the average big stock |
| [`best-monkey.mp4`](videos/best-monkey.mp4) | 39 s | With enough people trying, someone always looks like a genius |
| [`fast-ride.mp4`](videos/fast-ride.mp4) | 37 s | Double and triple funds can fall so far that a boom doesn't fix it |
| `night-shift.mp4` | 28 s | Stocks earned nearly everything overnight, and small fees eat the trick |
| `unlucky-duck.mp4` | 29 s | Buying on the worst day every year still worked, because the duck never sold |
| `cheating-robot.mp4` | 31 s | Perfect buy and sell arrows are drawn after the fact |
| `safety-button.mp4` | 29 s | A tight stop-loss on a big stock fund earned far less than staying in |
| `ten-days.mp4` | 27 s | The best days arrive right next to the worst ones |
| `gold-race.mp4` | 31 s | Whether gold or stocks won depends on the year you start |
| `all-at-once.mp4` | 31 s | Investing everything at once usually won, but not before a crash |
| `lucky-coin.mp4` | 33 s | Betting too much can ruin you even when the odds are on your side |
| `old-notes.mp4` | 27 s | A $100 note lasts 24 years because people keep it |
| `stone-money.mp4` | 15 s | Money works because everyone agrees whose it is |
| `one-more-bid.mp4` | 14 s | When the loser pays too, people can bid more than the prize is worth |
| `stuck-price.mp4` | 26 s | A soda cost 5 cents for over 60 years, partly because machines took one coin |
| `debt-race.mp4` | 30 s | Paying the highest interest first is cheaper, but clearing small debts may help people finish |
| `magic-nine.mp4` | 32 s | The same dress sold best at $39, not at $34 |

[POSTS.md](POSTS.md) has the channel name, bio, icon, titles, covers and text to paste under each video. [SCRIPT.md](SCRIPT.md) has every line, every number and where it came from. [VIDEO_PROMPT.md](VIDEO_PROMPT.md) has the rules for writing a new one. [TEST_PLAN.md](TEST_PLAN.md) explains the test of openings, formats and endings that starts on 27 December 2026.

The last fourteen videos aren't stored here, to keep the project small. Everything needed to render them is.

## Change something and render again

You need Node 22.19 or newer, FFmpeg and Python 3.10 or newer.

1. Run `npm install`.
2. Change the words in `script.json`, or the pictures in `src/<video>.js`.
3. If you changed the words, make the voice again. Download [`kokoro-v1.0.onnx` and `voices-v1.0.bin`](https://github.com/thewh1teagle/kokoro-onnx/releases) and save them in one folder as `kokoro.onnx` and `voices.bin`. Then run `pip install kokoro-onnx soundfile scipy`, `python audio/voice.py <that folder> <video>` and `bash tools/words.sh <video>`. If the captions need figures or full stops, put the text in `tools/captions.py` and run `python tools/captions.py <video>`.
4. Run `pip install numpy scipy soundfile`, then `python audio/mix.py` to make the music and sound effects. Do this once on a fresh copy too, because the mixed sound isn't stored here.
5. Look at a few moments first: `npm run build`, then `npm run stills -- grid-bot out/look.jpg 0,5,10`. The first time, run `npx playwright install chromium`.
6. Run `bash tools/render.sh grid-bot`. Without a graphics card, allow around 20 to 30 minutes per video on four processor cores.

The icon, covers and YouTube banner are in `brand/`. Draw them again with `node tools/brand.mjs` followed by `icon`, `covers` or `banner`.

## Credits

The way of working (facts first, then script, voice, scenes, sound and frame checks) follows [claude-animated-shorts](https://github.com/mromidev/claude-animated-shorts) by Mr omi. The characters, scenes, music and code here are our own.

Made with [three.js](https://threejs.org) (MIT), [hyperframes](https://github.com/heygen-com/hyperframes) (Apache 2.0), the [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) voice (Apache 2.0), and the Bungee and Rubik fonts (OFL).
