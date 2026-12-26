import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { world, DAY, START } from './helpers.js';

const SLOTS = [{ time: '18:30', days: [0, 1, 2, 3, 4, 5, 6] }];
let ffmpeg = true;
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { ffmpeg = false; }

async function setup(t, options = {}) {
  const w = await world(t, { slots: SLOTS, ...options });
  await w.connectAll();
  w.tool = (name, args = {}) => w.app.tools.call(name, args);
  let n = 0;
  w.file = () => { const f = path.join(w.config.dataDir, `clip${++n}.mp4`); const b = Buffer.alloc(3000, n); b.write('ftypisom', 4, 'latin1'); fs.writeFileSync(f, b); return f; };
  w.of = (post, service) => post.platforms.find((p) => p.platform === service);
  return w;
}

test('AI tools: a post from a file path, a repeat is refused, bad input says what to fix', async (t) => {
  const w = await setup(t);
  const overview = await w.tool('get_overview');
  assert.equal(overview.time_zone, 'Europe/Sofia');
  assert.equal(overview.channels.length, 3);
  const video = w.file();
  await assert.rejects(w.tool('create_post', { video, when: 'next_slot', caption: 'x' }), /YouTube needs a title/);
  await assert.rejects(w.tool('create_post', { video, when: 'next_slot', titel: 'x' }), /no "titel"/);
  await assert.rejects(w.tool('create_post', { video, when: '2027-01-12' , platforms: ['tiktok'] }), /Add a time/);
  await assert.rejects(w.tool('create_post', { video: 'clip.mp4', when: 'draft', platforms: ['tiktok'] }), /full file path/);
  await assert.rejects(w.tool('create_post', { video: '/etc/passwd', when: 'draft', platforms: ['tiktok'] }), /MP4/);
  assert.equal((await w.tool('list_videos')).total, 0, 'mistakes leave nothing behind');

  const post = await w.tool('create_post', { video, caption: 'Hello', when: '2027-01-12 18:30', youtube: { title: 'T', tags: ['a', 'b c'], when: '2027-01-12T17:00:00Z' }, tiktok: { caption: 'Short' } });
  assert.equal(w.of(post, 'instagram').time, '2027-01-12T18:30+02:00');
  assert.equal(w.of(post, 'youtube').time, '2027-01-12T19:00+02:00');
  assert.equal(w.of(post, 'tiktok').caption, 'Short');
  await assert.rejects(w.tool('create_post', { video, caption: 'Hello', when: 'now', platforms: ['tiktok'] }), new RegExp(`already has a .*${post.post_id}`));
  assert.equal((await w.tool('list_videos')).total, 1, 'the same file is stored once');
  assert.equal((await w.tool('list_posts')).posts.length, 1);
});

test('AI tools: publish now, then read the links', async (t) => {
  const w = await setup(t);
  const post = await w.tool('create_post', { video: w.file(), caption: 'Go', when: 'now', youtube: { title: 'T' } });
  await w.settle();
  for (let i = 0; i < 20; i++) await w.at(w.clock.now + 30000);
  const done = await w.tool('get_post', { post_id: post.post_id });
  for (const p of done.platforms) { assert.equal(p.status, 'published', JSON.stringify(p)); assert.match(p.url, /^https?:/); }
  assert.equal((await w.tool('list_posts', { show: 'published' })).total, 1);
  await assert.rejects(w.tool('reschedule_post', { post_id: post.post_id, when: 'next_slot' }), /already out/);
  await assert.rejects(w.tool('update_post', { post_id: post.post_id, caption: 'x' }), /already out everywhere/);
});

