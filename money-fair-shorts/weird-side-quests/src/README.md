# How the test clip and brand pictures are made

Full films use `kit.js` and `film.js` in this folder. [NOTES.md](../NOTES.md) says how.

Everything is drawn by code with three.js in a browser. No image or video generator is involved. A small 3D scene is lit softly, shrunk to 270 x 480, matched to a fixed set of colours and given dark outlines.

You need Node, FFmpeg, Python with NumPy, and Playwright with Chromium.

```bash
cd money-fair-shorts/weird-side-quests
npm install
export NODE_PATH=$(npm root -g)        # if Playwright is installed globally
cd src

node brand-shots.js                    # profile picture and banner

python3 snd.py                         # sound effects
node clip.js 0 3 150 & node clip.js 1 3 150 & node clip.js 2 3 150 & wait
ffmpeg -framerate 12 -i fr/%04d.png -i snd.wav -r 24 -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -shortest clip.mp4
```

The clip took about two and a half minutes on four processor cores, without a graphics card.

| File | Job |
|---|---|
| `kit.js` | For films: people who can act, the marker, puddings, rooms, signs, lights |
| `film.js` | For films: picks the shot, draws the quest card and the captions |
| `quest.js` | The test clip |
| `brand.js` | The marker, the four people, the banner and the profile picture |
| `pix.js` | The pixel look: soft light, colours, outlines |
| `lib.js` | Small shape helpers |
| `snd.py` | The sounds, made from scratch |
