import test from 'node:test';
import assert from 'node:assert/strict';
import { world, MIN, HOUR, DAY, START } from './helpers.js';

const LOST = { youtube: /PUT .*session/, tiktok: /Create$/, instagram: /media_publish/ };
const copies = (w, service) => ({ youtube: w.state.youtube.videos, tiktok: w.state.buffer.posts, instagram: w.state.instagram.media }[service]);
/** A post whose last request went through while the answer got lost. */
async function lost(w, service, due, extra) {
  w.state.faults.push({ on: LOST[service], times: 1, do: 'process-then-drop' });
  const p = await w.post(service, due, extra);
  await w.settle();
  assert.equal(copies(w, service).length, 1, 'the platform has it');
  assert.equal(p.t().status, 'scheduled');
  assert.ok(p.t().error, 'and we do not know');
  return p;
}
const edit = (w, p, service, patch) => w.app.posts.save(p.id, { caption: 'New words', mediaId: p.media.id, targets: [{ channelId: w.ch[service], options: service === 'youtube' ? { title: 'New' } : {}, when: START + 3 * HOUR, ...patch }] });

for (const service of ['youtube', 'tiktok']) {
  test(`${service}: a change after a lost answer replaces the copy, never adds one`, async (t) => {
    const w = await world(t); await w.connectAll();
    const p = await lost(w, service, START + 5 * HOUR);
    const first = copies(w, service)[0].id;
    edit(w, p, service);
    await w.at(START + 5 * MIN);
    assert.equal(p.t().status, 'handed_off');
    const [only, ...rest] = copies(w, service);
    assert.equal(rest.length, 0);
    assert.notEqual(only.id, first);
    assert.equal(only.text ?? only.snippet.description, 'New words');
    assert.equal(Date.parse(only.dueAt ?? only.status.publishAt), START + 3 * HOUR);
  });

  test(`${service}: post now, draft and delete also deal with the lost copy`, async (t) => {
    const w = await world(t); await w.connectAll();
    const now = await lost(w, service, START + 5 * HOUR);
    await w.app.posts.postNow(now.t().id);
    for (const m of [3, 5]) await w.at(START + m * MIN);
    assert.equal(now.t().status, 'published', now.t().error);
    assert.equal(copies(w, service).length, 1);
    copies(w, service).length = 0;

    const draft = await lost(w, service, START + 6 * HOUR);
    edit(w, draft, service, { when: 'draft' });
    await w.settle();
    assert.equal(draft.t().status, 'draft');
    assert.equal(copies(w, service).length, 0, 'a draft leaves nothing waiting');

    const gone = await lost(w, service, START + 7 * HOUR);
    await w.app.posts.remove(gone.id);
    assert.equal(copies(w, service).length, 0);

    const dropped = await lost(w, service, START + 8 * HOUR);
    assert.throws(() => w.app.posts.save(dropped.id, { caption: 'x', mediaId: dropped.media.id, targets: [] }), /may already be waiting/);
    assert.ok(dropped.t());
  });
}

test('a lost copy that is already public is kept and reported, never posted again', async (t) => {
  for (const service of ['youtube', 'tiktok', 'instagram']) {
    await t.test(service, async (tt) => {
      const w = await world(tt); await w.connectAll();
      w.state.faults.push({ on: LOST[service], times: 1, do: 'process-then-drop' });
      const p = await w.post(service, 'now');
      for (let i = 0; i < 4 && w.state.faults[0].times; i++) await w.at(START + i * 20000);
      edit(w, p, service);
      for (let i = 2; i < 8; i++) await w.at(START + i * MIN);
      assert.equal(p.t().status, 'published', p.t().error);
      assert.match(p.t().warning, /already gone out/);
      assert.equal(copies(w, service).length, 1);
      assert.ok(p.t().published_at <= START + 8 * MIN);
    });
  }
});

