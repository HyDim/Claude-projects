import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import crypto from 'node:crypto';
import { mockBuffer } from './mock-buffer.mjs'; import { app } from '../src/server.mjs'; import { readTexts } from '../src/library.mjs'; import { problems, textFor } from '../src/rules.mjs';
delete process.env.BUFFER_API_KEY;
const tick = ms => new Promise(r => setTimeout(r, ms)), all = ['c-yt', 'c-tt', 'c-ig'].map(channelId => ({ channelId, text: 'Hello #money' }));
async function setup(t, mock = {}, { size = 200_000, key = true, home = fs.mkdtempSync(path.join(os.tmpdir(), 'pe-')) } = {}) {
  const m = await mockBuffer(mock), folder = path.join(home, 'clips'); fs.mkdirSync(folder, { recursive: true }); if (!fs.existsSync(folder + '/a.mp4')) fs.writeFileSync(folder + '/a.mp4', crypto.randomBytes(size));
  const boot = async () => { const a = app({ home, folder, client: { api: m.url, uploads: m.url, retryWait: 5 }, jobs: { pollEvery: 15 } }); await new Promise(r => a.server.listen(0, '127.0.0.1', r)); a.base = `http://127.0.0.1:${a.server.address().port}`; return a; };
  const s = { m, home, folder, a: await boot() }; s.stop = () => { clearTimeout(s.a.jobs.timer); s.a.server.closeAllConnections(); s.a.server.close(); }; s.reboot = async () => { s.stop(); s.a = await boot(); };
  s.call = async (method, url, body, headers = {}) => { const r = await fetch(s.a.base + url, { method, headers: { 'x-post-everywhere': '1', ...headers }, body: body === undefined ? undefined : typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
  s.settle = async () => { for (let i = 0; i < 400; i++) { const { jobs } = await s.call('GET', '/api/jobs'); if (jobs.length && !jobs.some(j => j.targets.some(x => ['waiting', 'uploading', 'sending'].includes(x.state)))) return jobs; await tick(10); } throw new Error('never settled'); };
  t.after(() => { s.stop(); m.close(); fs.rmSync(home, { recursive: true, force: true }); });
  if (key) assert.equal((await s.call('POST', '/api/key', { key: m.key })).status, 200); s.video = (await s.call('GET', '/api/state')).videos[0].id; return s;
}
const go = (s, more = {}) => s.call('POST', '/api/post', { video: s.video, title: 'My title', when: 'now', coverMs: 1234, ai: true, targets: all, ...more });

test('one video goes to all three with one upload and the right settings', async t => {
  const s = await setup(t); assert.equal((await go(s)).status, 200); const [job] = await s.settle();
  assert.deepEqual(job.targets.map(x => x.state), ['live', 'live', 'live']); assert.ok(job.targets.every(x => x.link.startsWith('https://example.com/')));
  assert.equal(s.m.log.filter(l => l === 'POST /uploads').length, 1); const sha = crypto.createHash('sha256').update(fs.readFileSync(s.folder + '/a.mp4')).digest('hex'); assert.equal(s.m.assets.asset1.sha, sha);
  const [yt, tt, ig] = s.m.posts.map(p => p.input);
  assert.deepEqual(yt.metadata, { youtube: { title: 'My title', categoryId: '27', privacy: 'public', madeForKids: false, type: 'short', isAiGenerated: true } }); assert.equal(yt.assets[0].video.metadata, undefined);
  assert.deepEqual(tt.metadata, { tiktok: { isAiGenerated: true } }); assert.equal(tt.assets[0].video.metadata.thumbnailOffset, 1234); assert.deepEqual(ig.metadata, { instagram: { type: 'reel', shouldShareToFeed: true, isAiGenerated: true } });
  assert.ok([yt, tt, ig].every(i => i.mode === 'shareNow' && i.schedulingType === 'automatic' && i.text === 'Hello #money'));
});
test('the same video is not posted twice unless asked', async t => {
  const s = await setup(t); await go(s); assert.equal((await go(s)).status, 409); await s.settle(); await s.reboot(); assert.equal((await go(s)).status, 409); assert.equal(s.m.posts.length, 3); assert.equal((await go(s, { again: ['c-yt', 'c-tt', 'c-ig'] })).status, 200); await s.settle(); assert.equal(s.m.posts.length, 6);
});
const tt = [all[1]];
for (const kind of ['unexpected', 'proxy', 'typed']) test(`an unclear answer (${kind}) is never retried`, async t => { const s = await setup(t, { fail: { tiktok: kind } }); await go(s); const [job] = await s.settle(); assert.deepEqual(job.targets.map(x => x.state), ['live', 'unsure', 'live']); await s.call('POST', '/api/retry', { job: job.id }); await s.settle(); assert.equal(s.m.posts.length, 3); });
test('a warning next to a success is a success', async t => { const s = await setup(t, { fail: { tiktok: 'warning' } }); await go(s); const [job] = await s.settle(); assert.equal(job.targets[1].state, 'live'); });
test('drafts count as already there, and drafts published in Buffer show as live', async t => {
  const s = await setup(t); await go(s, { when: 'draft' }); await s.settle(); let r = await go(s); assert.equal(r.status, 409); assert.match(r.error, /draft/); s.m.posts.forEach(p => { p.status = 'sent'; }); r = await go(s); assert.equal(r.status, 409); assert.match(r.error, /already went to/); assert.deepEqual((await s.settle())[0].targets.map(x => x.state), ['live', 'live', 'live']);
  s.m.posts.length = 0; const s2 = await setup(t); await go(s2, { when: 'draft' }); await s2.settle(); s2.m.posts.length = 0; assert.equal((await go(s2)).status, 200);
});
test('agreeing to repeat one account does not cover another', async t => { const s = await setup(t); await go(s); await s.settle(); const r = await go(s, { targets: all.slice(0, 2), again: ['c-tt'] }); assert.equal(r.status, 409); assert.deepEqual(r.taken, ['c-yt']); assert.equal((await go(s, { targets: tt, again: ['c-tt'] })).status, 200); });
test('a post fixed inside Buffer is not posted again', async t => { const s = await setup(t, { fail: { tiktok: 'later' } }); await go(s); let [job] = await s.settle(); s.m.posts[1].status = 'sent'; s.m.fail = {}; await s.call('POST', '/api/retry', { job: job.id }); [job] = await s.settle(); assert.equal(job.targets[1].state, 'live'); assert.equal(s.m.posts.length, 3); });
test('retry never turns a passed time into a public post by itself', async t => {
  const s = await setup(t, { fail: { tiktok: 'refuse' } }), dueAt = new Date(Date.now() + 864e5).toISOString(); await go(s, { when: 'schedule', dueAt }); await s.settle(); const j = s.a.jobs.list[0]; j.targets.forEach(x => { x.dueAt = new Date(Date.now() - 1000).toISOString(); }); s.m.posts.forEach(p => { p.dueAt = j.targets[0].dueAt; }); s.m.fail = {};
  const r = await s.call('POST', '/api/retry', { job: j.id }); assert.equal(r.status, 409); assert.equal(r.late, true); assert.equal(s.m.posts.length, 2); assert.equal((await s.call('POST', '/api/retry', { job: j.id, now: true })).status, 200); await s.settle(); assert.equal(s.m.posts[2].input.mode, 'shareNow'); assert.equal(j.targets[0].when, 'schedule');
  j.targets.forEach(x => { x.next = 0; }); s.a.jobs.poll(); for (let i = 0; i < 100 && j.targets.some(x => x.state !== 'live'); i++) await tick(20); assert.deepEqual(j.targets.map(x => x.state), ['live', 'live', 'live']);
});
test('a time that passes during the upload is not sent', async t => { const s = await setup(t); await go(s, { when: 'draft' }); await s.settle(); s.m.posts.length = 0; const j = s.a.jobs.list[0]; j.targets.forEach(x => Object.assign(x, { state: 'failed', when: 'schedule', dueAt: new Date(Date.now() - 5).toISOString() })); s.a.jobs.go(j, j.targets); await tick(100); assert.equal(s.m.posts.length, 0); assert.match(j.targets[0].error, /time passed/); });
test('trouble at Buffer does not look like a deleted post', async t => { const s = await setup(t, { sick: true }); await go(s); while (s.m.posts.length < 3) await tick(5); await tick(600); assert.ok(s.a.jobs.list[0].targets.every(x => x.state === 'sending')); s.m.sick = false; s.a.jobs.list[0].targets.forEach(x => { x.next = 0; x.wait = 15; }); s.a.jobs.poll(); assert.ok((await s.settle())[0].targets.every(x => x.state === 'live')); });
test('a very long pause from Buffer is respected', async t => { const s = await setup(t, { limited: true }); await go(s); while (s.m.posts.length < 3) await tick(5); await tick(300); const n = s.m.log.length; await tick(500); assert.ok(s.m.log.length - n <= 1, `${s.m.log.length - n} requests`); });
test('a history file that is busy for a moment, or for good', async t => {
  const s = await setup(t), real = fs.renameSync; let bad = 2; fs.renameSync = (a, b) => { if (b.endsWith('history.json') && bad-- > 0) throw Object.assign(new Error('EPERM'), { code: 'EPERM' }); return real(a, b); }; t.after(() => { fs.renameSync = real; });
  await go(s); assert.ok((await s.settle())[0].targets.every(x => x.state === 'live')); bad = 1e9; assert.equal((await go(s, { again: ['c-yt', 'c-tt', 'c-ig'] })).status, 500); assert.equal(s.m.posts.length, 3);
});
test('a replaced file is not posted under the old name', async t => { const s = await setup(t, { noUpload: true }); await go(s); const [job] = await s.settle(); s.m.noUpload = false; fs.writeFileSync(s.folder + '/a.mp4', 'different'); await s.call('POST', '/api/retry', { job: job.id }); assert.match((await s.settle())[0].targets[0].error, /changed/); assert.equal(s.m.posts.length, 0); });
test('a big upload whose last answer is lost stops', async t => { const s = await setup(t, { loseLast: true }, { size: 96_000_000 }); await go(s); const [job] = await s.settle(); assert.equal(job.targets[0].state, 'failed'); assert.ok(s.m.log.length < 20); });
test('letters survive, and unknown settings are refused', async t => {
  const s = await setup(t), port = s.a.server.address().port, text = 'Пари 🦆 '.repeat(200).trim(), body = Buffer.from(JSON.stringify({ video: s.video, title: 'т', when: 'now', targets: [{ channelId: 'c-tt', text }] }));
  await new Promise(ok => { const r = http.request({ port, host: '127.0.0.1', method: 'POST', path: '/api/post', headers: { 'x-post-everywhere': '1' } }, x => { x.resume(); x.on('end', ok); }); let i = 0; const f = () => { if (i >= body.length) return r.end(); r.write(body.subarray(i, i += 1201)); setTimeout(f, 8); }; f(); }); await s.settle(); assert.equal(s.m.posts[0].input.text, text); assert.equal((await go(s, { privacy: 'oops', targets: [all[0]] })).status, 400);
});
test('two files with one name at the same time are both kept', async t => { const s = await setup(t), put = c => s.call('PUT', '/api/file?name=same.mp4', new Uint8Array(3e6).fill(c)), r = await Promise.all([put(1), put(2)]); assert.ok(r.every(x => x.status === 200)); const got = ['same.mp4', 'same (2).mp4'].map(n => { const b = fs.readFileSync(`${s.home}/videos/${n}`); assert.ok(b.length === 3e6 && b.every(x => x === b[0])); return b[0]; }); assert.deepEqual(got.sort(), [1, 2]); });
test('a phone reminder needs a phone, and quoted folders work', async t => { const s = await setup(t); Object.assign(s.m.channels[0], { type: 'profile', hasActiveMemberDevice: false }); await s.call('GET', '/api/state?fresh=1'); const r = await go(s); assert.equal(r.status, 400); assert.match(r.error, /Buffer app/); assert.equal((await s.call('POST', '/api/folder', { folder: `"${s.folder}"` })).status, 200); });
test('one refusal does not stop the others, and only that one is tried again', async t => {
  const s = await setup(t, { fail: { tiktok: 'refuse' } }); await go(s); let [job] = await s.settle(); assert.deepEqual(job.targets.map(x => x.state), ['live', 'failed', 'live']); assert.match(job.targets[1].error, /too long/);
  s.m.fail = {}; assert.equal((await s.call('POST', '/api/retry', { job: job.id })).status, 200); [job] = await s.settle(); assert.deepEqual(job.targets.map(x => x.state), ['live', 'live', 'live']); assert.equal(s.m.posts.length, 3); assert.equal(s.m.log.filter(l => l === 'POST /uploads').length, 1);
});
test('a failure that comes later is shown with help', async t => { const s = await setup(t, { fail: { tiktok: 'later' } }); await go(s); const [job] = await s.settle(); assert.equal(job.targets[1].state, 'failed'); assert.match(job.targets[1].error, /could not process/); assert.ok(job.targets[1].help); });
test('no answer from Buffer is never sent again by itself', async t => { const s = await setup(t, { fail: { tiktok: 'hang' } }); await go(s); const [job] = await s.settle(); assert.equal(job.targets[1].state, 'unsure'); assert.equal(s.m.posts.length, 3); await s.call('POST', '/api/retry', { job: job.id }); await s.settle(); assert.equal(s.m.posts.length, 3); assert.equal((await go(s, { targets: [all[1]] })).status, 409); });
test('a post deleted in Buffer does not hide the others', async t => { const s = await setup(t, { sendAfter: 4 }); await go(s); while (s.m.posts.length < 3) await tick(5); s.m.posts.splice(1, 1); const [job] = await s.settle(); assert.deepEqual(job.targets.map(x => x.state), ['live', 'unsure', 'live']); });
test('schedule and drafts', async t => {
  const s = await setup(t); assert.equal((await go(s, { when: 'schedule', dueAt: new Date(Date.now() - 1000).toISOString() })).status, 400); const dueAt = new Date(Date.now() + 864e5).toISOString();
  await go(s, { when: 'schedule', dueAt }); let [job] = await s.settle(); assert.ok(job.targets.every(x => x.state === 'scheduled')); assert.ok(s.m.posts.every(p => p.input.mode === 'customScheduled' && p.input.dueAt === dueAt));
  await go(s, { when: 'draft' }); [job] = await s.settle(); assert.ok(job.targets.every(x => x.state === 'draft')); assert.ok(s.m.posts.slice(3).every(p => p.input.saveToDraft === true));
});
test('big files go in parts and survive a dropped connection', async t => { const s = await setup(t, { dropParts: 1 }, { size: 96_000_000 }); await go(s); const [job] = await s.settle(); assert.ok(job.targets.every(x => x.state === 'live'), JSON.stringify(job.targets.map(x => x.error))); assert.equal(s.m.assets.asset1.size, 96_000_000); assert.equal(s.m.assets.asset1.sha, crypto.createHash('sha256').update(fs.readFileSync(s.folder + '/a.mp4')).digest('hex')); });
test('a personal Instagram becomes a phone reminder', async t => { const s = await setup(t); s.m.channels[0].type = 'profile'; await s.call('GET', '/api/state?fresh=1'); await go(s); const [job] = await s.settle(); assert.equal(job.targets[2].state, 'reminder'); assert.equal(s.m.posts[2].input.schedulingType, 'notification'); });
test('a key without upload permission says so', async t => { const s = await setup(t, { noUpload: true }); await go(s); const [job] = await s.settle(); assert.ok(job.targets.every(x => x.state === 'failed' && /assets:write/.test(x.error))); assert.equal(s.m.posts.length, 0); });
test('a disconnected account is refused before anything is sent', async t => { const s = await setup(t); s.m.channels[2].isDisconnected = true; await s.call('GET', '/api/state?fresh=1'); assert.equal((await go(s)).status, 400); assert.equal(s.m.posts.length, 0); });
test('a crash while sending never posts twice', async t => {
  const s = await setup(t); await go(s); await s.settle(); const f = s.home + '/history.json', h = JSON.parse(fs.readFileSync(f)); s.stop(); Object.assign(h[0].targets[0], { state: 'sending', postId: undefined }); Object.assign(h[0].targets[1], { state: 'uploading', postId: undefined }); fs.writeFileSync(f, JSON.stringify(h)); await s.reboot();
  const [job] = await s.settle(); assert.deepEqual(job.targets.map(x => x.state), ['unsure', 'failed', 'live']); assert.equal(s.m.posts.length, 3);
});
test('the key: wrong one refused, kept private, never shown', async t => {
  const s = await setup(t, {}, { key: false }); assert.equal((await s.call('POST', '/api/key', { key: 'wrong-key-000' })).status, 400); assert.equal((await s.call('GET', '/api/state')).hasKey, false); await s.call('POST', '/api/key', { key: s.m.key });
  assert.ok(!JSON.stringify(await s.call('GET', '/api/state')).includes(s.m.key)); if (process.platform !== 'win32') assert.equal(fs.statSync(s.home + '/settings.json').mode & 0o777, 0o600); await s.call('POST', '/api/forget', {}); assert.ok(!fs.readFileSync(s.home + '/settings.json', 'utf8').includes(s.m.key));
});
test('other websites cannot use the app', async t => {
  const s = await setup(t), port = s.a.server.address().port, body = { video: s.video, title: 'x', when: 'now', targets: all };
  const raw = (method, p, headers, data) => new Promise(ok => { const r = http.request({ port, host: '127.0.0.1', method, path: p, headers }, x => { x.resume(); ok(x.statusCode); }); r.end(data); });
  assert.equal(await raw('GET', '/api/state', { host: 'evil.example' }), 403); assert.equal(await raw('POST', '/api/post', { host: `127.0.0.1:${port}` }, JSON.stringify(body)), 403); assert.equal(await raw('POST', '/api/post', { host: `127.0.0.1:${port}`, 'x-post-everywhere': '1', origin: 'http://evil.example' }, JSON.stringify(body)), 403);
  for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2fsrc/server.mjs', '/video/../../package.json']) assert.equal(await raw('GET', p, { host: `127.0.0.1:${port}` }), 404, p); assert.equal(s.m.posts.length, 0);
});
test('adding a file and playing part of it', async t => {
  const s = await setup(t), r = await s.call('PUT', '/api/file?name=' + encodeURIComponent('../../new clip.mp4'), new Uint8Array([1, 2, 3, 4, 5])); assert.equal(r.status, 200); assert.ok(fs.existsSync(s.home + '/videos/new clip.mp4')); assert.equal((await s.call('PUT', '/api/file?name=a.exe', 'x')).status, 400);
  const p = await fetch(`${s.a.base}/video/${r.id}`, { headers: { range: 'bytes=1-3' } }); assert.equal(p.status, 206); assert.deepEqual([...new Uint8Array(await p.arrayBuffer())], [2, 3, 4]);
});
test('texts from POSTS.md, and the limits', () => {
  const x = readTexts(fs.readFileSync(new URL('../../money-fair-shorts/POSTS.md', import.meta.url), 'utf8')); assert.equal(x['grid-bot.mp4'].title, 'This bot pays you while you lose'); assert.match(x['copy-the-boss.mp4'].text, /^When a boss[\s\S]*#learnontiktok$/); assert.equal(Object.keys(x).length, 3);
  assert.equal(textFor('instagram', 'a #learnontiktok'), 'a #reels'); for (const [service] of [['youtube'], ['tiktok'], ['instagram']]) for (const v of Object.values(x)) assert.deepEqual(problems({ service, title: v.title, text: textFor(service, v.text) }), []);
  assert.equal(problems({ service: 'youtube', title: '', text: 'a<b' }).length, 2); assert.equal(problems({ service: 'tiktok', title: '', text: 'x'.repeat(2201) }).length, 1); assert.equal(problems({ service: 'instagram', title: '', text: '#a '.repeat(31) }).length, 1);
});
