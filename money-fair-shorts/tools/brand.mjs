// Channel icon and video covers: node tools/brand.mjs icon | covers     -> brand/*.png|jpg  (covers need npm run build first)
import { build } from 'esbuild'; import { chromium } from 'playwright'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
const root = path.resolve(import.meta.dirname, '..'), what = process.argv[2] || 'icon'; fs.mkdirSync(root + '/brand', { recursive: true });
const opt = { executablePath: process.env.CHROME_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }, b = await chromium.launch(opt);
if (what === 'icon') {
  const js = (await build({ entryPoints: [root + '/src/icon.js'], bundle: true, format: 'iife', write: false, logLevel: 'error' })).outputFiles[0].text;
  const p = await b.newPage({ viewport: { width: 1080, height: 1080 } }); p.on('pageerror', e => console.log(e.message)); await p.setContent('<body style="margin:0"><canvas id="stage" width="1080" height="1080" style="display:block"></canvas>'); await p.addScriptTag({ content: js }); await p.waitForFunction(() => window.__ready); await p.screenshot({ path: root + '/brand/icon.png' });
  // how it looks as a small round profile picture
  const src = 'data:image/png;base64,' + fs.readFileSync(root + '/brand/icon.png').toString('base64'); await p.setContent(`<body style="margin:0;background:#fff;display:flex;gap:50px;align-items:flex-start;padding:50px">${[420, 150, 64, 40].map(s => `<img src="${src}" style="width:${s}px;height:${s}px;border-radius:50%">`).join('')}`); fs.mkdirSync(root + '/out', { recursive: true }); await p.screenshot({ path: root + '/out/icon-sizes.png', clip: { x: 0, y: 0, width: 1000, height: 520 } });
} else {
  const T = { 'grid-bot': [1.2, 'IT PAYS YOU|WHILE YOU LOSE', 1, 0], 'hundred-ducks': [0.9, '100 DUCKS|HOW MANY SINK?', 1.1, 0], 'copy-the-boss': [6.4, 'COPY|THE BOSS?', 1.3, -60] };
  const type = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2' };
  for (const [n, [t, title, zoom, dx]] of Object.entries(T)) {
    const d = `${root}/build/${n}`, srv = http.createServer((q, r) => { const f = path.join(d, q.url === '/' ? 'index.html' : q.url); if (!f.startsWith(d) || !fs.existsSync(f)) return r.writeHead(404).end(); let x = fs.readFileSync(f); if (f.endsWith('.html')) x = String(x).replace('width="1080" height="1920"></canvas>', `width="${Math.round(1080 * zoom)}" height="${Math.round(1920 * zoom)}" style="inset:auto;top:0;left:${540 - 540 * zoom + dx}px;width:${1080 * zoom}px;height:${1920 * zoom}px"></canvas>`); r.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }).end(x); }).listen(0, '127.0.0.1'); await new Promise(r => srv.once('listening', r));
    const p = await b.newPage({ viewport: { width: 1080, height: 1920 } }); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.__draw);
    await p.evaluate(([t, title]) => { window.__draw(t); document.querySelectorAll('.clip').forEach(c => c.remove()); const e = document.createElement('div'); e.style.cssText = 'position:absolute;left:70px;right:70px;top:270px;padding:34px 30px 26px;background:#fbf3df;border:12px solid #18223b;border-radius:28px;box-shadow:0 16px 0 #18223b;color:#18223b;font-family:Bungee;text-align:center;line-height:1.02'; for (const l of title.split('|')) { const s = document.createElement('div'); s.textContent = l; s.style.whiteSpace = 'nowrap'; e.append(s); } document.getElementById('root').append(e); for (const s of e.children) { let z = 170; do s.style.fontSize = --z + 'px'; while (s.scrollWidth > e.clientWidth - 60); } }, [t, title]);
    await p.screenshot({ path: `${root}/brand/cover-${n}.jpg`, quality: 92 }); await p.close(); srv.close();
  }
}
await b.close();
