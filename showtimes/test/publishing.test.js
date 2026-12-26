import test from 'node:test';
import assert from 'node:assert/strict';
import { world, MIN, HOUR, DAY, START } from './helpers.js';

test('YouTube: handed over a day early with its own timer, then thumbnail, then confirmed', async (t) => {
  const w = await world(t); await w.connectAll();
  w.state.processing = true;
  const image = await w.image();
  const due = START + 3 * DAY;
  const p = await w.post('youtube', due, { thumb: { imageId: image.id, offsetMs: 900 }, options: { tags: 'money, coins', aiGenerated: true } });
  await w.settle();
  assert.equal(p.t().status, 'scheduled');
  assert.equal(w.state.youtube.videos.length, 0, 'nothing leaves before the hand-over window');
  await w.at(due - 24 * HOUR);
  const [v] = w.state.youtube.videos;
  assert.equal(p.t().status, 'handed_off');
  assert.deepEqual([v.status.privacyStatus, Date.parse(v.status.publishAt), v.status.containsSyntheticMedia], ['private', due, true]);
  assert.deepEqual(v.snippet.tags, ['money', 'coins']);
  assert.equal(w.state.youtube.thumbs[v.id], undefined, 'waits for processing');
  w.state.processing = false;
  await w.at(due - 23 * HOUR);
  assert.equal(w.state.youtube.thumbs[v.id], 500);
  await w.at(due + 2 * MIN);
  assert.equal(p.t().status, 'published');
  assert.equal(w.state.youtube.videos.length, 1);
});

test('YouTube: a cut upload carries on, and a lost answer never makes a second video', async (t) => {
  const w = await world(t); await w.connectAll();
  w.state.youtube.cutUploadAt = 1000;
  const p = await w.post('youtube', 'now');
  await w.settle();
  assert.equal(p.t().status, 'scheduled');
  w.state.faults.push({ on: /PUT \/upload\/youtube\/v3\/session/, times: 1, do: 'drop' });
  await w.at(START + 2 * MIN);
  w.state.faults.push({ on: /PUT \/upload\/youtube\/v3\/session/, times: 1, do: 'process-then-drop' });
  await w.at(START + 10 * MIN);
  await w.at(START + 20 * MIN);
  await w.at(START + 30 * MIN);
  assert.equal(p.t().status, 'published');
  assert.equal(w.state.youtube.videos.length, 1);
  assert.equal(Object.values(w.state.youtube.sessions).length, 1);
  assert.equal(Object.values(w.state.youtube.sessions)[0].got, 3000);
});

test('Instagram: prepared before, posted on time, first comment added', async (t) => {
  const w = await world(t); await w.connectAll();
  const image = await w.image();
  const due = START + 2 * HOUR;
  const p = await w.post('instagram', due, { options: { firstComment: 'Sources here' }, thumb: { imageId: image.id, own: true } });
  await w.at(due - 11 * MIN);
  assert.equal(Object.keys(w.state.instagram.containers).length, 0);
  for (let m = 10; m > 0; m--) await w.at(due - m * MIN);
  const [c] = Object.values(w.state.instagram.containers);
  assert.equal(c.status_code, 'FINISHED');
  assert.match(c.cover_url, /\/m\/.*video\.jpg$/);
  assert.deepEqual(w.state.instagram.fetched, [200], 'Instagram could download the video without a login');
  assert.equal(w.state.instagram.media.length, 0, 'not a minute early');
  await w.at(due);
  assert.equal(p.t().status, 'published');
  assert.match(p.t().remote_url, /instagram\.com\/reel/);
  assert.equal(w.state.instagram.comments[0].message, 'Sources here');
});

test('Instagram: publish went through but the answer was lost, so it is found and not repeated', async (t) => {
  const w = await world(t); await w.connectAll();
  w.state.faults.push({ on: /media_publish/, times: 1, do: 'process-then-drop' });
  const p = await w.post('instagram', 'now');
  for (let i = 0; i < 10; i++) await w.at(START + i * MIN);
  assert.equal(p.t().status, 'published');
  assert.equal(w.state.instagram.media.length, 1);
  assert.equal(p.t().remote_id, w.state.instagram.media[0].id);
});

test('Instagram: editing after the video was prepared sends the new text', async (t) => {
  const w = await world(t); await w.connectAll();
  const due = START + 5 * MIN;
  const p = await w.post('instagram', due, { caption: 'Old' });
  await w.at(START + MIN);
  w.app.posts.save(p.id, { caption: 'New', mediaId: p.media.id, targets: [{ channelId: w.ch.instagram, options: {}, when: due }] });
  for (let i = 1; i < 9; i++) await w.at(START + i * MIN);
  assert.deepEqual(w.state.instagram.media.map((m) => m.caption), ['New']);
});

