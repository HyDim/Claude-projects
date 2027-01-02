# Notes

**Since 30 December 2026: new films are made in [`weird-side-quests/`](weird-side-quests/NOTES.md).** The money films run until 14 January. The part on posting below stays valid.

## Plan and state

- [x] Three videos about findings from `stock-quant-bot/research`: grid bots, big winners and losers, copying insiders
- [x] Six more: meme coins, inflation, fees, copying politicians, lucky track records, double and triple funds
- [x] Five more, the first written with [VIDEO_PROMPT.md](VIDEO_PROMPT.md): night against day, the worst day to buy, peeking at the future, a 5% stop-loss, the ten best days
- [x] Five made on 26 December: gold against stocks, all at once or monthly, the 60% coin, how long banknotes last, the sunken stone money
- [x] One made on 27 December from a new study: the auction where the loser pays too
- [x] One made on 28 December (the 5-cent price) and one on 29 December (which debt to pay first)
- [x] One made on 30 December (three price tags), the last money film. The 32 after it were cancelled, see [ideas/unmade-money-topics.md](ideas/unmade-money-topics.md)
- [ ] Spare ideas: how often a start was still down after 1, 5, 10 and 15 years (the numbers are at the end of `facts/backlog_numbers.py`), adding a little every month, which day of the month is best to buy (research 06, section 6.6), and why losing 90% means you need ten times your money. Moved out of the table on 26 December: Of those who day-traded for 300 days, 97% lost money (research 02, section 10); How many days does the market go up? Barely more than a coin (new test on S&P 500 prices); The best and worst single days, and how close together they came (new test on S&P 500 prices). Moved out on 27 December: A PC left on for a trading bot costs more than €300 can be expected to earn (research 18). Found on 27 December and not checked yet: a professor's class is said to have bid up to $2,000 for a $20 bill ([Murnighan, 2002](https://journals.sagepub.com/doi/10.1177/105256290202600105)). We couldn't open the paper, so don't use the number without it. From China: the zero-rupee note ([ideas/2026-12-china.md](ideas/2026-12-china.md)) From 28 December, not opened yet: a study where [about a third of people chose to receive less money](https://www.sciencedirect.com/science/article/pii/S2214804318300922), and private tokens that shops handed out when small coins ran short. Moved out on 29 December: A home stock market had a record year, and the fund you could buy made less (research 15). Found on 29 December: people with several cards split payments by the size of each balance and [underpay the dearest card](https://www.nber.org/papers/w24161), numbers not checked yet. Found on 30 December: a 2026 check of famous money puzzles [in 21 countries](https://doi.org/10.1093/jcr/ucag022) with 5,589 people, for example that we accept a higher price for the same drink from a fancy resort than from a run-down shop (held in 20 of 21 countries). The exact shares still have to be found. Not opened yet: a test on [over 800 vending machines](https://knowledge.uchicago.edu/records/8v3yz-xrr12).

## Decisions

- **Look:** a wind-up tin-toy fair. Painted enamel, ink outlines, striped awnings. Colours and helpers are in `src/kit.js`. Signs use Bungee and captions use Rubik.
- **three.js, not Blender.** The machine that made these has no graphics card. Blender's realistic renderer would take days here.
- **Every picture depends only on the time.** Words come from `audio/<video>/words.json`, so a scene asks for the moment a word is spoken and stays in step when the voice changes.
- **Safe area:** Instagram covers the top 15% and the bottom 35%. Captions sit at 296 to 408 px from the top, and nothing you must read goes below 1248 px.
- **New videos follow [VIDEO_PROMPT.md](VIDEO_PROMPT.md).** The first nine all ended on a question. Now the opening, format and ending come from the month's test table.
- The boss is a cat. The first version, a man with a top hat and white moustache, looked too much like a well-known board game character.
- We only state what the tests measured. The race video gives no reason why insiders didn't win.
- **Finished films are no longer committed**, starting with the tenth. Each one is about 20 MB and Git keeps old copies forever. Send the film to the user to save, and commit the scene, script, sound, cover and texts, which are enough to render it again. In `POSTS.md` write the file name in backticks without a link.
- **We stay on Buffer (26 Dec 2026).** Showtimes, a scheduler first built in draft PR #2 (commit fbd5802), was checked with pretend accounts. It works, but TikTok would still go through Buffer and it needs an always-on server. It also sends no alert when a post fails, misses a repeat of a video already waiting in Buffer, and doesn't warn about two Shorts in 24 hours. Look again only if we want YouTube covers, fresher numbers or a queue longer than ten days.
- **Numbers come straight from Buffer (27 Dec 2026).** The analytics skill that replaced Showtimes in PR #2 reads the same Buffer numbers, so we don't use it. When reporting, give the share of each video watched (average watch time divided by length) and how old each network's numbers are. A 0 on a video read within an hour of posting means unknown.

## Traps

- For every video after the first three, `tools/captions.py` holds the caption text and puts it back on whisper's timings. Run it after `tools/words.sh`.
- A toy or sign that is never placed sits at 0, 0, 0 and shows up in the first set.
- Whisper's word times drift when there is a long pause, as in `old-notes`. Measure where the voice is loud and correct `words.json` by hand. Running `words.sh` again undoes that, also for the last line of `all-at-once`.
- If `tools/words.sh` stops right after "started" with exit code 1, whisper was built for another processor (error SIGILL). In `~/.cache/hyperframes/whisper/whisper.cpp`, move `build` aside, then run `cmake -B build -DCMAKE_BUILD_TYPE=Release -DGGML_NATIVE=OFF -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON -DGGML_BMI2=ON` and `cmake --build build -j 4 --target whisper-cli`. It takes about a minute.
- Whisper writes "gridbot", "3." and a capital after "ask,". `tools/words.sh` corrects these.
- `hyperframes check` reports `Math.random`, `performance.now`, timers and a missing timeline. The first three are inside three.js and are never called while drawing. The scenes listen to `hf-seek`, so they need no timeline.
- A frame takes 0.4 to 1 second to draw without a graphics card. Look at stills before rendering.

