#!/usr/bin/env bash
# Adds the cover as a half-second end card, so it can be picked as the cover frame: bash tools/post_ready.sh grid-bot [more]
# -> out/post/<name>.mp4, and prints the cover moment in milliseconds. Buffer takes no separate cover image.
set -euo pipefail; cd "$(dirname "$0")/.."; mkdir -p out/post
for n in "$@"; do len=$(ffprobe -v error -select_streams v -show_entries stream=duration -of csv=p=0 "videos/$n.mp4")
  ffmpeg -v error -y -i "videos/$n.mp4" -loop 1 -framerate 30 -t 0.5 -i "brand/cover-$n.jpg" -filter_complex "[0:v]setsar=1,format=yuv420p[a];[1:v]scale=1080:1920:out_color_matrix=bt709:out_range=tv,setsar=1,fps=30,format=yuv420p[b];[a][b]concat=n=2:v=1[v];[0:a]apad=pad_dur=0.5[s]" -map "[v]" -map "[s]" -t "$(python3 -c "print($len+0.5)")" -force_key_frames "$len" \
    -c:v libx264 -preset slow -crf 19 -maxrate 8M -bufsize 16M -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 192k -movflags +faststart "out/post/$n.mp4"
  python3 -c "import os;print('$n', 'cover at', round($len*1000)+250, 'ms,', os.path.getsize('out/post/$n.mp4'), 'bytes')"; done
