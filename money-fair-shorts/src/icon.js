// The channel icon: one golden duck, crown on, key wound. Drawn once, square.
import { THREE, stage, C, mesh, ball, drum, lathe, group, paint, goldPaint, windKey, rays } from './kit.js';
const s = stage(document.getElementById('stage')), { scene, camera, aim } = s;
const wall = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshBasicMaterial({ map: rays('#2f9fb8', '#58bccb', 11, 0.5, 0.5), toneMapped: false })); wall.position.set(0, 0.4, -7); scene.add(wall);
const d = group(scene, [0, -1.0, 0]); d.rotation.y = -0.42; const G = '#f7b51c', I = 13;
mesh(ball(1.45, 48, 36), G, { to: d, at: [0, -0.35, -0.35], scale: [0.95, 0.78, 1.2], ink: I }); mesh(ball(0.5, 30, 22), G, { to: d, at: [0, 0.35, -1.95], scale: [0.9, 0.7, 1.3], rot: [-0.7, 0, 0], ink: I });
for (const q of [-1, 1]) mesh(ball(0.72, 30, 22), '#e89b12', { to: d, at: [q * 1.2, -0.25, -0.5], scale: [0.32, 0.62, 1.1], rot: [0.25, 0, 0], ink: 9 });
const h = group(d, [0, 1.35, 0.55]); h.rotation.z = 0.06; mesh(ball(1.12, 48, 36), G, { to: h, ink: I });
mesh(ball(0.5, 36, 24), '#e8641b', { to: h, at: [0, -0.22, 1.12], scale: [1.25, 0.42, 1.05], ink: 10 }); mesh(ball(0.42, 36, 24), '#c94f12', { to: h, at: [0, -0.4, 1.05], scale: [1.1, 0.3, 0.95], ink: 10 });
for (const q of [-1, 1]) { const e = group(h, [q * 0.45, 0.2, 0.93]); e.rotation.y = q * 0.42; mesh(ball(0.24, 26, 20), C.ink, { to: e, scale: [0.9, 1.15, 0.5], ink: 0 }); mesh(ball(0.085, 16, 12), paint('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.6 }), { to: e, at: [0.07, 0.1, 0.11], ink: 0 }); }
const c = group(h, [0, 0.98, -0.05]); c.rotation.z = -0.13; mesh(drum(0.72, 0.36, 0.06, 48, 0.78), C.red, { to: c, at: [0, 0.1, 0], ink: 10 });
for (let i = 0; i < 6; i++) { const a = i * 1.0472 + 1.5708 + 0.42, x = Math.cos(a) * 0.6, z = Math.sin(a) * 0.6; mesh(new THREE.ConeGeometry(0.36, 0.66, 26), C.red, { to: c, at: [x, 0.5, z], ink: 9 }); mesh(ball(0.13, 18, 14), C.ivory, { to: c, at: [x, 0.86, z], ink: 7 }); }
windKey(d, [0, 0.55, -1.1], [-0.75, 0, -0.25], C.blue, 2.5);
aim(0, 0, 0, 5); camera.fov = 19.5; camera.position.set(0, 0.9, 13); camera.lookAt(0.12, 0.62, 0); camera.updateProjectionMatrix(); s.r.render(scene, camera); window.__ready = true;
