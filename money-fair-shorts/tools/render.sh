#!/usr/bin/env bash
# Final films: bash tools/render.sh [names]   -> videos/<name>.mp4 (1080x1920, 30 fps). About 15-25 minutes each on 4 cores without a graphics card.
set -euo pipefail; cd "$(dirname "$0")/.."; root=$PWD; export HYPERFRAMES_NO_TELEMETRY=1 DO_NOT_TRACK=1
names=("$@"); [ ${#names[@]} -gt 0 ] || names=(grid-bot hundred-ducks copy-the-boss joke-coins mattress-money seven-of-ten snail-mail best-monkey fast-ride)
node tools/build.mjs "${names[@]}"; mkdir -p out videos
for n in "${names[@]}"; do (cd "build/$n"; npx hyperframes render -o "$root/out/$n.raw.mp4" -q delivery -w 3 ${NO_GPU:+--no-browser-gpu}) > "out/$n.log" 2>&1
  # a size phones and Instagram like: H.264, about 6 Mbit/s, starts playing before it has fully loaded
  ffmpeg -v error -y -i "out/$n.raw.mp4" -c:v libx264 -preset slow -crf 20 -maxrate 7M -bufsize 14M -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 192k -movflags +faststart "videos/$n.mp4"; echo "done $n"; done
