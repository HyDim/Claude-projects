"""Voice and sound for one film. Everything except the voice is made from plain maths, like an old game console.
  python tools/audio.py <film> voice <folder with kokoro.onnx and voices.bin>   -> films/<film>/voice.wav, beats.json
  python tools/audio.py <film> mix                                              -> films/<film>/mix.wav, about -15 LUFS"""
import json, os, re, subprocess, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt

name, job = sys.argv[1:3]; D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "films", name); C = json.load(open(D + "/script.json")); SR = 48000; R = np.random.default_rng(5)
if job == "voice":
    from kokoro_onnx import Kokoro
    k = Kokoro(sys.argv[3] + "/kokoro.onnx", sys.argv[3] + "/voices.bin"); t = .12; out = [np.zeros(int(t * 24000))]; beats = []
    for i, text, gap in C["lines"]:
        a, sr = k.create(text, voice=C["voice"], speed=C["speed"], lang="en-us"); n = np.where(np.abs(a) > .01)[0]; a = a[max(0, n[0] - 240):n[-1] + 1200]
        beats.append(dict(id=i, text=text, start=round(t, 3), end=round(t + len(a) / sr, 3))); out += [a, np.zeros(int(gap * sr))]; t += len(a) / sr + gap
    a = np.concatenate(out).astype("float32"); a *= .89 / np.abs(a).max(); sf.write(D + "/voice.wav", a, 24000); json.dump(dict(duration=round(len(a) / 24000, 2), beats=beats), open(D + "/beats.json", "w"), indent=1)
    print(name, round(len(a) / 24000, 2), "s,", sum(len(x[1].split()) for x in C["lines"]), "words", [(b["id"], b["start"], b["end"]) for b in beats]); sys.exit()

T = lambda d: np.arange(int(d * SR)) / SR
flt = lambda x, a, b=None: sosfilt(butter(2, a if b is None else [a, b], "low" if b is None else "band", fs=SR, output="sos"), x)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def sq(f, d, k=9, duty=.5): t = T(d); p = np.cumsum(np.broadcast_to(f, t.shape)) / SR; return np.where(p % 1 < duty, 1., -1.) * np.exp(-t * k) * np.minimum(1, (d - t) / .01)
def tri(f, d, k=5): t = T(d); return (4 * np.abs((t * f) % 1 - .5) - 1) * np.exp(-t * k) * np.minimum(1, (d - t) / .01)
def nz(d, k, a=300, b=8000): t = T(d); return flt(R.normal(0, 1, len(t)), a, b) * np.exp(-t * k)
def seq(parts, tail=1.5):
    x = np.zeros(int((max(p[0] for p in parts) + tail) * SR))
    for t, y in parts: i = int(t * SR); y = y[:len(x) - i]; x[i:i + len(y)] += y
    return x
