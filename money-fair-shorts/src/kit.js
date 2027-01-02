// The tin-toy kit: paint, ink, signs, coins, faces and a keyed camera. Everything is a pure function of time.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
export { THREE };
export const C = { aqua: '#6cc5c8', mint: '#cfeee6', red: '#d4322c', gold: '#f4b223', blue: '#1d4e9e', ivory: '#fbf3df', ink: '#18223b', grey: '#77716c', wood: '#b9713a' };

// ---------- time helpers
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const smooth = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
export const out = x => 1 - Math.pow(1 - clamp(x), 3);
export const back = (x, k = 1.9) => { x = clamp(x) - 1; return 1 + (k + 1) * x * x * x + k * x * x; };
export const lerp = (a, b, k) => a + (b - a) * k;
export const pulse = (t, a, d = 0.35) => (t < a || t > a + d ? 0 : Math.sin(((t - a) / d) * Math.PI));
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let r = Math.imul(s ^ (s >>> 15), 1 | s); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }

// ---------- stage
export const RES = { value: new THREE.Vector2(1080, 1920) };
export function stage(canvas) {
  const w = canvas.width, h = canvas.height;
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(w, h, false); RES.value.set(w, h);
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(C.aqua);
  const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.42;
  scene.add(new THREE.HemisphereLight('#eafcff', '#c98a5a', 1.15));
  const sun = new THREE.DirectionalLight('#fff0d2', 2.5); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 120);
  return { r, scene, camera, sun, aim(x = 0, y = 2, z = 0, s = 7) { sun.position.set(x - 5, y + 9, z + 8); sun.target.position.set(x, y, z); sun.target.updateMatrixWorld(); const c = sun.shadow.camera; if (c.right !== s) { c.left = c.bottom = -s; c.right = c.top = s; c.near = 1; c.far = 34; c.updateProjectionMatrix(); } } };
}

