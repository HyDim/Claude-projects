# The Money Fair

Three short 3D cartoons about what we found while testing trading ideas for [qbot](../stock-quant-bot/). They are vertical (1080 × 1920), have captions and a voice-over, and are ready to post as Reels, Shorts or TikToks.

| Video | Length | What it teaches |
|---|---|---|
| [`grid-bot.mp4`](videos/grid-bot.mp4) | 41 s | A grid bot's app can show a profit while the account is losing money |
| [`hundred-ducks.mp4`](videos/hundred-ducks.mp4) | 34 s | Wild stocks double more often, and lose half about twice as often as that |
| [`copy-the-boss.mp4`](videos/copy-the-boss.mp4) | 35 s | Stocks that company bosses bought did no better than similar stocks |

[POSTS.md](POSTS.md) has the channel name, bio, icon, titles, covers and text to paste under each video. [SCRIPT.md](SCRIPT.md) has every line, every number and where it came from.

## Change something and render again

You need Node 22.19 or newer, FFmpeg and Python 3.10 or newer.

1. Run `npm install`.
2. Change the words in `script.json`, or the pictures in `src/<video>.js`.
3. If you changed the words, make the voice again. Download [`kokoro-v1.0.onnx` and `voices-v1.0.bin`](https://github.com/thewh1teagle/kokoro-onnx/releases) and save them in one folder as `kokoro.onnx` and `voices.bin`. Then run `pip install kokoro-onnx soundfile scipy`, `python audio/voice.py <that folder> <video>` and `bash tools/words.sh <video>`.
4. Run `pip install numpy scipy soundfile`, then `python audio/mix.py` to make the music and sound effects. Do this once on a fresh copy too, because the mixed sound isn't stored here.
5. Look at a few moments first: `npm run build`, then `npm run stills -- grid-bot out/look.jpg 0,5,10`. The first time, run `npx playwright install chromium`.
6. Run `bash tools/render.sh grid-bot`. Without a graphics card, allow around 20 to 30 minutes per video on four processor cores.

The icon, covers and YouTube banner are in `brand/`. Draw them again with `node tools/brand.mjs` followed by `icon`, `covers` or `banner`.

## Credits

The way of working (facts first, then script, voice, scenes, sound and frame checks) follows [claude-animated-shorts](https://github.com/mromidev/claude-animated-shorts) by Mr omi. The characters, scenes, music and code here are our own.

Made with [three.js](https://threejs.org) (MIT), [hyperframes](https://github.com/heygen-com/hyperframes) (Apache 2.0), the [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) voice (Apache 2.0), and the Bungee and Rubik fonts (OFL).
