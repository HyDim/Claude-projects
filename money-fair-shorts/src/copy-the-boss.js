import { THREE, C, mesh, box, ball, drum, lathe, group, paint, goldPaint, Sign, booth, counter, Coins, Eyes, windKey, cameraRig, seg, smooth, out, back, lerp, clamp, pulse, rng, rays, canvasTex } from './kit.js';
import { horse, bossCat } from './cast.js';
import { run } from './run.js';
import beats from '../audio/copy-the-boss/beats.json'; import words from '../audio/copy-the-boss/words.json';

run((S, K) => {
  const { scene, camera, aim } = S, b = K.b, W = K.word;
  const T = { gold: b.gold.start, blue: b.blue.start, race: b.race.start, res: b.result.start, n1: W('12.8%', 'result', 0), n2: W('12.8%', 'result', 1), dbl: b.double.start, six: W('six', 'double'), both: W('both', 'double'), why: b.why.start, but: W('but', 'why'), near: W('nearly', 'gold'), ask: b.ask.start, what: W('what', 'ask') };

  // ---- set A: the boss and his factory
  const A = 30; booth(scene, [A, 0, 0], '#e2574a', '#ea6e5d'); counter(scene, [A, 0, 0.4], 11, 4, 5.4);
  const fac = group(scene, [A + 1.15, 0, 0]); mesh(box(2.5, 1.9, 1.9, 0.08), C.gold, { to: fac, at: [0, 0.95, 0] }); for (const x of [-0.78, 0, 0.78]) { const r = mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.9, 3), C.red, { to: fac, at: [x, 2.05, 0], rot: [-Math.PI / 2, 0, 0], ink: 4 }); r.scale.set(0.98, 1, 0.8); }
  const chim = [[-0.85, 0], [0.85, 0.1]].map(([x, z]) => mesh(drum(0.2, 1.5, 0.05, 20, 0.16), C.blue, { to: fac, at: [x, 2.9, -0.5 + z] })); const facS = new Sign(fac, 2.0, 0.62, { at: [0, 1.38, 1.0], text: 'MY COMPANY', frame: C.blue }); for (const x of [-0.7, 0.7]) mesh(box(0.55, 0.5, 0.08, 0.04), '#8fdcea', { to: fac, at: [x, 0.55, 0.96], ink: 3 }); mesh(box(0.5, 0.75, 0.08, 0.04), C.blue, { to: fac, at: [0, 0.4, 0.96], ink: 3 });
  const puffs = Array.from({ length: 8 }, () => mesh(ball(0.24, 14, 10), C.ivory, { to: fac, ink: 3 }));
  const b1 = bossCat(scene, [A - 1.5, 1.12, 0.5], 1.45); const share = group(scene); mesh(box(1.35, 0.92, 0.07, 0.03), C.gold, { to: share }); const cert = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.78), new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTex(480, 312, (x, w, h) => { x.fillStyle = C.ivory; x.fillRect(0, 0, w, h); x.strokeStyle = C.ink; x.lineWidth = 9; x.strokeRect(16, 16, w - 32, h - 32); x.fillStyle = C.ink; x.font = '400 88px Bungee'; x.textAlign = 'center'; x.fillText('SHARE', w / 2, 150); x.fillStyle = C.red; x.beginPath(); x.arc(w / 2, 222, 40, 0, 7); x.fill(); }) })); cert.position.z = 0.04; share.add(cert);

  // ---- set B: the race track, running towards the camera
  const track = group(scene), sky = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshBasicMaterial({ map: rays('#7fd0d6', '#a4e0de', 26, 0.5, 0.5), toneMapped: false })); sky.position.set(0, 3, -38); track.add(sky);
  const strip = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#e39a4e'; x.fillRect(0, 0, w, h); x.fillStyle = '#d98a3c'; x.fillRect(0, 0, w, h / 2); x.fillStyle = C.ivory; for (const X of [0, w / 2 - 8, w - 16]) x.fillRect(X, 0, 16, h); }); strip.wrapS = strip.wrapT = THREE.RepeatWrapping; strip.repeat.set(1, 14); const road = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 60), new THREE.MeshStandardMaterial({ map: strip, roughness: 0.8 })); road.rotation.x = -Math.PI / 2; road.position.z = -14; road.receiveShadow = true; track.add(road);
  const lawnT = canvasTex(256, 512, (x, w, h) => { x.fillStyle = '#58a868'; x.fillRect(0, 0, w, h); x.fillStyle = '#67b675'; x.fillRect(0, 0, w, h / 2); }); lawnT.wrapS = lawnT.wrapT = THREE.RepeatWrapping; lawnT.repeat.set(1, 14); const lawn = new THREE.Mesh(new THREE.PlaneGeometry(70, 60), new THREE.MeshStandardMaterial({ map: lawnT, roughness: 0.9 })); lawn.rotation.x = -Math.PI / 2; lawn.position.set(0, -0.03, -14); lawn.receiveShadow = true; track.add(lawn);
  for (let i = 0; i < 7; i++) mesh(ball(3 + (i % 3), 24, 16), i % 2 ? '#4a9a5c' : '#6fbf7c', { to: track, at: [(i - 3) * 6, -1.2, -33], ink: 4, cast: false });
  const fences = []; for (let i = 0; i < 22; i++) for (const s of [-1, 1]) { const f = group(track, [s * 3.7, 0, 0]); mesh(drum(0.09, 1.0, 0.03, 12), i % 2 ? C.red : C.ivory, { to: f, at: [0, 0.5, 0], ink: 3 }); mesh(ball(0.14, 12, 10), C.gold, { to: f, at: [0, 1.06, 0], ink: 3 }); fences.push([f, i]); }
  for (const s of [-1, 1]) mesh(box(0.08, 0.12, 58, 0.03), C.ivory, { to: track, at: [s * 3.7, 0.72, -14], ink: 3 });
  const arch = group(track); for (const s of [-1, 1]) mesh(drum(0.2, 7.0, 0.05, 20), C.red, { to: arch, at: [s * 3.15, 3.5, 0] }); mesh(box(6.9, 0.5, 0.4, 0.1), C.gold, { to: arch, at: [0, 7.15, 0] }); for (const s of [-1, 1]) mesh(ball(0.32), C.gold, { to: arch, at: [s * 3.15, 7.6, 0] });
  const s1 = new Sign(arch, 2.75, 1.6, { at: [-1.5, 6.0, 0.15], frame: C.gold, text: '~BOSS BUYS|...' }), s2 = new Sign(arch, 2.75, 1.6, { at: [1.5, 6.0, 0.15], frame: C.blue, text: '~SIMILAR|...' });
  const team = group(scene), hg = horse(team, [-1.5, 0, 0], C.gold, C.red, C.ink), hb = horse(team, [1.5, 0, 0], '#3f7fd0', C.ivory, C.red); const b2 = bossCat(hg.b, [0, 1.85, -0.3], 0.8); mesh(drum(0.5, 0.8, 0.12, 26, 0.42), C.red, { to: hg.b, at: [0, 0.82, -0.3] }); mesh(drum(0.55, 0.14, 0.05, 26), goldPaint(), { to: hg.b, at: [0, 1.2, -0.3], ink: 3 });
  const tag1 = new Sign(scene, 1.9, 0.95, { frame: C.red, text: 'BOSS|~BUYS' }), tag2 = new Sign(scene, 1.9, 0.95, { frame: C.red, text: 'SIMILAR|~STOCKS' });
  const conf = new Coins(scene, 60, 0.13, 0.035), cR = rng(12), cInfo = Array.from({ length: 60 }, () => [cR() * 2 - 1, cR(), cR(), cR()]);

  // ---- set C: two peg boards, 100 cases each
  const D = -34; booth(scene, [D, 0, 0], C.aqua, '#83d2d2', { awning: false }); counter(scene, [D, 0, 0.4], 11, 4, 5.4, C.red); const boards = [-1, 1].map((s, k) => { const g = group(scene, [D + s * 1.62, 2.35, 0]); mesh(box(3.0, 3.0, 0.24, 0.1), k ? '#3f7fd0' : C.gold, { to: g }); mesh(box(2.74, 2.74, 0.1, 0.05), C.ink, { to: g, at: [0, 0, 0.11], ink: 0 }); mesh(box(0.3, 0.9, 0.3, 0.05), C.red, { to: g, at: [0, -1.9, -0.1] }); return g; });
  const bs = [new Sign(scene, 2.7, 0.8, { at: [D - 1.62, 4.55, 0], frame: C.red, text: 'BOSS BUYS' }), new Sign(scene, 2.7, 0.8, { at: [D + 1.62, 4.55, 0], frame: C.red, text: 'SIMILAR' })]; const pegs = new Coins(scene, 200, 0.105, 0.06); const pick = [[13, 27, 42, 58, 71, 86], [8, 24, 45, 53, 77, 91]];

  // ---- set D: one lift carrying both horses
  const E = 64; const eb = group(scene, [E, 0, 0]); const eW = new THREE.Mesh(new THREE.PlaneGeometry(40, 60), new THREE.MeshStandardMaterial({ roughness: 0.85, map: canvasTex(512, 1024, (x, w, h) => { for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#7fd0d6' : '#93dadb'; x.fillRect(0, (i * h) / 16, w, h / 16 + 1); } }) })); eW.position.set(0, 18, -5); eW.receiveShadow = true; eb.add(eW); const lift = group(eb); mesh(box(6.6, 0.4, 3.6, 0.12), C.red, { to: lift, at: [0, -0.2, 0] }); mesh(box(6.7, 0.16, 3.7, 0.07), C.gold, { to: lift, at: [0, -0.02, 0] }); for (const s of [-1, 1]) { mesh(drum(0.16, 60, 0.03, 18), C.ivory, { to: eb, at: [s * 3.55, 20, -1.2] }); mesh(box(0.6, 0.9, 0.7, 0.1), C.blue, { to: lift, at: [s * 3.5, 0.1, -1.2] }); } const piston = mesh(drum(0.7, 40, 0.05, 30), goldPaint(), { to: lift, at: [0, -20.4, 0] }); const rings = Array.from({ length: 30 }, (_, i) => mesh(drum(0.78, 0.18, 0.05, 30), C.red, { to: lift, at: [0, -1.4 - i * 1.3, 0], ink: 3 }));

  const go = T.race - 0.15, stop = T.res + 0.75; // distance run: accelerate, hold, brake under the arch
  const V = 17, dist = t => { const a = clamp(t - go, 0, 0.7), h = clamp(t - go - 0.7, 0, stop - go - 1.7), z = clamp(t - stop + 1, 0, 1); return V * (a * a / 1.4 + h + z - z * z / 2); }, total = dist(1e3), gait = t => clamp((t - go) / 0.4) * (1 - smooth(seg(t, stop - 0.45, stop + 0.1)));
  const liftY = t => 5.5 * smooth(seg(t, T.why, b.why.end + 0.3)) + 0.12 * Math.max(0, t - b.why.end);
  const LY = t => liftY(t); const R = { t: 0 };
  const cam = cameraRig(camera, [
    { t: 0, p: [A - 0.7, 4.0, 17.0], l: [A + 0.05, 3.7, 0], f: 34, creep: 0.02 },
    { t: 1.75, d: 0.6, p: [A - 1.6, 3.6, 13.4], l: [A - 0.35, 3.45, 0], f: 34, creep: 0.02 },
    { t: T.gold, cut: 1, p: [-3.8, 3.0, 13.6], l: [-1.2, 3.35, 0], f: 34, creep: 0.02 },
    { t: T.near - 0.1, cut: 1, p: [-0.2, 2.0, 10.8], l: [-1.35, 3.25, 0], f: 34, r: 0.04, creep: 0.03 },
    { t: T.blue, d: 0.75, p: [3.8, 2.8, 12.6], l: [1.2, 3.1, 0], f: 34, creep: 0.02 },
    { t: T.race - 0.3, cut: 1, p: [0.6, 1.4, 14.6], l: [0, 3.5, 0], f: 38, creep: 0.03 },
    { t: T.race + 0.95, cut: 1, p: [-7.4, 4.0, 9.6], l: [0.1, 3.1, -0.4], f: 42, r: -0.05, creep: 0.03 },
    { t: T.res, cut: 1, p: [0, 3.2, 19.5], l: [0, 4.75, 0], f: 34, creep: 0.012 },
    { t: T.dbl, cut: 1, p: [D, 4.0, 20.0], l: [D, 3.9, 0], f: 34, creep: 0.02 },
    { t: T.why, cut: 1, p: [E - 3.6, 3.6, 11.0], l: [E - 1.7, 3.7, 0], f: 34, creep: 0.02 },
    { t: T.but - 0.1, d: 0.85, p: [E + 0.6, 3.4, 18.6], l: [E, 3.6, 0], f: 34, creep: 0.012 },
    { t: T.ask, cut: 1, p: [E - 1.6, 4.3, 9.6], l: [E - 1.3, 4.3, 0], f: 34, creep: 0.02 },
    { t: T.what - 0.75, d: 0.8, p: [E, 3.8, 17.2], l: [E, 3.95, 0], f: 34, creep: 0.015 },
  ], [{ t: 0.95, a: 0.08 }, { t: T.n1, a: 0.1 }, { t: T.n2, a: 0.16 }]);

  return t => {
    const setA = t < T.gold, setB = t >= T.gold && t < T.dbl, setC = t >= T.dbl && t < T.why, setE = t >= T.why; track.visible = setB; eb.visible = setE; team.visible = setB || setE; const y0 = setE ? LY(t) : 0;
    aim(setA ? A : setC ? D : setE ? E : 0, 2.6 + y0, 0, setE || setB ? 8 : 6.6);
    // hook: the share certificate drops into the company, again and again
    if (setA) { const cyc = [0.95, 2.35, 3.6]; let i = 0; while (i < 2 && t > cyc[i] + 0.28) i++; const u = seg(t, cyc[i] - 0.45, cyc[i]), w = smooth(u); const hx = A - 0.1, hy = 3.75 + 0.05 * Math.sin(t * 4), n = seg(t, cyc[i] - 0.95, cyc[i] - 0.6), pop = i ? back(n) : 1; share.visible = pop > 0.02; share.scale.setScalar(Math.max(0.01, pop * (1 - 0.6 * smooth(seg(u, 0.75, 1))))); share.position.set(lerp(hx, A + 1.15, w), lerp(hy, 2.3, w) + 1.3 * Math.sin(w * Math.PI) * 0.8, lerp(1.35, 0.1, w)); share.rotation.set(-0.1, 0.25 * Math.sin(t * 2) * (1 - w), 0.08 * Math.sin(t * 3) - w * 0.5); if (t > cyc[2]) share.visible = false;
      const hit = cyc.reduce((a, c) => a + pulse(t, c, 0.32), 0); fac.scale.set(1 + 0.05 * hit, 1 - 0.07 * hit, 1 + 0.05 * hit); b1.arms[1].rotation.z = 2.35 - 0.45 * w * (t < cyc[i] + 0.2 ? 1 : 0); b1.arms[1].rotation.x = -0.5; b1.arms[0].rotation.z = -0.5 + 0.1 * Math.sin(t * 3); b1.g.position.y = 1.12 + 0.04 * Math.sin(t * 4); b1.h.rotation.z = 0.05 * Math.sin(t * 2.4); b1.h.rotation.y = 0.4 + (t > 2 ? -0.35 * smooth(seg(t, 2, 2.3)) : 0); b1.h.position.y = 0.98 + 0.09 * hit; b1.eyes.pose(t, { look: t > 2 ? [0.1, 0] : [0.8, 0.1], brow: -0.15, lift: hit * 0.3 });
      puffs.forEach((p, i) => { const c = chim[i % 2].position, u = (t * 0.6 + i / 8) % 1; p.position.set(c.x + 0.3 * Math.sin(u * 4 + i) * u, c.y + 0.85 + u * 1.9, c.z); p.scale.setScalar(0.35 + u * 1.1 * Math.sin(Math.min(1, (1 - u) * 3) * 1.57)); }); }
    // the race
    if (setB) { const d = dist(t), g = gait(t); strip.offset.y = d / 60 * 14 % 1; lawnT.offset.y = strip.offset.y; fences.forEach(([f, i]) => (f.position.z = ((i * 2.6 + d) % 57.2) - 43)); arch.position.z = -1.2 - (total - d); arch.visible = arch.position.z > -40;
      const lead = g * 0.75 * Math.sin((t - go) * 3.1); hg.g.position.set(-1.5, 0, lead); hb.g.position.set(1.5, 0, -lead); }
    team.position.set(setE ? E : 0, y0, 0); team.rotation.y = 0; if (setE) { hg.g.position.set(-1.6, 0, 0); hb.g.position.set(1.6, 0, 0); }
    const g = setB ? gait(t) : 0; hg.pose(t, 17, 0, g); hb.pose(t, 17, 1.1, g); const look = setE && t > T.ask;
    hg.eyes.pose(t, { look: look ? [0.8, 0] : [0.15 * Math.sin(t), 0], brow: g * 0.35, seed: 2 }); hb.eyes.pose(t, { look: look ? [-0.85, 0.35] : t > T.but && setE ? [-0.7, 0.3] : [0.1, 0], lid: look ? 0.3 : 0, brow: g * 0.35, seed: 5 }); hb.hd.rotation.y = setE && t > T.but ? -0.45 * smooth(seg(t, T.but, T.but + 0.4)) : 0;
    const glance = look ? smooth(seg(t, T.ask + 0.9, T.ask + 1.2)) : 0, sad = setB ? smooth(seg(t, T.n2, T.n2 + 0.2)) : 0, proud = setE && t < T.ask ? 1 : 0; b2.h.rotation.y = 0.75 * glance + (sad ? 0.6 * sad : 0); b2.h.rotation.x = -0.12 * proud; b2.eyes.pose(t, { look: [glance || sad ? 0.8 : 0.1, 0], brow: glance || sad ? 0.4 : -0.1, lift: proud * 0.25 + sad * 0.35, lid: proud * 0.35, seed: 3 }); b2.arms[0].rotation.z = -0.35 - 1.9 * proud * (0.8 + 0.2 * Math.sin(t * 9)) - g * 1.8 * (0.8 + 0.2 * Math.sin(t * 17)); b2.arms[1].rotation.z = 0.5; b2.arms[1].rotation.x = -0.9; b2.arms[0].rotation.x = -0.3; b2.g.position.y = 1.85 + 0.12 * g * Math.sin(t * 17 + 2); b2.h.position.y = 0.98 + 0.05 * g * Math.abs(Math.sin(t * 8.5)) + 0.16 * pulse(t, T.n2, 0.45);
    // lane tags
    const k1 = setB && t < T.race - 0.3 ? back(seg(t, T.gold + 0.55, T.gold + 0.9)) : 0, k2 = setB && t < T.race - 0.3 ? back(seg(t, T.blue + 0.6, T.blue + 0.95)) : 0; tag1.g.visible = k1 > 0.01; tag2.g.visible = k2 > 0.01; tag1.g.position.set(-1.5, 1.25, 1.25); tag2.g.position.set(1.5, 1.25, 1.25); tag1.g.rotation.set(-0.12, -0.2, 0); tag2.g.rotation.set(-0.12, 0.2, 0); tag1.g.scale.setScalar(Math.max(0.01, k1)); tag2.g.scale.setScalar(Math.max(0.01, k2));
    const cnt = Math.round(1391 * out(seg(t, T.near, T.near + 1.1))); tag1.set(t < T.near ? 'BOSS|~BUYS' : `${cnt > 999 ? '1,' + String(cnt - 1000).padStart(3, '0') : cnt}|~BOSS BUYS`);
    s1.set(t < T.n1 - 0.05 ? '~BOSS BUYS|...' : '~BOSS BUYS|+12.8%', C.ink, t < T.n1 - 0.05 ? C.ivory : C.gold); s2.set(t < T.n2 - 0.05 ? '~SIMILAR|...' : '~SIMILAR|+12.8%', C.ink, t < T.n2 - 0.05 ? C.ivory : C.gold); s1.g.scale.setScalar(1 + 0.12 * pulse(t, T.n1 - 0.05, 0.4)); s2.g.scale.setScalar(1 + 0.12 * pulse(t, T.n2 - 0.05, 0.4)); s2.g.rotation.z = t > T.res && t < T.n2 ? 0.02 * Math.sin(t * 40) * seg(t, T.n2 - 1, T.n2) : 0;
    cInfo.forEach(([x, a, q, w], i) => { const u = t - T.n2 - a * 0.25; if (!setB || u < 0) return conf.hide(i); conf.put(i, x * 3 + Math.sin(u * 3 + i) * 0.25, 7.4 + 1.6 * q * u * 2 - 2.6 * u * u, 0.8 + w, u * 8 * q, i, u * 7, [C.red, C.gold, C.blue, C.ivory][i % 4]); }); conf.flush();
    // peg boards
    if (setC) { for (let i = 0; i < 200; i++) { const k = i < 100 ? 0 : 1, j = i % 100, c = j % 10, r = Math.floor(j / 10), at = (k ? T.both - 0.25 : T.six) + pick[k].indexOf(j) * 0.07, on = pick[k].includes(j), u = on ? seg(t, at, at + 0.35) : 0, a = back(seg(t, T.dbl - 0.1 + r * 0.02, T.dbl + 0.15 + r * 0.02)); pegs.put(i, D + (k ? 1.62 : -1.62) + (c - 4.5) * 0.262, 2.35 + (4.5 - r) * 0.262, 0.2 + 0.5 * Math.sin(u * Math.PI), Math.PI / 2 + u * 6.2832, 0, 0, on && u > 0.4 ? C.gold : '#8b93a5', a * (1 + (on ? 0.35 * u : 0))); } pegs.flush(); bs[0].set(t > T.six + 0.3 ? '6 IN 100' : 'BOSS BUYS', C.ink, t > T.six + 0.3 ? C.gold : C.ivory); bs[1].set(t > T.both ? '6 IN 100' : 'SIMILAR', C.ink, t > T.both ? C.gold : C.ivory); }
    if (setE) lift.position.y = y0;
    cam(t); if (setE) camera.position.y += y0;
  };
}, beats, words);
