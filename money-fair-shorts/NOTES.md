# Notes

## Plan and state

- [x] Three videos about findings from `stock-quant-bot/research`: grid bots, big winners and losers, copying insiders
- [x] Six more: meme coins, inflation, fees, copying politicians, lucky track records, double and triple funds
- [x] Five more, the first written with [VIDEO_PROMPT.md](VIDEO_PROMPT.md): night against day, the worst day to buy, peeking at the future, a 5% stop-loss, the ten best days
- [ ] 27 December to 29 January: 41 new videos for the two-a-day test. `half-and-half` comes first, for 1 January, then ten a week. [TEST_PLAN.md](TEST_PLAN.md) has the rules and `experiments/2027-01.csv` the order
- [ ] Ideas for later: how often a start was still down after 1, 5, 10 and 15 years (the numbers are at the end of `facts/backlog_numbers.py`), and adding a little every month

## Decisions

- **Look:** a wind-up tin-toy fair. Painted enamel, ink outlines, striped awnings. Colours and helpers are in `src/kit.js`. Signs use Bungee and captions use Rubik.
- **three.js, not Blender.** The machine that made these has no graphics card. Blender's realistic renderer would take days here.
- **Every picture depends only on the time.** Words come from `audio/<video>/words.json`, so a scene asks for the moment a word is spoken and stays in step when the voice changes.
- **Safe area:** Instagram covers the top 15% and the bottom 35%. Captions sit at 296 to 408 px from the top, and nothing you must read goes below 1248 px.
- **New videos follow [VIDEO_PROMPT.md](VIDEO_PROMPT.md).** The first nine all ended on a question. Now the opening, format and ending come from the month's test table.
- The boss is a cat. The first version, a man with a top hat and white moustache, looked too much like a well-known board game character.
- We only state what the tests measured. The race video gives no reason why insiders didn't win.
- **Finished films are no longer committed**, starting with the tenth. Each one is about 20 MB and Git keeps old copies forever. Send the film to the user to save, and commit the scene, script, sound, cover and texts, which are enough to render it again. In `POSTS.md` write the file name in backticks without a link.

## Traps

- For every video after the first three, `tools/captions.py` holds the caption text and puts it back on whisper's timings. Run it after `tools/words.sh`.
- A toy or sign that is never placed sits at 0, 0, 0 and shows up in the first set.
- Whisper writes "gridbot", "3." and a capital after "ask,". `tools/words.sh` corrects these.
- `hyperframes check` reports `Math.random`, `performance.now`, timers and a missing timeline. The first three are inside three.js and are never called while drawing. The scenes listen to `hf-seek`, so they need no timeline.
- A frame takes 0.4 to 1 second to draw without a graphics card. Look at stills before rendering.

## Posting

`../post-everywhere/` reads `videos/` and takes each title and text from `POSTS.md`. For every new video, add a section there in the same shape: a `###` title, a line with the file name in backticks, then the text as a `>` quote.

### Scheduled through Buffer's Claude connector

One post a day until 25 December. From Sunday 27 December TikTok and Instagram get two a day, at 18:30 and 21:30 Sofia time, in the order of `experiments/2027-01.csv`. After 1 January that is Monday to Friday. YouTube stays at one a day, at 18:30, because of Buffer's limit below.

| Day | TikTok and Instagram, 18:30 | TikTok and Instagram, 21:30 | YouTube, 18:30 |
|---|---|---|---|
| Wed 23 Dec | `grid-bot` | | `grid-bot` |
| Thu 24 Dec | `hundred-ducks` | | `hundred-ducks` |
| Fri 25 Dec | `copy-the-boss` | | `copy-the-boss` |
| Sun 27 Dec | `fast-ride` | `night-shift` | `fast-ride` |
| Mon 28 Dec | `unlucky-duck` | `joke-coins` | `unlucky-duck` |
| Tue 29 Dec | `mattress-money` | `cheating-robot` | `mattress-money` |
| Wed 30 Dec | `safety-button` | `seven-of-ten` | `safety-button` |
| Thu 31 Dec | `snail-mail` | `ten-days` | `snail-mail` |
| Fri 1 Jan | `half-and-half` | `best-monkey` | `best-monkey` |

YouTube then gets `joke-coins` on 4 January, `night-shift` on the 5th, `seven-of-ten` on the 6th, `cheating-robot` on the 7th and `ten-days` on the 8th. On 26 December `ten-days` and `half-and-half` were not in Buffer yet.

- **Buffer's free plan sends one YouTube Short per channel every 24 hours.** It counts hours, not calendar days, so keep YouTube at the same time each day. TikTok allows 15 and Instagram 50.

- The free Buffer plan holds ten waiting posts per channel. That is one week at two a day, so each Saturday loads the next week. Upload each film as soon as it is rendered, because the cloud machine doesn't keep them.
- Buffer takes no separate cover image, only a frame from the video. `bash tools/post_ready.sh <video>` adds the cover as a half-second end card and prints the moment to use as `thumbnailOffset` on TikTok and Instagram. YouTube picks its own frame.
- YouTube posts use type `short`, Instagram posts use type `reel`. Swap `#learnontiktok` for `#shorts` or `#reels`.
- The post-everywhere app doesn't know about these posts, so it won't warn before posting the same videos again.
