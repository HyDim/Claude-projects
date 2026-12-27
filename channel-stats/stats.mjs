#!/usr/bin/env node
// Reads the numbers of your YouTube, Instagram and TikTok channels, prints them, and exits.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

const DAY = 86400000;
export const SERVICES = ['youtube', 'instagram', 'tiktok'];
const NAMES = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok' };
const COUNTS = ['views', 'likes', 'comments', 'shares', 'saves'];

// ---------- Talking to the services ----------

async function getJson(name, url, { method = 'GET', headers = {}, body } = {}) {
  let res, json;
  for (let attempt = 1; ; attempt++) {
    try {
      res = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(30000) });
      json = await res.json().catch(() => null);
      if (res.status < 500 || attempt === 2) break;
    } catch (e) {
      if (attempt === 2) throw new Error(`${name} ${e.name === 'TimeoutError' ? 'took too long to answer' : 'could not be reached'}.`);
    }
  }
  const said = json?.errors?.[0]?.message ?? json?.error?.message ?? (typeof json?.error === 'string' ? json.error : null);
  if (!res.ok || said) throw new Error(`${name}: ${(said ?? `error ${res.status}`).replace(/<[^>]+>/g, '')}`);
  if (!json) throw new Error(`${name} sent an answer that could not be read.`);
  return json;
}

const num = (v) => (v === undefined || v === null ? null : Number(v));
const firstLine = (text) => (text ?? '').trim().split('\n')[0];

/** One stable key per video, whichever service reported it. */
export function keyFromUrl(url) {
  return url?.match(/(?:youtu\.be\/|[?&]v=|youtube\.com\/shorts\/)([\w-]{11})/)?.[1]
    ?? url?.match(/instagram\.com\/(?:[\w.]+\/)?(?:p|reels?|tv)\/([\w-]+)/)?.[1]
    ?? url?.match(/tiktok\.com\/.*\/(?:video|photo)\/(\d+)/)?.[1]
    ?? null;
}

/** Public numbers, read now. An API key is enough; nobody signs in. */
async function readYoutube({ key, channelId, since }) {
  const yt = (what, params) => getJson('YouTube', `https://www.googleapis.com/youtube/v3/${what}?${new URLSearchParams(params)}`, { headers: { 'X-Goog-Api-Key': key } });
  const channel = (await yt('channels', { part: 'snippet,statistics,contentDetails', id: channelId })).items?.[0];
  if (!channel) throw new Error('YouTube: no channel has this ID.');
  const ids = [];
  // A channel with no public videos has no uploads list yet.
  for (let pageToken = ''; Number(channel.statistics.videoCount) > 0;) {
    const page = await yt('playlistItems', { part: 'contentDetails', playlistId: channel.contentDetails.relatedPlaylists.uploads, maxResults: 50, ...(pageToken && { pageToken }) });
    ids.push(...page.items.map((i) => i.contentDetails.videoId));
    pageToken = page.nextPageToken;
    if (!pageToken || Date.parse(page.items.at(-1)?.contentDetails.videoPublishedAt) < since) break;
  }
  const videos = [];
  for (let i = 0; i < ids.length; i += 50) {
    const { items } = await yt('videos', { part: 'snippet,statistics', id: ids.slice(i, i + 50).join(','), maxResults: 50 });
    for (const v of items) {
      videos.push({
        key: v.id, title: v.snippet.title, text: v.snippet.description, url: `https://www.youtube.com/watch?v=${v.id}`, publishedAt: Date.parse(v.snippet.publishedAt),
        views: num(v.statistics.viewCount), likes: num(v.statistics.likeCount), comments: num(v.statistics.commentCount),
      });
    }
  }
  return { name: channel.snippet.title, followers: channel.statistics.hiddenSubscriberCount ? null : num(channel.statistics.subscriberCount), videos };
}

const INSTAGRAM = 'https://graph.instagram.com';

