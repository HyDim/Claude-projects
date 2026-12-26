"""Checks finished films for black, frozen or one-frame glitches: python tools/check_video.py videos/*.mp4"""
import json, subprocess, sys
import numpy as np

W, H = 108, 192
for f in sys.argv[1:]:
    info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", f], capture_output=True).stdout)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-vf", f"scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True).stdout
    x = np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32)
    step = np.abs(np.diff(x, axis=0)).mean((1, 2))
    skip = np.abs(x[2:] - x[:-2]).mean((1, 2))
    dark = np.flatnonzero(x.mean((1, 2)) < 16)
    still = np.flatnonzero(step < 0.02)
    # a glitch frame differs from both neighbours while the neighbours match each other
    pops = np.flatnonzero((step[:-1] > 6) & (step[1:] > 6) & (skip < 0.35 * np.minimum(step[:-1], step[1:]))) + 1
    cuts = [c + 1 for c in np.flatnonzero(step > 18) if step[c] > 2.5 * max(step[max(0, c - 3):c].max(initial=0), 1)]
    loud = subprocess.run(["ffmpeg", "-hide_banner", "-i", f, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    loud = loud[loud.rindex("Summary"):]
    lufs, peak = (loud.split(k)[1].split()[0] for k in ("I:", "Peak:"))
    print(f"{f}: {v['width']}x{v['height']} {v['r_frame_rate']} fps, {len(x)} frames, {float(info['format']['duration']):.2f} s, {int(info['format']['size']) / 1e6:.1f} MB, {lufs} LUFS, peak {peak} dB")
    print(f"  dark frames {len(dark)}, identical neighbours {len(still)}, glitch frames {list(map(int, pops))}, cuts at {[round(float(c) / 30, 1) for c in cuts]}")
