# Notes

## Plan and state

- [x] Three videos about findings from `stock-quant-bot/research`: grid bots, big winners and losers, copying insiders
- [ ] Ideas for later: why a stop-loss doesn't always save you, inflation against cash, memecoins

## Decisions

- **Look:** a wind-up tin-toy fair. Painted enamel, ink outlines, striped awnings. Colours and helpers are in `src/kit.js`. Signs use Bungee and captions use Rubik.
- **three.js, not Blender.** The machine that made these has no graphics card. Blender's realistic renderer would take days here.
- **Every picture depends only on the time.** Words come from `audio/<video>/words.json`, so a scene asks for the moment a word is spoken and stays in step when the voice changes.
- **Safe area:** Instagram covers the top 15% and the bottom 35%. Captions sit at 296 to 408 px from the top, and nothing you must read goes below 1248 px.
- **Each video ends on a question.** That is the series' signature.
- The boss is a cat. The first version, a man with a top hat and white moustache, looked too much like a well-known board game character.
- We only state what the tests measured. The race video gives no reason why insiders didn't win.

## Traps

- Whisper writes "gridbot", "3." and a capital after "ask,". `tools/words.sh` corrects these.
- `hyperframes check` reports `Math.random`, `performance.now`, timers and a missing timeline. The first three are inside three.js and are never called while drawing. The scenes listen to `hf-seek`, so they need no timeline.
- A frame takes 0.4 to 1 second to draw without a graphics card. Look at stills before rendering.

## Posting

`../post-everywhere/` reads `videos/` and takes each title and text from `POSTS.md`. For every new video, add a section there in the same shape: a `###` title, a line with the file name in backticks, then the text as a `>` quote.