## Posting

`../post-everywhere/` reads `videos/` and takes each title and text from `POSTS.md`. For every new video, add a section there in the same shape: a `###` title, a line with the file name in backticks, then the text as a `>` quote.

### Scheduled through Buffer's Claude connector

One video a day, weekends included, the same everywhere: TikTok and Instagram at 18:30 Sofia time, YouTube at 19:00. `experiments/2027-01.csv` has the order and dates.

| Video | Goes out |
|---|---|
| `grid-bot` | Wed 23 Dec 2026 |
| `hundred-ducks` | Thu 24 Dec 2026 |
| `copy-the-boss` | Fri 25 Dec 2026 |
| `fast-ride` | Sat 26 Dec 2026 (18:46) |
| `old-notes` | Sun 27 Dec 2026 |
| `unlucky-duck` | Mon 28 Dec 2026 |
| `mattress-money` | Tue 29 Dec 2026 (on YouTube through Windsor.ai) |
| `safety-button` | Wed 30 Dec 2026 (the first one through Zernio, public at 19:01) |
| `snail-mail` | Thu 31 Dec 2026 |
| `best-monkey` | Fri 1 Jan 2027 |
| `joke-coins` | Sat 2 Jan 2027 |
| `night-shift` | Sun 3 Jan 2027 |
| `seven-of-ten` | Mon 4 Jan 2027 |
| `cheating-robot` | Tue 5 Jan 2027 |
| `ten-days` | Wed 6 Jan 2027 |
| `gold-race` | Thu 7 Jan 2027 (YouTube through Zernio) |
| `all-at-once` | Fri 8 Jan 2027 (scheduled on all three) |
| `lucky-coin` | Sat 9 Jan 2027 (scheduled on all three) |
| `stone-money` | Sun 10 Jan 2027 (uploaded, cover at 15383 ms, scheduled on YouTube, needs a free slot for TikTok and Instagram) |
| `one-more-bid` | Mon 11 Jan 2027 (uploaded, cover at 14383 ms, scheduled on YouTube, needs a free slot for TikTok and Instagram) |
| `stuck-price` | Tue 12 Jan 2027 (uploaded, cover at 26750 ms, scheduled on YouTube, needs a free slot for TikTok and Instagram) |
| `debt-race` | Wed 13 Jan 2027 (uploaded, cover at 30550 ms, scheduled on YouTube, needs a free slot for TikTok and Instagram) |
| `magic-nine` | Thu 14 Jan 2027 (uploaded, cover at 32150 ms, scheduled on YouTube, needs a free slot for TikTok and Instagram) |

- **From 29 December 2026 Buffer doesn't publish YouTube Shorts automatically on the free plan.** Its [status page](https://status.buffer.com/incidents/01MAXG6MM1ZKYW6FGK1T90CEA1) says so, gives no end date, and says Shorts already scheduled will fail unless they are switched to Notify Me (a phone reminder to post by hand). `mattress-money` failed on YouTube that evening and a retry was refused. TikTok and Instagram aren't affected. The user wants another tool for YouTube, and it has to be free. TikTok and Instagram stay on Buffer.
- **YouTube goes through [Zernio](https://zernio.com/pricing) from 30 December 2026** (the user's choice, connected to Claude as "Zernio MCP"). Free for two accounts, no card, 50 posts a day per account. All videos from 30 December to 14 January are scheduled there at 19:00 Sofia, and the waiting YouTube posts in Buffer are deleted. The post of 30 December proved it: it was public within two minutes. How to post: `create_post` with `platform: youtube`, `scheduledFor` plus `timezone: Europe/Sofia`, `externalId: moneyfair-yt-<name>`, category 27, not made for kids, `containsSyntheticMedia: true`. The film is the public link of the Buffer upload, and Zernio may only fetch it at posting time, so don't delete uploads in Buffer. Never add a card there.
- **If Zernio stops working:** our own Google Cloud project with YouTube's upload API. It allows [100 uploads a day](https://developers.google.com/youtube/v3/determine_quota_cost) and no longer forces videos from unverified projects to private ([2 November 2026](https://developers.google.com/youtube/v3/revision_history)). Windsor.ai, also connected, can upload one YouTube video a week for free, counted from Monday midnight Pacific time. `mattress-money` went out that way on 29 December.
- **Never two YouTube Shorts within 24 hours.** Buffer's free plan sends one per channel, and a second one fails. It counts hours, not calendar days, so keep the same time each day. YouTube moved to 19:00 because Saturday 26 December had been left empty and its video went out late, at 18:46.
- After any change to the schedule, list the posts and check every day from today on, one by one.
- The free Buffer plan holds ten waiting posts per channel. That is ten days, so the daily round fills each slot that frees up. Upload each film as soon as it is rendered, because the cloud machine doesn't keep them.
- Buffer takes no separate cover image, only a frame from the video. `bash tools/post_ready.sh <video>` adds the cover as a half-second end card and prints the moment to use as `thumbnailOffset` on TikTok and Instagram. YouTube picks its own frame.
- YouTube posts use type `short`, Instagram posts use type `reel`. Swap `#learnontiktok` for `#shorts` or `#reels`.
- The post-everywhere app doesn't know about these posts, so it won't warn before posting the same videos again.