test('retrying without a change adopts the lost copy and finishes the rest', async (t) => {
  const w = await world(t); await w.connectAll();
  for (const [service, extra] of [['instagram', { options: { firstComment: 'Source' } }], ['youtube', { thumb: { imageId: (await w.image()).id, own: true } }]]) {
    w.state.faults.push({ on: LOST[service], times: 1, do: 'process-then-drop' });
    const p = await w.post(service, 'now', extra);
    for (let i = 0; i < 4 && w.state.faults.at(-1).times; i++) await w.at(w.clock.now + 20000);
    w.app.db.run("UPDATE targets SET status = 'failed', next_at = NULL WHERE id = ?", p.t().id);
    w.app.posts.retry(p.t().id);
    for (let i = 0; i < 4; i++) await w.at(w.clock.now + MIN);
    assert.equal(p.t().status, 'published', p.t().error);
    assert.equal(p.t().warning, null);
    assert.equal(copies(w, service).length, 1);
  }
  assert.equal(w.state.instagram.comments[0].message, 'Source');
  assert.equal(Object.keys(w.state.youtube.thumbs).length, 1);
});

test('after a disconnect a lost copy blocks a second one, but the post can still be deleted', async (t) => {
  const w = await world(t); await w.connectAll();
  w.app.channels.update(w.ch.youtube, { publishVia: 'buffer' });
  w.state.faults.push({ on: /Create$/, times: 1, do: 'process-then-drop' });
  const p = await w.post('youtube', START + 5 * HOUR);
  await w.settle();
  w.app.channels.disconnect('buffer', w.state.buffer.org.id);
  await w.app.posts.move(p.t().id, START + 6 * HOUR);
  await w.at(START + 10 * MIN);
  assert.equal(w.state.youtube.videos.length, 0);
  assert.match(p.t().error, /Connect this channel again/);
  await w.app.posts.remove(p.id);
  assert.equal(p.t(), undefined);
});

test('a delete that fails halfway leaves everything else scheduled', async (t) => {
  const w = await world(t); await w.connectAll();
  const media = await w.video();
  w.state.faults.push({ on: /Create$/, times: 1, do: 'process-then-drop' });
  const id = w.app.posts.save(null, { caption: 'x', mediaId: media.id, targets: [{ channelId: w.ch.tiktok, options: {}, when: START + 5 * HOUR }, { channelId: w.ch.youtube, options: { title: 'T' }, when: START + 5 * HOUR }] });
  await w.settle();
  w.state.faults.push({ on: /DELETE \/youtube/, times: 1, do: { status: 503, body: {} } });
  await assert.rejects(w.app.posts.remove(id));
  await w.settle();
  assert.deepEqual(w.app.posts.targetsOf(id).map((x) => x.status), ['handed_off', 'handed_off']);
  assert.equal(w.state.buffer.posts.length, 1);
});

test('YouTube: a time within ten minutes is kept, not published at once', async (t) => {
  const w = await world(t); await w.connectAll();
  const p = await w.post('youtube', START + 8 * MIN);
  await w.at(START + 7 * MIN);
  assert.equal(w.state.youtube.videos.length, 0);
  await w.at(START + 8 * MIN);
  assert.equal(p.t().status, 'published');
});

test('an upload cut off before a long break is not finished days later by surprise', async (t) => {
  const w = await world(t); await w.connectAll();
  w.state.youtube.cutUploadAt = 1000;
  const p = await w.post('youtube', START + 2 * HOUR);
  await w.settle();
  await w.at(START + 2 * DAY);
  assert.equal(p.t().status, 'failed');
  assert.match(p.t().error, /not running/);
  assert.equal(w.state.youtube.videos.length, 0);
});

test('deleted or sent in Buffer itself: no dead ends, no second copy', async (t) => {
  const w = await world(t); await w.connectAll();
  const a = await w.post('tiktok', START + 5 * HOUR), b = await w.post('tiktok', START + 6 * HOUR), c = await w.post('tiktok', START + 7 * HOUR);
  await w.settle();
  const [pa, pb, pc] = w.state.buffer.posts;
  w.state.buffer.posts = [pb, pc];
  await w.app.posts.remove(a.id);
  assert.ok(pa);
  Object.assign(pb, { status: 'sent', sentAt: new Date(START).toISOString(), externalLink: 'https://www.tiktok.com/@x/video/1' });
  await assert.rejects(w.app.posts.pullBack(b.t().id), /already sent/);
  await w.settle();
  assert.equal(b.t().status, 'published');
  w.state.buffer.posts = [pb];
  await w.app.posts.importBuffer(w.state.buffer.org.id);
  await w.settle();
  assert.equal(c.t().status, 'failed');
  assert.match(c.t().error, /deleted in Buffer/);
});