test('TikTok through Buffer: lost answer does not create a second post, even after an edit', async (t) => {
  const w = await world(t); await w.connectAll();
  w.state.faults.push({ on: /Create$/, times: 1, do: 'process-then-drop' });
  const p = await w.post('tiktok', START + 2 * HOUR, { thumb: { offsetMs: 26850 }, options: { aiGenerated: true } });
  await w.settle();
  assert.equal(p.t().status, 'scheduled');
  assert.equal(w.state.buffer.posts.length, 1);
  await w.app.posts.importBuffer(w.state.buffer.org.id);
  assert.equal(w.app.db.get('SELECT COUNT(*) AS n FROM targets').n, 1, 'the import does not adopt it as a stranger');
  w.app.posts.save(p.id, { caption: 'Edited', mediaId: p.media.id, targets: [{ channelId: w.ch.tiktok, options: {}, when: START + 3 * HOUR }] });
  await w.at(START + 5 * MIN);
  assert.equal(p.t().status, 'handed_off');
  assert.equal(w.state.buffer.posts.length, 1, 'the lost copy was taken back');
  assert.equal(w.state.buffer.posts[0].text, 'Edited');
  assert.equal(Date.parse(w.state.buffer.posts[0].dueAt), START + 3 * HOUR);
  await w.at(START + 4 * HOUR);
  assert.equal(p.t().status, 'published');
  assert.match(p.t().remote_url, /tiktok\.com/);
});

test('TikTok through Buffer: thumbnail moment and labels are passed on', async (t) => {
  const w = await world(t); await w.connectAll();
  await w.post('tiktok', START + 2 * HOUR, { thumb: { offsetMs: 26850 }, options: { aiGenerated: true } });
  await w.settle();
  const { input } = w.state.buffer.posts[0];
  assert.equal(input.assets[0].video.metadata.thumbnailOffset, 26850);
  assert.equal(input.metadata.tiktok.isAiGenerated, true);
});

test('TikTok through Buffer: the queue here is unlimited, Buffer only ever holds its ten', async (t) => {
  const w = await world(t); await w.connectAll();
  const media = await w.video();
  for (let i = 0; i < 25; i++) await w.post('tiktok', START + 2 * HOUR + i * 20 * MIN, { media });
  let most = 0;
  for (let m = 0; m < 14 * 60; m += 5) {
    await w.at(START + m * MIN);
    most = Math.max(most, w.state.buffer.posts.filter((p) => p.status === 'scheduled').length);
  }
  assert.equal(most, 10);
  const sent = w.state.buffer.posts.filter((p) => p.status === 'sent');
  assert.equal(sent.length, 25);
  for (const p of sent) assert.ok(Date.parse(p.sentAt) - Date.parse(p.dueAt) <= 5 * MIN, 'on time');
  assert.equal(w.app.db.get("SELECT COUNT(*) AS n FROM targets WHERE status = 'published'").n, 25);
});

test('a crash in the middle of posting resumes and posts once', async (t) => {
  for (const [service, on] of [['tiktok', /Create$/], ['youtube', /PUT .*session/], ['instagram', /media_publish/]]) {
    await t.test(service, async (tt) => {
      const w = await world(tt); await w.connectAll();
      w.state.faults.push({ on, times: 1, do: 'process-then-drop' });
      const p = await w.post(service, 'now');
      for (let i = 0; i < 3 && !w.state.faults.every((f) => f.times === 0); i++) await w.at(START + i * MIN);
      assert.equal(w.state.faults[0].times, 0, 'the fault really happened');
      // The process died before it could write down what happened.
      w.app.db.run("UPDATE targets SET status = 'publishing', attempts = 0 WHERE id = ?", p.t().id);
      await w.restart();
      for (let i = 3; i < 12; i++) await w.at(START + i * MIN);
      assert.equal(p.t().status, 'published');
      const count = { tiktok: w.state.buffer.posts.length, youtube: w.state.youtube.videos.length, instagram: w.state.instagram.media.length }[service];
      assert.equal(count, 1);
    });
  }
});

test('missed while the app was off: not posted by surprise, can be posted by hand', async (t) => {
  const w = await world(t); await w.connectAll();
  const p = await w.post('instagram', START + HOUR);
  await w.at(START + 9 * HOUR);
  assert.equal(p.t().status, 'failed');
  assert.match(p.t().error, /not running/);
  assert.equal(w.state.instagram.media.length, 0);
  w.app.posts.retry(p.t().id);
  for (let i = 0; i < 4; i++) await w.at(START + 9 * HOUR + i * MIN);
  assert.equal(p.t().status, 'published');
});

test('a short outage is retried, a refusal is not', async (t) => {
  const w = await world(t); await w.connectAll();
  w.state.faults.push({ on: /POST \/upload\/youtube\/v3\/videos/, times: 2, do: { status: 503, body: {} } });
  const a = await w.post('youtube', 'now');
  await w.settle();
  assert.match(a.t().error, /503/);
  for (let i = 1; i < 6; i++) await w.at(START + i * MIN);
  assert.equal(a.t().status, 'published');
  assert.equal(a.t().error, null);
  w.state.faults.push({ on: /POST \/upload\/youtube\/v3\/videos/, times: 9, do: { status: 400, body: { error: { message: 'Bad title', errors: [{ reason: 'invalidTitle' }] } } } });
  const b = await w.post('youtube', 'now');
  await w.settle();
  assert.equal(b.t().status, 'failed');
  assert.match(b.t().error, /Bad title/);
});

