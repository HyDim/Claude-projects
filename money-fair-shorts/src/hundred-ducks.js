import { THREE, C, mesh, box, ball, drum, lathe, group, paint, goldPaint, Sign, Eyes, windKey, cameraRig, seg, smooth, out, back, lerp, clamp, pulse, rng, rays, canvasTex } from './kit.js';
import { Flock, duckParts, move, merge } from './toys.js';
import { run } from './run.js';
import beats from '../audio/hundred-ducks/beats.json'; import words from '../audio/hundred-ducks/words.json';

run((S, K) => {
  const { scene, camera, aim } = S, b = K.b, W = K.word;
  const T = { three: b.three.start, five: b.five.start, wild: b.wild.start, nine: W('9', 'nine'), great: W('great', 'nine'), nineteen: W('19', 'nineteen'), lesson: b.lesson.start, twice: W('twice', 'lesson'), src: b.source.start, strong: W('strong', 'source') - 0.05, ask: b.ask.start, sank: W('sank', 'ask') };
  // fairground floor and the oval pond
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshStandardMaterial({ map: rays('#f0b640', '#f6c763', 26, 0.5, 0.42), roughness: 0.75 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.62; floor.receiveShadow = true; scene.add(floor); scene.background = new THREE.Color('#f6c763');
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(80, 50), new THREE.MeshBasicMaterial({ map: rays(C.aqua, '#83d2d2', 26, 0.5, 0.62), toneMapped: false })); wall.position.set(0, 18, -26); scene.add(wall);
  const RX = 4.1, RZ = 6.3, pond = group(scene); const rim = mesh(new THREE.TorusGeometry(1, 0.075, 18, 96), C.red, { to: pond, rot: [Math.PI / 2, 0, 0], ink: 0 }); rim.scale.set(RX + 0.35, RZ + 0.35, 5.2);
  const rimI = mesh(new THREE.TorusGeometry(1, 0.075, 18, 96), C.ink, { to: pond, rot: [Math.PI / 2, 0, 0], ink: 0, cast: false, at: [0, -0.1, 0] }); rimI.scale.set(RX + 0.42, RZ + 0.42, 4.6);
  const bulbs = []; for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.2832; bulbs.push(mesh(ball(0.12, 12, 10), new THREE.MeshStandardMaterial({ color: C.ivory, emissive: '#ffb020', emissiveIntensity: 0.2 }), { to: pond, at: [Math.cos(a) * (RX + 0.36), 0.38, Math.sin(a) * (RZ + 0.36)], ink: 2.5 })); }
  const waterTex = canvasTex(1024, 1024, (x, w, h) => { x.fillStyle = '#3fb1c4'; x.fillRect(0, 0, w, h); x.strokeStyle = '#7fd3dc'; x.lineCap = 'round'; const r = rng(4); for (let i = 0; i < 90; i++) { x.lineWidth = 5 + r() * 4; const X = r() * w, Y = r() * h, L = 26 + r() * 50; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + L / 2, Y - 14, X + L, Y); x.stroke(); } }); waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshStandardMaterial({ map: waterTex, roughness: 0.25 })); water.rotation.x = -Math.PI / 2; water.scale.set(RX + 0.1, RZ + 0.1, 1); water.position.y = 0; water.receiveShadow = true; pond.add(water);
  // score signs on posts behind the pond
  const post = (x, o) => { const g = group(scene, [x, 0, -RZ - 0.9]); for (const s of [-1, 1]) mesh(drum(0.09, 2.0, 0.03, 14), goldPaint(), { to: g, at: [s * 1.2, 0.2, -0.12], ink: 3 }); return new Sign(g, 3.25, 2.1, { at: [0, 1.5, 0], rot: [-0.5, 0, 0], ...o }); };
  const up = post(-1.95, { text: '~DOUBLED|?', frame: C.red }), dn = post(1.95, { text: '~LOST HALF|?', frame: C.red });

  const N = 100, F = new Flock(scene, N, duckParts()), info = [];
  for (let i = 0; i < N; i++) { const r = Math.sqrt((i + 0.6) / N) * 0.93, a = i * 2.39996, q = rng(i * 17 + 3); info.push({ x: Math.cos(a) * r * RX, z: Math.sin(a) * r * RZ, ry: (q() - 0.5) * 1.3, ph: q() * 6.28, rnd: q() }); }
  const spread = (n, skip, seed) => { const r = rng(seed), o = []; let guard = 0; while (o.length < n && guard++ < 9999) { const i = Math.floor(r() * N), p = info[i]; if (skip.includes(i) || o.includes(i) || p.z < -5.2 || o.some(j => Math.hypot(info[j].x - p.x, info[j].z - p.z) < (n < 6 ? 3 : n < 12 ? 1.9 : 1.05))) continue; o.push(i); } if (o.length < n) throw new Error('spread ' + n); return o; };
  const g1 = spread(3, [], 5), s1 = spread(5, g1, 8), g2 = spread(9, [], 21), s2 = spread(19, g2, 33);
  const crownG = merge([move(drum(0.2, 0.12, 0.02, 18), 0, 0, 0), ...[0, 1, 2, 3, 4].map(i => move(new THREE.ConeGeometry(0.075, 0.24, 8), Math.cos(i * 1.2566) * 0.14, 0.15, Math.sin(i * 1.2566) * 0.14))]); const crowns = new Flock(scene, 12, [{ geo: crownG, color: C.red, ink: 2.5 }]);
  // bar layout for the lesson: gold ducks file left, sunk ducks file right
  const barG = i => [-2.3 + (i % 3) * 0.95, 3.9 - Math.floor(i / 3) * 1.25], barS = i => [0.55 + (i % 3) * 1.0, 3.9 - Math.floor(i / 3) * 1.25];
  const hero = 0; // the first gold duck gets the close-up
  const cam = cameraRig(camera, [
    { t: 0, p: [0, 6.2, 17.4], l: [0, 1.7, 0.6], f: 34, creep: 0.02 },
    { t: 1.55, d: 1.5, p: [0, 21.5, 16.6], l: [0, 0.4, -2.95], f: 34, creep: 0.012 },
    { t: T.wild, d: 0.9, p: [1.0, 8.6, 13.0], l: [0, 0.2, 1.4], f: 34, creep: 0.03 },
    { t: T.nine - 0.55, d: 0.9, p: [0, 21.5, 16.6], l: [0, 0.4, -2.95], f: 34, creep: 0.012 },
    { t: T.lesson, d: 1.2, p: [0, 17.4, 18.0], l: [0, 0.4, -3.35], f: 34, creep: 0.012 },
    { t: T.src, d: 0.9, p: [0, 11.0, 13.6], l: [0, 1.8, -5.6], f: 34, creep: 0.006 },
    { t: T.ask, cut: 1, p: [-2.6, 2.0, 10.8], l: [-2.05, 1.35, 3.9], f: 34, creep: 0.05 },
    { t: T.sank - 0.95, d: 1.15, p: [0, 17.4, 18.0], l: [0, 0.4, -3.35], f: 34, creep: 0.02 },
  ], [{ t: T.three, a: 0.12 }, { t: T.five + 0.2, a: 0.16 }, { t: T.nine, a: 0.12 }, { t: T.nineteen, a: 0.22 }]);

  return t => {
    aim(0, 0, 0, 9.5); waterTex.offset.set(0.02 * Math.sin(t * 0.7), -t * 0.012); bulbs.forEach((m, i) => (m.material.emissiveIntensity = (Math.floor(t * 5) + i) % 3 ? 0.15 : 1.6));
    const wildAt = T.wild + 0.5, second = t >= wildAt;
    up.set(t < T.three - 0.05 ? '~DOUBLED|?' : t < wildAt ? '~DOUBLED|3' : t < T.nine - 0.05 ? '~DOUBLED|?' : t < T.src + 0.3 || t > T.ask ? '~DOUBLED|9' : `${(Math.round(73 * out(seg(t, T.src + 0.3, W('73000', 'source') + 0.5)))).toString()},000|~CASES`, C.ink, (t > T.three && t < wildAt) || t > T.nine ? C.gold : C.ivory);
    const src = t >= T.src + 0.3 && t < T.ask, d5 = t >= T.five - 0.05 && t < wildAt, d19 = (t >= T.nineteen - 0.05 && t < T.src + 0.3) || t >= T.sank - 0.05, sunk = d5 || d19;
    dn.set(src ? (t < T.strong ? '~SINCE|END 2024' : 'STRONG|~MARKET') : `~LOST HALF|${d5 ? 5 : d19 ? 19 : '?'}`, sunk ? C.ivory : C.ink, sunk ? C.ink : C.ivory);
    up.g.scale.setScalar(1 + 0.14 * (pulse(t, T.three - 0.05, 0.4) + pulse(t, T.nine - 0.05, 0.4) + pulse(t, T.great, 0.3))); dn.g.scale.setScalar(1 + 0.14 * (pulse(t, T.five - 0.05, 0.4) + pulse(t, T.nineteen - 0.05, 0.4) + pulse(t, T.strong, 0.4) + pulse(t, T.sank - 0.05, 0.4)));
    const G = second ? g2 : g1, D = second ? s2 : s1, tg = second ? T.nine : T.three, td = second ? T.nineteen : T.five; let cr = 0;
    for (let i = 0; i < N; i++) {
      const p = info[i], w = second ? 1 : 0, amp = second ? 0.13 : 0.035, sp = second ? 7.5 : 2.6; let x = p.x + 0.06 * Math.sin(t * 0.9 + p.ph) + w * 0.07 * Math.sin(t * 5 + p.ph * 3), y = -0.02 + amp * Math.sin(t * sp + p.ph), z = p.z + 0.06 * Math.cos(t * 0.8 + p.ph), rx = amp * 1.3 * Math.sin(t * sp + p.ph + 1), ry = p.ry + 0.12 * Math.sin(t * 0.7 + p.ph) + w * 0.35 * Math.sin(t * 4 + p.ph), rz = amp * 1.2 * Math.cos(t * sp * 0.9 + p.ph), s = 0.86;
      s *= back(seg(t, -0.6 + p.rnd * 0.4, -0.2 + p.rnd * 0.4));
      const base = second ? C.red : C.ivory; let col = base, k = 0, to = base;
      // ivory ducks spin over and come up red and wild
      const sw = seg(t, wildAt - 0.15 + p.rnd * 0.5, wildAt + 0.35 + p.rnd * 0.5); if (sw > 0 && sw < 1) { y += 1.3 * Math.sin(sw * Math.PI); rx += sw * 6.2832; } F.tint(i, sw > 0.5 ? C.red : C.ivory);
      const isRed = sw > 0.5 || second; if (second && sw <= 0.5) F.tint(i, C.ivory);
      const gi = G.indexOf(i), di = D.indexOf(i), L = smooth(seg(t, T.lesson + 0.1 + p.rnd * 0.35, T.lesson + 1.2 + p.rnd * 0.35)) * w;
      const prev = !second && t > wildAt - 0.15;
      if (gi >= 0 && t > tg - 0.12 + gi * 0.035 && !prev) { const u = seg(t, tg - 0.12 + gi * 0.035, tg + 0.5 + gi * 0.035); y += 2.1 * Math.sin(u * Math.PI) + 0.1; ry += u * 6.2832 * (u < 1 ? 1 : 0); F.tint(i, C.gold); s *= 1 + 0.42 * out(u);
        if (L > 0) { const [bx, bz] = barG(gi); x = lerp(x, bx, L); z = lerp(z, bz, L); ry = lerp(ry, 0.15 * Math.sin(t * 2 + gi), L); s = lerp(s, 1.0, L); rx *= 1 - 0.7 * L; rz *= 1 - 0.7 * L; }
        const cy = y + 0.95 * s, f = 0.36 * s; crowns.put(cr++, x + Math.sin(ry) * f, cy + 0.07, z + Math.cos(ry) * f, 0.1, ry, 0, s * 1.05); }
      else if (di >= 0 && t > td - 0.1 + di * 0.03 && !prev) { const u = smooth(seg(t, td - 0.1 + di * 0.03, td + 0.55 + di * 0.03)); rz = lerp(rz, Math.PI + 0.25 * Math.sin(p.ph), u); rx *= 1 - u; y = lerp(y, 0.1, u) + 0.5 * Math.sin(u * Math.PI) + 0.02 * Math.sin(t * 2 + p.ph) * u; F.tint(i, isRed ? C.red : C.ivory, '#6f7480', u); s *= 1 + 0.18 * u;
        if (L > 0) { const [bx, bz] = barS(di); x = lerp(x, bx, L); z = lerp(z, bz, L); ry = lerp(ry, 0, L); s = lerp(s, 1.0, L); } }
      else if (L > 0 && gi < 0 && di < 0) s *= 1 - L; // the rest dive under
      F.put(i, x, y, z, rx, ry, rz, s);
    }
    for (; cr < 12; cr++) crowns.put(cr, 0, -40, 0); F.flush(); crowns.flush(); cam(t);
  };
}, beats, words);
