import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { loadConfig } from '../src/config.js';
import { world, DAY, HOUR, START } from './helpers.js';

const raw = (url, headers, method = 'GET') => new Promise((ok, no) => { const r = http.request(url, { method, headers }, (res) => { res.resume(); ok(res.statusCode); }); r.on('error', no); r.end(); });

test('will not open to the network without a password', () => {
  assert.throws(() => loadConfig({ HOST: '0.0.0.0' }), /APP_PASSWORD/);
  assert.equal(loadConfig({}).host, '127.0.0.1');
  assert.throws(() => loadConfig({ PUBLIC_URL: 'https://x.com/path' }), /PUBLIC_URL/);
});

test('without a password only this computer gets in, but signed video links work from outside', async (t) => {
  const w = await world(t);
  assert.equal(await raw(`${w.url}/api/state`, { Host: 'evil.example' }), 403);
  assert.equal(await raw(`${w.url}/api/state`, {}), 200);
  assert.equal(await raw(`${w.url}/api/logout`, { Origin: 'https://evil.example' }, 'POST'), 403);
  const link = w.app.files.publicUrl(await w.video());
  assert.equal(await raw(link, { Host: 'posts.example.com' }), 200);
  assert.equal(await raw(link.replace(/\/m\/\w/, '/m/Z'), {}), 404);
  w.clock.now += 2 * DAY;
  assert.equal(await raw(link, {}), 404);
});