async function readInstagram({ token, since }) {
  const ig = (what, params) => getJson('Instagram', `${INSTAGRAM}/v27.0/${what}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` } });
  const me = await ig('me', { fields: 'user_id,username,followers_count' });
  const found = [];
  for (let after = ''; ;) {
    const page = await ig(`${me.user_id}/media`, { fields: 'id,caption,media_product_type,permalink,timestamp,like_count,comments_count', limit: 50, ...(after && { after }) });
    found.push(...page.data);
    after = page.paging?.next ? page.paging.cursors.after : '';
    if (!after || Date.parse(found.at(-1)?.timestamp) < since) break;
  }
  const recent = found.filter((m) => Date.parse(m.timestamp) >= since);
  const videos = [];
  let unread = 0, why = '';
  for (let i = 0; i < recent.length; i += 5) {
    videos.push(...await Promise.all(recent.slice(i, i + 5).map(async (m) => {
      const reel = m.media_product_type === 'REELS';
      const metric = `views,reach,saved,shares${reel ? ',ig_reels_avg_watch_time,ig_reels_video_view_total_time' : ''}`;
      const deep = await ig(`${m.id}/insights`, { metric }).then((r) => Object.fromEntries(r.data.map((d) => [d.name, d.values?.[0]?.value ?? d.total_value?.value])), (e) => { unread++; why = e.message; return {}; });
      const watch = (name, unit) => (deep[name] === undefined ? null : deep[name] / unit);
      return {
        key: keyFromUrl(m.permalink) ?? m.id, title: firstLine(m.caption), text: m.caption, url: m.permalink, publishedAt: Date.parse(m.timestamp),
        views: num(deep.views), likes: num(m.like_count), comments: num(m.comments_count), shares: num(deep.shares), saves: num(deep.saved), reach: num(deep.reach),
        avgWatchSeconds: watch('ig_reels_avg_watch_time', 1000), watchMinutes: watch('ig_reels_video_view_total_time', 60000),
      };
    })));
  }
  return { name: me.username, followers: num(me.followers_count), videos,
    note: unread ? `Instagram did not give views for ${unread} of ${recent.length} posts. ${why}` : null, noViews: unread > 0 && unread === recent.length };
}

const BUFFER_METRICS = {
  views: 'views', reactions: 'likes', comments: 'comments', shares: 'shares', saves: 'saves', reach: 'reach', totalTimeWatched: 'watchMinutes', averageTimeWatched: 'avgWatchSeconds',
};

/** Buffer reads the numbers from the services about once a day, so these can be a day old. */
function openBuffer(key) {
  const ask = async (query, variables) => (await getJson('Buffer', 'https://api.buffer.com', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ query, variables }),
  })).data;
  return {
    async channels() {
      const { account } = await ask('query { account { organizations { id } } }');
      const lists = await Promise.all(account.organizations.map(async ({ id }) => (await ask('query Channels($input: ChannelsInput!) { channels(input: $input) { id name service externalLink isDisconnected } }', { input: { organizationId: id } }))
        .channels.map((c) => ({ ...c, organizationId: id }))));
      return lists.flat().filter((c) => SERVICES.includes(c.service));
    },
    async read(channel, since) {
      const posts = [];
      for (let after = null; ;) {
        const { posts: page } = await ask(`query Posts($input: PostsInput!, $after: String) { posts(input: $input, first: 100, after: $after) {
          edges { node { id text sentAt externalLink metadata { ... on YoutubePostMetadata { title } } metrics { type value } metricsUpdatedAt } } pageInfo { hasNextPage endCursor } } }`,
        { after, input: { organizationId: channel.organizationId, sort: [{ field: 'dueAt', direction: 'desc' }], filter: { channelIds: [channel.id], status: ['sent'], dueAt: { start: new Date(since).toISOString() } } } });
        posts.push(...page.edges.map((e) => e.node));
        if (!page.pageInfo.hasNextPage) break;
        after = page.pageInfo.endCursor;
      }
      return { name: channel.name, followers: null, videos: posts.map(fromBuffer) };
    },
  };
}