test('posts due now do not wait behind uploads for later', async (t) => {
  const w = await world(t); await w.connectAll();
  let running = 0, most = 0, release;
  const gate = new Promise((ok) => { release = ok; });
  const real = w.app.providers.youtube.publish;
  w.app.providers.youtube.publish = async (a) => { running++; most = Math.max(most, running); await gate; running--; return real(a); };
  for (let i = 0; i < 5; i++) await w.post('youtube', START + 5 * HOUR + i * MIN);
  const now = await w.post('tiktok', 'now');
  w.app.scheduler.tick();
  for (let i = 0; i < 50 && now.t().status !== 'handed_off'; i++) await new Promise((ok) => { setTimeout(ok, 20); });
  assert.equal(now.t().status, 'handed_off');
  assert.equal(most, 2);
  release();
  await w.settle();
});

test('Buffer requests stay far below the free monthly allowance', async (t) => {
  const w = await world(t); await w.connectAll();
  await w.settle();
  const before = w.state.log.length;
  for (let m = 0; m < 24 * 60; m += 10) await w.at(START + m * MIN);
  await w.app.stats.idle();
  const day = w.state.log.slice(before).filter((l) => l.startsWith('POST /buffer ')).length;
  assert.ok(day * 30 < 1500, `${day} a day`);
});

test('settings made in Buffer come along', async (t) => {
  const w = await world(t);
  const mk = (id, channelId, channelService, metadata) => ({ id, status: 'scheduled', text: 'x', dueAt: new Date(START + 4 * DAY).toISOString(), channelId, channelService, metadata, assets: [{ id: `a${id}`, video: {} }] });
  w.state.buffer.posts = [
    mk('1', 'b1', 'tiktok', { isAiGenerated: true, isBrandOrganic: false, isBrandedContent: true }),
    mk('2', 'b2', 'instagram', { isAiGenerated: true, shouldShareToFeed: false, trialReelGraduationStrategy: 'manual', collaborators: ['friend'] }),
    mk('3', 'b3', 'youtube', { title: 'T', category: { categoryId: '20' }, privacy: 'unlisted', madeForKids: false, notifySubscribers: false }),
  ];
  await w.connectAll();
  await w.app.posts.importBuffer(w.state.buffer.org.id);
  const of = (id) => { const r = w.app.db.get('SELECT options, warning FROM targets WHERE remote_id = ?', id); return { ...JSON.parse(r.options), warning: r.warning }; };
  assert.deepEqual([of('1').aiGenerated, of('1').brandedContent, of('1').warning], [true, true, null]);
  assert.deepEqual([of('2').aiGenerated, of('2').trial, of('2').shareToFeed], [true, 'MANUAL', false]);
  assert.match(of('2').warning, /collaborators/);
  assert.deepEqual([of('3').categoryId, of('3').visibility, of('3').notifySubscribers], ['20', 'unlisted', false]);
});

test('one account under two names is never posted to twice', async (t) => {
  const w = await world(t);
  const { app } = w;
  w.state.buffer.channels[1].displayName = 'The Money Fair | Finance facts';
  app.channels.addBuffer(await app.providers.buffer.connect('buffer-key'));
  app.channels.addDirect('instagram', await app.providers.instagram.connect('ig-first'));
  assert.equal(app.channels.list().filter((c) => c.service === 'instagram').length, 1, 'recognised by its handle');

  w.state.buffer.channels[1].name = 'something.else';
  app.channels.disconnect('instagram', '178414');
  app.db.run("UPDATE channels SET handle = 'something.else' WHERE service = 'instagram'");
  const id = app.channels.addDirect('instagram', await app.providers.instagram.connect('ig-first'));
  const two = app.channels.list().filter((c) => c.service === 'instagram');
  assert.equal(two.length, 2);
  assert.equal(app.channels.get(id).publish_via, 'none', 'not used until the owner decides');
  app.channels.addDirect('instagram', await app.providers.instagram.connect('ig-first'));
  assert.equal(app.channels.get(id).publish_via, 'none', 'signing in again does not answer the question');
  app.channels.merge(id, two.find((c) => c.id !== id).id);
  const [one, ...none] = app.channels.list().filter((c) => c.service === 'instagram');
  assert.equal(none.length, 0);
  assert.deepEqual([one.publish_via, one.stats_via, one.direct_account, Boolean(one.buffer_channel)], ['buffer', 'direct', '178414', true]);
});

