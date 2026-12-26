// Builds one hyperframes project per video in build/<name>/ : node tools/build.mjs [name…]
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), script = JSON.parse(fs.readFileSync(root + '/script.json')), all = Object.keys(script);
const names = process.argv.slice(2).length ? process.argv.slice(2) : all; const FPS = 30;
// Money reads faster as figures than as words
const MONEY = [['fewer double', 'fewer double'], ['a gridbot', 'a grid bot'], ['100 euros', '€100'], ['seven euros', '€7'], ['down 33', 'down €33'], ['23 euros', '€23'], ['made 135', 'made €135']];
const figures = words => { const o = []; for (let i = 0; i < words.length; i++) { const a = words[i], b = words[i + 1], m = b && MONEY.find(([k]) => k === `${a.text} ${b.text}`.toLowerCase().replace(/[.,?!]$/, '')); if (m) { o.push({ ...a, end: b.end, text: m[1] + (b.text.match(/[.,?!]$/) || [''])[0] }); i++; } else o.push(a); } return o; };
// Split each phrase into evenly filled groups of at most MAX characters, so no word is left alone
const MAX = 18, len = g => g.map(x => x.text).join(' ').length;
const split = p => { const n = p.length, best = Array(n + 1).fill(Infinity), from = []; best[0] = 0; const goal = len(p) / Math.ceil(len(p) / MAX); for (let j = 1; j <= n; j++) for (let i = 0; i < j; i++) { const l = len(p.slice(i, j)); if (l > MAX && j - i > 1) continue; const c = best[i] + (l - goal) ** 2 + 6; if (c < best[j]) { best[j] = c; from[j] = i; } } const g = []; for (let j = n; j > 0; j = from[j]) g.unshift(p.slice(from[j], j)); return g; };
const groups = words => { const ph = []; let c = []; words.forEach((w, i) => { c.push(w); const n = words[i + 1]; if (!n || /[.,?!]$/.test(w.text) || n.start - w.end > 0.35 || /^\d.*%/.test(n.text)) // a percentage gets its own caption, so it never beats the voice
      { ph.push(c); c = []; } }); return ph.flatMap(split); };
export const captions = words => { const G = groups(figures(words)); return G.map((g, i) => { const s = Math.max(0.1, g[0].start - 0.03), e = i + 1 < G.length ? Math.min(G[i + 1][0].start - 0.03, g.at(-1).end + 0.45) : g.at(-1).end + 1; return { s, e, text: g.map(x => x.text).join(' ').replace(/[,.]$/, '') }; }); };
for (const n of names) {
  const d = `${root}/build/${n}`, dur = JSON.parse(fs.readFileSync(`${root}/audio/${n}/beats.json`)).duration, words = JSON.parse(fs.readFileSync(`${root}/audio/${n}/words.json`));
  fs.mkdirSync(d + '/assets/fonts', { recursive: true }); fs.mkdirSync(d + '/lib', { recursive: true });
  await build({ entryPoints: [`${root}/src/${n}.js`], bundle: true, format: 'iife', minify: true, outfile: d + '/lib/scene.js', logLevel: 'error' });
  for (const [f, w] of [['bungee', 400], ['rubik', 800]]) fs.copyFileSync(`${root}/node_modules/@fontsource/${f}/files/${f}-latin-${w}-normal.woff2`, `${d}/assets/fonts/${f}.woff2`);
  if (!fs.existsSync(`${root}/audio/${n}/mix.wav`)) console.warn(`${n}: no mixed sound yet, using the bare voice. Run: python audio/mix.py ${n}`);
  const mix = [`${root}/audio/${n}/mix.wav`, `${root}/audio/${n}/voice.wav`].find(fs.existsSync); fs.copyFileSync(mix, d + '/assets/sound.wav');
  const total = Math.floor(dur * FPS) / FPS, noteAt = JSON.parse(fs.readFileSync(`${root}/audio/${n}/beats.json`)).beats.at(-1).start, cap = captions(words).map((c, i) => `      <div id="cap${i}" class="clip cap" data-start="${c.s.toFixed(3)}" data-duration="${(Math.min(c.e, total) - c.s).toFixed(3)}" data-track-index="1"><span>${c.text}</span></div>`).join('\n');
  fs.writeFileSync(d + '/hyperframes.json', JSON.stringify({ $schema: 'https://hyperframes.heygen.com/schema/hyperframes.json', paths: { assets: 'assets' } }, null, 2)); fs.writeFileSync(d + '/package.json', JSON.stringify({ name: n, private: true, type: 'module' }));
  fs.writeFileSync(d + '/index.html', `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920">
<style>
@font-face{font-family:Bungee;src:url(assets/fonts/bungee.woff2)} @font-face{font-family:Rubik;font-weight:800;src:url(assets/fonts/rubik.woff2)}
*{margin:0;padding:0;box-sizing:border-box} html,body{width:1080px;height:1920px;overflow:hidden;background:#6cc5c8}
#root{position:relative;width:1080px;height:1920px;overflow:hidden} #stage{position:absolute;inset:0;width:1080px;height:1920px}
.cap{position:absolute;left:90px;width:828px;top:296px;height:112px;text-align:center;font:800 72px/104px Rubik;white-space:nowrap}
.cap span{display:inline-block;padding:0 34px;color:#18223b;background:#fbf3df;border:7px solid #18223b;border-radius:16px;box-shadow:0 9px 0 #18223b}
.note{position:absolute;left:90px;width:828px;top:430px;text-align:center;font:800 34px/52px Rubik} .note span{display:inline-block;padding:0 18px;color:#fbf3df;background:#18223b;border-radius:10px}
</style></head><body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total.toFixed(3)}" data-width="1080" data-height="1920" data-fps="${FPS}">
      <canvas id="stage" width="1080" height="1920"></canvas>
${cap}
      <div id="note" class="clip note" data-start="${noteAt.toFixed(3)}" data-duration="${(total - noteAt).toFixed(3)}" data-track-index="3"><span>${script[n].note || 'Historical test. Not financial advice.'}</span></div>
      <audio id="sound" data-start="0" data-duration="${total.toFixed(3)}" data-track-index="2" src="assets/sound.wav"></audio>
    </div>
    <script src="lib/scene.js"></script>
</body></html>`);
  console.log(n, total.toFixed(2) + ' s');
}
