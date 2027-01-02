// Characters used in more than one place.
import { THREE, C, mesh, box, ball, drum, lathe, group, paint, goldPaint, Eyes, windKey, canvasTex, Sign } from './kit.js';
import { move, merge } from './toys.js';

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
// a tin monkey in a red fez, facing +z
export function monkey(to, at, s = 1, fur = '#a5673a') {
  const g = group(to, at), F = '#f3d2a2'; g.scale.setScalar(s); mesh(ball(0.5, 26, 18), fur, { to: g, at: [0, 0.62, 0], scale: [0.92, 1.12, 0.85] }); mesh(ball(0.36, 22, 16), F, { to: g, at: [0, 0.58, 0.2], scale: [0.85, 1.08, 0.75], ink: 3 });
  for (const q of [-1, 1]) mesh(ball(0.21, 16, 12), F, { to: g, at: [q * 0.3, 0.1, 0.25], scale: [0.85, 0.5, 1.35], ink: 3.5 });
  mesh(new THREE.TorusGeometry(0.42, 0.065, 10, 30, 4.4), fur, { to: g, at: [0.72, 0.62, -0.32], rot: [0, 0, 1.9], ink: 3.5 });
  const h = group(g, [0, 1.55, 0.06]); mesh(ball(0.56, 30, 22), fur, { to: h, scale: [1.02, 0.94, 0.9] });
  for (const q of [-1, 1]) { mesh(drum(0.25, 0.14, 0.05, 26), fur, { to: h, at: [q * 0.62, 0.02, -0.02], rot: [Math.PI / 2, 0, 0] }); mesh(drum(0.15, 0.06, 0.02, 22), F, { to: h, at: [q * 0.62, 0.02, 0.06], rot: [Math.PI / 2, 0, 0], ink: 0 }); mesh(ball(0.25, 20, 14), F, { to: h, at: [q * 0.17, 0.1, 0.36], scale: [0.95, 1.1, 0.6], ink: 3 }); }
  mesh(ball(0.33, 24, 16), F, { to: h, at: [0, -0.2, 0.36], scale: [1.18, 0.8, 0.85], ink: 3 }); mesh(ball(0.06, 12, 8), C.ink, { to: h, at: [0, -0.06, 0.63], scale: [1.4, 0.8, 0.7], ink: 0 }); mesh(new THREE.TorusGeometry(0.17, 0.024, 8, 22, Math.PI), C.ink, { to: h, at: [0, -0.18, 0.62], rot: [0.25, 0, Math.PI], ink: 0 });
  const fez = group(h, [0.06, 0.5, -0.02]); fez.rotation.z = -0.14; mesh(drum(0.29, 0.36, 0.05, 28, 0.22), C.red, { to: fez, at: [0, 0.12, 0] }); mesh(ball(0.05, 10, 8), C.gold, { to: fez, at: [0, 0.32, 0], ink: 2.5 }); mesh(drum(0.03, 0.26, 0.01, 8), C.gold, { to: fez, at: [0.22, 0.2, 0.08], ink: 2.5 });
  const eyes = new Eyes(h, [0, 0.13, 0.5], 0.36, 0.145, fur);
  const arms = [-1, 1].map(q => { const a = group(g, [q * 0.44, 0.95, 0.05]); mesh(drum(0.12, 0.62, 0.05, 16), fur, { to: a, at: [0, -0.3, 0], ink: 3.5 }); mesh(ball(0.16, 14, 10), F, { to: a, at: [0, -0.64, 0], ink: 3.5 }); return a; });
  return { g, h, fez, eyes, arms };
}
// the same monkey as one-piece toys, for a crowd
export function monkeyParts() {
  const fur = merge([move(ball(0.5, 14, 10), 0, 0.62, 0, 0, 0, 0, 0.92, 1.12, 0.85), move(ball(0.56, 16, 11), 0, 1.55, 0.06, 0, 0, 0, 1.02, 0.94, 0.9), ...[-1, 1].flatMap(q => [move(drum(0.25, 0.14, 0.05, 14), q * 0.62, 1.57, 0.04, Math.PI / 2), move(drum(0.12, 0.6, 0.04, 8), q * 0.62, 0.78, 0.12, -0.5, 0, q * 0.5)])]);
  const face = merge([move(ball(0.36, 12, 8), 0, 0.58, 0.2, 0, 0, 0, 0.85, 1.08, 0.75), move(ball(0.33, 12, 8), 0, 1.35, 0.42, 0, 0, 0, 1.18, 0.8, 0.85), ...[-1, 1].map(q => move(ball(0.25, 12, 8), q * 0.17, 1.65, 0.42, 0, 0, 0, 0.95, 1.1, 0.6)), ...[-1, 1].map(q => move(ball(0.21, 10, 6), q * 0.3, 0.1, 0.25, 0, 0, 0, 0.85, 0.5, 1.35))]);
  const eye = merge([-1, 1].map(q => move(ball(0.085, 8, 6), q * 0.17, 1.67, 0.56))); const fez = move(drum(0.29, 0.36, 0.05, 14, 0.22), 0.08, 2.15, 0.04, 0, 0, -0.14);
  return [{ geo: fur, tint: true, ink: 2.5 }, { geo: face, color: '#f3d2a2', ink: 2 }, { geo: eye, color: C.ink, ink: 0 }, { geo: fez, color: C.red, ink: 2.5 }];
}
// a wind-up mouse, facing +z
export function mouse(to, at, s = 1, col = '#9aa4b8') {
  const g = group(to, at); g.scale.setScalar(s); mesh(ball(0.5, 26, 18), col, { to: g, at: [0, 0.46, -0.1], scale: [0.82, 0.82, 1.2] }); const h = group(g, [0, 0.62, 0.52]); mesh(ball(0.36, 24, 18), col, { to: h, scale: [1, 0.92, 1.15] }); mesh(ball(0.1, 14, 10), C.red, { to: h, at: [0, -0.02, 0.46], ink: 3 });
  for (const q of [-1, 1]) { mesh(drum(0.27, 0.09, 0.03, 26), col, { to: h, at: [q * 0.3, 0.34, -0.1], rot: [Math.PI / 2, 0, 0], ink: 3.5 }); mesh(drum(0.18, 0.04, 0.015, 22), '#f2a7a0', { to: h, at: [q * 0.3, 0.34, -0.04], rot: [Math.PI / 2, 0, 0], ink: 0 }); mesh(ball(0.13, 12, 8), '#f2a7a0', { to: g, at: [q * 0.24, 0.08, 0.3], scale: [0.9, 0.6, 1.4], ink: 3 }); for (const k of [-1, 0, 1]) mesh(drum(0.012, 0.34, 0.004, 6), C.ink, { to: h, at: [q * 0.26, -0.06 + k * 0.06, 0.36], rot: [0, 0, Math.PI / 2 + q * k * 0.25], ink: 0 }); }
  const tail = mesh(new THREE.TorusGeometry(0.5, 0.045, 8, 26, 2.4), '#f2a7a0', { to: g, at: [0, 0.6, -1.0], rot: [0, Math.PI / 2, 2.6], ink: 3 }); const eyes = new Eyes(h, [0, 0.14, 0.33], 0.3, 0.125, col), key = windKey(g, [0, 0.82, -0.2], [-0.25, 0, 0], C.gold, 0.95); return { g, h, eyes, tail, key };
}
// a snail with a painted shell, facing +z
export function snail(to, at, s = 1) {
  const g = group(to, at), S = '#8fc46a'; g.scale.setScalar(s); mesh(ball(0.5, 26, 16), S, { to: g, at: [0, 0.16, 0.05], scale: [0.72, 0.36, 2.2] }); mesh(ball(0.34, 22, 16), S, { to: g, at: [0, 0.52, 0.98], scale: [0.9, 1.35, 0.85] }); mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 20, Math.PI), C.ink, { to: g, at: [0, 0.6, 1.25], rot: [0.1, 0, Math.PI], ink: 0 });
  const shell = group(g, [0, 0.95, -0.12]); mesh(drum(0.8, 0.62, 0.2, 44), C.red, { to: shell, rot: [0, 0, Math.PI / 2] }); const sp = canvasTex(512, 512, (x, w) => { x.fillStyle = C.gold; x.fillRect(0, 0, w, w); x.strokeStyle = C.ink; x.lineWidth = 26; x.lineCap = 'round'; x.beginPath(); for (let a = 0; a < 17; a += 0.1) { const r = 10 + a * 13.5; x[a ? 'lineTo' : 'moveTo'](w / 2 + r * Math.cos(a), w / 2 + r * Math.sin(a)); } x.stroke(); });
  for (const q of [-1, 1]) { const f = new THREE.Mesh(new THREE.CircleGeometry(0.58, 36), new THREE.MeshStandardMaterial({ map: sp, roughness: 0.4 })); f.rotation.y = (q * Math.PI) / 2; f.position.x = q * 0.315; shell.add(f); }
  const st = group(g, [0, 0.95, 1.02]); for (const q of [-1, 1]) mesh(drum(0.05, 0.5, 0.02, 12), S, { to: st, at: [q * 0.2, 0.16, 0], rot: [0, 0, -q * 0.2], ink: 3 }); const eyes = new Eyes(st, [0, 0.5, 0.05], 0.52, 0.2, S); return { g, shell, st, eyes };
}
// the one who just holds: a sleepy tin turtle, facing +z
export function turtle(to, at, s = 1) {
  const g = group(to, at); g.scale.setScalar(s); mesh(lathe([[0, 0.62], [0.3, 0.56], [0.58, 0.32], [0.7, 0.06], [0.74, 0], [0, 0]]), '#3f8f5a', { to: g }); mesh(drum(0.78, 0.12, 0.05), C.gold, { to: g, at: [0, 0.04, 0] }); const h = group(g, [0, 0.2, 0.85]); mesh(ball(0.27), '#8fc46a', { to: h });
  for (const q of [-1, 1]) mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 16, Math.PI), C.ink, { to: h, at: [q * 0.12, 0.05, 0.23], rot: [0, 0, Math.PI], ink: 0 }); const key = windKey(g, [0, 0.55, -0.15], [-0.35, 0, 0], C.red, 0.85); return { g, h, key };
}
// a coin that thinks it is funny
export function jokeCoin(to, at, s = 1) {
  const g = group(to, at); g.scale.setScalar(s); mesh(drum(1, 0.24, 0.07, 56), goldPaint(), { to: g, rot: [Math.PI / 2, 0, 0] }); mesh(new THREE.TorusGeometry(0.84, 0.035, 10, 56), C.red, { to: g, at: [0, 0, 0.12], ink: 0 }); const eyes = new Eyes(g, [0, 0.24, 0.15], 0.66, 0.25, C.gold); mesh(ball(0.16, 18, 14), C.red, { to: g, at: [0, -0.06, 0.24], ink: 3 });
  mesh(new THREE.TorusGeometry(0.42, 0.05, 10, 30, Math.PI), C.ink, { to: g, at: [0, -0.2, 0.14], rot: [0, 0, Math.PI], ink: 0 }); mesh(box(0.26, 0.24, 0.08, 0.06), '#f2a7a0', { to: g, at: [0.08, -0.66, 0.15], ink: 2.5 });
  const hat = group(g, [0.18, 0.98, 0]); hat.rotation.z = -0.2; mesh(new THREE.ConeGeometry(0.36, 0.85, 26), C.blue, { to: hat, at: [0, 0.36, 0] }); mesh(ball(0.13, 14, 10), C.ivory, { to: hat, at: [0, 0.82, 0], ink: 3 }); for (const [y, r] of [[0.1, 0.33], [0.36, 0.22]]) mesh(new THREE.TorusGeometry(r, 0.035, 8, 28), C.gold, { to: hat, at: [0, y, 0], rot: [Math.PI / 2, 0, 0], ink: 0 }); return { g, eyes, hat };
}
export const jokeParts = () => [{ geo: move(drum(1, 0.26, 0.08, 26), 0, 0, 0, Math.PI / 2), tint: true, ink: 2.5 }, { geo: merge([-1, 1].map(q => move(drum(0.25, 0.08, 0.02, 16), q * 0.33, 0.24, 0.16, Math.PI / 2))), color: C.ivory, ink: 2 }, { geo: merge([...[-1, 1].map(q => move(ball(0.12, 8, 6), q * 0.33, 0.24, 0.2)), move(new THREE.TorusGeometry(0.42, 0.055, 6, 18, Math.PI), 0, -0.2, 0.14, 0, 0, Math.PI)]), color: C.ink, ink: 0 }, { geo: move(ball(0.17, 10, 8), 0, -0.04, 0.24), color: C.red, ink: 2 }];
export const appleParts = () => [{ geo: merge([move(ball(0.5, 14, 10), 0, 0, 0, 0, 0, 0, 1, 0.92, 1)]), tint: true, ink: 2.2 }, { geo: move(drum(0.05, 0.26, 0.01, 6), 0.02, 0.52, 0, 0, 0, -0.2), color: C.ink, ink: 0 }, { geo: move(ball(0.16, 8, 6), 0.18, 0.56, 0, 0, 0, 0.5, 1.4, 0.4, 0.8), color: '#4a9a5c', ink: 1.5 }];
// an envelope with a red seal, flat to the camera
export const letterParts = () => [{ geo: box(1.5, 1, 0.12, 0.05), tint: true, ink: 2.5 }, { geo: merge([-1, 1].map(q => move(box(0.95, 0.05, 0.03, 0.01), q * 0.36, 0.2, 0.07, 0, 0, q * 0.62))), color: C.ink, ink: 0 }, { geo: move(drum(0.17, 0.07, 0.02, 16), 0, -0.04, 0.08, Math.PI / 2), color: C.red, ink: 2 }];
export function crown(to, at, s = 1) { const g = group(to, at); g.scale.setScalar(s); mesh(drum(0.36, 0.2, 0.04, 26), goldPaint(), { to: g }); for (let i = 0; i < 6; i++) { const a = i * 1.0472; mesh(new THREE.ConeGeometry(0.12, 0.36, 10), goldPaint(), { to: g, at: [Math.cos(a) * 0.27, 0.24, Math.sin(a) * 0.27], ink: 3 }); } return g; }
// the night shift: a round tin owl, facing +z
export function owl(to, at, s = 1) {
  const g = group(to, at), F = '#7a5aa6', L = '#cbb6e8'; g.scale.setScalar(s); mesh(ball(0.72, 30, 22), F, { to: g, at: [0, 0.8, 0], scale: [0.95, 1.15, 0.85] }); mesh(ball(0.5, 24, 18), L, { to: g, at: [0, 0.62, 0.3], scale: [0.9, 1.05, 0.75], ink: 3 });
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - (r % 2); k++) mesh(ball(0.07, 10, 8), F, { to: g, at: [(k - (2 - (r % 2)) / 2) * 0.24, 0.42 + r * 0.2, 0.67 - Math.abs(r - 1) * 0.02], scale: [1.2, 0.7, 0.5], ink: 0 });
  for (const q of [-1, 1]) for (const k of [-1, 0, 1]) mesh(ball(0.09, 10, 8), C.gold, { to: g, at: [q * 0.26 + k * 0.1, 0.04, 0.42], scale: [0.7, 0.6, 1.5], ink: 2.5 });
  const h = group(g, [0, 1.62, 0.04]); mesh(ball(0.62, 30, 22), F, { to: h, scale: [1.12, 0.84, 0.9] }); for (const q of [-1, 1]) { mesh(new THREE.ConeGeometry(0.17, 0.46, 14), F, { to: h, at: [q * 0.46, 0.5, 0], rot: [0, 0, -q * 0.5] }); mesh(drum(0.36, 0.1, 0.04, 30), L, { to: h, at: [q * 0.29, 0.02, 0.5], rot: [Math.PI / 2, 0, 0], ink: 3 }); }
  mesh(new THREE.ConeGeometry(0.11, 0.3, 12), C.gold, { to: h, at: [0, -0.16, 0.66], rot: [Math.PI - 0.25, 0, 0], ink: 3 }); const eyes = new Eyes(h, [0, 0.03, 0.57], 0.58, 0.25, F);
  const arms = [-1, 1].map(q => { const a = group(g, [q * 0.62, 1.12, 0]); mesh(ball(0.36, 20, 14), F, { to: a, at: [q * 0.05, -0.36, 0], scale: [0.36, 1.25, 0.8] }); return a; }); const key = windKey(g, [0.0, 1.0, -0.62], [-1.5, 0, 0], C.red, 1); return { g, h, eyes, arms, key };
}
// a duck with a face, facing +z
export function duck(to, at, s = 1, col = C.ivory) {
  const g = group(to, at); g.scale.setScalar(s); mesh(ball(0.62, 30, 22), col, { to: g, at: [0, 0.62, -0.08], scale: [0.9, 0.78, 1.15] }); mesh(ball(0.24, 16, 12), col, { to: g, at: [0, 0.86, -0.76], scale: [0.9, 0.7, 1.3], rot: [-0.6, 0, 0] });
  for (const q of [-1, 1]) { mesh(drum(0.055, 0.26, 0.01, 10), '#e8641b', { to: g, at: [q * 0.24, 0.14, 0], ink: 2.5 }); mesh(ball(0.2, 14, 10), '#e8641b', { to: g, at: [q * 0.25, 0.04, 0.1], scale: [0.95, 0.3, 1.3], ink: 3 }); }
  const arms = [-1, 1].map(q => { const a = group(g, [q * 0.52, 0.78, 0.02]); mesh(ball(0.34, 20, 14), col, { to: a, at: [q * 0.05, -0.12, -0.12], scale: [0.35, 0.75, 1.1] }); return a; });
  const h = group(g, [0, 1.42, 0.3]); mesh(ball(0.5, 30, 22), col, { to: h }); mesh(ball(0.24, 20, 14), '#e8641b', { to: h, at: [0, -0.12, 0.52], scale: [1.25, 0.42, 1.1], ink: 3 }); const eyes = new Eyes(h, [0, 0.14, 0.43], 0.4, 0.165, col); const key = windKey(g, [0, 1.0, -0.4], [-0.5, 0, 0], C.blue, 0.95); return { g, h, eyes, arms, key };
}
// the trading robot, facing +z. Its chest has a small screen
export function tinBot(to, at, s = 1) {
  const g = group(to, at); g.scale.setScalar(s); for (const q of [-1, 1]) { mesh(drum(0.16, 0.5, 0.05, 18), C.ivory, { to: g, at: [q * 0.36, 0.34, 0], ink: 3.5 }); mesh(box(0.5, 0.22, 0.72, 0.09), C.blue, { to: g, at: [q * 0.38, 0.11, 0.08] }); }
  mesh(box(1.5, 1.25, 1.0, 0.16), C.red, { to: g, at: [0, 1.16, 0] }); for (const x of [-0.62, 0.62]) for (const y of [0.68, 1.64]) mesh(ball(0.05, 10, 8), goldPaint(), { to: g, at: [x, y, 0.5], ink: 2 });
  mesh(drum(0.26, 0.2, 0.05), C.ivory, { to: g, at: [0, 1.86, 0] }); const h = group(g, [0, 2.45, 0]); mesh(box(1.56, 1.04, 1.1, 0.24), C.gold, { to: h }); const eyes = new Eyes(h, [0, 0.14, 0.58], 0.62, 0.24, C.gold); mesh(box(0.74, 0.17, 0.1, 0.07), C.ink, { to: h, at: [0, -0.3, 0.55], ink: 2.5 }); for (let k = 0; k < 4; k++) mesh(box(0.1, 0.1, 0.05, 0.02), C.ivory, { to: h, at: [(k - 1.5) * 0.15, -0.3, 0.6], ink: 0 });
  for (const q of [-1, 1]) mesh(drum(0.19, 0.16, 0.05), C.red, { to: h, at: [q * 0.83, 0.02, 0], rot: [0, 0, Math.PI / 2] }); mesh(drum(0.04, 0.34, 0.01, 10), C.ink, { to: h, at: [0, 0.66, 0], ink: 0 }); const lamp = mesh(ball(0.12, 18, 14), new THREE.MeshStandardMaterial({ color: '#ffefc0', emissive: '#ff5a2a', emissiveIntensity: 0.3 }), { to: h, at: [0, 0.86, 0], ink: 3 });
  const arms = [-1, 1].map(q => { const a = group(g, [q * 0.86, 1.6, 0]); mesh(ball(0.2), C.gold, { to: a }); mesh(drum(0.1, 0.84, 0.03, 18), C.ivory, { to: a, at: [0, -0.48, 0], ink: 3.5 }); mesh(ball(0.18), C.red, { to: a, at: [0, -0.96, 0] }); return a; }); const key = windKey(g, [0, 1.3, -0.5], [-1.5, 0, 0], C.blue, 1.2); return { g, h, eyes, arms, lamp, key };
}
// a big red button that can open like a mouth. open 0..1
export function redButton(to, at, s = 1) {
  const g = group(to, at); g.scale.setScalar(s); mesh(box(2.5, 0.5, 2.3, 0.16), C.gold, { to: g, at: [0, 0.25, 0] }); mesh(drum(1.02, 0.26, 0.06, 48), C.ink, { to: g, at: [0, 0.6, 0], ink: 0 }); mesh(drum(0.94, 0.3, 0.05, 48), C.red, { to: g, at: [0, 0.78, 0] }); mesh(drum(0.82, 0.05, 0.02, 40), '#5a1010', { to: g, at: [0, 0.94, 0], ink: 0 });
  const teeth = group(g); for (let i = 0; i < 7; i++) { const a = -0.95 + (i / 6) * 1.9; mesh(new THREE.ConeGeometry(0.1, 0.24, 10), C.ivory, { to: teeth, at: [Math.sin(a) * 0.82, 1.02, Math.cos(a) * 0.82], ink: 2.5 }); }
  const lid = group(g, [0, 0.96, -0.9]); mesh(lathe([[0, 0.62], [0.36, 0.57], [0.66, 0.4], [0.86, 0.16], [0.94, 0], [0, 0]], 48), C.red, { to: lid, at: [0, 0, 0.9] }); const eyes = new Eyes(lid, [0, 0.42, 1.62], 0.52, 0.2, C.red); eyes.g.rotation.x = -0.45;
  const top = group(lid); for (let i = 0; i < 6; i++) { const a = -0.8 + (i / 5) * 1.6; mesh(new THREE.ConeGeometry(0.09, 0.22, 10), C.ivory, { to: top, at: [Math.sin(a) * 0.82, -0.08, 0.9 + Math.cos(a) * 0.82], rot: [Math.PI, 0, 0], ink: 2.5 }); }
  return { g, lid, eyes, pose(open, press = 0) { lid.rotation.x = -0.95 * open; lid.position.y = 0.96 - 0.2 * press * (1 - open); teeth.visible = top.visible = open > 0.03; } };
}
// a rain cloud with its own drops
export function rainCloud(to, at, s = 1, col = '#7f8ba3') { const g = group(to, at); g.scale.setScalar(s); for (const [x, y, r] of [[-0.75, 0, 0.45], [-0.2, 0.22, 0.6], [0.45, 0.12, 0.52], [0.95, -0.05, 0.36], [0.1, -0.12, 0.5]]) mesh(ball(r, 24, 18), col, { to: g, at: [x, y, 0], scale: [1, 0.85, 0.8] }); const drops = Array.from({ length: 9 }, (_, i) => mesh(ball(0.07, 10, 8), '#4f8fd8', { to: g, scale: [0.7, 1.7, 0.7], ink: 2.5 })); return { g, rain(t, k) { drops.forEach((d, i) => { const u = (t * 1.5 + i * 0.377) % 1; d.visible = k > 0.05; d.position.set(-0.8 + (i % 5) * 0.42, -0.45 - u * 1.9, (i % 3) * 0.3 - 0.3); d.scale.set(0.7 * k, 1.7 * k * (1 - 0.5 * u), 0.7 * k); }); } }; }
// a miner mole in a yellow helmet, facing +z
export function mole(to, at, s = 1) {
  const g = group(to, at), F = '#6a5570', P = '#f2a7a0'; g.scale.setScalar(s); mesh(ball(0.62, 30, 22), F, { to: g, at: [0, 0.62, 0], scale: [0.98, 1.05, 0.88] }); mesh(ball(0.42, 22, 16), '#a893ae', { to: g, at: [0, 0.5, 0.28], scale: [0.9, 1.05, 0.75], ink: 3 });
  const h = group(g, [0, 1.42, 0.08]); mesh(ball(0.55, 30, 22), F, { to: h, scale: [1.08, 0.92, 0.95] }); mesh(ball(0.27, 22, 16), '#a893ae', { to: h, at: [0, -0.16, 0.48], scale: [1.1, 0.8, 1], ink: 3 }); mesh(ball(0.13, 16, 12), P, { to: h, at: [0, -0.08, 0.75], ink: 3 }); for (const q of [-1, 1]) mesh(box(0.09, 0.13, 0.05, 0.02), C.ivory, { to: h, at: [q * 0.05, -0.36, 0.68], ink: 2 });
  mesh(lathe([[0, 0.5], [0.3, 0.44], [0.5, 0.24], [0.56, 0.02], [0.68, 0], [0, 0]]), C.gold, { to: h, at: [0, 0.2, -0.02] }); const lamp = mesh(drum(0.17, 0.14, 0.04, 24), new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd45a', emissiveIntensity: 0.6 }), { to: h, at: [0, 0.44, 0.45], rot: [Math.PI / 2 - 0.3, 0, 0], ink: 3 });
  const eyes = new Eyes(h, [0, 0.08, 0.47], 0.46, 0.17, F); const arms = [-1, 1].map(q => { const a = group(g, [q * 0.55, 0.95, 0.1]); mesh(drum(0.13, 0.5, 0.05, 16), F, { to: a, at: [0, -0.24, 0], ink: 3.5 }); mesh(ball(0.2, 16, 12), P, { to: a, at: [0, -0.56, 0.04], scale: [1.15, 0.9, 0.7], ink: 3.5 }); return a; }); return { g, h, eyes, arms, lamp };
}
// a hot-air balloon with an open basket; the value sign hangs on the front. rider sits at y 0.35
export function balloon(to, a, b) {
  const g = group(to), sk = canvasTex(1024, 256, (x, w, h) => { for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect((i * w) / 12, 0, w / 12 + 1, h); } });
  const bag = group(g, [0, 3.0, 0]); mesh(ball(1.18, 44, 30), new THREE.MeshStandardMaterial({ map: sk, roughness: 0.36, metalness: 0.08 }), { to: bag, scale: [1, 1.04, 1] }); mesh(lathe([[0.42, -1.5], [0.46, -1.42], [0.78, -0.92], [0.6, -0.92], [0.36, -1.42]], 36), C.gold, { to: bag });
  for (const x of [-1, 1]) for (const z of [-1, 1]) mesh(drum(0.03, 1.25, 0.01, 8), C.ink, { to: g, at: [x * 0.52, 1.1, z * 0.4], rot: [z * 0.05, 0, x * 0.07], ink: 0 });
  mesh(box(1.45, 0.62, 1.15, 0.14), '#b9713a', { to: g, at: [0, 0.31, 0] }); mesh(box(1.58, 0.14, 1.28, 0.06), C.gold, { to: g, at: [0, 0.64, 0] }); for (let i = 0; i < 4; i++) mesh(box(0.05, 0.5, 0.04, 0.02), '#8d5226', { to: g, at: [(i - 1.5) * 0.36, 0.3, 0.58], ink: 0 });
  const fire = mesh(new THREE.ConeGeometry(0.17, 0.5, 16), new THREE.MeshStandardMaterial({ color: '#ffb02e', emissive: '#ff6a1a', emissiveIntensity: 0.9 }), { to: g, at: [0, 1.6, -0.35], ink: 3 }); return { g, bag, fire };
}
// a banknote with a face. Plain colours and a number, so it looks like no real note
export function note(to, at, num, col, dark, s = 1) {
  const g = group(to, at); g.scale.setScalar(s); const b = group(g, [0, 0.95, 0]); mesh(box(1.3, 1.62, 0.16, 0.07), col, { to: b });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.48), new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTex(464, 592, (x, w, h) => { x.fillStyle = col; x.fillRect(0, 0, w, h); x.strokeStyle = dark; x.lineWidth = 12; x.strokeRect(16, 16, w - 32, h - 32); x.lineWidth = 5; for (let i = 0; i < 9; i++) { x.beginPath(); for (let k = 0; k <= 60; k++) { const u = k / 60; x[k ? 'lineTo' : 'moveTo'](34 + u * (w - 68), h - 60 - i * 11 + 9 * Math.sin(u * 25 + i)); } x.stroke(); } x.fillStyle = dark; x.textAlign = 'center'; x.font = `400 ${num.length > 3 ? 150 : 185}px Bungee`; x.fillText(num, w / 2, h - 170); }) })); face.position.z = 0.086; b.add(face);
  const eyes = new Eyes(b, [0, 0.42, 0.1], 0.5, 0.2, col); const arms = [-1, 1].map(q => { const a = group(b, [q * 0.68, 0.05, 0]); mesh(drum(0.07, 0.5, 0.02, 12), dark, { to: a, at: [0, -0.24, 0], ink: 3 }); mesh(ball(0.12, 14, 10), C.ivory, { to: a, at: [0, -0.52, 0], ink: 3 }); return a; });
  const legs = [-1, 1].map(q => { const l = group(g, [q * 0.3, 0.16, 0]); mesh(drum(0.07, 0.24, 0.02, 12), dark, { to: l, ink: 3 }); mesh(ball(0.16, 14, 10), C.red, { to: l, at: [0, -0.1, 0.06], scale: [1, 0.55, 1.4], ink: 3 }); return l; }); return { g, b, eyes, arms, legs };
}
// a shredder with an appetite, mouth facing -x. open 0..1
export function shredder(to, at, s = 1) {
  const g = group(to, at); g.scale.setScalar(s); mesh(box(1.9, 1.5, 1.9, 0.18), C.red, { to: g, at: [0, 0.75, 0] }); mesh(box(1.5, 0.75, 0.12, 0.06), '#5a1010', { to: g, at: [0, 0.55, 0.94], ink: 3 }); const lid = group(g, [0.85, 1.62, 0]); mesh(box(1.95, 0.75, 1.95, 0.2), C.red, { to: lid, at: [-0.85, 0.38, 0] });
  for (let i = 0; i < 6; i++) { mesh(new THREE.ConeGeometry(0.13, 0.3, 4), C.ivory, { to: g, at: [-0.9 + i * 0.28, 1.6, 0.86], ink: 2.5 }); mesh(new THREE.ConeGeometry(0.13, 0.3, 4), C.ivory, { to: lid, at: [-1.72 + i * 0.28, -0.08, 0.86], rot: [Math.PI, 0, 0], ink: 2.5 }); } mesh(box(1.7, 0.1, 1.7, 0.04), '#3a0d0d', { to: g, at: [0, 1.52, 0], ink: 0 });
  const eyes = new Eyes(lid, [-0.95, 0.85, 0.75], 0.66, 0.27, C.red); for (const q of [-1, 1]) mesh(drum(0.09, 0.2, 0.03, 12), C.gold, { to: g, at: [0.95, 0.6 + q * 0.25, 0.5], rot: [0, 0, Math.PI / 2], ink: 3 }); return { g, lid, eyes, pose(o) { lid.rotation.z = -0.42 * o; } };
}
// a big stone wheel that used to be money, facing +z
export function stoneMoney(to, at, s = 1) {
  const g = group(to, at), S = '#cfc6b4'; g.scale.setScalar(s); mesh(lathe([[0.3, -0.24], [1.24, -0.24], [1.4, -0.12], [1.42, 0], [1.4, 0.12], [1.24, 0.24], [0.3, 0.24], [0.26, 0], [0.3, -0.24]], 48), new THREE.MeshStandardMaterial({ color: S, roughness: 0.85 }), { to: g, rot: [Math.PI / 2, 0, 0] }); for (const [r, w] of [[1.02, 0.035], [0.62, 0.03]]) mesh(new THREE.TorusGeometry(r, w, 8, 48), '#a89d88', { to: g, at: [0, 0, 0.24], ink: 0 });
  for (const [x, y, r] of [[-0.95, -0.55, 0.09], [1.0, 0.45, 0.07], [0.75, -0.8, 0.1], [-0.6, 0.98, 0.06]]) mesh(ball(r, 10, 8), '#a89d88', { to: g, at: [x, y, 0.22], scale: [1, 1, 0.4], ink: 0 }); const eyes = new Eyes(g, [0, 0.56, 0.29], 0.72, 0.25, S); mesh(new THREE.TorusGeometry(0.26, 0.045, 8, 22, Math.PI), C.ink, { to: g, at: [0, -0.5, 0.26], rot: [0, 0, Math.PI], ink: 0 }); return { g, eyes };
}
// clouds, a palm and a little fish
export function cloud(to, at, s = 1, col = '#ffffff') { const g = group(to, at); g.scale.setScalar(s); for (const [x, y, r] of [[-0.7, 0, 0.4], [-0.15, 0.2, 0.55], [0.5, 0.05, 0.45], [0, -0.1, 0.42]]) mesh(ball(r, 20, 14), col, { to: g, at: [x, y, 0], scale: [1, 0.8, 0.6], cast: false }); return g; }
export function palm(to, at, s = 1) { const g = group(to, at); g.scale.setScalar(s); for (let i = 0; i < 6; i++) mesh(drum(0.17 - i * 0.012, 0.42, 0.05, 16), i % 2 ? '#a5673a' : '#b9713a', { to: g, at: [0.035 * i * i, 0.2 + i * 0.38, 0], rot: [0, 0, -0.03 * i], ink: 3 }); const top = group(g, [0.95, 2.45, 0]); for (let i = 0; i < 7; i++) { const l = group(top); l.rotation.y = i * 0.9; mesh(ball(0.5, 16, 10), '#3f8f5a', { to: l, at: [0.55, 0.05, 0], scale: [1.35, 0.14, 0.42], rot: [0, 0, -0.35], ink: 3 }); } for (const [x, z] of [[-0.12, 0.2], [0.15, 0.18]]) mesh(ball(0.14, 14, 10), '#7a4a26', { to: top, at: [x, -0.14, z], ink: 3 }); return { g, top }; }
export function fish(to, col, s = 1) { const g = group(to); g.scale.setScalar(s); mesh(ball(0.32, 20, 14), col, { to: g, scale: [1.3, 0.85, 0.55], ink: 3 }); const tail = mesh(new THREE.ConeGeometry(0.24, 0.34, 4), col, { to: g, at: [-0.5, 0, 0], rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.35], ink: 3 }); mesh(ball(0.085, 12, 8), C.ivory, { to: g, at: [0.2, 0.08, 0.15], ink: 2 }); mesh(ball(0.045, 10, 8), C.ink, { to: g, at: [0.22, 0.08, 0.22], ink: 0 }); return { g, tail }; }
// a tin soda machine with a face, facing +z. No brand. Its mouth is the hatch, 0..1 open
export function sodaMachine(to, at, s = 1, col = C.blue) {
  const g = group(to, at); g.scale.setScalar(s); mesh(box(2.9, 3.9, 1.9, 0.22), col, { to: g, at: [0, 2.05, 0] }); mesh(box(3.08, 0.62, 2.06, 0.26), C.ivory, { to: g, at: [0, 4.05, 0] }); mesh(box(3.02, 0.24, 2.02, 0.08), C.gold, { to: g, at: [0, 0.12, 0] }); for (const q of [-1, 1]) mesh(box(0.14, 3.2, 0.1, 0.04), C.ivory, { to: g, at: [q * 1.3, 2.1, 0.95], ink: 3 });
  const eyes = new Eyes(g, [0, 3.2, 1.0], 0.82, 0.32, col); mesh(box(0.62, 0.86, 0.14, 0.07), C.gold, { to: g, at: [0.82, 2.16, 0.97] }); mesh(box(0.1, 0.5, 0.06, 0.02), C.ink, { to: g, at: [0.82, 2.18, 1.06], ink: 0 });
  mesh(box(1.72, 0.98, 0.12, 0.12), C.ink, { to: g, at: [0, 0.98, 0.93], ink: 0 }); mesh(box(1.9, 0.16, 0.5, 0.06), C.gold, { to: g, at: [0, 0.46, 1.1] }); const lid = group(g, [0, 1.52, 1.0]); mesh(box(1.86, 0.98, 0.1, 0.1), C.ivory, { to: lid, at: [0, -0.49, 0] }); mesh(box(0.7, 0.1, 0.12, 0.04), C.red, { to: lid, at: [0, -0.8, 0.06], ink: 2.5 });
  return { g, eyes, lid, open(k) { lid.rotation.x = -1.45 * k; } };
}
// a soda bottle about one unit tall. full(false) turns it into empty glass; o.face gives it eyes
export function sodaBottle(to, at, s = 1, o = {}) {
  const g = group(to, at), P = [[0, 0], [0.2, 0], [0.22, 0.05], [0.22, 0.52], [0.18, 0.64], [0.09, 0.78], [0.08, 0.93], [0, 0.93]]; g.scale.setScalar(s); const a = group(g), e = group(g); mesh(lathe(P, 28), '#e8641b', { to: a, ink: 3.5 }); mesh(drum(0.228, 0.2, 0.02, 28), C.ivory, { to: a, at: [0, 0.32, 0], ink: 0 }); mesh(drum(0.105, 0.08, 0.02, 18), C.gold, { to: a, at: [0, 0.95, 0], ink: 3 });
  mesh(lathe(P, 28), new THREE.MeshStandardMaterial({ color: '#d5edf0', roughness: 0.12, metalness: 0.05 }), { to: e, ink: 3.5 }); mesh(drum(0.05, 0.02, 0.005, 16), C.ink, { to: e, at: [0, 0.935, 0], ink: 0 }); if (!o.face) for (const x of [-0.12, 0.13]) mesh(box(0.025, 0.4, 0.02, 0.01), '#ffffff', { to: e, at: [x, 0.28, 0.185], ink: 0 });
  const eyes = o.face ? new Eyes(g, [0, 0.44, 0.2], 0.2, 0.085, '#d5edf0') : null; if (o.face) mesh(new THREE.TorusGeometry(0.055, 0.012, 8, 18, Math.PI), C.ink, { to: g, at: [0, 0.29, 0.222], rot: [0, 0, Math.PI], ink: 0 }); const r = { g, eyes, full(k) { a.visible = k; e.visible = !k; } }; r.full(!o.face); return r;
}
// a big coin with its value painted on, facing +z
export function bigCoin(to, at, txt, col, r = 0.5) {
  const g = group(to, at); mesh(drum(r, r * 0.26, r * 0.07, 48), paint(col, { metalness: 0.4, roughness: 0.32 }), { to: g, rot: [Math.PI / 2, 0, 0] }); mesh(new THREE.TorusGeometry(r * 0.84, r * 0.035, 8, 44), C.ink, { to: g, at: [0, 0, r * 0.13], ink: 0 });
  const f = new THREE.Mesh(new THREE.CircleGeometry(r * 0.8, 40), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.5, map: canvasTex(400, 400, x => { x.fillStyle = C.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `400 ${txt.length > 2 ? 150 : 210}px Bungee`; x.fillText(txt, 200, 212); }) })); f.position.z = r * 0.145; g.add(f); return { g };
}
// a credit card with a temper, facing +z. The plate shows what is still owed
export function debtCard(to, at, w, h, col) {
  const g = group(to, at); mesh(box(w, h, 0.28, 0.13), col, { to: g }); mesh(box(w * 0.94, h * 0.1, 0.04, 0.01), C.ink, { to: g, at: [0, h * 0.4, 0.14], ink: 0 }); mesh(box(0.24, 0.18, 0.05, 0.03), goldPaint(), { to: g, at: [-w * 0.36, h * 0.17, 0.15], ink: 2 });
  for (const q of [-1, 1]) mesh(ball(0.13, 14, 10), C.ink, { to: g, at: [q * w * 0.24, -h / 2 - 0.03, 0.08], scale: [1.2, 0.6, 1.3], ink: 0 }); const eyes = new Eyes(g, [0.06, h * 0.14, 0.17], h * 0.36, h * 0.155, col), plate = new Sign(g, w * 0.86, h * 0.44, { at: [0, -h * 0.25, 0.13], frame: C.ink }); return { g, eyes, plate, w, h };
}
// a party dress on a shop stand, facing +z. About 2.2 high, its hem at 0.25
export function dress(to, at, s = 1, col = C.red, dots = C.ivory) {
  const g = group(to, at); g.scale.setScalar(s); mesh(drum(0.42, 0.1, 0.04, 30), C.gold, { to: g, at: [0, 0.05, 0] }); mesh(drum(0.05, 0.4, 0.01, 12), C.gold, { to: g, at: [0, 0.25, 0], ink: 3 }); const b = group(g, [0, 0.25, 0]);
  mesh(lathe([[0, 0], [0.74, 0], [0.82, 0.05], [0.76, 0.18], [0.5, 0.68], [0.3, 1.0], [0.29, 1.08], [0.4, 1.36], [0.38, 1.52], [0.24, 1.6], [0, 1.6]]), col, { to: b }); mesh(new THREE.TorusGeometry(0.3, 0.06, 10, 34), C.gold, { to: b, at: [0, 1.04, 0], rot: [Math.PI / 2, 0, 0], ink: 3 }); mesh(new THREE.TorusGeometry(0.79, 0.05, 10, 44), dots, { to: b, at: [0, 0.06, 0], rot: [Math.PI / 2, 0, 0], ink: 3 });
  for (const q of [-1, 1]) mesh(ball(0.2, 18, 14), col, { to: b, at: [q * 0.42, 1.44, 0], scale: [1, 0.85, 1] }); for (const [y, r, n, o] of [[0.32, 0.7, 11, 0], [0.62, 0.54, 9, 0.35], [1.28, 0.38, 7, 0.1]]) for (let i = 0; i < n; i++) { const a = o + (i / n) * 6.2832; mesh(ball(0.055, 10, 8), dots, { to: b, at: [Math.sin(a) * r, y, Math.cos(a) * r], ink: 0, cast: false }); }
  mesh(drum(0.08, 0.2, 0.02, 14), C.gold, { to: b, at: [0, 1.68, 0], ink: 3 }); mesh(ball(0.12, 16, 12), goldPaint(), { to: b, at: [0, 1.84, 0], ink: 3 }); return { g, b };
}
// the number nine as a stage magician, facing +z. About 2.9 high with its hat
export function nine(to, at, s = 1, col = C.red) {
  const g = group(to, at), b = group(g); g.scale.setScalar(s); mesh(new THREE.TorusGeometry(0.62, 0.25, 18, 48), col, { to: b, at: [0, 1.62, 0] }); const path = new THREE.CatmullRomCurve3([[0.62, 1.62], [0.62, 1.15], [0.5, 0.72], [0.22, 0.38], [-0.16, 0.25]].map(p => new THREE.Vector3(p[0], p[1], 0)));
  mesh(new THREE.TubeGeometry(path, 40, 0.25, 18), col, { to: b }); mesh(ball(0.25, 18, 14), col, { to: b, at: [-0.16, 0.25, 0] }); mesh(drum(0.44, 0.16, 0.04, 34), C.ivory, { to: b, at: [0, 1.62, 0], rot: [Math.PI / 2, 0, 0], ink: 3 }); const eyes = new Eyes(b, [0, 1.72, 0.13], 0.42, 0.18, col); mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 22, Math.PI), C.ink, { to: b, at: [0, 1.5, 0.13], rot: [0, 0, Math.PI], ink: 0 });
  const hat = group(b, [0.1, 2.44, 0]); hat.rotation.z = -0.16; mesh(drum(0.58, 0.09, 0.03, 34), C.ink, { to: hat }); mesh(drum(0.36, 0.6, 0.05, 30, 0.42), C.ink, { to: hat, at: [0, 0.33, 0] }); mesh(drum(0.385, 0.13, 0.02, 30), C.gold, { to: hat, at: [0, 0.13, 0], ink: 0 }); return { g, b, eyes, hat };
}
