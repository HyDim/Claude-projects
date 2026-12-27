import { THREE, C, mesh, box, ball, drum, lathe, group, goldPaint, Sign, counter, Coins, cameraRig, seg, smooth, out, back, lerp, pulse, rng, rays } from './kit.js';
import { bossCat, monkey } from './cast.js';
import { Flock, duckParts } from './toys.js';
import { run } from './run.js';
import beats from '../audio/one-more-bid/beats.json'; import words from '../audio/one-more-bid/words.json';

// Both bidders pay, only the higher one wins 100 points. Rules and the one pair in seven (14.2% of 1,033): Ferraz and Houf, arXiv 2609.21439
const U = 0.05, X = 40; // height of one point, and where the seven pairs stand
run((S, K) => {
  const { scene, camera, aim } = S, b = K.b, W = K.word;
  const T = { more: W('more', 'hook'), win: W('win', 'hook'), why: b.why.start, loser: W('loser', 'why'), pays: W('pays', 'why'), too: W('too', 'why'), stop: W('stop', 'trap'), gone: W('gone', 'trap'), one: W('one', 'trap'), cheap: W('cheaper', 'trap'), study: b.study.start, pair: W('one', 'study'), seven: W('seven', 'study'), avg: W('averaged', 'study'), over: W('over', 'study'), ask: b.ask.start, last: W('last', 'ask') };
  // who bids what, and when. Each bid is ten above the bidder's own last one, five above the other's
  const CAT = [[-9, 105], [1.2, 115], [2.45, 125], [T.ask + 0.1, 135], [T.ask + 0.7, 145], [T.ask + 1.3, 155]], MON = [[-9, 100], [0.55, 110], [1.8, 120], [T.one + 0.02, 130], [T.ask + 0.4, 140], [T.ask + 1.0, 150]];
  const bid = (L, t) => { let i = L.length - 1; while (L[i][0] > t) i--; const p = i ? L[i - 1][1] : L[i][1], k = smooth(seg(t, L[i][0], L[i][0] + 0.2)); return { v: L[i][1], h: lerp(p, L[i][1], k) * U, hop: pulse(t, L[i][0], 0.32), hit: pulse(t, L[i][0], 0.3) }; };
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.MeshBasicMaterial({ map: rays('#1f7f74', '#2a8f82', 26, 0.5, 0.5), toneMapped: false })); wall.position.set(0, 6, -7); scene.add(wall);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) mesh(drum(0.42, 26, 0.1, 24), i % 2 ? '#b32a25' : C.red, { to: scene, at: [s * (3.35 + i * 0.7), 5, -4.6] });
  // the prize on its post, exactly as high as 100 points
  mesh(drum(0.46, 5, 0.06, 36), C.ivory, { to: scene, at: [0, 2.5, 0] }); for (let i = 0; i < 5; i++) mesh(drum(0.49, 0.3, 0.05, 36), C.gold, { to: scene, at: [0, 0.6 + i * 0.95, 0], ink: 3 });
  const cup = group(scene, [0, 5, 0]); mesh(lathe([[0, 0], [0.4, 0], [0.4, 0.14], [0.12, 0.26], [0.1, 0.62], [0.36, 0.78], [0.54, 1.12], [0.58, 1.6], [0.5, 1.6], [0, 1.2]]), goldPaint(), { to: cup }); for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.22, 0.06, 12, 26), goldPaint(), { to: cup, at: [s * 0.62, 1.25, 0], ink: 3.5 }); const prize = new Sign(scene, 1.35, 0.72, { at: [0, 5.22, 0.75], text: '~PRIZE|100', frame: C.gold });
  const cat = bossCat(scene, [0, 0, 0], 0.72), mk = monkey(scene, [0, 0, 0], 0.72), chips = [new Coins(scene, 34, 0.64, 0.235), new Coins(scene, 34, 0.64, 0.235)], fly = new Coins(scene, 30, 0.42, 0.16);
  const flag = [C.red, C.blue].map(f => new Sign(scene, 1.3, 0.72, { frame: f })), title = new Sign(scene, 3.7, 1.08, { frame: C.gold });
  // seven pairs on towers as tall as their average price
  counter(scene, [X, 0, 0.2], 14, 4, 6.6, C.blue); const H7 = [31, 50, 18, 64, 173, 40, 77], V = 0.0185, col = ['#e8641b', C.gold, '#7fc8e8', C.ivory, C.red, '#9bd08a', '#c79be0'], tw = H7.map(() => new Coins(scene, 24, 0.31, 0.14)), flock = new Flock(scene, 14, duckParts());
  const line = Array.from({ length: 12 }, (_, i) => mesh(box(0.34, 0.07, 0.07, 0.03), C.red, { to: scene, at: [X + (i - 5.5) * 0.5, 100 * V, 0], ink: 3 })), l100 = new Sign(scene, 1.25, 0.66, { at: [X - 1.82, 100 * V + 0.55, 0.9], text: '~PRIZE|100', frame: C.red });
  const cam = cameraRig(camera, [
    { t: 0, p: [0, 6.7, 17.0], l: [0, 6.3, 0], f: 34, creep: 0.006 }, { t: 0.6, d: 2.2, p: [0, 7.4, 17.0], l: [0, 7.1, 0], f: 34, creep: 0.008 }, { t: T.stop - 0.25, d: 0.6, p: [0.12, 7.3, 16.5], l: [0.04, 7.05, 0], f: 34, creep: 0.01 }, { t: T.study, cut: 1, p: [X, 3.6, 17.2], l: [X, 2.75, 0], f: 34, creep: 0.012 },
    { t: T.ask, cut: 1, p: [0, 8.0, 17.0], l: [0, 7.7, 0], f: 34, creep: 0 }, { t: T.ask + 0.2, d: 1.3, p: [0, 8.9, 17.4], l: [0, 8.6, 0], f: 34, creep: 0 },
  ], [{ t: T.gone + 0.05, a: 0.16 }, { t: T.over, a: 0.1 }]);
  const ty = t => t < T.stop - 0.25 ? 8.2 + 0.8 * smooth(seg(t, 0.6, 2.8)) : t < T.study ? 8.88 : 9.27 + 0.95 * smooth(seg(t, T.ask + 0.2, T.ask + 1.5));
  return t => {
    const D = t >= T.study && t < T.ask, Q = t >= T.ask; aim(D ? X : 0, D ? 2.4 : 6.6, 0, D ? 6.2 : 7); wall.position.x = D ? X : 0; const c = bid(CAT, t), m = bid(MON, t);
    // stopping: the monkey's own tower goes from under it. One more bid brings it back
    const f0 = T.gone - 0.05, fell = t > f0 && t < T.one, drop = fell ? Math.min(9, 13 * Math.pow(t - f0, 2)) : t >= T.one && t < T.one + 0.3 ? 7 * (1 - out(seg(t, T.one, T.one + 0.28))) : 0;
    [[c, -1.72, C.red], [m, 1.72, C.blue]].forEach(([q, x, k], j) => { const h = q.h - (j ? drop : 0), n = Math.round(q.v / 5); for (let i = 0; i < 34; i++) { const y = h - (n - i - 0.5) * 5 * U; if (i >= n || y < -1 || D || (j && fell)) { chips[j].hide(i); continue; } chips[j].put(i, x + 0.03 * Math.sin(i * 12.9), y, 0.03 * Math.cos(i * 7.3), 0, i, 0, i % 2 ? k : C.ivory); } chips[j].flush(); });
    for (let i = 0; i < 30; i++) { const r = rng(i + 5), a = r() * 6.28, k = (t - f0) / (0.7 + r() * 0.35); if (D || k <= 0 || k >= 1) { fly.hide(i); continue; } fly.put(i, 1.72 + Math.cos(a) * k * 2.4, 3.6 + (i / 30) * 2.4 + (1.4 + r() * 2) * k - 6 * k * k, Math.abs(Math.sin(a)) * k * 3 + 0.4, k * 9, a, k * 7, i % 2 ? C.blue : C.ivory, 1); } fly.flush();
    // the bidders. Each one looks up at whoever is ahead
    const ahead = c.v > m.v; cat.g.visible = mk.g.visible = !D; const sway = 0.03 * Math.sin(t * 2.6);
    cat.g.position.set(-1.72, c.h + 0.54 + 0.34 * c.hop, 0); cat.g.rotation.z = sway; const smug = t > T.stop - 0.1 && t < T.one; cat.eyes.pose(t, { look: Q ? [0.2 * Math.sin(t * 3), 0.1] : [0.85, ahead ? -0.25 : 0.4], brow: smug ? -0.3 : t > T.pays && t < T.stop ? 0.35 : -0.12, lift: 0.15, seed: 2 }); cat.arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.z = s * (0.45 + 2.0 * (i ? 1 : 0) * Math.max(c.hop, ahead && !D ? 0.35 : 0) + 0.06 * Math.sin(t * 5)); });
    mk.g.position.set(1.72, m.h - drop + 0.02 + 0.34 * m.hop, 0); mk.g.rotation.z = fell ? -0.9 * seg(t, f0, f0 + 0.4) : -sway; mk.eyes.pose(t, { look: Q ? [-0.2 * Math.sin(t * 3), 0.1] : [-0.85, ahead ? 0.3 : -0.25], brow: fell || (t > T.loser && t < T.stop + 0.4) ? 0.45 : -0.12, lift: fell ? 0.5 : 0.15, seed: 6 }); mk.arms.forEach((a, i) => { const s = i ? 1 : -1; a.rotation.z = s * (fell ? 2.5 + 0.3 * Math.sin(t * 26) : 0.45 + 2.0 * (i ? 0 : 1) * Math.max(m.hop, ahead ? 0 : 0.35) + 0.06 * Math.sin(t * 5 + 1)); });
    // what each one has bid, and what each one pays
    const pay = t > T.pays - 0.08 && t < T.stop - 0.1; [[c, -1.72, 0], [m, 1.72, 1]].forEach(([q, x, j]) => { const s = flag[j], p = pay && t > (j ? T.pays : T.too) - 0.08; s.g.visible = !D && !(j && (fell || t < T.one + 0.12 && t > f0)); s.set((p ? '~PAYS|' : '~BID|') + q.v, C.ink, p ? '#f3b7a8' : C.ivory); s.g.position.set(x, q.h - 0.5 + 0.1 * q.hop, 0.86); s.g.scale.setScalar(1 + 0.18 * q.hit + 0.25 * pulse(t, (j ? T.pays : T.too) - 0.08, 0.35)); });
    prize.g.visible = !D; cup.rotation.y = 0.35 * Math.sin(t * 1.4); prize.g.scale.setScalar(1 + 0.16 * pulse(t, T.win, 0.4));
    // the big sign
    const top = Math.max(c.v, m.v); title.g.visible = !window.__cover; const g = t > T.gone - 0.08 && t < T.one, w1 = t >= T.one && t < T.study;
    title.set(D ? (t > T.avg - 0.05 ? 'AVERAGE TOP|BID OVER 100' : t > T.pair - 0.05 ? '1 PAIR IN 7' : 'A NEW STUDY') : Q ? 'YOUR LAST|BID?' : w1 ? (t > T.cheap - 0.4 ? 'WIN AT 130:|LOSE ONLY 30' : 'ONE MORE?') : t > T.stop - 0.08 ? (g ? 'STOP:|LOSE 120' : 'STOP?') : t > T.loser - 0.08 ? 'THE LOSER|PAYS TOO' : 'TOP BID|' + top, C.ink, g || (D && t > T.avg - 0.05) ? '#f3b7a8' : w1 ? C.gold : C.ivory);
    title.g.position.set(D ? X : 0, D ? 4.66 : ty(t), 0.5); title.g.rotation.z = 0.012 * Math.sin(t * 1.8); title.g.scale.setScalar(1 + 0.1 * [T.loser, T.stop, T.gone, T.one, T.cheap - 0.4, T.pair, T.avg, T.last].reduce((q, x) => q + pulse(t, x - 0.08, 0.35), 0) + (t < T.why ? 0.05 * (c.hit + m.hit) : 0));
    // the seven pairs
    l100.g.visible = D && !window.__cover; line.forEach(x => (x.visible = D)); H7.forEach((v, j) => { const x = X + (j - 3) * 0.76, big = j === 4, a0 = T.study - 0.1 + j * 0.05, k = big ? 0.42 * out(seg(t, a0, a0 + 0.8)) + 0.58 * smooth(seg(t, T.avg - 0.1, T.over + 0.15)) : out(seg(t, a0, a0 + 0.8)), n = (v * V * k) / 0.14; for (let i = 0; i < 24; i++) { if (!D || i >= n) { tw[j].hide(i); continue; } tw[j].put(i, x + 0.015 * Math.sin(i * 12.9), Math.min(i + 0.5, n - 0.5) * 0.14, 0.4, 0, i, 0, i % 2 ? C.ivory : col[j]); } tw[j].flush(); for (const s of [0, 1]) { const q = j * 2 + s; if (!D) { flock.put(q, 0, -50, 0); continue; } flock.tint(q, col[j]); const jig = big && t > T.pair ? 0.12 * Math.abs(Math.sin(t * 9 + s * 1.6)) : 0.03 * Math.abs(Math.sin(t * 4 + q)); flock.put(q, x + (s ? 0.19 : -0.19), n * 0.14 + 0.24 + jig, 0.45, 0, (s ? 0.3 : -0.3) + 0.12 * Math.sin(t * 2 + q), 0, 0.4); } }); flock.flush();
    cam(t);
  };
}, beats, words);