test('AI tools: editing a post that Buffer and YouTube already hold takes it back and schedules it again', async (t) => {
  const w = await setup(t);
  const post = await w.tool('create_post', { video: w.file(), caption: 'Old', when: '2027-01-11 20:00', platforms: ['tiktok', 'youtube'], youtube: { title: 'T' } });
  await w.settle();
  let now = await w.tool('get_post', { post_id: post.post_id });
  assert.equal(w.of(now, 'tiktok').held_by, 'Buffer');
  assert.equal(w.of(now, 'youtube').held_by, 'YouTube');
  await assert.rejects(w.tool('update_post', { post_id: post.post_id, youtube: { title: 'x'.repeat(101) } }), /too long/);
  assert.equal(w.of(await w.tool('get_post', { post_id: post.post_id }), 'youtube').held_by, 'YouTube', 'a refused edit changes nothing');

  now = await w.tool('update_post', { post_id: post.post_id, caption: 'New' });
  await w.settle();
  now = await w.tool('get_post', { post_id: post.post_id });
  assert.equal(now.caption, 'New');
  for (const p of now.platforms) { assert.equal(p.status, 'scheduled'); assert.equal(p.time, '2027-01-11T20:00+02:00'); assert.ok(p.held_by); }
  for (const p of now.platforms) assert.equal(p.caption, 'New', 'the platforms got the new text');
  assert.equal(w.state.buffer.posts.filter((p) => p.text === 'Old').length, 0);
  assert.equal(w.state.buffer.posts.filter((p) => p.text === 'New').length, 1);

  now = await w.tool('update_post', { post_id: post.post_id, youtube: { caption: 'Own' } });
  now = await w.tool('update_post', { post_id: post.post_id, caption: 'Newer' });
  assert.match(now.notes[0], /YouTube: has its own caption/);
  assert.equal(w.of(now, 'youtube').caption, 'Own');

  now = await w.tool('update_post', { post_id: post.post_id, platforms: ['tiktok'] });
  assert.deepEqual(now.platforms.map((p) => p.platform), ['tiktok']);
  now = await w.tool('reschedule_post', { post_id: post.post_id, when: 'draft' });
  assert.equal(now.platforms[0].status, 'draft');
  now = await w.tool('reschedule_post', { post_id: post.post_id, when: 'next_slot' });
  assert.equal(now.platforms[0].time, '2027-01-11T18:30+02:00');
  await w.tool('delete_post', { post_id: post.post_id });
  await assert.rejects(w.tool('get_post', { post_id: post.post_id }), /no longer exists/);
});

test('AI tools: numbers, ideas, saved text, posting times', async (t) => {
  const w = await setup(t);
  w.state.buffer.posts = [{ id: 'z', status: 'sent', text: 'Old one', dueAt: new Date(START - 5 * DAY).toISOString(), sentAt: new Date(START - 5 * DAY).toISOString(), channelId: 'b1', channelService: 'tiktok', externalLink: 'https://www.tiktok.com/@a/video/71', assets: [], metrics: [{ type: 'views', value: 400 }] }];
  const a = await w.tool('get_analytics', { refresh: true, days: 0 });
  assert.ok(a.totals.views === 400 && a.videos.length === 1 && a.platforms.length === 3, JSON.stringify(a));
  assert.ok((await w.tool('get_video_growth', { analytics_id: a.videos[0].analytics_id })).readings.length);
  const { idea_id } = await w.tool('save_idea', { text: 'Rent vs buy' });
  await w.tool('save_idea', { text: 'Rent or buy', idea_id });
  assert.equal((await w.tool('list_ideas')).ideas[0].text, 'Rent or buy');
  await w.tool('delete_idea', { idea_id });
  await w.tool('save_text', { name: 'tags', text: '#money' });
  const c = await w.tool('update_channel', { channel: 'tiktok', posting_times: [{ time: '12:00', days: ['mon', 'fri'] }], paused: true });
  assert.deepEqual([c.paused, c.posting_times], [true, [{ time: '12:00', days: ['mon', 'fri'] }]]);
});

test('with FFmpeg, a video from a tool gets a length, a preview and a real thumbnail', { skip: !ffmpeg }, async (t) => {
  const w = await setup(t);
  const file = path.join(w.config.dataDir, 'real.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=360x640:rate=10:duration=5', '-pix_fmt', 'yuv420p', file]);
  const v = await w.tool('add_video', { video: file });
  assert.deepEqual([v.seconds, v.width, v.height], [5, 360, 640]);
  await assert.rejects(w.tool('create_post', { video: v.video_id, when: 'draft', platforms: ['tiktok'], thumbnail: { at_seconds: 9 } }), /only 5\.0 seconds/);
  const p = await w.tool('create_post', { video: v.video_id, when: 'draft', platforms: ['tiktok'], thumbnail: { at_seconds: 2 } });
  assert.equal(p.thumbnail.at_seconds, 2);
  assert.match(w.app.posts.getView(p.post_id).cover, /^\/files\//);
  assert.equal(w.app.db.get("SELECT COUNT(*) AS n FROM media WHERE name = 'frame.jpg'").n, 2);
});