test('password sign-in', async (t) => {
  const w = await world(t, { password: 'correct horse' });
  const login = (password) => fetch(`${w.url}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
  assert.equal((await fetch(`${w.url}/api/state`)).status, 401);
  assert.equal((await fetch(`${w.url}/files/abc`)).status, 401);
  assert.equal((await login('nope')).status, 401);
  const ok = await login('correct horse');
  const cookie = ok.headers.get('set-cookie').split(';')[0];
  assert.match(ok.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  assert.equal((await fetch(`${w.url}/api/state`, { headers: { cookie } })).status, 200);
  for (let i = 0; i < 10; i++) await login('nope');
  assert.equal((await login('correct horse')).status, 429);
});

test('uploads: real files only, range requests, no path tricks, secrets stay put', async (t) => {
  const w = await world(t); await w.connectAll();
  const put = (name, body) => fetch(`${w.url}/api/media?name=${encodeURIComponent(name)}`, { method: 'POST', body });
  assert.equal((await put('x.mp4', 'this is not a video at all')).status, 400);
  assert.equal((await put('x.html', '<script>')).status, 400);
  const good = Buffer.alloc(2000, 3); good.write('ftypisom', 4, 'latin1');
  const m = await (await put('../../clip.mp4', good)).json();
  const part = await fetch(`${w.url}${m.url}`, { headers: { Range: 'bytes=10-19' } });
  assert.equal(part.status, 206);
  assert.equal((await part.arrayBuffer()).byteLength, 10);
  assert.equal(await raw(`${w.url}/..%2f..%2fpackage.json`, {}), 404);
  const state = await (await fetch(`${w.url}/api/state`)).text();
  for (const secret of ['buffer-key', 'ig-first', 'yt-r']) assert.ok(!state.includes(secret));
  const stored = w.app.db.all('SELECT * FROM connections').map((r) => JSON.stringify(r)).join();
  for (const secret of ['buffer-key', 'ig-first', 'yt-r']) assert.ok(!stored.includes(secret));
});

test('Google sign-in: a callback without our ticket is refused, a real one connects', async (t) => {
  const w = await world(t);
  const post = (path, method, body) => fetch(`${w.url}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  await post('/api/apps/youtube', 'PUT', { clientId: 'id', clientSecret: 'secret' });
  const bad = await fetch(`${w.url}/oauth/youtube/callback?code=good-code&state=made-up`, { redirect: 'manual' });
  assert.match(bad.headers.get('location'), /problem=/);
  assert.equal(w.app.channels.list().length, 0);
  const start = await fetch(`${w.url}/oauth/youtube/start`, { redirect: 'manual' });
  const back = await fetch(start.headers.get('location'), { redirect: 'manual' });
  const done = await fetch(back.headers.get('location'), { redirect: 'manual' });
  assert.match(done.headers.get('location'), /connected=/);
  assert.equal(w.app.channels.list()[0].publish_via, 'direct');
});

test('numbers: live reads, daily gains, TikTok gaps filled from Buffer, CSV is safe', async (t) => {
  const w = await world(t); await w.connectAll();
  w.app.connections.setAppKeys('tiktok', { clientId: 'a', clientSecret: 'b' });
  const tt = w.state.tiktok;
  tt.videos = [{ id: '71', title: '=HYPERLINK("x")', create_time: (START - 5 * DAY) / 1000, share_url: 'https://www.tiktok.com/@a/video/71', view_count: 1000, like_count: 10, comment_count: 1, share_count: 2 }];
  w.state.buffer.posts = [{ id: 'z', status: 'sent', text: 'x', dueAt: new Date(START - 5 * DAY).toISOString(), sentAt: new Date(START - 5 * DAY).toISOString(), channelId: 'b1', channelService: 'tiktok', externalLink: 'https://www.tiktok.com/@a/video/71?x=1', assets: [], metrics: [{ type: 'views', value: 400 }, { type: 'averageTimeWatched', value: 12.5 }] }];
  w.app.channels.addDirect('tiktok', await w.app.providers.tiktok.connect('good-code', 'x', 'verifier'));
  await w.app.stats.refresh(w.ch.tiktok);
  let r = w.app.stats.report(28, [w.ch.tiktok]);
  assert.equal(r.videos.length, 1);
  assert.equal(r.videos[0].metrics.views, 1000, 'live number wins');
  assert.equal(r.videos[0].metrics.avgWatchSeconds, 12.5, 'gap filled');
  assert.equal(r.daily.at(-1).views[w.ch.tiktok], 0, 'views from before tracking are not a gain');
  w.clock.now = START + DAY;
  tt.videos[0].view_count = 1600;
  tt.videos.unshift({ ...tt.videos[0], id: '72', title: 'new', create_time: (START + 3 * HOUR) / 1000, share_url: 'https://www.tiktok.com/@a/video/72', view_count: 250 });
  await w.app.stats.refresh(w.ch.tiktok);
  r = w.app.stats.report(7, [w.ch.tiktok]);
  assert.equal(r.daily.at(-1).views[w.ch.tiktok], 850);
  assert.equal(r.daily.length, 7);
  assert.equal(r.daily[0].views[w.ch.tiktok], null, 'days before tracking are empty, not zero');
  const csv = await (await fetch(`${w.url}/api/analytics.csv?days=28`)).text();
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  // An expired sign-in shows as a problem and keeps the old numbers.
  tt.refreshToken = 'rotated-elsewhere';
  w.clock.now += DAY;
  await w.app.stats.refresh(w.ch.tiktok);
  r = w.app.stats.report(28, [w.ch.tiktok]);
  assert.match(r.channels[0].error, /Reconnect TikTok/);
  assert.equal(r.videos.length, 2);
});

test('TikTok sign-in tokens rotate, so parallel calls share one refresh', async (t) => {
  const w = await world(t);
  w.app.connections.setAppKeys('tiktok', { clientId: 'a', clientSecret: 'b' });
  const a = await w.app.providers.tiktok.connect('good-code', 'x', 'v');
  w.clock.now += 3 * HOUR;
  const before = w.state.log.filter((l) => l.includes('oauth')).length;
  await Promise.all([1, 2, 3].map(() => w.app.providers.tiktok.stats({ account: a.account, since: 0 })));
  assert.equal(w.state.log.filter((l) => l.includes('oauth')).length - before, 1);
});