test('pull back, move, post now and delete reach YouTube and Buffer', async (t) => {
  const w = await world(t); await w.connectAll();
  const due = START + 5 * HOUR;
  const y = await w.post('youtube', due, { options: { madeForKids: true } });
  const b = await w.post('tiktok', due);
  await w.settle();
  await w.app.posts.move(y.t().id, due + HOUR);
  await w.app.posts.move(b.t().id, due + HOUR);
  assert.equal(Date.parse(w.state.youtube.videos[0].status.publishAt), due + HOUR);
  assert.equal(w.state.youtube.videos[0].status.selfDeclaredMadeForKids, true, 'moving keeps the other settings');
  assert.equal(Date.parse(w.state.buffer.posts[0].dueAt), due + HOUR);
  await w.app.posts.pullBack(y.t().id);
  assert.equal(w.state.youtube.videos.length, 0);
  assert.equal(y.t().status, 'draft');
  await w.settle();
  assert.equal(w.state.youtube.videos.length, 0, 'a draft stays put');
  await w.app.posts.postNow(b.t().id);
  await w.at(START + 2 * MIN);
  assert.equal(b.t().status, 'published');
  await assert.rejects(w.app.posts.pullBack(b.t().id), /cannot be changed/);
  const c = await w.post('tiktok', due);
  await w.settle();
  await w.app.posts.remove(c.id);
  assert.equal(w.state.buffer.posts.filter((p) => p.status === 'scheduled').length, 0);
});

test('failed after Buffer accepted it: retry sends a fresh copy', async (t) => {
  const w = await world(t); await w.connectAll();
  const p = await w.post('tiktok', START + HOUR);
  await w.settle();
  Object.assign(w.state.buffer.posts[0], { status: 'error', error: { message: 'TikTok said no' } });
  await w.at(START + HOUR + 2 * MIN);
  assert.equal(p.t().status, 'failed');
  assert.match(p.t().error, /TikTok said no/);
  w.app.posts.retry(p.t().id);
  await w.at(START + HOUR + 4 * MIN);
  await w.at(START + HOUR + 6 * MIN);
  assert.equal(p.t().status, 'published');
  assert.equal(w.state.buffer.posts.length, 2);
});

test('the existing Buffer queue is brought in once, grouped, and followed', async (t) => {
  const w = await world(t);
  const due = START + 4 * DAY;
  w.state.buffer.posts = ['b1', 'b2', 'b3'].map((c, i) => ({ id: `q${i}`, status: 'scheduled', text: `Text ${i}`, dueAt: new Date(due).toISOString(), channelId: c, channelService: ['tiktok', 'instagram', 'youtube'][i], metadata: i === 2 ? { __typename: 'YoutubePostMetadata', title: 'T' } : null, assets: [{ id: 'same', source: `${w.config.apis.buffer}/x.mp4`, thumbnail: 'https://example.com/t.jpg', video: { durationMs: 27100, thumbnailOffset: 5 } }] }));
  await w.connectAll();
  const org = w.state.buffer.org.id;
  assert.equal(await w.app.posts.importBuffer(org), 3);
  assert.equal(await w.app.posts.importBuffer(org), 0);
  const posts = w.app.posts.between(START, START + 9 * DAY);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].targets.length, 3);
  w.state.buffer.posts[0].dueAt = new Date(due + HOUR).toISOString();
  await w.app.posts.importBuffer(org);
  assert.equal(w.app.db.get("SELECT due_at FROM targets WHERE remote_id = 'q0'").due_at, due + HOUR);
  await w.at(due + 2 * HOUR);
  assert.ok(w.app.posts.getView(posts[0].id).targets.every((x) => x.status === 'published'));
});

test('a post that cannot go out is refused with a reason, and nothing is saved', async (t) => {
  const w = await world(t); await w.connectAll();
  await assert.rejects(w.post('youtube', START + HOUR, { options: { title: '' } }), /needs a title/);
  await assert.rejects(w.post('instagram', START + HOUR, { caption: 'x'.repeat(2201) }), /1 characters too long/);
  await assert.rejects(w.post('tiktok', START - HOUR), /already passed/);
  await assert.rejects(w.post('tiktok', 'slot'), /posting times/);
  assert.equal(w.app.db.get('SELECT COUNT(*) AS n FROM posts').n, 0);
});

test('a paused channel waits', async (t) => {
  const w = await world(t); await w.connectAll();
  w.app.channels.update(w.ch.tiktok, { paused: true });
  const p = await w.post('tiktok', START + HOUR);
  await w.settle();
  assert.equal(w.state.buffer.posts.length, 0);
  w.app.channels.update(w.ch.tiktok, { paused: false });
  await w.settle();
  assert.equal(p.t().status, 'handed_off');
});
