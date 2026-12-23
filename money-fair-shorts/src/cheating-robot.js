import { THREE, C, mesh, box, ball, drum, group, goldPaint, Sign, booth, counter, Coins, cameraRig, seg, smooth, out, back, lerp, clamp, pulse, rng, canvasTex } from './kit.js';
import { tinBot, bossCat, turtle } from './cast.js';
import { Tower } from './toys.js';
import { run } from './run.js';
import beats from '../audio/cheating-robot/beats.json'; import words from '../audio/cheating-robot/words.json';

// a drawn example chart: heights of the turning points, first one is a bottom
const PTS = [0.25, 0.8, 0.12, 0.62, 0.34, 0.95, 0.42, 0.72, 0.08, 0.55, 0.3];
const GREEN = '#3f8f5a';
class Chart {
  constructor(to, at, w, h) {
    const g = (this.g = group(to, at)); this.w = w; this.h = h; mesh(box(w + 0.7, h + 0.9, 0.25, 0.14), C.gold, { to: g, at: [0, 0, -0.16] }); mesh(box(w + 0.4, h + 0.6, 0.14, 0.08), C.ivory, { to: g, at: [0, 0, -0.06], ink: 0 });
    for (let i = 0; i < 5; i++) mesh(box(w + 0.2, 0.03, 0.02, 0.005), '#cbbf9f', { to: g, at: [0, (i / 4 - 0.5) * h, 0.02], ink: 0, cast: false });
    this.p = PTS.map((y, i) => [(i / (PTS.length - 1) - 0.5) * w, (y - 0.5) * h]); this.segs = PTS.slice(1).map((_, i) => { const m = mesh(box(1, 0.1, 0.1, 0.03), C.ink, { to: g, ink: 0 }); return m; }); this.dots = this.p.map(() => mesh(ball(0.075, 14, 10), C.ink, { to: g, ink: 0 }));
    this.tip = mesh(ball(0.13, 18, 14), C.red, { to: g, ink: 3 }); this.arr = this.p.map((_, i) => { const a = group(g), col = i % 2 ? C.red : GREEN, s = i % 2 ? -1 : 1; mesh(new THREE.ConeGeometry(0.17, 0.24, 18), col, { to: a, at: [0, s * -0.12, 0.1], rot: [i % 2 ? Math.PI : 0, 0, 0], ink: 3 }); mesh(drum(0.065, 0.24, 0.01, 12), col, { to: a, at: [0, s * -0.34, 0.1], ink: 3 }); return a; });
  }
  at(u) { const i = Math.min(this.p.length - 2, Math.max(0, Math.floor(u))), k = u - i; return [lerp(this.p[i][0], this.p[i + 1][0], k), lerp(this.p[i][1], this.p[i + 1][1], k)]; }
  // u: how much of the line is drawn (in turning points). late: how far behind the turn each arrow lands. show(i): size of arrow i
  draw(u, late, show) {
    u = clamp(u, 0, PTS.length - 1); this.segs.forEach((m, i) => { const k = clamp(u - i); m.visible = k > 0.001; if (!m.visible) return; const a = this.p[i], b = this.at(i + Math.min(k, 0.9999)), L = Math.hypot(b[0] - a[0], b[1] - a[1]); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.06); m.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]); m.scale.set(Math.max(0.001, L), 1, 1); });
    this.dots.forEach((d, i) => { d.visible = u >= i; d.position.set(this.p[i][0], this.p[i][1], 0.06); }); const q = this.at(Math.min(u, PTS.length - 1.0001)); this.tip.position.set(q[0], q[1], 0.1);
    this.arr.forEach((a, i) => { const s = i < PTS.length - 1 ? show(i) : 0; a.visible = s > 0.02; if (!a.visible) return; const w = this.at(i + late); a.position.set(w[0], w[1] + (i % 2 ? 0.12 : -0.12), 0.02); a.scale.setScalar(s); });
  }
}
run((S, K) => {
  const { scene, camera, aim } = S, b = K.b, W = K.word;
  const T = { how: b.how.start, bot: W('bottom', 'how'), top: W('top', 'how'), but: b.but.start, next: W('next', 'but'), truth: b.truth.start, know: W('know', 'truth'), later: W('days', 'truth'), test: b.test.start, away: W('away', 'test') - 0.35, res: b.result.start, e80: W('€80', 'result'), hold: b.hold.start, e105: W('€105', 'hold'), chart: b.chart.start, drawn: W('drawn', 'chart'), ask: b.ask.start, yes: W('yes', 'ask') };
  booth(scene, [0, 0, -0.6], '#5a4aa0', '#6f5fba'); counter(scene, [0, 0, 0.4], 11, 4, 5.8, C.blue);
  const chart = new Chart(scene, [0, 4.35, -1.3], 4.5, 1.75);
  const bot = tinBot(scene, [0, 0, 0], 1), cat = bossCat(scene, [2.0, 0.8, 0.9], 0.62), tt = turtle(scene, [1.75, 0, 0.7], 0.95);
  const paper = group(scene); const mk = (big, back1) => canvasTex(1024, 760, (x, w, h) => { x.fillStyle = '#fbf6e6'; x.fillRect(0, 0, w, h); x.fillStyle = C.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '400 108px Bungee'; x.fillText("NEXT WEEK'S", w / 2, 95, w - 60); x.font = '400 190px Bungee'; x.fillText('NEWS', w / 2, 250, w - 60); x.fillRect(40, 350, w - 80, 10); for (let i = 0; i < 6; i++) { x.fillRect(60, 400 + i * 52, 400, 16); x.fillRect(560, 400 + i * 52, 400 - (i % 3) * 60, 16); } });
  const face = new THREE.MeshStandardMaterial({ map: mk(), roughness: 0.7 }); const sheet = mesh(box(2.3, 1.7, 0.08, 0.03), C.ivory, { to: paper }); const front = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 1.64), face); front.position.z = 0.045; paper.add(front);
  const claw = group(scene); mesh(drum(0.05, 6, 0.01, 10), C.ink, { to: claw, at: [0, 3.3, 0], ink: 0 }); mesh(drum(0.28, 0.24, 0.06), C.red, { to: claw, at: [0, 0.32, 0] }); for (const s of [-1, 1]) { mesh(box(0.13, 0.5, 0.2, 0.05), goldPaint(), { to: claw, at: [s * 0.24, 0.05, 0], rot: [0, 0, s * 0.35], ink: 3 }); mesh(box(0.13, 0.35, 0.2, 0.05), goldPaint(), { to: claw, at: [s * 0.16, -0.28, 0], rot: [0, 0, -s * 0.4], ink: 3 }); }
  // the winnings: a hill of coins that collapses to a small pile
  const N = 260, hill = new Coins(scene, N, 0.27); const spot = i => { const r = rng(i + 11), l = Math.floor(i / 52), k = (i % 52) / 52, a = i * 2.4, R = (1 - l * 0.14) * Math.sqrt(k); return [Math.cos(a) * R * 3.0, 0.06 + l * 0.3 + (1 - R) * 0.9 + r() * 0.08, 1.05 + Math.sin(a) * R * 0.95, (r() - 0.5) * 0.6, r() * 6, (r() - 0.5) * 0.6]; };
  const sign = new Sign(scene, 3.5, 1.35, { at: [0, 0.85, 2.35], rot: [-0.14, 0, 0], text: '~MADE FROM €100|€77,000', frame: C.gold });
  const s2 = new Sign(scene, 1.75, 0.95, { at: [1.75, 0.55, 2.35], rot: [-0.14, 0, 0], text: '~DID NOTHING|€105', frame: GREEN }); const tA = new Tower(Coins, scene, 16, 0.4, 0.1, 3), tB = new Tower(Coins, scene, 16, 0.4, 0.1, 5);
  const cal = new Sign(scene, 2.6, 1.05, { at: [0, 2.55, 0.6], text: '~BOTTOM?|NOT SURE', frame: C.ink }); const bulb = [-1, 1].map(q => new Sign(scene, 1.75, 0.95, { at: [q * 1.05, 0.5, 2.35], rot: [-0.14, 0, 0], text: q < 0 ? 'YES' : 'NO', frame: q < 0 ? GREEN : C.red }));
  const brush = group(scene); mesh(drum(0.09, 1.7, 0.03, 16), C.blue, { to: brush, at: [0, 1.15, 0] }); mesh(drum(0.12, 0.2, 0.03, 16), goldPaint(), { to: brush, at: [0, 0.25, 0], ink: 3 }); mesh(new THREE.ConeGeometry(0.13, 0.34, 16), C.red, { to: brush, at: [0, 0.02, 0], rot: [Math.PI, 0, 0], ink: 3 });
  const cam = cameraRig(camera, [
    { t: 0, p: [0, 3.0, 17.4], l: [0, 3.0, 0], f: 34, creep: 0.02 }, { t: W('cheating', 'hook') - 0.35, d: 0.45, p: [0.5, 2.7, 13.8], l: [0, 2.55, 0], f: 34, creep: 0.02 },
    { t: T.how, cut: 1, p: [0, 3.3, 17.6], l: [0, 3.35, -0.5], f: 34, creep: 0.02 }, { t: T.but, cut: 1, p: [1.6, 2.4, 11.6], l: [0, 2.55, 0], f: 34, creep: 0.02 }, { t: T.next - 0.05, d: 0.5, p: [0.2, 2.4, 9.4], l: [0, 2.35, 0], f: 34, creep: 0.015 },
    { t: T.truth, cut: 1, p: [0, 3.6, 15.2], l: [0, 3.85, -1], f: 34, creep: 0.02 }, { t: T.test, cut: 1, p: [0, 3.0, 16.4], l: [0, 3.0, 0], f: 34, creep: 0.02 }, { t: T.res, cut: 1, p: [0, 3.3, 17.6], l: [0, 3.2, 0], f: 34, creep: 0.02 }, { t: T.hold, d: 0.6, p: [0.3, 2.9, 17.0], l: [0, 3.1, 0], f: 34, creep: 0.02 },
    { t: T.chart, cut: 1, p: [-0.5, 3.7, 15.8], l: [0, 3.55, -1], f: 34, creep: 0.03 }, { t: T.ask, cut: 1, p: [0, 2.6, 14.6], l: [0, 2.75, 0], f: 34, creep: 0.03 },
  ], [{ t: W('€77,000', 'hook'), a: 0.12 }, { t: T.e80, a: 0.12 }]);
  return t => {
    aim(0, 2.6, 0, 6.6); const rich = t < T.res, last = t >= T.ask, duo = t >= T.res && t < T.chart, onPaper = t >= T.but && t < T.test + 5 && t < T.res, clean = t >= T.chart && !last;
    // the chart
    let u, late = 0, sh; const n = PTS.length - 1;
    if (t < T.how) { u = n; sh = () => 1; } else if (t < T.but) { u = n * smooth(seg(t, T.how + 0.1, T.but - 0.35)); sh = i => clamp((u - i + 0.25) * 4) * 1.05; } else if (t < T.truth) { u = n; sh = () => 1; }
    else if (t < T.test) { u = 1 + 1 * smooth(seg(t, T.truth, T.know - 0.5)) + 0.62 * smooth(seg(t, T.know + 0.25, T.later + 0.25)); late = t > T.later ? 0.62 : 0; sh = i => (i < 2 ? 0 : i === 2 && t > T.later + 0.15 ? 1.35 * back(seg(t, T.later + 0.15, T.later + 0.5)) : 0); }
    else if (t < T.res) { u = 0; sh = () => 0; } else if (t < T.chart) { late = 0.55; u = n * smooth(seg(t, T.res - 0.1, T.e80)); sh = i => clamp((u - i - 0.5) * 5) * 0.95; } else if (t < T.ask) { u = n; sh = i => back(seg(t, T.chart + 0.75 + i * 0.27, T.chart + 1.0 + i * 0.27), 1.8) * 1.05; } else { u = n; sh = () => 1; }
    chart.draw(u, late, sh); chart.g.visible = !last; chart.g.position.y = t >= T.truth && t < T.test ? 4.0 : last ? 4.75 : clean ? 4.1 : 4.55; chart.g.scale.setScalar(t >= T.truth && t < T.test ? 1.06 : clean ? 1.08 : 1);
    cal.g.visible = t >= T.truth && t < T.test; cal.set(t > T.later + 0.1 ? '~5 DAYS LATER|OH. YES!' : t > T.know - 0.6 ? '~BOTTOM?|NO IDEA' : '~TODAY|...', C.ink, t > T.later + 0.1 ? C.gold : C.ivory); cal.g.position.set(0, 1.75, 1.4); cal.g.scale.setScalar(1.15 * (1 + 0.12 * pulse(t, T.later + 0.1, 0.4)));
    // robot
    bot.g.visible = !(t >= T.truth && t < T.test); bot.g.position.set(duo ? -1.25 : clean ? -1.75 : last ? 0 : 0, rich ? 0.3 : 0, last ? -0.2 : 0); bot.g.scale.setScalar(duo ? 0.82 : clean ? 0.62 : 0.95); const guilty = t >= W('cheating', 'hook') - 0.1 && t < T.how || last, shock = t > T.away - 0.1 && t < T.hold;
    bot.eyes.pose(t, { look: last ? [Math.sin(t * 2.6) * 0.9, 0.1] : onPaper && t > T.but + 0.4 && !shock ? [0.75 * Math.sin(t * 5), -0.7] : guilty ? [0.9, 0.1] : shock ? [0, t > T.res ? 0.7 : 0.8] : clean ? [0.9, 0.4] : [0.1, 0], brow: shock ? 0.45 : guilty ? 0.25 : -0.12, lift: shock ? 0.5 : guilty ? 0.25 : 0, lid: clean ? 0.3 : 0, seed: 3 });
    bot.lamp.material.emissiveIntensity = 0.4 + 0.8 * Math.max(0, Math.sin(t * 6)); bot.key.rotation.y = t * 3; bot.h.rotation.z = guilty ? 0.09 * Math.sin(t * 2.6) : 0.03 * Math.sin(t * 2.3); bot.h.position.y = 2.45 + 0.03 * Math.sin(t * 7); const hold2 = t >= T.but + 0.15 && t < T.away + 0.15 && !(t >= T.truth && t < T.test) || (last && t < K.end); const cheer = t < T.how - 1 ? 1 : 0;
    bot.arms.forEach((a, i) => { const s = i ? 1 : -1; if (hold2) { a.rotation.set(-1.25, 0, -s * 0.12); } else if (shock) a.rotation.set(0, 0, s * (2.5 + 0.12 * Math.sin(t * 20))); else a.rotation.set(0, 0, s * (0.35 + cheer * (1.7 + 0.2 * Math.sin(t * 9 + i)) + 0.05 * Math.sin(t * 4))); });
    // the newspaper: hidden, then up, then taken away
    const up = back(seg(t, T.but + 0.1, T.but + 0.65)), gone = smooth(seg(t, T.away + 0.05, T.away + 0.9)); paper.visible = (t > T.but && t < T.truth) || (t >= T.test && t < T.res) || last; const wob = 0.03 * Math.sin(t * 5);
    if (last) { const pk = 0.5 + 0.5 * Math.sin((t - T.ask) * 2.4 - 1.2); paper.position.set(0, 1.5 + pk * 0.45, 1.35); paper.rotation.set(-0.1, 0, wob); paper.scale.setScalar(0.95); } else { const q = t >= T.test ? 1 : up; paper.position.set(0, lerp(-0.2, 1.85, q) + 6 * gone, 2.0); paper.rotation.set(-0.12 + 0.1 * gone, 0, wob + 0.25 * gone); paper.scale.setScalar(1.05); }
    const cd = smooth(seg(t, T.test + 0.1, T.away - 0.05)); claw.visible = t >= T.test && t < T.res; claw.position.set(0, lerp(8, 2.95, cd) + 6 * gone, 2.0);
    // money
    for (let i = 0; i < N; i++) { const a = spot(i); if (t < T.truth || (t >= T.test && t < T.res)) { const j = t < T.how ? 0.05 * Math.abs(Math.sin(t * 9 + i)) * (1 - seg(t, 1, 2.4)) : 0; hill.put(i, a[0], a[1] + j, a[2], a[3], a[4], a[5]); } else hill.hide(i); } hill.flush();
    tA.show(duo ? lerp(10, 8, smooth(seg(t, T.res + 0.3, T.e80))) : 0, -0.15, 0, 0.9, C.gold); const hB = tB.show(duo && t > T.hold ? 10.5 * smooth(seg(t, T.hold, T.e105 - 0.1)) : 0, 1.35, 0, 0.6, C.gold);
    tt.g.visible = duo && t > T.hold - 0.1; tt.g.position.set(1.35, hB, 0.65); tt.g.scale.setScalar(Math.max(0.01, 0.95 * back(seg(t, T.hold - 0.1, T.hold + 0.3)))); tt.key.rotation.y = t; tt.h.rotation.x = 0.06 * Math.sin(t * 2);
    sign.g.visible = !(t >= T.but && t < T.test) && !clean && !last; if (duo) { sign.set(t > T.e80 - 0.05 ? '~NO PAPER|€80' : '~NO PAPER|€100', C.ink, t > T.e80 - 0.05 ? '#f3b7a8' : C.ivory); sign.g.position.set(-1.35, 0.5, 2.35); sign.g.scale.setScalar(0.6 * (1 + 0.15 * pulse(t, T.e80 - 0.05, 0.4))); } else { const ch = t > W('cheating', 'hook') - 0.05 && t < T.how; sign.set(ch ? '~MADE FROM €100|CHEATER!' : t >= T.test ? '~BITCOIN|2022-2026' : '~MADE FROM €100|€77,000', ch ? C.ivory : C.ink, ch ? C.red : C.ivory); sign.g.position.set(0, 0.85, 2.35); sign.g.scale.setScalar((t >= T.but && t < T.truth ? 0.62 : 1) * (1 + 0.12 * pulse(t, W('cheating', 'hook') - 0.05, 0.4))); if (t >= T.but && t < T.truth) sign.g.position.y = 0.4; }
    s2.g.visible = duo && t > T.hold; s2.set(t > T.e105 - 0.05 ? '~DID NOTHING|€105' : '~DID NOTHING|...', C.ink, t > T.e105 - 0.05 ? C.gold : C.ivory); s2.g.scale.setScalar(1.1 * (1 + 0.15 * pulse(t, T.e105 - 0.05, 0.4))); s2.g.position.set(1.35, 0.55, 2.35);
    // the brush paints the arrows after the line is finished; the cat believes every one of them
    brush.visible = clean; if (clean) { const k = clamp((t - T.chart - 0.75) / 0.27, 0, 9.4), i = Math.floor(k), f = smooth(k - i), a = chart.p[Math.min(i, 9)], c2 = chart.p[Math.min(i + 1, 9)]; const q = chart.g.scale.x; brush.position.set(lerp(a[0], c2[0], f) * q, chart.g.position.y + lerp(a[1], c2[1], f) * q - (i % 2 ? -0.1 : 0.35), chart.g.position.z + 0.45); brush.rotation.set(-0.35, 0, -0.5 + 0.12 * Math.sin(t * 22)); }
    cat.g.visible = clean; cat.g.position.set(0.95, 1.05, 0.6); cat.g.scale.setScalar(0.95); cat.eyes.pose(t, { look: [-0.35, 1], brow: 0, lift: 0.5, seed: 5 }); cat.arms.forEach((a, i) => (a.rotation.z = (i ? 1 : -1) * (2.2 + 0.25 * Math.sin(t * 12 + i)))); cat.h.rotation.z = 0.06 * Math.sin(t * 4);
    bulb.forEach((s, i) => { s.g.visible = last; const on = t > T.yes + i * 0.27; s.set(i ? 'NO' : 'YES', on ? C.ivory : C.ink, on ? (i ? C.red : GREEN) : C.ivory); s.g.scale.setScalar(Math.max(0.01, back(seg(t, T.ask + i * 0.1, T.ask + 0.35 + i * 0.1)) * (1 + 0.14 * pulse(t, T.yes + i * 0.27, 0.4)))); });
    cam(t);
  };
}, beats, words);
