// Characters used in more than one place.
import { THREE, C, mesh, box, ball, drum, lathe, group, paint, goldPaint, Eyes, windKey } from './kit.js';

// a wind-up tin horse facing +z
export function horse(to, at, coat, mane, saddle, lidc) {
  const g = group(to, at), b = group(g, [0, 1.55, 0]), P = paint(coat), M = paint(mane);
  const trunk = mesh(ball(0.62, 30, 22), P, { to: b, scale: [0.82, 0.82, 1.35] }); mesh(ball(0.5, 24, 18), P, { to: b, at: [0, 0.08, -0.55], scale: [0.95, 0.95, 0.9] });
  const nk = group(b, [0, 0.3, 0.62]); mesh(drum(0.36, 1.15, 0.12, 26, 0.25), P, { to: nk, at: [0, 0.42, 0.18], rot: [0.42, 0, 0] });
  const hd = group(nk, [0, 1.0, 0.42]); mesh(box(0.62, 0.62, 0.72, 0.22), P, { to: hd }); mesh(box(0.54, 0.44, 0.62, 0.19), C.ivory, { to: hd, at: [0, -0.2, 0.52] });
  for (const s of [-1, 1]) { mesh(ball(0.045, 10, 8), C.ink, { to: hd, at: [s * 0.13, -0.13, 0.83], ink: 0 }); mesh(new THREE.ConeGeometry(0.11, 0.34, 14), P, { to: hd, at: [s * 0.2, 0.44, -0.1], rot: [0, 0, -s * 0.15], ink: 3.5 }); }
  const eyes = new Eyes(hd, [0, 0.18, 0.37], 0.42, 0.19, lidc || coat); for (let i = 0; i < 5; i++) mesh(ball(0.17, 14, 10), M, { to: nk, at: [0, 0.22 + i * 0.25, -0.2 + i * 0.1], ink: 3 }); mesh(ball(0.17, 14, 10), M, { to: hd, at: [0, 0.42, -0.12], ink: 3 });
  const tail = group(b, [0, 0.3, -0.98]); mesh(ball(0.2, 14, 10), M, { to: tail, at: [0, -0.35, -0.22], scale: [0.7, 2.4, 0.8], rot: [0.5, 0, 0], ink: 3.5 });
  mesh(drum(0.56, 0.62, 0.08, 30), saddle, { to: b, at: [0, 0.06, -0.08], rot: [Math.PI / 2, 0, 0], scale: [0.95, 1, 0.95] });
  const legs = [[-0.3, 0.5], [0.3, 0.5], [-0.3, -0.62], [0.3, -0.62]].map(([x, z]) => { const l = group(b, [x, -0.28, z]); mesh(drum(0.14, 0.62, 0.05, 16, 0.18), P, { to: l, at: [0, -0.28, 0], ink: 3.5 }); const k = group(l, [0, -0.55, 0]); mesh(drum(0.11, 0.6, 0.04, 16), P, { to: k, at: [0, -0.26, 0], ink: 3.5 }); mesh(drum(0.17, 0.2, 0.05, 16, 0.14), C.ink, { to: k, at: [0, -0.6, 0.02], ink: 0 }); return { l, k }; });
  const key = windKey(b, [0.5, 0.15, -0.55], [0, 0, -1.4], C.red, 1.1); b.userData.trunk = trunk;
  return { g, b, nk, hd, eyes, pose(t, sp, ph, a) { const w = t * sp + ph; b.position.y = 1.55 + a * 0.26 * Math.abs(Math.sin(w / 2)) + 0.015 * Math.sin(t * 3 + ph); b.rotation.x = -a * 0.14 * Math.sin(w); nk.rotation.x = a * 0.16 * Math.sin(w + 0.7) + 0.04 * Math.sin(t * 1.9 + ph); tail.rotation.x = -a * 0.7 + 0.12 * Math.sin(t * 4 + ph); tail.rotation.z = 0.2 * Math.sin(t * 2.6 + ph); legs.forEach(({ l, k }, i) => { const q = w + (i < 2 ? 0 : 2.6) + (i % 2) * 0.6; l.rotation.x = -a * 0.85 * Math.sin(q); k.rotation.x = a * 0.75 * (1 + Math.cos(q)) * 0.6; }); key.rotation.y = t * (2 + 5 * a); } };
}
// the boss: a round tin cat in a suit and tie
export function bossCat(to, at, s = 1) {
  const g = group(to, at), F = '#ef8f4a', D = '#c9622a'; g.scale.setScalar(s); mesh(lathe([[0, -0.75], [0.45, -0.72], [0.72, -0.45], [0.74, -0.1], [0.55, 0.35], [0.3, 0.52], [0, 0.54]]), C.ink, { to: g }); mesh(ball(0.5, 24, 18), C.ivory, { to: g, at: [0, -0.02, 0.33], scale: [0.6, 0.95, 0.82], ink: 3 });
  mesh(ball(0.12, 14, 10), C.red, { to: g, at: [0, 0.38, 0.62], ink: 2.5 }); mesh(new THREE.ConeGeometry(0.17, 0.68, 4), C.red, { to: g, at: [0, 0.02, 0.76], rot: [0.12, Math.PI / 4, 0], scale: [1, 1, 0.45], ink: 3 });
  const h = group(g, [0, 0.98, 0.05]); mesh(ball(0.62, 30, 22), F, { to: h, scale: [1.12, 0.9, 0.92] }); for (const q of [-1, 1]) { mesh(new THREE.ConeGeometry(0.24, 0.48, 18), F, { to: h, at: [q * 0.42, 0.58, 0], rot: [0, 0, -q * 0.38] }); mesh(new THREE.ConeGeometry(0.13, 0.3, 14), C.ivory, { to: h, at: [q * 0.42, 0.55, 0.14], rot: [0, 0, -q * 0.38], ink: 0 }); mesh(ball(0.2, 18, 14), C.ivory, { to: h, at: [q * 0.14, -0.22, 0.5], scale: [1, 0.78, 0.7], ink: 3 }); for (const k of [-1, 0, 1]) mesh(drum(0.018, 0.5, 0.005, 8), C.ink, { to: h, at: [q * 0.52, -0.2 + k * 0.09, 0.5], rot: [0, 0, Math.PI / 2 + q * k * 0.22], ink: 0 }); }
  mesh(ball(0.085, 14, 10), C.red, { to: h, at: [0, -0.1, 0.64], scale: [1.3, 0.85, 0.8], ink: 2.5 }); for (const k of [-1, 0, 1]) mesh(box(0.09, 0.26, 0.08, 0.035), D, { to: h, at: [k * 0.17, 0.47 - Math.abs(k) * 0.03, 0.3], rot: [-0.75, 0, 0], ink: 0 });
  const eyes = new Eyes(h, [0, 0.12, 0.52], 0.46, 0.18, F); 
  const arms = [-1, 1].map(q => { const a = group(g, [q * 0.62, 0.22, 0.08]); mesh(drum(0.14, 0.72, 0.05, 16), C.ink, { to: a, at: [0, -0.34, 0], ink: 3.5 }); mesh(ball(0.18, 16, 12), F, { to: a, at: [0, -0.76, 0], ink: 3.5 }); return a; });
  return { g, h, eyes, arms };
}