// ---- The two ways in
const M = 'io.modelcontextprotocol/';
const rpc = async (w, method, params = {}, { headers = {}, meta = { [`${M}protocolVersion`]: '2026-07-28', [`${M}clientCapabilities`]: {} } } = {}) => {
  const res = await fetch(`${w.url}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(meta ? { 'MCP-Protocol-Version': '2026-07-28', 'Mcp-Method': method, ...(params.name ? { 'Mcp-Name': params.name } : {}) } : {}), ...headers }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { ...params, ...(meta ? { _meta: meta } : {}) } }) });
  const text = await res.text();
  return { status: res.status, ...(text ? JSON.parse(text) : {}) };
};

test('MCP: current revision', async (t) => {
  const w = await setup(t);
  const d = await rpc(w, 'server/discover');
  assert.equal(d.result.resultType, 'complete');
  assert.ok(d.result.supportedVersions.includes('2026-07-28') && d.result.instructions);
  const l = await rpc(w, 'tools/list');
  assert.ok(l.result.tools.length > 15 && l.result.tools.every((x) => x.inputSchema.type === 'object'));
  const c = await rpc(w, 'tools/call', { name: 'get_overview', arguments: {} });
  assert.equal(JSON.parse(c.result.content[0].text).channels.length, 3);
  const bad = await rpc(w, 'tools/call', { name: 'get_post', arguments: {} });
  assert.deepEqual([bad.result.isError, bad.result.content[0].text], [true, 'post_id is missing.']);
  const code = async (...a) => { const r = await rpc(w, ...a); return [r.status, r.error.code]; };
  assert.deepEqual(await code('nope'), [404, -32601]);
  assert.deepEqual(await code('tools/list', {}, { headers: { 'Mcp-Method': 'tools/call' } }), [400, -32020]);
  assert.deepEqual(await code('tools/list', {}, { headers: { 'MCP-Protocol-Version': '1900-01-01' }, meta: { [`${M}protocolVersion`]: '1900-01-01' } }), [400, -32022]);
  assert.deepEqual(await code('tools/list', {}, { meta: { [`${M}protocolVersion`]: '2026-07-28' } }), [400, -32602]);
  assert.equal((await fetch(`${w.url}/mcp`)).status, 405);
  assert.equal((await rpc(w, 'tools/list', {}, { headers: { Origin: 'https://evil.example' } })).status, 403);
});

test('MCP: older clients that open with initialize', async (t) => {
  const w = await setup(t);
  const i = await rpc(w, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } }, { meta: null });
  assert.equal(i.result.protocolVersion, '2025-06-18');
  const note = await fetch(`${w.url}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
  assert.equal(note.status, 202);
  const l = await rpc(w, 'tools/list', {}, { meta: null, headers: { 'MCP-Protocol-Version': '2025-06-18' } });
  assert.ok(l.result.tools.length > 15);
});

