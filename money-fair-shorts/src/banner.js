// The YouTube banner, 2560 x 1440. Phones show only the middle 1546 x 423, computers the full width of that strip, TVs everything.
import { THREE, stage, C, mesh, box, ball, drum, lathe, group, paint, goldPaint, Sign, Eyes, windKey, rays, Coins, rng } from './kit.js';
import { horse, bossCat } from './cast.js';
import { Flock, duckParts, move, merge } from './toys.js';
document.fonts.load('400 40px Bungee').then(() => {
  const s = stage(document.getElementById('stage')), { scene, camera, aim } = s, Y = 4.3; scene.background = new THREE.Color(C.aqua);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(44, 44), new THREE.MeshStandardMaterial({ map: rays(C.aqua, '#8ad7d7', 24, 0.5, 0.5), roughness: 0.85 })); wall.position.set(0, Y, -5); wall.receiveShadow = true; scene.add(wall);
  mesh(box(30, 0.5, 9, 0.1), C.gold, { to: scene, at: [0, -0.25, 0] });
  for (let i = -9; i <= 9; i++) { const c = i % 2 ? C.ivory : C.red, g = group(scene, [i * 1.15, 7.75, -1.4]); g.rotation.x = 0.5; mesh(box(1.15, 3.4, 0.12, 0.03), c, { to: g, at: [0, 1.4, 0], ink: 6 }); mesh(drum(0.575, 0.12, 0.03, 30), c, { to: g, at: [0, -0.3, 0], rot: [Math.PI / 2, 0, 0], ink: 6 }); }
  // the name, on two posts, with bulbs
  const sg = group(scene, [0, Y + 0.3, 0.6]); for (const x of [-2, 2]) mesh(drum(0.12, 5, 0.03, 18), goldPaint(), { to: sg, at: [x, -2.5, -0.2], ink: 6 }); new Sign(sg, 4.75, 1.7, { text: '~THE|MONEY FAIR', frame: C.red });
  const bulb = new THREE.MeshStandardMaterial({ color: '#fff3cf', emissive: '#ffb020', emissiveIntensity: 0.7 }); for (let i = 0; i < 15; i++) for (const y of [-0.93, 0.93]) mesh(ball(0.075, 14, 10), bulb, { to: sg, at: [-2.38 + i * 0.34, y, 0.08], ink: 3 });
  // robot
  const r = group(scene, [-3.72, 0, 0]); r.rotation.y = 0.16; mesh(box(2.9, 0.28, 2.1, 0.1), C.blue, { to: r, at: [0, 0.14, 0] }); for (const x of [-1.27, 1.27]) for (const z of [-0.85, 0.85]) mesh(drum(0.09, 2, 0.03, 16), goldPaint(), { to: r, at: [x, 1.25, z], ink: 6 });
  mesh(box(2.45, 1.95, 1.7, 0.08), new THREE.MeshStandardMaterial({ color: '#7fdbe2', transparent: true, opacity: 0.4, roughness: 0.05, depthWrite: false }), { to: r, at: [0, 1.26, 0], ink: 0, cast: false }); const pile = new Coins(r, 60, 0.23), q = rng(4); for (let i = 0; i < 60; i++) pile.put(i, (q() - 0.5) * 1.9, 0.36 + Math.floor(i / 14) * 0.13, (q() - 0.5) * 1.1, (q() - 0.5) * 0.6, q() * 6, (q() - 0.5) * 0.6, '#8b8a84'); pile.flush();
  mesh(box(2.75, 1.4, 1.95, 0.16), C.red, { to: r, at: [0, 2.95, 0], ink: 7 }); new Sign(r, 2.05, 0.92, { at: [0, 2.95, 1], frame: C.gold, text: 'FREE|MONEY!' }); mesh(drum(0.42, 0.34, 0.06), C.ivory, { to: r, at: [0, 3.75, 0] });
  const h = group(r, [0, 4.6, 0]); h.rotation.z = 0.05; mesh(box(2.15, 1.42, 1.6, 0.3), C.gold, { to: h, ink: 7 }); new Eyes(h, [0, 0.2, 0.82], 0.78, 0.3, C.gold).pose(1, { look: [0.7, -0.1], brow: 0.1, lift: 0.1 }); mesh(box(1, 0.26, 0.12, 0.1), C.ink, { to: h, at: [0, -0.42, 0.79], ink: 0 }); mesh(box(1.14, 0.12, 0.36, 0.05), C.red, { to: h, at: [0, -0.6, 0.9], rot: [0.35, 0, 0] });
  for (const k of [-1, 1]) { mesh(box(0.13, 0.3, 0.12, 0.05), C.ink, { to: h, at: [k * 0.55, -0.32, 0.79], rot: [0, 0, -k * 0.5], ink: 0 }); mesh(drum(0.24, 0.2, 0.05), C.red, { to: h, at: [k * 1.14, 0.05, 0], rot: [0, 0, Math.PI / 2] }); const a = group(r, [k * 1.42, 3.3, 0.1]); a.rotation.z = k * 0.25; mesh(ball(0.24), C.gold, { to: a }); mesh(drum(0.13, 1.1, 0.04, 20), C.ivory, { to: a, at: [0, -0.6, 0] }); mesh(ball(0.22), C.red, { to: a, at: [0, -1.2, 0] }); }
  mesh(lathe([[0, 0.5], [0.05, 0.45], [0.07, 0.1], [0.3, 0.02], [0.34, -0.06], [0, -0.08]]), C.red, { to: h, at: [0, 0.76, 0] }); mesh(ball(0.13, 18, 14), bulb, { to: h, at: [0, 1.32, 0] });
  // cat on a podium
  mesh(drum(1.15, 1.75, 0.1, 44), C.blue, { to: scene, at: [3.75, 0.87, 0], ink: 7 }); mesh(drum(1.25, 0.2, 0.07, 44), goldPaint(), { to: scene, at: [3.75, 1.75, 0] });
  const cat = bossCat(scene, [3.75, 2.98, 0], 1.5); cat.g.rotation.y = -0.16; cat.eyes.pose(1, { look: [-0.7, -0.1], brow: -0.12 }); cat.arms[0].rotation.z = -0.35; cat.arms[1].rotation.z = 0.35;
  // the two racers at the ends
  const h1 = horse(scene, [-6.75, 0, -0.6], C.gold, C.red, C.ink), h2 = horse(scene, [6.75, 0, -0.6], '#3f7fd0', C.ivory, C.red); h1.g.scale.setScalar(1.5); h2.g.scale.setScalar(1.5); h1.g.rotation.y = 0.45; h2.g.rotation.y = -0.45; h1.pose(1.2, 0, 0, 0); h2.pose(2, 0, 0, 0); h1.eyes.pose(1, { look: [0.6, 0] }); h2.eyes.pose(1, { look: [-0.6, 0] });
  // ducks on a shelf below the name; one of them sank
  mesh(box(5.2, 0.2, 1.3, 0.08), C.red, { to: scene, at: [0, 2.62, 1.5] }); mesh(box(4.9, 2.55, 0.9, 0.06), C.blue, { to: scene, at: [0, 1.25, 1.4] }); for (let i = 0; i < 4; i++) mesh(box(0.6, 2.5, 0.05, 0.02), C.ivory, { to: scene, at: [-1.85 + i * 1.23, 1.25, 1.86], ink: 0 });
  const F = new Flock(scene, 5, duckParts()); [-2, -1, 0, 1, 2].forEach((k, i) => { const up = i === 3; F.put(i, k * 0.98, up ? 3.05 : 2.93, 1.6, 0, up ? 3.0 : -k * 0.12, up ? Math.PI : 0, i === 2 ? 0.92 : 0.8); F.tint(i, i === 2 ? C.gold : up ? '#7b808c' : C.ivory); }); F.flush();
  const crown = new Flock(scene, 1, [{ geo: merge([move(drum(0.2, 0.12, 0.02, 18), 0, 0, 0), ...[0, 1, 2, 3, 4].map(i => move(new THREE.ConeGeometry(0.09, 0.22, 10), Math.cos(i * 1.2566 + 1.57) * 0.14, 0.13, Math.sin(i * 1.2566 + 1.57) * 0.14))]), color: C.red, ink: 3 }]); crown.put(0, 0, 3.87, 1.93, 0.05, 0, 0, 0.95); crown.flush();
  aim(0, 4, 0, 10); s.sun.shadow.mapSize.set(3072, 3072); camera.fov = 20; camera.position.set(0, Y + 0.9, 25.5); camera.lookAt(0, Y, 0); camera.updateProjectionMatrix(); s.r.render(scene, camera); window.__ready = true;
});
