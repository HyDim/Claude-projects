"""How many villagers stop a runaway train by pulling on a rope behind it?  python films/stop-the-train/sim.py
The train rolls down a slope towards a lake with nobody at the brake. Villagers dig in their heels and get dragged along.
Each one pulls with the smaller of two things: what their shoes can hold on the ground, or what their hands can hold on the rope."""
import numpy as np
G = 9.81; M = 60_000.; SLOPE = 1 / 50; ROLL = .003; V0 = 20 / 3.6; LAKE = 100.   # small steam train, 60 t; 20 km/h when they grab the rope, 100 m of track left
R = np.random.default_rng(1)
def village(n): m = R.uniform(50, 95, n); shoes = np.clip(R.normal(.5, .08, n), .25, .8) * m * G; hands = np.clip(R.normal(450, 90, n), 200, 800); return np.minimum(shoes, hands).sum()
def ride(pull, dt=.005, keep=False):  # returns where it stopped or None, its speed at the lake, the time, and the track of (t, x, v)
    x = t = 0.; v = V0; out = [(0., 0., V0)]
    while x < LAKE and t < 120:
        v += dt * (G * SLOPE - ROLL * G - pull / M)
        if v <= 0: return x, 0., t, out
        x += v * dt; t += dt
        if keep: out.append((t, x, v))
    return None, v * 3.6, t, out
if __name__ == "__main__":
    print(f"slope pulls the train with {M*G*(SLOPE-ROLL):,.0f} N; one villager holds about {np.mean([village(1) for _ in range(20000)]):.0f} N")
    base = ride(0)
    for n in (0, 1, 10, 20, 30, 40, 50, 60, 100):
        rs = [ride(village(n)) for _ in range(60)]; stop = [r[0] for r in rs if r[0] is not None]
        print(f"{n:4d} villagers: stopped {len(stop):2d} of 60; speed at the lake {np.median([r[1] for r in rs]):5.1f} km/h; {np.median([r[2] for r in rs]):5.1f} s, {np.median([r[2] for r in rs])-base[2]:+.2f} s against nobody; stops after {np.median(stop) if stop else float('nan'):.0f} m")
    need = M * V0 ** 2 / 2 / LAKE + M * G * (SLOPE - ROLL); hold = M * G * (SLOPE - ROLL)
    def share(n, f, k=4000): return np.mean([village(n) >= f for _ in range(k)])
    print(f"needed: {need:,.0f} N to stop in time, {hold:,.0f} N to stop it getting faster")
    for f, w in ((hold, "no longer speeds up"), (need, "stops in time")): print(w, {n: round(float(share(n, f)), 2) for n in range(22, 80) if .02 < share(n, f, 400) < .99})
