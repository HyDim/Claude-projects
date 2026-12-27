import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { collect, csv, fromBuffer, gained, group, keyFromUrl, show } from './stats.mjs';

const NOW = Date.parse('2026-03-20T12:00:00Z');
const ago = (days) => new Date(NOW - days * 86400000).toISOString();
const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; });

const metrics = (o) => Object.entries(o).map(([type, value]) => ({ type, value }));
const YT = 'UCabcdefghijklmnopqrstuv';

/** Stand-ins for the three services. `change` replaces answers; every request is kept in `asked`. */
function pretend(change = {}) {
  const asked = [];
  const text = 'Is gold safe?\n\nWe checked. #shorts';
  const posts = {
    y: [{ id: '1', text, sentAt: ago(2), externalLink: 'https://www.youtube.com/watch?v=aaaaaaaaaaa', metadata: { title: 'Gold' }, metrics: metrics({ views: 90, reactions: 2, comments: 0 }), metricsUpdatedAt: ago(1) }],
    i: [{ id: '2', text, sentAt: ago(2), externalLink: 'https://www.instagram.com/reel/Bbb/', metadata: {}, metrics: metrics({ views: 50, reactions: 1, comments: 0, reach: 40 }), metricsUpdatedAt: ago(1) }],
    t: [{ id: '3', text: 'Is gold safe? We checked. #learnontiktok', sentAt: ago(2), externalLink: 'https://www.tiktok.com/@me/video/333', metadata: {}, metrics: metrics({ views: 30, reactions: 0, comments: 0, reach: 0 }), metricsUpdatedAt: ago(0.5) }],
  };
  const answers = {
    buffer: ({ query, variables }) => {
      if (query.includes('account')) return { data: { account: { organizations: [{ id: 'org' }] } } };
      if (query.includes('channels(')) return { data: { channels: [{ id: 'y', name: 'Me', service: 'youtube', externalLink: `https://www.youtube.com/channel/${YT}` }, { id: 'i', name: 'me', service: 'instagram' }, { id: 't', name: 'me', service: 'tiktok' }, { id: 'x', name: 'me', service: 'threads' }] } };
      return { data: { posts: { edges: posts[variables.input.filter.channelIds[0]].map((node) => ({ node })), pageInfo: { hasNextPage: false } } } };
    },
    channels: () => ({ items: [{ snippet: { title: 'Me' }, statistics: { subscriberCount: '12', videoCount: '2' }, contentDetails: { relatedPlaylists: { uploads: 'UU' } } }] }),
    playlistItems: () => ({ items: [{ contentDetails: { videoId: 'aaaaaaaaaaa', videoPublishedAt: ago(2) } }, { contentDetails: { videoId: 'ccccccccccc', videoPublishedAt: ago(60) } }] }),
    videos: () => ({ items: [['aaaaaaaaaaa', 2, '120', text], ['ccccccccccc', 60, '999', 'old']].map(([id, d, viewCount, description]) => ({ id, snippet: { title: 'Gold', description, publishedAt: ago(d) }, statistics: { viewCount, likeCount: '3', commentCount: '1' } })) }),
    me: () => ({ user_id: '7', username: 'me', followers_count: 8 }),
    media: () => ({ data: [{ id: 'm1', caption: text, media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/Bbb/', timestamp: ago(2), like_count: 4, comments_count: 0 }] }),
    insights: () => ({ data: [{ name: 'views', values: [{ value: 70 }] }, { name: 'reach', values: [{ value: 60 }] }, { name: 'saved', values: [{ value: 1 }] }, { name: 'shares', values: [{ value: 0 }] }, { name: 'ig_reels_avg_watch_time', values: [{ value: 5500 }] }] }),
    refresh_access_token: () => ({ access_token: 'renewed', expires_in: 5184000 }),
    ...change,
  };
  globalThis.fetch = async (url, options) => {
    const u = new URL(url);
    asked.push({ url: u, options });
    const name = u.host === 'api.buffer.com' ? 'buffer' : u.pathname.split('/').at(-1);
    const r = answers[name](name === 'buffer' ? JSON.parse(options.body) : u);
    return r instanceof Response ? r : Response.json(r);
  };
  return asked;
}
const refuse = (status, body) => () => new Response(JSON.stringify(body), { status });
const by = (r, s) => r.channels.find((c) => c.service === s);

test('one Buffer key reads all three channels and puts the same video on one row', async () => {
  pretend();
  const r = await collect({ BUFFER_API_KEY: 'b' }, { now: NOW });
  assert.deepEqual(r.channels.map((c) => [c.service, c.source, c.totals.views]), [['youtube', 'buffer', 90], ['instagram', 'buffer', 50], ['tiktok', 'buffer', 30]]);
  assert.equal(r.videos.length, 1);
  assert.equal(r.videos[0].views, 170);
  assert.equal(by(r, 'tiktok').videos[0].reach, null, 'reach 0 next to real views means not reported');
  assert.match(show(r), /Gold .* 90 +50 +30 +170/);
});

test('live keys are used first, and only videos in the period count', async () => {
  const asked = pretend();
  const r = await collect({ BUFFER_API_KEY: 'b', YOUTUBE_API_KEY: 'y', INSTAGRAM_TOKEN: 'i' }, { now: NOW });
  assert.deepEqual(r.channels.map((c) => [c.source, c.totals.views, c.followers]), [['live', 120, 12], ['live', 70, 8], ['buffer', 30, null]]);
  assert.equal(by(r, 'instagram').videos[0].avgWatchSeconds, 5.5);
  assert.equal(asked.find((a) => a.url.pathname.endsWith('/channels')).url.searchParams.get('id'), YT, 'the channel ID comes from Buffer');
  assert.ok(!asked.some((a) => /[?&](key|access_token)=/.test(a.url.search)), 'keys travel in headers');
  assert.equal(r.videos.length, 1);
});

test('a refused live key falls back to Buffer and says so', async () => {
  pretend({ channels: refuse(400, { error: { message: 'API key not valid.' } }) });
  const r = await collect({ BUFFER_API_KEY: 'b', YOUTUBE_API_KEY: 'bad' }, { now: NOW });
  assert.equal(by(r, 'youtube').source, 'buffer');
  assert.deepEqual(r.notes, ['YouTube: API key not valid.']);
});

test('one channel failing does not hide the others', async () => {
  pretend({ me: refuse(400, { error: { message: 'Token expired', code: 190 } }), buffer: refuse(401, { errors: [{ message: 'Not signed in' }] }) });
  const r = await collect({ BUFFER_API_KEY: 'b', INSTAGRAM_TOKEN: 'i', YOUTUBE_API_KEY: 'y', YOUTUBE_CHANNEL_ID: YT }, { now: NOW });
  assert.deepEqual(r.channels.map((c) => c.service), ['youtube']);
  assert.match(show(r), /Instagram: Token expired/);
  assert.match(show(r), /TikTok could not be read/);
});

test('nothing readable is an error that names the reason', async () => {
  await assert.rejects(collect({}, { now: NOW }), /No keys yet/);
  pretend({ buffer: refuse(401, { errors: [{ message: 'Not signed in' }] }) });
  await assert.rejects(collect({ BUFFER_API_KEY: 'b' }, { now: NOW }), /Buffer: Not signed in/);
});

test('Buffer zeros that mean "not read yet" are shown as unknown', () => {
  const post = { id: '9', text: 'New', sentAt: ago(1), metrics: metrics({ views: 0, reactions: 0 }) };
  assert.equal(fromBuffer({ ...post, metricsUpdatedAt: new Date(Date.parse(post.sentAt) + 90000).toISOString() }).views, null);
  assert.equal(fromBuffer({ ...post, metricsUpdatedAt: ago(0.2) }).views, 0);
  assert.equal(fromBuffer({ ...post, metrics: null, metricsUpdatedAt: null }).views, null);
});

test('new views since the last check, per channel', async () => {
  const state = {};
  pretend();
  const env = { YOUTUBE_API_KEY: 'y', YOUTUBE_CHANNEL_ID: YT };
  assert.equal((await collect(env, { now: NOW, state, only: ['youtube'] })).channels[0].gained, null);
  pretend({ videos: () => ({ items: [{ id: 'aaaaaaaaaaa', snippet: { title: 'Gold', description: '', publishedAt: ago(2) }, statistics: { viewCount: '150' } }] }) });
  const r = await collect(env, { now: NOW + 3600000, state, only: ['youtube'] });
  assert.equal(r.channels[0].gained, 30);
  assert.match(show(r), /\+30/);
  assert.match(show(r), /since your last check, 60 min ago/);
});

test('a video first seen now counts fully only when it is new', () => {
  const last = { at: 100, views: { a: 5 } };
  assert.equal(gained([{ key: 'a', views: 9, publishedAt: 1 }, { key: 'b', views: 7, publishedAt: 200 }, { key: 'c', views: 1000, publishedAt: 50 }, { key: 'd', views: null, publishedAt: 200 }], last), 11);
});

test('the Instagram token is renewed weekly, and a new one in .env replaces it', async () => {
  const asked = pretend();
  const state = {};
  const used = () => asked.filter((a) => a.url.pathname.endsWith('/me')).at(-1).options.headers.Authorization;
  const run = (token, at) => collect({ INSTAGRAM_TOKEN: token }, { now: at, state, only: ['instagram'] });
  await run('first', NOW); assert.equal(used(), 'Bearer first');
  await run('first', NOW + 8 * 86400000); assert.equal(used(), 'Bearer renewed');
  await run('second', NOW + 9 * 86400000); assert.equal(used(), 'Bearer second');
});

test('two videos with the same opening on one channel stay apart', () => {
  const v = (key, d) => ({ key, title: 'Hi', text: 'Hi', publishedAt: Date.parse(ago(d)), views: 1 });
  assert.equal(group([{ service: 'youtube', videos: [v('a', 1), v('b', 2)] }]).length, 2);
  assert.equal(group([{ service: 'youtube', videos: [v('a', 1)] }, { service: 'tiktok', videos: [v('b', 20)] }]).length, 2);
});

test('links give one key per video, and the spreadsheet is safe to open', async () => {
  assert.equal(keyFromUrl('https://youtube.com/shorts/aaaaaaaaaaa'), 'aaaaaaaaaaa');
  assert.equal(keyFromUrl('https://www.instagram.com/reel/Bbb/'), 'Bbb');
  assert.equal(keyFromUrl(null), null);
  pretend({ videos: () => ({ items: [{ id: 'aaaaaaaaaaa', snippet: { title: '=1+1, "x"', description: '', publishedAt: ago(2) }, statistics: { viewCount: '1' } }] }) });
  assert.match(csv(await collect({ YOUTUBE_API_KEY: 'y', YOUTUBE_CHANNEL_ID: YT }, { now: NOW, only: ['youtube'] })), /youtube,"'=1\+1, ""x""",https/);
});
