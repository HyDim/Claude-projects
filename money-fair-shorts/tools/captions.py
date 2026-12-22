"""Puts the right spelling back on the timed words, so captions show figures (€100, 77%) and full stops.
Usage: python tools/captions.py [names]   Run after tools/words.sh. Times stay as whisper measured them."""
import difflib, json, re, sys
from pathlib import Path
root = Path(__file__).resolve().parent.parent
TEXT = {
 "mattress-money": "You hid €100 under the mattress, ten years ago. Nobody touched it. So why did it shrink? The note still says €100. But look what it buys. Fill a basket for €100 in 2015. Ten years later, the same basket costs €130. So your €100 now fills only 77% of it. Prices rose about 2.5% a year. You barely notice. It's a mouse, taking one crumb at a time. Cash is still great for next month's rent. But for money you won't touch for years, ask, what will it still buy?",
 "best-monkey": "100 monkeys flip a coin every month. Heads, they own the stock market. Tails, they sit in cash. Ten years later, the best monkey turned $100 into $262. The market made $194. A genius! So you follow that monkey. Ten more years. The genius, $221. The market, $382. It was never skill. With 100 monkeys, one of them always gets lucky. We ran this 5,000 times, on real prices. The star beat the market again about 1 time in 100. So when someone shows you a winning record, ask, how many monkeys were there?",
 "fast-ride": "Three rides on one stock market. Normal. Double speed. Triple speed. Which one do you pick? $100 on each, in 1999. Eleven years later. Normal, $109. Double, $42. Triple, $10. Triple speed works on the way down, too. And when you lose 90%, you need 10 times your money just to get back. Then came 17 great years. Triple grew 58 times over! The final score? Normal, $959. Double, a bit more. Triple, $604. So before you pick the fast ride, ask, how far can it fall?",
 "joke-coins": "A joke coin just landed on a big crypto exchange. Everyone's shouting about it. Too late to buy? We checked 23 of them. Buy one day after the listing. Wait three months. 15 lost money. 10 of those lost more than half. And two doubled! Those are the two you hear about. The coin in the middle was down 44%. And 17 of the 23 did worse than plain Bitcoin. So when everyone is shouting about a coin, ask, who bought it before me?",
 "seven-of-ten": "This trader is right 7 times out of 10. And still loses money. The rule is popular. Buy the dip, sell the bounce. We tested it with €100, on 12 years of real prices. 7 in 10 trades made money. Nice shooting. But every buy costs €1. And every sell costs €1 more. That's about €17 a year. So the trader loses €14 a year. With no fee at all? Up €2. And just holding the fund, doing nothing? Up €15. So before you trade, ask, what does one click cost?",
 "snail-mail": "US politicians have to tell you which stocks they buy. So, can you just copy them? There's a catch. The report comes by snail. Half of them took four weeks or longer. And almost one in five came after the legal deadline. We copied them anyway. Over 8,000 purchases by members of the House, since 2014. Each one held for three months. Against the average big stock, we ended up a bit behind. A little over 0.5% a year. Blame the snail? No. Even with no delay at all, the gain was close to zero. So before you copy someone famous, ask, are they good, or just famous?",
}
key = lambda s: re.sub(r"[^a-z0-9%.]", "", s.lower()).strip(".")
for n in sys.argv[1:] or TEXT:
    f = root / f"audio/{n}/words.json"; w = json.loads(f.read_text()); want = TEXT[n].split(); out = []
    for op, a, b, c, d in difflib.SequenceMatcher(None, [key(x["text"]) for x in w], [key(x) for x in want], autojunk=False).get_opcodes():
        if op == "equal": out += [{**w[a + i], "text": want[c + i]} for i in range(b - a)]
        elif d > c:
            s = w[a]["start"] if a < b else out[-1]["end"]; e = w[b - 1]["end"] if a < b else w[b]["start"]; size = [len(x) for x in want[c:d]]; t = s
            for x, z in zip(want[c:d], size): q = t + (e - s) * z / sum(size); out.append(dict(text=x, start=round(t, 3), end=round(q, 3))); t = q
            if b - a != d - c: print(f"{n}: {' '.join(x['text'] for x in w[a:b])!r} -> {' '.join(want[c:d])!r}")
    f.write_text(json.dumps([{k: v for k, v in x.items() if k != "id"} for x in out], ensure_ascii=False, indent=1) + "\n")
