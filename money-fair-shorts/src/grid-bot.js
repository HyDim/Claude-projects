import { THREE, C, mesh, box, ball, drum, lathe, group, paint, goldPaint, Sign, booth, counter, Coins, Eyes, windKey, cameraRig, seg, smooth, out, back, lerp, clamp, pulse, rng, canvasTex, ink } from './kit.js';
import { run } from './run.js';
import beats from '../audio/grid-bot/beats.json'; import words from '../audio/grid-bot/words.json';

run((S, K) => {
  const { scene, camera, aim } = S, b = K.b, W = K.word;
  const T = { how: b.how.start, test: b.test.start, app: b.app.start, seven: W('seven', 'app'), acc: b.account.start, minus: W('33', 'account'), why: b.why.start, sank: W('sank', 'why'), hold: b.avg.start, more: W('lost', 'avg'), avg: W('but', 'avg') - 0.1, made1: W('23', 'avg'), made2: W('135', 'avg'), ask: b.ask.start, tank: W('tank', 'ask') };

  // ---- the fair stall with the coin machine
  booth(scene, [0, 0, 0]); counter(scene, [0, 0, 0.4], 11, 4, 5.4);
  const bot = group(scene, [-0.75, 0, 0]);
  mesh(box(2.9, 0.28, 2.1, 0.1), C.blue, { to: bot, at: [0, 0.14, 0] });
  for (const x of [-1.27, 1.27]) for (const z of [-0.85, 0.85]) mesh(drum(0.09, 2.0, 0.03, 16), goldPaint(), { to: bot, at: [x, 1.25, z], ink: 3.5 });
  const glass = new THREE.Mesh(box(2.5, 1.95, 1.72, 0.08), new THREE.MeshStandardMaterial({ color: '#e8ffff', transparent: true, opacity: 0.13, roughness: 0.05, metalness: 0, depthWrite: false })); glass.position.set(0, 1.26, 0); glass.renderOrder = 5; bot.add(glass);
  const water = new THREE.Mesh(box(2.4, 1.6, 1.62, 0.05), new THREE.MeshStandardMaterial({ color: '#2f9fb5', transparent: true, opacity: 0.36, roughness: 0.1, depthWrite: false })); water.position.set(0, 1.12, 0); water.renderOrder = 4; bot.add(water);
  const chest = group(bot, [0, 2.95, 0]); mesh(box(2.75, 1.4, 1.95, 0.16), C.red, { to: chest });
  for (const x of [-1.2, 1.2]) for (const y of [-0.52, 0.52]) mesh(ball(0.075, 14, 10), goldPaint(), { to: chest, at: [x, y, 0.95], ink: 2.5 });
  const screen = new Sign(chest, 2.05, 0.92, { at: [0, 0, 1.0], frame: C.gold, text: 'FREE|MONEY!' });
  const neck = group(bot, [0, 3.65, 0]); mesh(drum(0.42, 0.34, 0.06), C.ivory, { to: neck, at: [0, 0.1, 0] });
  const head = group(neck, [0, 0.95, 0]); mesh(box(2.15, 1.42, 1.6, 0.3), C.gold, { to: head });
  const eyes = new Eyes(head, [0, 0.2, 0.82], 0.78, 0.3, C.gold);
  mesh(box(1.0, 0.26, 0.12, 0.1), C.ink, { to: head, at: [0, -0.42, 0.79], ink: 3 }); mesh(box(1.14, 0.12, 0.36, 0.05), C.red, { to: head, at: [0, -0.6, 0.9], rot: [0.35, 0, 0], ink: 3 });
  for (const s of [-1, 1]) mesh(box(0.13, 0.3, 0.12, 0.05), C.ink, { to: head, at: [s * 0.55, -0.32, 0.79], rot: [0, 0, -s * 0.5], ink: 0 });
  for (const s of [-1, 1]) mesh(drum(0.24, 0.2, 0.05), C.red, { to: head, at: [s * 1.14, 0.05, 0], rot: [0, 0, Math.PI / 2] });
  mesh(lathe([[0, 0.5], [0.05, 0.45], [0.07, 0.1], [0.3, 0.02], [0.34, -0.06], [0, -0.08]]), C.red, { to: head, at: [0, 0.76, 0] }); const lamp = mesh(ball(0.13, 18, 14), new THREE.MeshStandardMaterial({ color: '#ffefc0', emissive: '#ffb020', emissiveIntensity: 0.3 }), { to: head, at: [0, 1.32, 0], ink: 3 });
  const arms = [-1, 1].map(s => { const a = group(chest, [s * 1.42, 0.35, 0.1]); mesh(ball(0.24), C.gold, { to: a }); mesh(drum(0.13, 1.1, 0.04, 20), C.ivory, { to: a, at: [0, -0.6, 0] }); mesh(ball(0.22), C.red, { to: a, at: [0, -1.2, 0] }); return a; });
  const key = windKey(bot, [-1.5, 2.6, -0.5], [0, 0, 0.9], C.blue, 1.3);
  const tray = group(scene, [-0.75, 0, 1.95]); mesh(box(2.7, 0.14, 1.25, 0.06), C.red, { to: tray, at: [0, 0.07, 0] }); for (const z of [-0.6, 0.6]) mesh(box(2.7, 0.24, 0.1, 0.04), C.gold, { to: tray, at: [0, 0.2, z], ink: 3 }); for (const x of [-1.33, 1.33]) mesh(box(0.1, 0.24, 1.25, 0.04), C.gold, { to: tray, at: [x, 0.2, 0], ink: 3 });

  // ---- the high striker: a tower whose puck is the price of Bitcoin
  const tw = group(scene, [1.95, 0, 0.35]); const H = 5.6;
  mesh(box(1.5, 0.3, 1.2, 0.1), C.red, { to: tw, at: [0, 0.15, 0] });
  mesh(box(0.95, H + 0.5, 0.24, 0.1), new THREE.MeshStandardMaterial({ roughness: 0.4, map: null, color: C.ivory }), { to: tw, at: [0, 0.3 + (H + 0.5) / 2, 0] });
  const ry = i => 0.75 + (i / 10) * (H - 0.5); const rungs = []; for (let i = 0; i <= 10; i++) rungs.push(mesh(box(i % 5 ? 0.62 : 0.8, 0.055, 0.05, 0.02), C.blue, { to: tw, at: [0, ry(i), 0.14], ink: 0 }));
  mesh(drum(0.045, H - 0.2, 0.01, 12), C.ink, { to: tw, at: [0, 0.4 + H / 2, 0.2], ink: 0 });
  const bell = mesh(lathe([[0, 0.36], [0.14, 0.34], [0.26, 0.2], [0.32, 0], [0.4, -0.08], [0, -0.08]]), goldPaint(), { to: tw, at: [0, H + 0.95, 0] });
  const puck = group(tw, [0, 3, 0.32]); mesh(drum(0.36, 0.2, 0.06), C.gold, { to: puck, rot: [Math.PI / 2, 0, 0] });
  const btc = new THREE.Mesh(new THREE.CircleGeometry(0.29, 30), new THREE.MeshStandardMaterial({ roughness: 0.5, map: canvasTex(256, 256, (x, w) => { x.fillStyle = C.gold; x.fillRect(0, 0, w, w); x.fillStyle = C.ink; x.font = '400 190px Bungee'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('B', w / 2, w / 2 + 12); x.fillRect(98, 22, 16, 212); x.fillRect(130, 22, 16, 212); }) })); btc.position.z = 0.107; puck.add(btc);
  const plate = new Sign(tw, 1.2, 0.36, { at: [0, 0.44, 0.62], text: 'PRICE', frame: C.blue });

  // the price: small bounces between rungs, then the long slide
  const bounce = [[0, 6], [0.8, 7], [1.6, 5.9], [2.6, 7], [3.5, 5], [4.3, 6.1]]; const h0 = T.how + 0.9, stepT = (T.test - h0) / 7, seq = [6, 4.9, 6.1, 3.9, 5.1, 4, 6.1, 5]; bounce.push(...seq.map((v, i) => [h0 + i * stepT, v]));
  bounce.push([T.app, 5.6], [T.acc, 5], [T.why, 4.6], [T.why + 1.6, 3.4], [T.sank - 0.35, 2.6], [T.sank + 0.5, 0.6], [T.avg, 0.4], [T.ask, 0.4]);
  const price = t => { let i = 0; while (i < bounce.length - 1 && bounce[i + 1][0] <= t) i++; const [a, u] = bounce[i], [c, v] = bounce[Math.min(i + 1, bounce.length - 1)]; return c > a ? lerp(u, v, smooth((t - a) / (c - a))) : u; };

  // ---- coins: paid out of the mouth into the tray, and coins that sink in the tank
  const R = rng(7); const pays = [0.45, 1.0, 1.5, 1.95, 2.35, h0 + stepT * 1.7, h0 + stepT * 3.7, h0 + stepT * 5.7, T.app + 0.15, T.app + 0.5, T.app + 0.85, T.seven + 0.25, T.seven + 0.55];
  const tC = new Coins(scene, pays.length + 6, 0.25); const slot = i => { const r = rng(i + 90); return [-0.75 + (r() - 0.5) * 2.1, 0.2 + (i % 3) * 0.07, 1.95 + (r() - 0.5) * 0.75, (r() - 0.5) * 0.35, r() * 6]; };
  const sinks = []; for (let i = 0; i < 12; i++) sinks.push(-3 + i * 0.05); for (let i = 0; i < 8; i++) sinks.push(2.7 + i * 0.22); for (let i = 0; i < 4; i++) sinks.push(h0 + stepT * (i * 2 + 0.7)); for (let i = 0; i < 26; i++) sinks.push(T.why + 1.2 + i * 0.13 + R() * 0.1);
  const kC = new Coins(bot, sinks.length, 0.23); const bed = sinks.map((_, i) => { const l = Math.floor(i / 17), r = rng(i + 400); return [-0.93 + ((i % 17) % 6) * 0.37 + (r() - 0.5) * 0.12, 0.4 + l * 0.17 + r() * 0.05, -0.5 + Math.floor((i % 17) / 6) * 0.5 + (r() - 0.5) * 0.12, (r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7]; });
  const feed = group(scene); const big = mesh(drum(0.62, 0.16, 0.05, 44), goldPaint(), { to: feed }); const face = canvasTex(512, 512, (x, w) => { x.fillStyle = C.gold; x.fillRect(0, 0, w, w); x.strokeStyle = C.ink; x.lineWidth = 14; x.beginPath(); x.arc(256, 256, 210, 0, 7); x.stroke(); x.fillStyle = C.ink; x.font = '400 170px Bungee'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('€100', 256, 268, 360); });
  const bf = new THREE.Mesh(new THREE.CircleGeometry(0.54, 40), new THREE.MeshStandardMaterial({ map: face, roughness: 0.4 })); bf.rotation.x = -Math.PI / 2; bf.position.y = 0.084; feed.add(bf);
  const acct = new Sign(bot, 2.3, 0.86, { at: [0, 1.3, 1.02], text: '~ACCOUNT|-€33', frame: C.red, bg: C.ink, fg: C.ivory });

  // ---- second set: 23 coins next to 135 coins, one coin per euro
  const X = 24; booth(scene, [X, 0, 0], '#f0b640', '#f6c763', { awning: false }); counter(scene, [X, 0, 0.4], 11, 4, 5.4, C.red);
  const st = new Coins(scene, 158, 0.62, 0.044); const jit = i => { const r = rng(i + 9); return [(r() - 0.5) * 0.07, (r() - 0.5) * 0.07]; };
  const s1 = new Sign(scene, 2.05, 0.95, { at: [X - 1.3, 0.55, 2.05], rot: [-0.2, 0, 0], text: '~THE BOT|+€23', frame: C.blue }), s2 = new Sign(scene, 2.05, 0.95, { at: [X + 1.3, 0.55, 2.05], rot: [-0.2, 0, 0], text: '~JUST HOLD|+€135', frame: C.blue });
  // the one who just held: a sleeping tin turtle
  const tt = group(scene, [X + 1.3, 0, 0.2]); mesh(lathe([[0, 0.62], [0.3, 0.56], [0.58, 0.32], [0.7, 0.06], [0.74, 0], [0, 0]]), '#3f8f5a', { to: tt }); mesh(drum(0.78, 0.12, 0.05), C.gold, { to: tt, at: [0, 0.04, 0] }); const th = group(tt, [0, 0.2, 0.85]); mesh(ball(0.27), '#8fc46a', { to: th }); for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 16, Math.PI), C.ink, { to: th, at: [s * 0.12, 0.05, 0.23], rot: [0, 0, Math.PI], ink: 0 }); windKey(tt, [0, 0.55, -0.15], [-0.35, 0, 0], C.red, 0.85);
  const zz = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, map: canvasTex(128, 128, x => { x.font = '400 110px Bungee'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 16; x.strokeStyle = C.ink; x.strokeText('Z', 64, 70); x.fillStyle = C.ivory; x.fillText('Z', 64, 70); }) })); scene.add(m); return m; });

  const cardG = box(0.36, 0.4, 0.05, 0.03), cards = new THREE.InstancedMesh(cardG, new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.5 }), 122), cardI = new THREE.InstancedMesh(cardG, ink(3), 122), tops = new THREE.InstancedMesh(box(0.36, 0.13, 0.06, 0.03), paint(C.red), 122), D = new THREE.Object3D();
  for (const m of [cards, cardI, tops]) { m.frustumCulled = false; scene.add(m); } cards.castShadow = true; for (let i = 0; i < 122; i++) cards.setColorAt(i, new THREE.Color(C.ivory));
  const cam = cameraRig(camera, [
    { t: 0, p: [1.9, 4.6, 16.6], l: [0.12, 3.75, 0], f: 34, creep: 0.02 },
    { t: 2.5, d: 0.75, p: [-0.4, 2.2, 9.0], l: [-0.75, 2.2, 0], f: 34, creep: 0.03 },
    { t: T.how, cut: 1, p: [2.6, 4.8, 17.4], l: [0.32, 4.0, 0], f: 34, creep: 0.01 },
    { t: T.how + 2.0, d: 1.1, p: [2.9, 4.6, 14.6], l: [0.42, 3.95, 0], f: 34, creep: 0.008 },
    { t: T.test, cut: 1, p: [-3.4, 7.0, 14.4], l: [-0.6, 4.75, 0], f: 34, creep: 0.02 },
    { t: T.app, cut: 1, p: [-1.8, 4.0, 13.2], l: [-0.75, 4.25, 0.4], f: 34, creep: 0.03 },
    { t: T.acc, d: 0.55, p: [-0.3, 2.4, 10.2], l: [-0.75, 2.2, 0.6], f: 34, r: 0.045, creep: 0.03 },
    { t: T.why, cut: 1, p: [2.9, 4.4, 17.0], l: [0.35, 3.8, 0], f: 34, creep: 0.012 },
    { t: T.why + 2.2, d: 0.9, p: [0.5, 2.5, 9.8], l: [-0.68, 2.3, 0], f: 34, creep: 0.03 },
    { t: T.hold, cut: 1, p: [2.6, 3.0, 16.4], l: [0.2, 3.5, 0], f: 34, r: -0.03, creep: 0.03 },
    { t: T.avg, cut: 1, p: [X, 4.4, 15.6], l: [X, 3.7, 0], f: 34, creep: 0.008 },
    { t: T.made1 - 0.4, d: 0.8, p: [X - 1.4, 3.2, 14.6], l: [X - 0.1, 2.75, 0], f: 34, creep: 0.015 },
    { t: T.made2 - 1.35, d: 1.5, p: [X + 0.6, 5.2, 18.6], l: [X, 4.6, 0], f: 34, creep: 0.01 },
    { t: T.ask, cut: 1, p: [0.4, 4.6, 15.4], l: [-0.72, 3.8, 0], f: 34, creep: 0.02 },
    { t: T.tank - 0.9, d: 1.1, p: [-0.5, 2.5, 10.2], l: [-0.72, 2.4, 0], f: 34, creep: 0.02 },
  ], [{ t: T.minus, a: 0.12 }, { t: T.seven, a: 0.05 }, { t: T.more, a: 0.1 }]);

  return t => {
    const second = t >= T.avg && t < T.ask; aim(second ? X : 0, 2.4, 0, 6.6);
    // signs on the chest
    screen.set(t < T.how ? 'FREE|MONEY!' : t < T.test ? 'BUY LOW|SELL HIGH' : t < T.app ? '€100 IN' : t < T.seven ? '~THE APP|...' : t < T.ask ? '~THE APP|+€7' : 'PROFIT!', C.ink, t >= T.seven && t < T.ask ? C.gold : C.ivory);
    screen.g.rotation.x = -1.2 * pulse(t, T.seven - 0.1, 0.24); screen.g.scale.setScalar(1 + 0.12 * pulse(t, T.seven, 0.4));
    const an = back(seg(t, T.acc + 0.5, T.acc + 0.8)) * (t < T.ask ? 1 : 0); acct.g.visible = an > 0.01; acct.g.scale.setScalar(Math.max(0.01, an * (1 + 0.14 * pulse(t, T.minus, 0.4)))); if (t < T.why + 2) acct.set(t < T.minus - 0.05 ? '~ACCOUNT|...' : '~ACCOUNT|-€33'); if (t > T.why + 2.0) { const q = t >= T.hold && t < T.avg ? back(seg(t, T.hold + 0.15, T.hold + 0.45)) : 0; acct.g.visible = q > 0.01; acct.g.scale.setScalar(Math.max(0.01, q * (1 + 0.14 * pulse(t, T.more, 0.4)))); acct.set(t < T.more ? '~JUST HOLD|...' : '~JUST HOLD|-€44'); }
    // body acting
    const pay = pays.reduce((a, p) => a + pulse(t, p - 0.12, 0.3), 0), worry = smooth(seg(t, T.minus, T.minus + 0.25)) * (t < T.ask ? 1 : 0) + smooth(seg(t, T.ask + 1.4, T.ask + 1.9)), party = pulse(t, T.seven - 0.1, 1.5);
    neck.position.y = 3.65 - 0.09 * pay + 0.03 * Math.sin(t * 5.1); head.rotation.z = 0.05 * Math.sin(t * 2.3) + 0.07 * party * Math.sin(t * 18); head.rotation.x = 0.16 * worry; head.scale.set(1 + 0.03 * pay, 1 - 0.05 * pay, 1); chest.scale.y = 1 + 0.012 * Math.sin(t * 5.1 + 0.8);
    const wh = seg(t, T.why, T.avg); arms[0].rotation.z = -0.22 - 2.3 * party - 0.12 * Math.sin(t * 5) - 0.25 * worry; arms[1].rotation.z = 0.22 + 2.1 * pulse(t, T.seven, 1.5) + 0.12 * Math.sin(t * 5 + 1.2) + (t > T.ask && t < T.ask + 1.8 ? 1.9 * smooth(seg(t, T.ask + 0.2, T.ask + 0.6)) * (1 - smooth(seg(t, T.ask + 1.3, T.ask + 1.7))) : 0); arms.forEach(a => (a.rotation.x = -0.5 * worry));
    eyes.pose(t, { look: worry > 0.3 ? [0.1, -1] : t > T.how && t < T.test ? [0.95, clamp((price(t) - 5) * 0.25, -0.8, 0.7)] : t > T.test && t < T.app ? [0.1, 0.9] : [0.15 * Math.sin(t * 1.3), 0.1], brow: worry > 0.3 ? 0.45 : 0.1, lift: party * 0.3 + pay * 0.12, lid: worry > 0.3 ? 0.12 : 0 });
    key.rotation.y = t * 3; lamp.material.emissiveIntensity = 0.3 + 2.2 * Math.max(0, Math.min(1, pay));
    water.scale.y = 1 + 0.012 * Math.sin(t * 3); glass.visible = true;
    // tower
    const p = price(t); puck.position.y = ry(0) + (p / 10) * (H - 0.5); puck.rotation.z = 0.12 * Math.sin(t * 6); rungs.forEach((r, i) => { r.scale.set(1 + 0.35 * clamp(1 - Math.abs(p - i) * 2.2), 1 + 1.4 * clamp(1 - Math.abs(p - i) * 2.2), 1); });
    // paid coins
    pays.forEach((q, i) => { const u = seg(t, q, q + 0.62), [x, y, z, rx, r2] = slot(i); if (t < q) return tC.hide(i); const mx = -0.75, my = 4.12, mz = 1.1; tC.put(i, lerp(mx, x, u), lerp(my, y, u) + 4.2 * u * (1 - u) * (0.55 + (i % 3) * 0.12), lerp(mz, z, u), rx + (1 - u) * 11, r2, 0, C.gold); }); tC.flush();
    // sinking coins go dull
    sinks.forEach((q, i) => { const [x, y, z, a, c, d] = bed[i], u = seg(t, q, q + 1.25); if (t < q) return kC.hide(i); const e = 1 - Math.pow(1 - u, 1.6), w = (1 - e) * 1.0; kC.put(i, x + Math.sin(u * 9 + i) * 0.13 * (1 - u), lerp(2.05, y, e), z, a + w * 3 * Math.sin(i + u * 6), c, d + w * 2, C.gold); kC.tint(i, C.gold, '#6d6a66', smooth(seg(t, q + 0.35, q + 1.5)) * 0.92); }); kC.flush();
    // the hundred goes in
    const f = seg(t, T.test + 0.35, T.test + 1.5), ff = smooth(f); feed.visible = t > T.test && f < 1; feed.position.set(lerp(1.4, -0.75, ff), lerp(7.4, 5.4, ff) + Math.sin(f * Math.PI) * 0.7, 0.4); feed.rotation.set(1.1 + ff * 0.4, 0, 0.2 - ff * 0.2); feed.scale.setScalar(1 - 0.55 * smooth(seg(f, 0.72, 1)));
    // stacks
    if (second) {
      const n1 = 23 * out(seg(t, T.made1 - 0.75, T.made1 + 0.35)), n2 = 135 * smooth(seg(t, T.made2 - 1.35, T.made2 + 0.25));
      for (let i = 0; i < 158; i++) { const a = i < 23, k = a ? i : i - 23, n = a ? n1 : n2; if (k >= n) { st.hide(i); continue; } const [x, z] = jit(i), u = clamp(n - k); st.put(i, X + (a ? -1.3 : 1.3) + x, 0.022 + k * 0.044 + (1 - u) * 0.5, 0.45 + z, 0, k, 0, C.gold); } st.flush();
      const c0 = W('122', 'avg') - 0.35, c1 = W('bot', 'avg') - 0.2; for (let i = 0; i < 122; i++) { const c = i % 10, r = Math.floor(i / 10), a = back(seg(t, c0 + i * 0.011, c0 + i * 0.011 + 0.28)), q = rng(i + 7)(), f = Math.max(0, t - c1 - q * 0.35); D.position.set(X + (c - 4.5) * 0.45 + (r === 12 ? 1.8 : 0), (a > 0 ? 0 : -60) + 7.3 - r * 0.5 + 1.2 * f - 9 * f * f, -0.6 + f * 1.2 * q); D.rotation.set(f * 5 * q, f * 3, 0.05 * Math.sin(t * 3 + i)); D.scale.setScalar(f > 1.3 ? 0.0001 : Math.max(0.0001, a)); D.updateMatrix(); cards.setMatrixAt(i, D.matrix); cardI.setMatrixAt(i, D.matrix); D.translateY(0.15 * D.scale.x); D.translateZ(0.012); D.updateMatrix(); tops.setMatrixAt(i, D.matrix); } for (const m of [cards, cardI, tops]) m.instanceMatrix.needsUpdate = true;
      tt.position.set(X + 1.3, n2 * 0.044, 0.45); tt.rotation.y = -0.35 + 0.02 * Math.sin(t); tt.scale.set(1, 1 + 0.03 * Math.sin(t * 2.2), 1); s1.set(t > T.made1 - 0.1 ? '~THE BOT|+€23' : '~THE BOT|...'); s2.set(t > T.made2 - 0.1 ? '~JUST HOLD|+€135' : '~JUST HOLD|...');
      zz.forEach((m, i) => { const u = (t * 0.55 + i / 3) % 1; m.visible = true; m.position.set(X + 1.75 + u * 0.7 + 0.1 * Math.sin(u * 8), tt.position.y + 0.8 + u * 1.3, 1.3); m.scale.setScalar(0.4 + u * 0.7); m.material.opacity = Math.sin(u * Math.PI); });
    } else zz.forEach(m => (m.visible = false));
    cam(t);
  };
}, beats, words);