export function fromBuffer(p) {
  const m = Object.fromEntries((p.metrics ?? []).filter((x) => BUFFER_METRICS[x.type]).map((x) => [BUFFER_METRICS[x.type], x.value]));
  const publishedAt = Date.parse(p.sentAt);
  const readAt = Date.parse(p.metricsUpdatedAt) || null;
  // Buffer writes 0 for "not reported". No views in the first hour, or no reach or watch time next to real views, means unknown.
  if (!m.views && (!readAt || readAt - publishedAt < 3600000)) for (const k of Object.keys(m)) m[k] = null;
  if (m.views) for (const k of ['reach', 'watchMinutes', 'avgWatchSeconds']) m[k] ||= null;
  return { key: keyFromUrl(p.externalLink) ?? `buffer:${p.id}`, bufferKey: `buffer:${p.id}`, title: p.metadata?.title || firstLine(p.text), text: p.text, url: p.externalLink ?? null, publishedAt, readAt, views: null, ...m };
}

// ---------- Putting it together ----------

// Hashtags differ per service, so they do not count.
const words = (text) => (text ?? '').toLowerCase().replace(/#[\p{L}\p{N}_]+/gu, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 60);

const openings = (v) => [words(v.title), words(v.text)].filter(Boolean);
/** Equal, or one goes on where the other stops. Very short openings must be equal. */
const alike = (a, b) => a === b || (Math.min(a.length, b.length) >= 10 && (a.startsWith(b) || b.startsWith(a)));

/** The same video on several channels becomes one row: same opening words, published within a week, closest in time first. */
export function group(channels) {
  const rows = [];
  for (const c of channels) {
    const pairs = c.videos.flatMap((v) => rows.map((row) => ({ v, row, apart: Math.abs(row.publishedAt - v.publishedAt) })))
      .filter(({ v, row, apart }) => apart < 7 * DAY && openings(v).some((x) => row.openings.some((y) => alike(x, y))))
      .sort((a, b) => a.apart - b.apart);
    const placed = new Set();
    for (const { v, row } of pairs) {
      if (placed.has(v) || row.on[c.service]) continue;
      placed.add(v);
      row.on[c.service] = v;
      row.openings.push(...openings(v));
    }
    for (const v of c.videos) if (!placed.has(v)) rows.push({ openings: openings(v), title: v.title || '(no text)', publishedAt: v.publishedAt, on: { [c.service]: v } });
  }
  return rows.map(({ openings: _, ...row }) => ({ ...row, publishedAt: Math.min(...Object.values(row.on).map((v) => v.publishedAt)), views: sum(Object.values(row.on), 'views') }))
    .sort((a, b) => b.publishedAt - a.publishedAt);
}

/** null when nothing was reported, so "unknown" never reads as 0. */
const sum = (videos, k) => videos.reduce((t, v) => (v[k] == null ? t : (t ?? 0) + v[k]), null);

/** Views since `last`, a reading of the same channel from the same source. null when nothing can be compared. */
export function gained(videos, last) {
  if (!last) return null;
  if (!videos.length) return 0;
  return videos.reduce((t, v) => {
    const before = last.views[v.key] ?? last.views[v.bufferKey] ?? (v.publishedAt > last.at ? 0 : null);
    return v.views == null || before === null ? t : (t ?? 0) + v.views - before;
  }, null);
}

/** What to compare with next time. A video too new to have numbers starts from 0. */
const reading = (videos, now) => ({
  at: now, views: Object.fromEntries(videos.filter((v) => v.views != null || now - v.publishedAt < DAY).map((v) => [v.key, v.views ?? 0])),
});

/** Instagram tokens last 60 days. Renewing weekly keeps one alive for as long as you keep using this. */
async function freshToken(env, state, now) {
  const given = env.INSTAGRAM_TOKEN;
  const from = crypto.createHash('sha256').update(given).digest('hex');
  if (state.instagram?.from !== from) state.instagram = { from, token: given, at: now };
  if (now - state.instagram.at > 7 * DAY) {
    const params = new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: state.instagram.token });
    await getJson('Instagram', `${INSTAGRAM}/refresh_access_token?${params}`).then((r) => { state.instagram = { from, token: r.access_token, at: now }; }, () => { /* the reading itself reports a dead token */ });
  }
  return state.instagram.token;
}