test('TikTok numbers first, Buffer second: joining them turns posting on', async (t) => {
  const w = await world(t);
  const { app } = w;
  app.connections.setAppKeys('tiktok', { clientId: 'a', clientSecret: 'b' });
  const id = app.channels.addDirect('tiktok', await app.providers.tiktok.connect('good-code', 'x', 'v'));
  app.db.run("UPDATE channels SET name = 'Another name' WHERE id = ?", id);
  app.channels.addBuffer(await app.providers.buffer.connect('buffer-key'));
  const other = app.channels.list().find((c) => c.service === 'tiktok' && c.id !== id);
  assert.equal(other.publish_via, 'none');
  app.channels.merge(other.id, id);
  assert.equal(app.channels.get(id).publish_via, 'buffer');
});

test('reconnecting a platform brings early hand-over back', async (t) => {
  const w = await world(t); await w.connectAll();
  const due = START + 3 * DAY;
  const p = await w.post('youtube', due);
  w.app.channels.disconnect('buffer', w.state.buffer.org.id);
  w.app.channels.disconnect('youtube', 'UCfake');
  assert.equal(p.t().next_at, due);
  w.app.channels.addDirect('youtube', await w.app.providers.youtube.connect('good-code', 'x'));
  assert.equal(p.t().next_at, due - DAY);
});

test('numbers read before Buffer knew the link are not counted twice', async (t) => {
  const w = await world(t); await w.connectAll();
  const post = { id: 'p1', status: 'sent', text: 'Clip', sentAt: new Date(START - DAY).toISOString(), dueAt: new Date(START - DAY).toISOString(), channelId: 'b1', channelService: 'tiktok', externalLink: null, assets: [], metrics: [{ type: 'views', value: 400 }] };
  w.state.buffer.posts = [post];
  await w.app.stats.refresh(w.ch.tiktok);
  post.externalLink = 'https://www.tiktok.com/@themoneyfair/video/7123456789';
  w.clock.now += HOUR;
  await w.app.stats.refresh(w.ch.tiktok);
  assert.equal(w.app.stats.report(28, [w.ch.tiktok]).videos.length, 1);
});

test('what Instagram would refuse is caught while writing', async (t) => {
  const w = await world(t); await w.connectAll();
  const b = Buffer.alloc(3000, 7); b.writeUInt32BE(0x1a45dfa3, 0);
  const { Readable } = await import('node:stream');
  const webm = await w.app.files.receive(Readable.from([b]), 'clip.webm');
  await assert.rejects(w.post('instagram', START + HOUR, { media: webm }), /MP4 and MOV/);
  await w.post('tiktok', START + HOUR, { media: webm });
  const caption = `${'a'.repeat(2180)}${'\n'.repeat(15)}`;
  await w.post('instagram', START + HOUR, { caption });
  w.app.channels.update(w.ch.instagram, { publishVia: 'buffer' });
  await assert.rejects(w.post('instagram', START + HOUR, { caption }), /10 characters too long/);
});

test('a changed secret asks for new sign-ins instead of breaking the app', async (t) => {
  const w = await world(t); await w.connectAll();
  w.config.secret = 'another';
  await w.restart();
  const s = await (await fetch(`${w.url}/api/state`)).json();
  assert.equal(s.apps.youtube, true);
  await w.app.stats.refreshAll();
  assert.match(w.app.channels.get(w.ch.youtube).stats_error, /Connect again/);
  const r = await fetch(`${w.url}/oauth/youtube/start`, { redirect: 'manual' });
  assert.match(decodeURIComponent(r.headers.get('location')), /cannot be read/);
});