test('keys: needed once there is a password, and they cannot reach sign-ins or other keys', async (t) => {
  const w = await setup(t, { password: 'correct horse' });
  assert.equal((await rpc(w, 'tools/list')).status, 401);
  const key = w.app.auth.createKey('Claude');
  const as = { Authorization: `Bearer ${key}` };
  assert.equal((await rpc(w, 'tools/list', {}, { headers: as })).status, 200);
  const http = (p, method = 'GET', body) => fetch(`${w.url}${p}`, { method, headers: { ...as, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
  const tools = await (await http('/api/tools')).json();
  assert.ok(tools.guide && tools.tools.length > 15);
  assert.equal((await (await http('/api/tools/get_overview', 'POST', {})).json()).channels.length, 3);
  assert.equal((await http('/api/tools/nope', 'POST', {})).status, 404);
  for (const [p, m] of [['/api/keys', 'POST'], ['/api/connect/buffer', 'POST'], ['/api/apps/youtube', 'PUT'], ['/api/connections/buffer/x', 'DELETE'], ['/oauth/youtube/start', 'GET'], ['/api/logout', 'POST']]) assert.equal((await http(p, m, m === 'GET' ? undefined : {})).status, 403, p);
  // On a server with a password, a path would mean the server's disk, not the caller's.
  const r = await (await http('/api/tools/add_video', 'POST', { video: '/tmp/x.mp4' })).json();
  assert.match(r.error, /uploaded first/);
  const up = Buffer.alloc(2000, 9); up.write('ftypisom', 4, 'latin1');
  const m = await (await fetch(`${w.url}/api/media?name=a.mp4`, { method: 'POST', headers: as, body: up })).json();
  assert.equal((await (await http('/api/tools/create_post', 'POST', { video: m.id, when: 'draft', platforms: ['tiktok'] })).json()).platforms[0].status, 'draft');
  assert.ok(!w.app.db.all('SELECT * FROM api_keys').some((k) => JSON.stringify(k).includes(key)));
  w.app.auth.deleteKey(w.app.auth.keys()[0].id);
  assert.equal((await rpc(w, 'tools/list', {}, { headers: as })).status, 401);
});

test('AI tools: a repeat is recognised after the video was deleted from the library', async (t) => {
  const w = await setup(t);
  const video = w.file();
  const post = await w.tool('create_post', { video, when: 'now', platforms: ['tiktok'] });
  for (let i = 0; i < 5; i++) await w.at(w.clock.now + 60000);
  assert.equal((await w.tool('get_post', { post_id: post.post_id })).platforms[0].status, 'published');
  await w.tool('delete_video', { video_id: post.video.video_id });
  await assert.rejects(w.tool('create_post', { video, when: 'now', platforms: ['tiktok'] }), /already has a published post/);
  assert.ok((await w.tool('create_post', { video, when: 'draft', platforms: ['tiktok'], allow_repeat: true })).post_id);
});

test('AI tools: changing one platform leaves the others alone, failed and late ones included', async (t) => {
  const w = await setup(t);
  const post = await w.tool('create_post', { video: w.file(), caption: 'Hi', when: '2027-01-13 18:30', youtube: { title: 'T' } });
  const id = (s) => w.app.db.get('SELECT t.id FROM targets t JOIN channels c ON c.id = t.channel_id WHERE c.service = ?', s).id;
  w.app.db.run("UPDATE targets SET status = 'failed', error = 'TikTok said no', next_at = NULL WHERE id = ?", id('tiktok'));
  w.app.db.run('UPDATE targets SET due_at = ?, next_at = ? WHERE id = ?', START - 600000, START + DAY, id('instagram'));
  const after = await w.tool('update_post', { post_id: post.post_id, youtube: { title: 'Better' } });
  assert.equal(w.of(after, 'youtube').title, 'Better');
  assert.deepEqual([w.of(after, 'tiktok').status, w.of(after, 'tiktok').error], ['failed', 'TikTok said no']);
  assert.equal(w.of(after, 'instagram').status, 'scheduled');
  const text = await w.tool('update_post', { post_id: post.post_id, caption: 'New for all' });
  assert.equal(text.caption, 'New for all');
  assert.equal(w.of(text, 'tiktok').status, 'failed');
  await w.tool('retry_post', { post_id: post.post_id });
  await w.settle();
  assert.equal(w.state.buffer.posts.find((p) => p.channelId === 'b1').text, 'New for all');
});

test('on a server, private addresses cannot be reached through a tool', async (t) => {
  const { isPrivate, openUrl } = await import('../src/download.js');
  for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.1.1', '::1', '::ffff:7f00:1', 'fd00::1', 'fe80::1', '64:ff9b:1::a00:5']) assert.ok(isPrivate(ip), ip);
  for (const ip of ['1.1.1.1', '142.250.1.1', '2606:4700::1111']) assert.ok(!isPrivate(ip), ip);
  const w = await setup(t, { password: 'long enough password' });
  for (const host of ['127.0.0.1', 'localhost', '[::ffff:127.0.0.1]', '2130706433']) {
    await assert.rejects(w.tool('add_video', { video: `http://${host}:${new URL(w.url).port}/health/clip.mp4` }), /private network/, host);
  }
  const { stream } = await openUrl(`${w.url}/health`);
  stream.resume();
});

test('password: a new one signs everyone out, and a guesser does not lock the owner out', async (t) => {
  const w = await world(t, { password: 'first password' });
  const local = w.config.publicUrl;
  w.config.publicUrl = 'https://posts.example.com';
  const login = (password, from) => fetch(`${w.url}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(from ? { 'X-Forwarded-For': from } : {}) }, body: JSON.stringify({ password }) });
  for (let i = 0; i < 12; i++) await login('guess', '203.0.113.9');
  assert.equal((await login('first password', '203.0.113.9')).status, 429);
  const ok = await login('first password', '198.51.100.7');
  assert.equal(ok.status, 200);
  const cookie = ok.headers.get('set-cookie').split(';')[0];
  assert.equal((await fetch(`${w.url}/api/state`, { headers: { cookie } })).status, 200);
  // Without a proxy, a made-up address does not buy more guesses.
  w.config.publicUrl = local;
  for (let i = 0; i < 10; i++) await login('guess', `10.0.0.${i}`);
  assert.equal((await login('guess', '10.0.0.99')).status, 429);
  w.config.password = 'second password';
  await w.restart();
  assert.equal((await fetch(`${w.url}/api/state`, { headers: { cookie } })).status, 401);
});
