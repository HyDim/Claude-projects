"""Score a month of test videos: python tools/score.py experiments/2027-01.csv out/results.csv

results.csv has one row per video with these columns (leave a cell empty if unknown):
  video, views, stayed, watched, reactions
views = YouTube views, stayed = YouTube "stayed to watch" %, watched = average % of the video watched,
reactions = likes + comments + shares + new subscribers on YouTube.
Only views is needed; the rest is shown if known. Leave out videos less than a week old.
Keep results.csv out of Git. Needs only Python.
"""
import csv, random, sys
from statistics import median

# The one number that decides each question, fixed before the first test video went out.
DECIDES = [("opening", "views"), ("format", "views"), ("ending", "views")]
ALSO = {"opening": ["stayed", "watched"], "format": ["watched", "reactions"], "ending": ["watched", "reactions"]}
LUCK, TRIES, FEWEST = 0.10, 10000, 5


def load(plan, results):
    known = {r["video"].strip(): r for r in csv.DictReader(open(results, encoding="utf-8-sig"))}
    rows = [r for r in csv.DictReader(open(plan, encoding="utf-8")) if r["format"] != "Old style"]
    unknown = set(known) - {r["video"] for r in csv.DictReader(open(plan, encoding="utf-8"))}
    if unknown: sys.exit(f"Not in the plan: {', '.join(sorted(unknown))}")
    for r in rows:
        for m in ("views", "stayed", "watched", "reactions"):
            cell = (known.get(r["video"], {}).get(m) or "").replace("%", "").replace(",", "").strip()
            r[m] = float(cell) if cell else None
        if r["reactions"] is not None: r["reactions"] = 1000 * r["reactions"] / r["views"] if r["views"] else None
    return rows


def fair(rows, factor, metric):
    """Short videos are watched to the end more often, so compare within the same format first."""
    have = [r for r in rows if r[metric] is not None]
    if factor == "format" or metric == "views": return [(r[factor], r[metric], r["date"]) for r in have]
    mid = {f: median(r[metric] for r in have if r["format"] == f) or 1 for f in {r["format"] for r in have}}
    return [(r[factor], r[metric] / mid[r["format"]], r["date"]) for r in have]


def lead(labels, values):
    """The best group and how far its middle value is above the middle of all the others."""
    best = None
    for g in sorted(set(labels)):
        a = [v for l, v in zip(labels, values) if l == g]; b = [v for l, v in zip(labels, values) if l != g]
        if a and b and median(b) > 0:
            gap = median(a) / median(b) - 1
            if best is None or gap > best[1]: best = (g, gap)
    return best


def verdict(rows, factor, metric):
    data = fair(rows, factor, metric); labels = [d[0] for d in data]; values = [d[1] for d in data]
    groups = sorted(set(labels))
    if len(groups) < 2 or min(labels.count(g) for g in groups) < FEWEST: return f"not enough numbers yet ({len(data)} videos)"
    best = lead(labels, values)
    if best is None: return "not enough numbers yet (mostly zeros)"
    rnd, mixed, hits = random.Random(1), labels[:], 0
    for _ in range(TRIES):
        rnd.shuffle(mixed); hits += (lead(mixed, values) or ("", 0))[1] >= best[1]
    luck = hits / TRIES; dates = sorted(d[2] for d in data); cut = dates[len(dates) // 2]; both = True
    for part in ([d for d in data if d[2] < cut], [d for d in data if d[2] >= cut]):
        a = [d[1] for d in part if d[0] == best[0]]; b = [d[1] for d in part if d[0] != best[0]]
        both &= bool(a and b and median(a) > median(b))
    word = "KEEP" if luck <= LUCK and both else "no clear winner"
    return f"{word}: {best[0]} leads by {best[1]:.0%}; luck alone does that {luck:.0%} of the time; ahead in both halves: {'yes' if both else 'no'}"


def main():
    rows = load(*sys.argv[1:3])
    for factor, metric in DECIDES:
        print(f"\n{factor.upper()}, decided by {metric}\n  {verdict(rows, factor, metric)}")
        for m in [metric, *ALSO[factor]]:
            cells = []
            for g in sorted({r[factor] for r in rows}):
                v = [r[m] for r in rows if r[factor] == g and r[m] is not None]
                cells.append(f"{g} {median(v):.4g} ({len(v)})" if v else f"{g} -")
            print(f"    {m}: " + " | ".join(cells))


if __name__ == "__main__":
    if len(sys.argv) != 3: sys.exit(__doc__)
    main()