export async function collect(env, { days = 30, only = SERVICES, state = {}, now = Date.now() } = {}) {
  if (!env.BUFFER_API_KEY && !env.INSTAGRAM_TOKEN && !env.YOUTUBE_API_KEY) {
    throw new Error('No keys yet. Put a Buffer API key in channel-stats/.env (see README.md). That one key covers all three channels.');
  }
  const since = now - days * DAY;
  // Always read a month, so a short --days does not break the comparison with the next check.
  const from = Math.min(since, now - 30 * DAY);
  const notes = [];
  const buffer = env.BUFFER_API_KEY ? openBuffer(env.BUFFER_API_KEY) : null;
  let known = [];
  if (buffer) known = await buffer.channels().catch((e) => { notes.push(e.message); return []; });
  const token = env.INSTAGRAM_TOKEN && only.includes('instagram') ? await freshToken(env, state, now) : null;

  const channels = (await Promise.all(only.map(async (service) => {
    const all = known.filter((c) => c.service === service);
    const listed = all.find((c) => !c.isDisconnected) ?? all[0];
    if (all.length > 1) notes.push(`Buffer has ${all.length} ${NAMES[service]} channels. These numbers are for "${listed.name}".`);
    const channelId = env.YOUTUBE_CHANNEL_ID || listed?.externalLink?.match(/channel\/(UC[\w-]{22})/)?.[1];
    if (service === 'youtube' && env.YOUTUBE_API_KEY && !channelId) notes.push('The YouTube key was not used: add YOUTUBE_CHANNEL_ID to .env.');
    const live = service === 'youtube' && env.YOUTUBE_API_KEY && channelId ? () => readYoutube({ key: env.YOUTUBE_API_KEY, channelId, since: from })
      : service === 'instagram' && token ? () => readInstagram({ token, since: from }) : null;
    const tries = [live && { source: 'live', read: live }, listed && { source: 'buffer', read: () => buffer.read(listed, from) }].filter(Boolean);
    let found = null;
    for (const { source, read } of tries) {
      try {
        const r = await read();
        if (r.note) notes.push(r.note);
        // Buffer's views beat a live reading without any.
        if (!found || r.videos.some((v) => v.views != null)) found = { ...r, source, followers: r.followers ?? found?.followers ?? null };
        if (!r.noViews) break;
      } catch (e) { notes.push(e.message); }
    }
    if (!found) {
      notes.push(`${NAMES[service]} could not be read${tries.length ? '' : ': no key covers it'}.`);
      return null;
    }
    const { source } = found;
    const videos = found.videos.filter((v) => v.publishedAt >= since).sort((a, b) => b.publishedAt - a.publishedAt);
    const last = state.last?.[service]?.[source];
    state.last = { ...state.last, [service]: { ...state.last?.[service], [source]: reading(found.videos, now) } };
    return {
      service, name: found.name, source, readAt: source === 'live' ? now : Math.max(0, ...videos.map((v) => v.readAt ?? 0)) || null, followers: found.followers, posts: videos.length,
      totals: Object.fromEntries(COUNTS.map((k) => [k, sum(videos, k)])), gained: gained(videos, last), gainedSince: last?.at ?? null, videos,
    };
  }))).filter(Boolean);
  if (!channels.length) throw new Error([...new Set(notes)].join('\n'));
  return { at: now, days, channels, videos: group(channels), notes: [...new Set(notes)] };
}

// ---------- Showing it ----------

const n = (v) => (v == null ? '-' : Math.round(v).toLocaleString('en-US'));
const when = (t, now) => {
  const min = Math.round((now - t) / 60000);
  return min < 1 ? 'now' : min < 90 ? `${min} min ago` : min < 36 * 60 ? `${Math.round(min / 60)} h ago` : `${Math.round(min / 1440)} days ago`;
};
const cut = (s, w) => { const c = [...s]; return c.length > w ? `${c.slice(0, w - 1).join('')}…` : s; };

function table(head, rows) {
  const width = head.map((h, i) => Math.max(...[h, ...rows.map((r) => r[i])].map((x) => [...x].length)));
  return [head, ...rows].map((r) => r.map((x, i) => (i ? x.padStart(width[i]) : x.padEnd(width[i]))).join('  ').trimEnd()).join('\n');
}