def thud(f=90, d=.3): t = T(d); return np.sin(2 * np.pi * f * t * np.exp(-t * 5)) * np.exp(-t * 14) + .4 * nz(d, 60)
FX = {
    "quest": lambda: .5 * seq([(0, sq(hz(76), .25, 12, .25)), (.09, sq(hz(83), .4, 9, .25))]),
    "till": lambda: .32 * seq([(0, nz(.05, 70, 2000)), (.05, sq(hz(88), .3, 11, .25)), (.1, sq(hz(93), .35, 9, .25))]),
    "pops": lambda n=8: .5 * seq([(i * .085 + R.random() * .02, thud(R.uniform(140, 260), .14)) for i in range(n)]),
    "knock": lambda: .8 * seq([(i * .13, thud(170, .12)) for i in range(3)]),
    "clang": lambda: .35 * sum(np.sin(2 * np.pi * f * T(.8)) * np.exp(-T(.8) * k) for f, k in ((523, 6), (1391, 9), (2180, 14), (3015, 20))),
    "stop": lambda: .3 * sq(np.linspace(420, 60, len(T(.35))), .35, 4, .5),
    "spin": lambda: .3 * seq([(i * .07, sq(1200, .012, 60)) for i in range(14)], .3),
    "rip": lambda: .7 * nz(.28, 6, 1500, 7000) * np.linspace(.3, 1, len(T(.28))),
    "rips": lambda n=10: .45 * seq([(i * .12 + R.random() * .03, nz(.16, 14, 1500, 8000)) for i in range(n)]),
    "squeak": lambda: .3 * sq(np.concatenate([np.linspace(700, 1500, len(T(.12))), np.linspace(1500, 900, len(T(.2)))])[:len(T(.31))], .31, 5, .25),
    "ticks": lambda n=8: .5 * seq([(i * .2, sq(1500 if i % 2 else 1100, .02, 50)) for i in range(n)], .3),
    "thud": lambda: thud(62, .5),
    "counterdone": lambda: .4 * seq([(0, sq(hz(84), .12, 10, .25)), (.08, sq(hz(88), .3, 10, .25))]),
    "plane": lambda: .3 * flt(np.sign(np.sin(2 * np.pi * np.cumsum(np.linspace(75, 110, len(T(1.8)))) / SR)), 900) * np.sin(np.pi * T(1.8) / 1.8) ** 2,
    "reward": lambda: .42 * seq([(i * .085, sq(f, .5, 6, .25)) for i, f in enumerate((523, 659, 784, 1047, 1319))] + [(.48, .45 * (sq(523, 1.4, 2.6, .25) + sq(784, 1.4, 2.6, .25) + sq(1319, 1.4, 2.6, .25)))]),
    "flop": lambda: .3 * seq([(0, sq(hz(64), .25, 7)), (.2, sq(hz(63), .25, 7)), (.4, sq(np.linspace(hz(62), hz(55), len(T(.6))), .6, 3))]),
    "whistle": lambda: .22 * sum(sq(f, .7, 1.2, .5) for f in (587, 740, 880)) * np.minimum(1, T(.7) / .05), "chug": lambda n=8: .5 * seq([(i * .17, nz(.14, 22, 200, 2600) * (1 if i % 2 else .6)) for i in range(n)], .4),
    "quack": lambda: .3 * seq([(i * .17, sq(np.linspace(430, 300, len(T(.13))), .13, 7, .2)) for i in range(2)], .4), "screech": lambda: .22 * (nz(1.1, 1.2, 1800, 6500) + .5 * sq(np.linspace(1900, 1250, len(T(1.1))), 1.1, 1.2, .3)) * np.sin(np.pi * T(1.1) / 1.1) ** .5,
    "splash": lambda: .7 * nz(.7, 6, 350, 4200), "whoosh": lambda: .6 * nz(.5, 1, 500, 3500) * np.sin(np.pi * T(.5) / .5) ** 2, "boing": lambda: .35 * sq(220 * (1 + .6 * np.sin(2 * np.pi * 7 * T(.6))), .6, 5, .25), "bell": lambda: .4 * np.sin(2 * np.pi * 880 * T(1.2)) * np.exp(-T(1.2) * 3), "crash": lambda: seq([(0, thud(50, .8)), (0, .9 * nz(1.0, 5, 120, 6000))]),
}
v, sr = sf.read(D + "/voice.wav"); v = resample_poly(v, 2, 1); B = json.load(open(D + "/beats.json")); b = {x["id"]: x for x in B["beats"]}; N = len(v); fx = np.zeros(N + SR * 3); mu = np.zeros(N + SR * 3)
def put(x, t, y, g=1): i = max(0, int(t * SR)); y = y[:len(x) - i]; x[i:i + len(y)] += y * g
for i, off, kind, *a in C["sounds"]: put(fx, b[i]["start"] + off if off >= 0 else b[i]["end"] + off, FX[kind](*a))
# music: a bouncing bass, a small lead that never sings over a sentence start, a hat. It drops out where the film says so and stops at the end
M = C["music"]; q = np.random.default_rng(M["seed"]); st = 60 / M["bpm"] / 2; minor = [0, 3, 5, 7, 10]; roots = [0, 0, -4, -2] if M["seed"] % 2 == 0 else [0, 5, 3, -2]; hook = [q.integers(0, 5) for _ in range(8)]; rest = [q.random() < .35 for _ in range(16)]
drop = (b[M["drop"][0]]["start"], b[M["drop"][1]]["start"]); stop = b[C["lines"][-1][0]]["start"] - .05
for s in range(int(stop / st)):
    t = s * st; bar = s // 8; r = M["key"] + roots[bar % 4]
    if drop[0] <= t < drop[1]: continue
    if s % 8 in (0, 3, 6): put(mu, t, tri(hz(r - 12), .22, 6), .6)
    if s % 2: put(mu, t, nz(.03, 90, 5000, 12000), .12)
    if s % 8 == 4: put(mu, t, nz(.1, 30, 900, 6000), .22)
    if not rest[s % 16]: put(mu, t, sq(hz(r + 12 + minor[hook[(s + bar % 2) % 8]]), .16, 12, .25), .13)
fx, mu = fx[:N], mu[:N]; e = np.sqrt(np.convolve(v ** 2, np.ones(4800) / 4800, "same")); duck = 1 - .55 * np.clip(e / .08, 0, 1); x = v + .42 * fx * (1 - .25 * np.clip(e / .08, 0, 1)) + .30 * mu * duck
def lufs(y): sf.write(D + "/mix.wav", y, SR, subtype="PCM_16"); o = subprocess.run(["ffmpeg", "-hide_banner", "-i", D + "/mix.wav", "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr; return float(re.findall(r"I:\s+(-?[\d.]+)", o)[-1])
x *= .5 / np.abs(x).max(); g = 1.
for _ in range(4): y = np.tanh(x * g) * .92; l = lufs(y); g *= 10 ** ((-15 - l) / 20)
print(name, "mix", round(lufs(np.tanh(x * g) * .92), 1), "LUFS", round(N / SR, 2), "s")
