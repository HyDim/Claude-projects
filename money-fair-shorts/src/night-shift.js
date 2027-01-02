import { THREE, C, mesh, box, ball, drum, group, goldPaint, Sign, counter, Coins, cameraRig, seg, smooth, out, back, lerp, clamp, pulse, rng, canvasTex } from './kit.js';
import { bossCat, turtle, owl, mouse } from './cast.js';
import { Tower } from './toys.js';
import { run } from './run.js';
import beats from '../audio/night-shift/beats.json'; import words from '../audio/night-shift/words.json';

// What $100 from January 1999 was worth at each year's end: held only at night, held only by day (facts/backlog_numbers.py)
const V = [[100, 100], [145, 83], [184, 59], [159, 61], [143, 53], [153, 63], [163, 66], [189, 59], [209, 62], [240, 57], [207, 42], [223, 49], [240, 52], [251, 51], [266, 56], [304, 64], [338, 66], [346, 65], [334, 75], [385, 80], [441, 66], [507, 76], [581, 78], [683, 86], [592, 81], [627, 96], [776, 97], [841, 106], [966, 99]];
// a painted wheel behind the stage: one half day, one half night
const wheel = () => canvasTex(2048, 2048, (x, w) => {
  const h = w / 2, R = rng(8); x.fillStyle = '#6cc5c8'; x.fillRect(0, 0, w, h); x.fillStyle = '#24336f'; x.fillRect(0, h, w, h); for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.2832, b = a + 0.0873; x.fillStyle = Math.sin((a + b) / 2) < 0 ? '#86d5d5' : '#2d3f86'; x.beginPath(); x.moveTo(h, h); x.lineTo(h + 2000 * Math.cos(a), h + 2000 * Math.sin(a)); x.lineTo(h + 2000 * Math.cos(b), h + 2000 * Math.sin(b)); x.fill(); }
  x.fillStyle = '#fbf3df'; for (let i = 0; i < 90; i++) { const X = R() * w, Y = h + 60 + R() * (h - 60), r = 4 + R() * 8; x.beginPath(); for (let k = 0; k < 8; k++) x.lineTo(X + (k % 2 ? r * 0.4 : r * 1.7) * Math.cos(k * 0.785), Y + (k % 2 ? r * 0.4 : r * 1.7) * Math.sin(k * 0.785)); x.fill(); }
});
run((S, K) => {
  const { scene, camera, aim, sun } = S, b = K.b, W = K.word;
  const T = { race: b.race.start, day: W('day', 'race'), night: W('night', 'race'), test: b.test.start, y99: W('1999', 'test'), cat: b.cat.start, c99: W('$99', 'cat'), owl: b.owl.start, o966: W('$966', 'owl'), be: b.catch.start, twice: W('twice', 'catch'), fee: b.fee.start, melt: W('melts', 'fee'), hold: b.hold.start, h959: W('$959', 'hold'), loop: b.loop.start, bed: W('bed', 'loop') };
  const hemi = scene.children.find(o => o.isHemisphereLight); const mkWheel = (x, y) => { const m = new THREE.Mesh(new THREE.CircleGeometry(19, 72), new THREE.MeshBasicMaterial({ map: wheel(), toneMapped: false })); m.position.set(x, y, -5); scene.add(m); const orb = group(m, [0, 0, 0.3]); const su = mesh(drum(0.95, 0.3, 0.1, 40), C.gold, { to: orb, at: [0, 4.6, 0], rot: [Math.PI / 2, 0, 0], cast: false }); for (let i = 0; i < 12; i++) mesh(box(0.2, 0.55, 0.16, 0.05), C.gold, { to: su, at: [Math.sin(i * 0.5236) * 1.35, 0, Math.cos(i * 0.5236) * 1.35], rot: [Math.PI / 2, 0, 0], ink: 3, cast: false }).rotation.set(Math.PI / 2, 0, -i * 0.5236); mesh(ball(0.85, 28, 20), C.ivory, { to: orb, at: [0, -4.6, 0], cast: false }); for (const [q, z, r] of [[-0.3, 0.2, 0.2], [0.28, -0.15, 0.15], [0.05, 0.42, 0.11]]) mesh(ball(r, 14, 10), '#d8cfb6', { to: orb, at: [q, -4.6 + z, 0.72], ink: 0, cast: false }); return m; };

  // ---- set A: the bedroom. The film starts and ends here
  const wa = mkWheel(0, 2.6); wa.rotation.z = Math.PI; counter(scene, [0, 0, 0.2], 13, 4, 6.4, '#3a2f6b');
  const bed = group(scene, [-0.55, 0, 0]); for (const s of [-1, 1]) { const y = s < 0 ? 2.7 : 1.7; for (const z of [-1, 1]) { mesh(drum(0.11, y, 0.04, 18), goldPaint(), { to: bed, at: [s * 1.85, y / 2, z] }); mesh(ball(0.19), goldPaint(), { to: bed, at: [s * 1.85, y + 0.1, z] }); } mesh(box(0.16, y * 0.45, 1.9, 0.07), C.red, { to: bed, at: [s * 1.85, y * 0.68, 0] }); }
  mesh(box(3.6, 0.7, 2.0, 0.22), C.ivory, { to: bed, at: [0, 0.85, 0] }); mesh(box(1.0, 0.4, 1.5, 0.18), '#cfe0f5', { to: bed, at: [-1.2, 1.3, 0] }); const quilt = mesh(box(2.3, 0.62, 2.16, 0.28), C.blue, { to: bed, at: [0.62, 1.24, 0] });
  const sl = turtle(bed, [-0.38, 1.36, 0.1], 0.98); sl.g.rotation.y = -0.45; const capH = group(sl.h, [0, 0.2, 0]); mesh(new THREE.ConeGeometry(0.24, 0.62, 20), C.red, { to: capH, at: [0, 0.2, -0.05], rot: [-0.35, 0, 0.2], ink: 3.5 }); mesh(ball(0.1, 14, 10), C.ivory, { to: capH, at: [-0.08, 0.5, -0.17], ink: 3 });
  const zz = [0, 1, 2].map(i => { const s = new Sign(scene, 0.34, 0.34, { text: 'Z', frame: C.ink }); s.g.scale.setScalar(0.7); return s; });
  const title = new Sign(scene, 4.3, 1.5, { at: [0, 4.72, 0.4], text: 'WHILE YOU|SLEEP', frame: C.gold }); for (const s of [-1, 1]) mesh(drum(0.045, 5, 0.01, 10), C.ink, { to: title.g, at: [s * 1.7, 3.2, 0], ink: 0 });
  const jar = group(scene, [2.35, 0, 0.7]); const N = 60, rain = new Coins(scene, N, 0.27); const land = i => { const r = rng(i + 31), l = Math.floor(i / 9), a = i * 2.4; return [2.35 + Math.cos(a) * 0.62 * Math.sqrt(((i % 9) + 0.4) / 9) * (1 - l * 0.05), 0.06 + l * 0.12 + r() * 0.05, 0.75 + Math.sin(a) * 0.62 * Math.sqrt(((i % 9) + 0.4) / 9), (r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5]; };

  // ---- set B: the race between day and night
  const X = 40; const wb = mkWheel(X, 2.6); counter(scene, [X, 0, 0.2], 13, 4, 6.4, C.red);
  const pods = [-1.9, 1.9].map((x, i) => mesh(drum(1.35, 0.4, 0.1, 44), i ? '#3a2f6b' : C.gold, { to: scene, at: [X + x, 0.2, 0] }));
  const cat = bossCat(scene, [X - 1.9, 1.05, 0], 0.95), ow = owl(scene, [X + 1.9, 0.4, 0], 0.95);
  const tw = [new Tower(Coins, scene, 98, 0.46, 0.05, 1), new Tower(Coins, scene, 98, 0.5, 0.041, 2), new Tower(Coins, scene, 98, 0.56, 0.041, 3)];
  const tag = [new Sign(scene, 1.9, 0.95, { at: [X - 1.9, 0.62, 1.75], rot: [-0.12, 0, 0], text: '~THE CAT|DAY', frame: C.gold }), new Sign(scene, 1.9, 0.95, { at: [X + 1.9, 0.62, 1.75], rot: [-0.12, 0, 0], text: '~THE OWL|NIGHT', frame: '#7a5aa6' })];
  const yr = new Sign(scene, 2.5, 1.0, { at: [X, 5.1, 0.2], text: '1999', frame: C.gold }), act = new Sign(scene, 2.7, 1.15, { at: [X - 0.95, 4.55, 0.6], text: 'BUY', frame: C.ink });
  const hold = turtle(scene, [X, 0, 0.6], 1.25), hs = new Sign(scene, 2.2, 1.05, { at: [X, 0.62, 1.75], rot: [-0.12, 0, 0], text: '~NEVER TRADED|$959', frame: '#3f8f5a' }); const mice = [0, 1, 2].map(i => mouse(scene, [X, 0, 0], 0.55)), fee = new Sign(scene, 1.35, 0.6, { text: '~TINY|FEE', frame: C.red }); const loot = new Coins(scene, 3, 0.3);
  const yearF = t => 27.999 * smooth(seg(t, T.y99 + 0.35, T.c99 - 0.15)), val = (t, k) => { const q = yearF(t), i = Math.floor(q); return lerp(V[i][k], V[i + 1][k], q - i); };
  const cam = cameraRig(camera, [
    { t: 0, p: [0, 3.2, 17.6], l: [0, 3.05, 0], f: 34, creep: 0.016 }, { t: 1.55, d: 0.7, p: [0.7, 2.9, 16.6], l: [0.3, 3.05, 0], f: 34, creep: 0.008 },
    { t: T.race, cut: 1, p: [X, 3.0, 20.0], l: [X, 3.2, 0], f: 34, creep: 0.012 }, { t: T.test, d: 0.7, p: [X, 3.3, 20.0], l: [X, 3.4, 0], f: 34, creep: 0.01 },
    { t: T.cat, cut: 1, p: [X - 2.9, 2.0, 10.4], l: [X - 1.75, 1.75, 0], f: 34, creep: 0.03 }, { t: T.owl, cut: 1, p: [X + 2.7, 1.8, 9.6], l: [X + 1.7, 1.5, 0], f: 34, creep: 0.01 }, { t: T.owl + 0.45, d: 0.8, p: [X + 0.6, 3.4, 20.6], l: [X, 3.7, 0], f: 34, creep: 0.02 },
    { t: T.be, cut: 1, p: [X, 3.3, 20.6], l: [X, 3.7, 0], f: 34, creep: 0.02 }, { t: T.fee, d: 0.6, p: [X + 1.6, 3.0, 19.4], l: [X + 0.35, 3.45, 0], f: 34, creep: 0.02 },
    { t: T.hold, cut: 1, p: [X, 3.2, 20.2], l: [X, 3.6, 0], f: 34, creep: 0.02 }, { t: T.loop, cut: 1, p: [0.9, 2.5, 13.6], l: [-0.2, 2.5, 0], f: 34, creep: 0.0 }, { t: T.bed + 0.15, d: 0.85, p: [0, 3.2, 17.6], l: [0, 3.05, 0], f: 34, creep: 0 },
  ], [{ t: T.o966, a: 0.14 }]);
  const flips = t => T.be + 1.05 <= t && t < T.hold ? (t - T.be - 1.05) / 0.62 : -1; // buy at dusk, sell at dawn
  return t => {
    const A = t < T.race || t >= T.loop; aim(A ? 0 : X, 2.6, 0, 6.6);
    // which part of the day it is on stage: 0 day, 1 night, 0.5 both
    const fl = flips(t); const nightness = A ? 1 : t < T.day - 0.35 ? 0.5 : t < T.test - 0.1 ? 0.5 : t < T.cat ? 0.5 + 0.5 * Math.sin((t - T.y99) * 9) * seg(t, T.y99, T.y99 + 0.4) : t < T.owl ? 0 : t < T.be ? 1 : fl >= 0 ? 0.5 - 0.5 * Math.cos(fl * Math.PI) : 0.5;
    sun.intensity = lerp(2.6, 1.65, nightness); sun.color.set('#fff0d2').lerp(new THREE.Color('#b9c8ff'), nightness); hemi.intensity = lerp(1.15, 0.9, nightness);
    // set A
    const u = t >= T.loop ? t - K.end : t; // the last seconds count up to the first frame
    sl.key.rotation.y = 0; const br = Math.sin(u * 2.4 + 0.6); sl.g.scale.set(0.98, 0.98 * (1 + 0.025 * br), 0.98); quilt.scale.y = 1 + 0.05 * br; sl.h.rotation.x = 0.12 + 0.04 * br;
    zz.forEach((z, i) => { const q = (((u * 0.45 + i / 3) % 1) + 1) % 1; z.g.visible = A; z.g.position.set(-1.0 + q * 0.9 + 0.12 * Math.sin(q * 9 + i), 2.6 + q * 1.15, 1.2); z.g.scale.setScalar(0.35 + 0.95 * Math.sin(Math.min(1, q * 1.15) * Math.PI)); });
    title.g.visible = A; title.g.position.y = t >= T.loop ? 4.72 + 5 * (1 - out(seg(t, T.bed + 0.1, K.end - 0.12))) : 4.72; title.g.rotation.z = 0.012 * Math.sin(u * 1.7);
    for (let i = 0; i < N; i++) { const tl = 0.12 + (i - 10) * 0.055, L = land(i), done = t >= T.loop ? T.loop : 0; if (i < 10) { rain.put(i, ...L); continue; } if (t >= T.loop) { rain.hide(i); continue; } const k = seg(t, tl - 0.45, tl); if (k <= 0) rain.hide(i); else rain.put(i, L[0] + (1 - k) * 0.25 * Math.sin(i), L[1] + (1 - k * k) * 6, L[2], L[3] + (1 - k) * 9, L[4], L[5] + (1 - k) * 5); } rain.flush();
    // set B: the wheel. Left half day, right half night, then turning
    const turn = t < T.test ? 0 : t < T.cat ? 6.2832 * 4 * smooth(seg(t, T.y99 + 0.3, T.cat)) : 0; const base = nightness * Math.PI; wb.rotation.z = t < T.cat ? Math.PI / 2 + turn : t < T.be ? base : fl >= 0 ? fl * Math.PI + Math.PI / 2 : Math.PI / 2;
    const go = t >= T.race; const drop = i => 1 - back(seg(t, T.race - 0.1 + i * 0.12, T.race + 0.35 + i * 0.12), 1.4);
    // money
    const catV = t < T.y99 ? 100 : val(t, 1); const owlTrue = t < T.y99 ? 100 : t < T.cat ? val(t, 0) : t < T.owl + 0.35 ? 100 : t < T.be ? lerp(100, 966, smooth(seg(t, T.owl + 0.45, T.o966 + 0.1))) : 966; const eaten = lerp(966, 29, smooth(seg(t, T.fee + 0.35, T.melt + 0.55))); const owlV = t < T.fee ? owlTrue : eaten;
    const showC = t > T.test + 0.1 && go && t < T.loop, k0 = clamp((t - W('$100', 'test') + 0.15) / 0.4); const late = t >= T.hold;
    const cy = tw[0].show(!go || t < T.test ? 0 : (catV / 10) * (late ? 0 : k0), X - 2.95, 0, 0.75, C.gold); const oy = tw[1].show(!go || t < T.test ? 0 : late ? 0 : (owlV / 10) * k0, X + 1.9, 0.4, 0, C.gold);
    const hy = tw[2].show(late && t < T.loop ? 95.9 * smooth(seg(t, T.hold + 0.5, T.h959)) : 0, X, 0, 0, C.gold);
    // the owl sits on its pile
    ow.g.position.set(X + 1.9, (late ? 0.4 : Math.max(0.4, t < T.test ? 0.4 : oy)) + 2.2 * (t < T.test ? drop(1) : 0), 0); const hop = 0.28 * pulse(t, T.night - 0.1, 0.45); ow.g.position.y += hop; ow.g.scale.setScalar(late ? 0.62 : 0.95); if (late) ow.g.position.set(X + 2.25, 0.4, 0);
    const sad = t > T.melt && t < T.loop, sleepyO = t < T.night - 0.2; ow.eyes.pose(t, { look: t > T.fee && !late ? [0, -0.9] : late ? [-0.8, 0.1] : [-0.1, 0.05], lid: sleepyO ? 0.85 : late ? 0.35 : 0, brow: sad ? 0.5 : -0.05, lift: t > T.o966 && t < T.be ? 0.35 : 0, seed: 4 }); const flap = (t > T.o966 - 0.1 && t < T.be ? 1 : 0) + pulse(t, T.night - 0.1, 0.5) + (t > T.fee + 0.5 && t < T.melt + 0.7 ? 0.8 : 0); ow.arms.forEach((a, i) => (a.rotation.z = (i ? 1 : -1) * flap * (1.1 + 0.4 * Math.sin(t * 24)))); ow.key.rotation.y = t * 3; ow.h.rotation.z = 0.06 * Math.sin(t * 2.2);
    // the cat
    cat.g.position.set(X - (late ? 2.3 : 1.8), 1.05 + (t < T.test ? 2.2 * drop(0) : 0) + 0.3 * pulse(t, T.day - 0.15, 0.45), late ? 0 : 0); cat.g.scale.setScalar(late ? 0.7 : 0.95); if (late) cat.g.position.y = 0.92; const want = t > T.be && t < T.fee, blue = t > T.c99 - 0.1 && t < T.owl + 1; cat.eyes.pose(t, { look: want ? [0.9, 0.7] : late ? [0.8, 0.1] : blue ? [-0.8, -0.5] : [0.1, 0], lid: t > T.night - 0.3 && t < T.test ? 0.8 : 0, brow: blue ? 0.45 : want ? -0.15 : 0, lift: want ? 0.4 : 0, seed: 2 }); cat.h.rotation.z = blue ? 0.12 : 0.03 * Math.sin(t * 2.4); cat.arms[0].rotation.z = -0.35 - (want ? 1.9 : 0) - 0.1 * Math.sin(t * 5); cat.arms[1].rotation.z = 0.35 + (want ? 1.9 : 0) + 0.1 * Math.sin(t * 5 + 1) + 1.6 * pulse(t, T.day - 0.15, 0.6);
    // signs
    const hot0 = t > T.c99 - 0.05 && t < T.owl, hot1 = t > T.o966 - 0.05 && t < T.fee; tag[0].set(t < T.test + 0.2 ? '~THE CAT|DAY' : t < T.y99 + 0.3 ? '~DAY|$100' : `~DAY|$${Math.round(catV)}`, C.ink, hot0 ? C.gold : C.ivory); tag[1].set(t < T.test + 0.2 ? '~THE OWL|NIGHT' : t < T.y99 + 0.3 ? '~NIGHT|$100' : `~NIGHT|$${Math.round(owlV)}`, C.ink, hot1 ? C.gold : sad ? '#f3b7a8' : C.ivory); tag.forEach((s, i) => { s.g.visible = go && t < T.loop; s.g.scale.setScalar((late ? 0.62 : 0.95) * (1 + 0.16 * pulse(t, i ? T.o966 - 0.05 : T.c99 - 0.05, 0.4))); s.g.position.x = X + (i ? 1 : -1) * (late ? 2.1 : 1.8); s.g.position.y = late ? 0.5 : 0.62; });
    yr.g.visible = t > T.test && t < T.cat && !window.__cover; yr.set(String(1999 + Math.min(27, Math.floor(yearF(t))))); yr.g.scale.setScalar(Math.max(0.01, back(seg(t, T.test, T.test + 0.35)))); act.g.visible = fl >= 0; const f = Math.floor(fl); act.set(f % 2 ? 'SELL' : 'BUY', C.ivory, f % 2 ? C.red : '#3f8f5a'); act.g.scale.setScalar(0.85 + 0.25 * Math.max(0, 1 - (fl - f) * 4));
    // the fee: mice that carry coins off
    mice.forEach((m, i) => { const on = t > T.fee + 0.2 && t < T.hold; m.g.visible = on; const q = ((t - T.fee) * 0.85 + i / 3) % 1; const away = q < 0.4 ? smooth(q / 0.4) : 1 - smooth((q - 0.45) / 0.55); const x = X + 1.2 - (1 - away) * 5.0, z = 1.0 + i * 0.35; m.g.position.set(x - 0.2, 0.08 * Math.abs(Math.sin(t * 16 + i)), z); m.g.rotation.y = q < 0.42 ? Math.PI / 2 : -Math.PI / 2; m.key.rotation.y = t * 9; m.eyes.pose(t, { look: [0, 0.2], brow: -0.15, seed: i + 1 }); if (on && q > 0.42) loot.put(i, x - 0.2, 1.0 + 0.05 * Math.sin(t * 16 + i), z, 0.1, t, 0); else loot.hide(i); }); loot.flush();
    fee.g.visible = t > T.fee && t < T.hold; fee.g.position.set(X - 0.55, 2.6 + 0.05 * Math.sin(t * 5), 1.4); fee.g.scale.setScalar(Math.max(0.01, 1.35 * back(seg(t, W('fee', 'fee') - 0.2, W('fee', 'fee') + 0.15))));
    hold.g.visible = hs.g.visible = late && t < T.loop; const hb = back(seg(t, T.hold - 0.05, T.hold + 0.35)); hold.g.position.set(X, hy, 0.05); hold.g.scale.setScalar(Math.max(0.01, 1.1 * hb)); hold.key.rotation.y = t * 1.2; hold.h.rotation.x = 0.06 * Math.sin(t * 2); hs.set(t > T.h959 - 0.05 ? '~NEVER TRADED|$959' : '~NEVER TRADED|...', C.ink, t > T.h959 - 0.05 ? C.gold : C.ivory); hs.g.scale.setScalar(Math.max(0.01, hb * (1 + 0.16 * pulse(t, T.h959 - 0.05, 0.4))));
    cam(t);
  };
}, beats, words);