// ---------- paint and ink
const paints = {};
export function paint(color, o = {}) { const k = color + JSON.stringify(o); return paints[k] ||= new THREE.MeshStandardMaterial({ color, roughness: 0.34, metalness: 0.12, ...o }); }
export const goldPaint = () => paint(C.gold, { metalness: 0.55, roughness: 0.3 });
const inks = {};
export function ink(px = 4.5) {
  return inks[px] ||= (() => {
    const m = new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.BackSide });
    m.onBeforeCompile = s => {
      s.uniforms.uRes = RES;
      s.vertexShader = 'uniform vec2 uRes;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec3 iN = normal;
        #ifdef USE_INSTANCING
          iN = mat3(instanceMatrix) * iN;
        #endif
        vec2 d2 = (projectionMatrix * vec4(normalMatrix * iN, 0.0)).xy; float l2 = length(d2);
        float px = ${px.toFixed(2)} * clamp(11.0 / max(gl_Position.w, 0.1), 0.35, 1.5) * uRes.y / 1920.0;
        if (l2 > 1e-5) gl_Position.xy += normalize(d2 * uRes) / uRes * 2.0 * px * gl_Position.w;`);
    };
    m.customProgramCacheKey = () => 'ink' + px; return m;
  })();
}
export function mesh(geo, mat, o = {}) {
  const m = new THREE.Mesh(geo, typeof mat === 'string' ? paint(mat) : mat); m.castShadow = o.cast ?? true; m.receiveShadow = o.receive ?? true;
  if (o.ink !== 0) { const e = new THREE.Mesh(geo, ink(o.ink || 4.5)); m.add(e); }
  if (o.at) m.position.set(...o.at); if (o.rot) m.rotation.set(...o.rot); if (o.scale) typeof o.scale === 'number' ? m.scale.setScalar(o.scale) : m.scale.set(...o.scale);
  if (o.to) o.to.add(m); return m;
}
export const box = (w, h, d, r = 0.08) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const ball = (r, a = 28, b = 20) => new THREE.SphereGeometry(r, a, b);
export const lathe = (pts, n = 40) => new THREE.LatheGeometry((pts[0][1] > pts.at(-1)[1] ? [...pts].reverse() : pts).map(p => new THREE.Vector2(...p)), n);
// a cylinder with softened rims, so the ink hull has no gaps
export function drum(r, h, bev = 0.05, n = 40, r2 = r) { bev = Math.min(bev, h / 2.01, r / 2, r2 / 2); const a = -h / 2, b = h / 2; return lathe([[0, a], [r - bev, a], [r - bev * 0.3, a + bev * 0.3], [r, a + bev], [r2, b - bev], [r2 - bev * 0.3, b - bev * 0.3], [r2 - bev, b], [0, b]], n); }
export function group(to, at) { const g = new THREE.Group(); if (at) g.position.set(...at); to?.add(g); return g; }

// ---------- painted textures and signs
export function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export function fitText(x, s, w, h, fam = 'Bungee', weight = 400) { let z = h; do { x.font = `${weight} ${z}px ${fam}`; z -= 2; } while (z > 8 && x.measureText(s).width > w); return z; }
export function rays(a, b, n = 18, cx = 0.5, cy = 0.55) { return canvasTex(1024, 1024, (x, w, h) => { x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = b; for (let i = 0; i < n; i++) { const p = (i / n) * 6.2832, q = ((i + 0.5) / n) * 6.2832; x.beginPath(); x.moveTo(w * cx, h * cy); x.lineTo(w * cx + 1600 * Math.cos(p), h * cy + 1600 * Math.sin(p)); x.lineTo(w * cx + 1600 * Math.cos(q), h * cy + 1600 * Math.sin(q)); x.fill(); } }); }
// An enamel sign. set('text') swaps the painted face; lines split on |
export class Sign {
  constructor(to, w, h, o = {}) {
    this.o = { bg: C.ivory, fg: C.ink, frame: C.red, ...o }; this.w = w; this.h = h; this.g = group(to, o.at); if (o.rot) this.g.rotation.set(...o.rot);
    mesh(box(w + 0.16, h + 0.16, 0.14, 0.07), this.o.frame, { to: this.g }); this.cache = {};
    this.face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 })); this.face.position.z = 0.075; this.face.receiveShadow = true; this.g.add(this.face); this.set(o.text || '');
  }
  set(text, fg = this.o.fg, bg = this.o.bg) {
    const k = text + fg + bg; if (this.k === k) return; this.k = k;
    this.face.material.map = this.cache[k] ||= canvasTex(Math.round(this.w * 300), Math.round(this.h * 300), (x, w, h) => {
      x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = fg; x.lineWidth = Math.min(w, h) * 0.022; const m = Math.min(w, h) * 0.06; x.strokeRect(m, m, w - 2 * m, h - 2 * m);
      const L = text.split('|'), W = L.map(s => (s.startsWith('~') ? 0.5 : 1)), tot = W.reduce((a, b) => a + b, 0), H = h - m * 3.4; let y = m * 1.7; x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
      L.forEach((s, i) => { const lh = (H * W[i]) / tot; s = s.replace(/^~/, ''); const z = fitText(x, s, w - m * 4.4, lh * 0.98); x.font = `400 ${z}px Bungee`; x.fillText(s, w / 2, y + lh / 2 + z * 0.04); y += lh; });
    });
    this.face.material.needsUpdate = true;
  }
}

// ---------- backdrops: painted wall, striped awning with scallops
export function booth(to, at = [0, 0, 0], a = C.aqua, b = '#83d2d2', o = {}) {
  const g = group(to, at); const wall = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshStandardMaterial({ map: rays(a, b, 20), roughness: 0.8 })); wall.position.set(0, 5, -4.2); wall.receiveShadow = true; g.add(wall);
  if (o.awning !== false) { const y = o.y ?? 8.2, n = 9, w = 1.15; for (let i = 0; i < n; i++) { const c = i % 2 ? C.ivory : C.red; const s = group(g, [(i - (n - 1) / 2) * w, y, -1.2]); s.rotation.x = 0.5; mesh(box(w, 3.4, 0.12, 0.03), c, { to: s, at: [0, 1.4, 0], ink: 3.5 }); const f = mesh(drum(w / 2, 0.12, 0.03, 28), c, { to: s, at: [0, -0.3, 0], rot: [Math.PI / 2, 0, 0], ink: 3.5 }); f.scale.z = 1.05; } }
  return g;
}
export function counter(to, at, w = 9, h = 3, d = 4.5, a = C.blue, b = C.ivory) {
  const g = group(to, at); mesh(box(w, 0.22, d, 0.09), C.gold, { to: g, at: [0, -0.11, 0] });
  const tex = canvasTex(1024, 256, (x, W, H) => { const n = 18; for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect((i * W) / n, 0, W / n + 1, H); } });
  mesh(box(w - 0.3, h, d - 0.3, 0.06), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }), { to: g, at: [0, -0.22 - h / 2, 0] }); return g;
}

// ---------- coins (instanced, inked)
export class Coins {
  constructor(to, n, r = 0.24, th = 0.075) {
    const geo = drum(r, th, th * 0.35, 26); this.n = n; this.m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#fff', metalness: 0.45, roughness: 0.32 }), n); this.e = new THREE.InstancedMesh(geo, ink(3), n);
    this.m.castShadow = true; this.m.receiveShadow = true; for (const k of [this.m, this.e]) { k.frustumCulled = false; to.add(k); } this.d = new THREE.Object3D(); this.c = new THREE.Color(); for (let i = 0; i < n; i++) this.hide(i); this.flush();
  }
  put(i, x, y, z, rx = 0, ry = 0, rz = 0, color = C.gold, s = 1) { const d = this.d; d.position.set(x, y, z); d.rotation.set(rx, ry, rz); d.scale.setScalar(s); d.updateMatrix(); this.m.setMatrixAt(i, d.matrix); this.e.setMatrixAt(i, d.matrix); this.m.setColorAt(i, this.c.set(color)); }
  tint(i, a, b, k) { this.m.setColorAt(i, this.c.set(a).lerp(T2.set(b), clamp(k))); }
  hide(i) { this.put(i, 0, -50, 0, 0, 0, 0, C.gold, 0.0001); }
  flush() { this.m.instanceMatrix.needsUpdate = this.e.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true; }
}
const T2 = new THREE.Color();

// ---------- a pair of tin eyes with lids and brows. mood: look [x,y], lid 0..1 (closed), brow angle, wide
export class Eyes {
  constructor(to, at, gap = 0.62, r = 0.27, lid = C.gold) {
    this.g = group(to, at); this.r = r; this.p = []; this.l = []; this.b = [];
    for (const s of [-1, 1]) { const e = group(this.g, [(s * gap) / 2, 0, 0]); mesh(drum(r, 0.1, 0.04, 30), C.ivory, { to: e, rot: [Math.PI / 2, 0, 0], ink: 4 });
      const p = group(e, [0, 0, 0.055]); mesh(drum(r * 0.5, 0.04, 0.015, 24), C.ink, { to: p, rot: [Math.PI / 2, 0, 0], ink: 0, cast: false }); mesh(ball(r * 0.13, 10, 8), paint('#ffffff'), { to: p, at: [r * 0.17, r * 0.18, 0.03], ink: 0, cast: false }); this.p.push(p);
      const l = mesh(box(r * 2.15, r * 2.15, 0.1, 0.05), lid, { to: e, ink: 3, at: [0, r * 2, 0.085] }); this.l.push(l);
      this.b.push(mesh(box(r * 1.7, r * 0.3, 0.1, 0.045), C.ink, { to: e, at: [0, r * 1.45, 0.14], ink: 0 })); }
  }
  pose(t, { look = [0, 0], lid = 0, brow = 0, lift = 0, seed = 1 } = {}) {
    const R = this.r, period = 2.7 + seed * 0.13, b = ((t + seed * 0.77) % period), blink = b < 0.14 ? Math.sin((b / 0.14) * Math.PI) : 0, L = Math.max(lid, blink);
    this.p.forEach(p => { p.position.x = look[0] * R * 0.42; p.position.y = look[1] * R * 0.42; });
    this.l.forEach(l => { l.visible = L > 0.02; l.scale.y = Math.max(0.02, L); l.position.y = R * 1.06 - R * 1.075 * L; });
    this.b.forEach((x, i) => { x.rotation.z = (i ? -1 : 1) * brow; x.position.y = R * (1.4 + lift); });
  }
}
export function windKey(to, at, rot, color = C.gold, s = 1) { const g = group(to, at); g.rotation.set(...rot); g.scale.setScalar(s); mesh(drum(0.06, 0.5, 0.02, 14), color, { to: g, at: [0, 0.25, 0] }); const k = group(g, [0, 0.56, 0]); for (const q of [-1, 1]) mesh(new THREE.TorusGeometry(0.17, 0.055, 12, 26), color, { to: k, at: [q * 0.2, 0.1, 0] }); return k; }

// ---------- camera: keys {t, p:[x,y,z], l:[x,y,z], f:fov, cut, d:glide seconds}. Every hold creeps in.
export function cameraRig(cam, keys, kicks = []) {
  return t => {
    let i = keys.length - 1; while (i > 0 && keys[i].t > t) i--; const k = keys[i], prev = keys[i - 1] || k, d = k.cut || !i ? 0 : k.d || 0.8, m = d ? smooth((t - k.t) / d) : 1;
    const hold = t - k.t, cr = 1 - Math.min(0.12, hold * (k.creep ?? 0.012)); const P = [0, 1, 2].map(j => lerp(prev.p[j], k.p[j], m)), L = [0, 1, 2].map(j => lerp(prev.l[j], k.l[j], m));
    const e = keys[i - 1] && d ? 1 - Math.min(0.12, (k.t - prev.t) * (prev.creep ?? 0.012)) : cr, z = lerp(e, cr, m); let sx = 0, sy = 0, ro = lerp(prev.r || 0, k.r || 0, m);
    for (const q of kicks) { const u = t - q.t; if (u >= 0 && u < 0.32) { const a = (q.a || 0.1) * Math.pow(1 - u / 0.32, 2) * (Math.floor(u * 30) % 2 ? -1 : 1); sy += a; sx += a * 0.4; } }
    cam.position.set(L[0] + (P[0] - L[0]) * z + sx, L[1] + (P[1] - L[1]) * z + sy, L[2] + (P[2] - L[2]) * z); cam.up.set(Math.sin(ro), Math.cos(ro), 0); cam.fov = lerp(prev.f || 34, k.f || 34, m); cam.updateProjectionMatrix(); cam.lookAt(L[0] + sx, L[1] + sy, L[2]);
  };
}
