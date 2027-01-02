// Instanced toys: many copies of one toy built from several painted parts.
import { THREE, C, ink, paint, ball, drum, box, lathe } from './kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const move = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { const q = g.index ? g.toNonIndexed() : g.clone(); q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))); return q; };
export const merge = l => mergeGeometries(l.map(g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
export class Flock {
  // parts: [{geo, color, ink, tint}] ; tint:true parts take the per-toy colour
  constructor(to, n, parts) { this.n = n; this.d = new THREE.Object3D(); this.c = new THREE.Color(); this.c2 = new THREE.Color(); this.t = []; this.all = [];
    for (const p of parts) { const m = new THREE.InstancedMesh(p.geo, p.tint ? new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.32, metalness: 0.14 }) : paint(p.color), n); m.castShadow = true; m.receiveShadow = true; this.all.push(m); if (p.tint) this.t.push(m); if (p.ink !== 0) this.all.push(new THREE.InstancedMesh(p.geo, ink(p.ink || 3.5), n)); }
    for (const m of this.all) { m.frustumCulled = false; to.add(m); } for (let i = 0; i < n; i++) { this.tint(i, C.ivory); this.put(i, 0, -50, 0); } }
  put(i, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) { const d = this.d; d.position.set(x, y, z); d.rotation.set(rx, ry, rz, 'YXZ'); d.scale.setScalar(Math.max(0.0001, s)); d.updateMatrix(); for (const m of this.all) m.setMatrixAt(i, d.matrix); }
  tint(i, a, b, k = 0) { this.c.set(a); if (b) this.c.lerp(this.c2.set(b), k); for (const m of this.t) m.setColorAt(i, this.c); }
  flush() { for (const m of this.all) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
}
export function duckParts() {
  const body = merge([move(ball(0.5, 18, 12), 0, 0.1, 0, 0, 0, 0, 0.8, 0.62, 1.05), move(ball(0.2, 14, 10), 0, 0.28, -0.52, -0.6, 0, 0, 0.9, 0.7, 1.3)]);
  const head = move(ball(0.31, 18, 13), 0, 0.66, 0.34); const key = merge([move(drum(0.035, 0.26, 0.01, 10), 0, 0.5, -0.12), ...[-1, 1].map(s => move(new THREE.TorusGeometry(0.1, 0.038, 6, 12), s * 0.11, 0.68, -0.12))]);
  return [{ geo: body, tint: true, ink: 3 }, { geo: head, tint: true, ink: 3 }, { geo: move(ball(0.15, 12, 8), 0, 0.6, 0.66, 0, 0, 0, 1.15, 0.5, 1.1), color: '#e8641b', ink: 2.5 }, { geo: merge([-1, 1].map(s => move(ball(0.055, 8, 6), s * 0.165, 0.74, 0.585))), color: C.ink, ink: 0 }, { geo: key, color: C.blue, ink: 2.5 }, { geo: merge([-1, 1].flatMap(s => [move(drum(0.045, 0.34, 0.01, 8), s * 0.17, -0.32, -0.02), move(ball(0.15, 10, 6), s * 0.18, -0.5, 0.07, 0, 0, 0, 0.95, 0.3, 1.35)])), color: '#e8641b', ink: 2.5 }];
}
// A tower of coins that shows an amount: how many coins (a fraction makes the last one drop in)
export class Tower {
  constructor(CoinsClass, to, max, r = 0.52, th = 0.046, seed = 1) { this.c = new CoinsClass(to, max, r, th); this.max = max; this.th = th; this.seed = seed; }
  show(n, x, y, z, color, s = 1) { for (let i = 0; i < this.max; i++) { const k = Math.min(1, n - i); if (k <= 0) { this.c.hide(i); continue; } const a = Math.sin(i * 12.9 + this.seed) * 0.045, b = Math.cos(i * 7.3 + this.seed) * 0.045; this.c.put(i, x + a, y + (i + 0.5) * this.th + (1 - k) * 0.4, z + b, 0, i * 0.7, 0, color, s); } this.c.flush(); return y + n * this.th; }
}
