#!/usr/bin/env bash
# Times every spoken word: bash tools/words.sh grid-bot [more names]
set -e; cd "$(dirname "$0")/.."; export HYPERFRAMES_NO_TELEMETRY=1 DO_NOT_TRACK=1
for n in "$@"; do d=$(mktemp -d); ffmpeg -v error -y -i audio/$n/voice.wav -ar 16000 $d/$n.wav; npx hyperframes transcribe $d/$n.wav -d $d --model small.en --json >/dev/null; f=$(find $d -name transcript.json | head -1); cp "$f" audio/$n/words.json; rm -r $d; done
# whisper writes the word after "ask," with a capital
sed -i 's/"How"/"how"/;s/"Compared"/"compared"/' audio/hundred-ducks/words.json audio/copy-the-boss/words.json
sed -i 's/"gridbot/"grid bot/;s/"bitcoin/"Bitcoin/' audio/grid-bot/words.json; sed -i 's/"gridbot/"grid bot/' audio/grid-bot/words.json; sed -i 's/"ask\."/"ask,"/;s/"12.8%"/"12.8%,"/' audio/copy-the-boss/words.json
sed -i 's/"3\."/"Three."/' audio/hundred-ducks/words.json