export function show(r) {
  const cols = r.channels.map((c) => c.service);
  const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const some = r.channels.some((c) => c.gained !== null);
  const out = [
    `Last ${r.days} days`, '',
    table(['Channel', 'Followers', 'Videos', 'Views', ...(some ? ['New views'] : []), 'Likes', 'Comments', 'Shares', 'Numbers from'], r.channels.map((c) => [
      NAMES[c.service], n(c.followers), n(c.posts), n(c.totals.views), ...(some ? [c.gained === null ? '-' : `${c.gained > 0 ? '+' : ''}${n(c.gained)}`] : []),
      n(c.totals.likes), n(c.totals.comments), n(c.totals.shares), c.readAt ? when(c.readAt, r.at) : '-',
    ])), '',
    table(['Video', 'Posted', ...cols.map((s) => NAMES[s]), 'All views'], r.videos.map((v) => [cut(v.title, 44), day(v.publishedAt), ...cols.map((s) => n(v.on[s]?.views)), n(v.views)])),
  ];
  const checks = r.channels.filter((c) => c.gained !== null);
  const times = new Set(checks.map((c) => when(c.gainedSince, r.at)));
  if (some) out.push('', `New views: since your last check, ${times.size === 1 ? [...times][0] : checks.map((c) => `${NAMES[c.service]} ${when(c.gainedSince, r.at)}`).join(', ')}.`);
  if (r.channels.some((c) => c.source === 'buffer')) out.push('', 'Buffer updates its numbers about once a day and only knows videos posted through it.');
  if (r.notes.length) out.push('', ...r.notes);
  return out.join('\n');
}

export function csv(r) {
  const cols = ['service', 'title', 'url', 'publishedAt', ...COUNTS, 'reach', 'avgWatchSeconds', 'watchMinutes'];
  // A leading = + - or @ would run as a formula in a spreadsheet.
  const cell = (v) => { const s = v == null ? '' : typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v); return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  return [cols, ...r.channels.flatMap((c) => c.videos.map((v) => cols.map((k) => (k === 'service' ? c.service : k === 'publishedAt' ? new Date(v.publishedAt).toISOString() : v[k]))))].map((row) => row.map(cell).join(',')).join('\n');
}

const HELP = `node channel-stats/stats.mjs [options]

  --days 7           how far back to look (default 30)
  --only youtube     one channel, or several with commas: youtube,instagram,tiktok
  --json             everything, for AI and scripts
  --csv              one line per video, for a spreadsheet`;

async function main() {
  const { values: o } = parseArgs({ options: { days: { type: 'string', default: '30' }, only: { type: 'string' }, json: { type: 'boolean' }, csv: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
  if (o.help) return console.log(HELP);
  const days = Number(o.days);
  if (!(days > 0 && days <= 365)) throw new Error('--days takes a number from 1 to 365.');
  const only = o.only ? o.only.toLowerCase().split(',').map((s) => s.trim()) : SERVICES;
  const wrong = only.find((s) => !SERVICES.includes(s));
  if (wrong !== undefined) throw new Error(`--only takes youtube, instagram or tiktok, not "${wrong}".`);

  const here = path.dirname(fileURLToPath(import.meta.url));
  const envFile = path.join(here, '.env');
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const stateFile = path.join(here, 'state.json');
  let state = {};
  try { state = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { /* first run */ }
  const result = await collect(process.env, { days, only: [...new Set(only)], state });
  // Holds the renewed Instagram token, so only you may read it.
  try {
    fs.writeFileSync(`${stateFile}.new`, JSON.stringify(state), { mode: 0o600 });
    fs.renameSync(`${stateFile}.new`, stateFile);
  } catch (e) { result.notes.push(`This reading could not be remembered for next time (${e.code}).`); }
  if (o.csv && !o.json && result.notes.length) console.error(result.notes.join('\n'));
  console.log(o.json ? JSON.stringify(result, null, 2) : o.csv ? csv(result) : show(result));
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
