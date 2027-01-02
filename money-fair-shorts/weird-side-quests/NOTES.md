# Notes

## Plan and state

- [x] Name, look, brand pictures, test clip, research (PR #3, merged into our branch on 30 December 2026)
- [x] The user decided on 30 December: rebrand after the 14 January video
- [x] Four films: `puddings` (15 January), `stop-the-train` (16 January), `guard` (17 January) and `claw` (18 January)
- [ ] 26 more, one a day, in the order of [`plan.csv`](plan.csv). Try to have ten finished on 14 January
- [ ] 14 January after 19:00: the user changes name, pictures and texts with [SWITCH.md](SWITCH.md)
- [ ] 29 January: look for faults only (sound, captions, "Shown in feed")
- [ ] 21 February: decide with the rules in the [channel plan](../research/2026-12-channel-plan.md)

## How to make a film

```bash
cd money-fair-shorts/weird-side-quests
npm install; export NODE_PATH=$(npm root -g)
# 1. films/<film>/script.json and scene.js: copy the pudding film's shape
python tools/audio.py <film> voice <folder with kokoro.onnx and voices.bin>   # voice.wav and beats.json
python tools/audio.py <film> mix                                              # effects and music
node tools/film.js <film> sheet out.jpg 0,2.5,5,…                             # look at stills first
node tools/film.js <film> render                                              # ../videos/<film>.mp4
node tools/film.js <film> cover; node tools/film.js <film> post               # cover, posting file, cover moment
python tools/check.py ../videos/<film>.mp4
```

- Every sentence is its own voice take, so its start and end are exact and no speech recognition is needed. In `captions`, `|` splits a sentence into parts that share its time by length.
- `T('id', 0.4)` in a scene is the moment 40% into that sentence. Pictures and sounds hang on those moments, so they stay in step when the script changes.
- `src/kit.js` has the people. Skin, hair, hats, glasses and clothes are options, `act()` is the face and `hands()` the arms.

## Decisions

- **Same renderer as the test clip.** The scene is drawn at 270 x 480, twelve pictures a second, in fixed colours.
- **The card and captions moved.** In the test clip the card started at 196 px and the captions sat at 1370 px. Instagram covers both places. Now everything you have to read is between 304 and 1240 px.
- **The quest can change halfway.** In the pudding film "Buy 12,150 puddings" fills up early and becomes "Peel 12,150 labels". That gives the counter a second job.
- **Same voice as before** (Kokoro, `af_heart`). The channel plan says to try it first.
- **Finished films stay off GitHub.** They go to the user in chat and to Buffer.

## Traps

- One browser draws on a single core however many pages it has. The render starts four browsers.
- A sign hidden behind the card is the usual mistake. Check every still with the card on.
- Buffer still counts today's posts as waiting until they go out at 18:30. At noon a slot is free only if nothing was added the evening before.
- `crowd()` in `src/kit.js` draws many simple villagers at once. Never mirror an instanced shape with a negative scale: it turns black.
- Shots that share a set also share what was last shown in it. The four browsers draw frames out of order, so every shot has to set the visibility of everything in its set itself.
- The card can be hidden for one big picture with `hide: true` in `card()`. Bring it back with the reward.
- The cover can spoil the ending too. It shows the problem ("9 tries. 9 drops."), never the reason.
- The Internet Archive and Snopes can't be opened from the cloud session. Look for the original publisher's live page.

## Schedule

Same times and tools as before, see [Posting in the main notes](../NOTES.md#posting). YouTube goes through Zernio, TikTok and Instagram through Buffer.

| Film | Goes out | Cover moment | State |
|---|---|---|---|
| `puddings` | Fri 15 Jan 2027 | 32000 ms | uploaded, scheduled on YouTube, needs a free slot for TikTok and Instagram |
| `stop-the-train` | Sat 16 Jan 2027 | 28500 ms | uploaded, scheduled on YouTube, needs a free slot for TikTok and Instagram |
| `guard` | Sun 17 Jan 2027 | 29167 ms | uploaded, scheduled on YouTube, needs a free slot for TikTok and Instagram |
| `claw` | Mon 18 Jan 2027 | 29083 ms | uploaded, scheduled on YouTube, needs a free slot for TikTok and Instagram |
