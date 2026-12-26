import { addDays, dayKey } from '../public/js/time.js';

const HOUR = 3600000;
/** A free Buffer account gets 3,000 requests in 30 days. Every 2 hours uses 360 of them. */
const IMPORT_EVERY = 2 * HOUR;
const BASIC = ['views', 'likes', 'comments', 'shares'];

export function statsStore(ctx) {
  const { db } = ctx;
  const running = new Map();

  async function collect(channel) {
    const route = ctx.channels.route(channel, channel.stats_via);
    if (!route) return;
    const now = ctx.now();
    const since = now - 400 * 24 * HOUR;
    const live = await route.provider.stats({ account: route.account, bufferId: route.bufferId, since });
    // TikTok's own API has no watch time; Buffer's daily copy does. Fill the gaps, never overwrite live numbers.
    if (channel.service === 'tiktok' && route.via === 'direct' && channel.buffer_channel) {
      const b = ctx.channels.route(channel, 'buffer');
      const extra = await b.provider.stats({ account: b.account, bufferId: b.bufferId, since }).catch(() => ({ items: [] }));
      const byKey = new Map(extra.items.map((i) => [i.key, i.metrics]));
      for (const item of live.items) for (const [k, v] of Object.entries(byKey.get(item.key) ?? {})) item.metrics[k] ??= v;
    }
    db.tx(() => {
      for (const item of live.items) {
        // Buffer lists a post before it knows the link. Once it does, carry the same row on.
        if (item.provisional && item.key !== item.provisional) settleKey(channel.id, item.provisional, item.key);
        const metrics = Object.fromEntries(Object.entries(item.metrics).filter(([, v]) => Number.isFinite(v)));
        db.run(`INSERT INTO content (channel_id, key, title, url, thumb, published_at, metrics, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(channel_id, key) DO UPDATE SET title = excluded.title, url = excluded.url, thumb = excluded.thumb, published_at = excluded.published_at, metrics = excluded.metrics, updated_at = excluded.updated_at`,
        channel.id, item.key, item.title ?? '', item.url ?? null, item.thumb ?? null, item.publishedAt || null, JSON.stringify(metrics), now);
        const { id } = db.get('SELECT id FROM content WHERE channel_id = ? AND key = ?', channel.id, item.key);
        const last = db.get('SELECT * FROM readings WHERE content_id = ? ORDER BY at DESC LIMIT 1', id);
        const values = BASIC.map((k) => metrics[k] ?? null);
        if (!last || BASIC.some((k, i) => last[k] !== values[i])) db.run('INSERT OR REPLACE INTO readings (content_id, at, views, likes, comments, shares) VALUES (?, ?, ?, ?, ?, ?)', id, now, ...values);
      }
      if (live.followers !== null) db.run('INSERT OR REPLACE INTO channel_readings (channel_id, at, followers) VALUES (?, ?, ?)', channel.id, now, live.followers);
      const first = channel.stats?.since ?? now;
      db.run('UPDATE channels SET stats_at = ?, stats_error = NULL, stats = ? WHERE id = ?', now, JSON.stringify({ since: first, followers: live.followers }), channel.id);
    });
  }

  function settleKey(channelId, from, to) {
    const row = (key) => db.get('SELECT id FROM content WHERE channel_id = ? AND key = ?', channelId, key);
    const old = row(from), kept = row(to);
    if (!old) return;
    if (!kept) { db.run('UPDATE content SET key = ? WHERE id = ?', to, old.id); return; }
    db.run('UPDATE OR IGNORE readings SET content_id = ? WHERE content_id = ?', kept.id, old.id);
    db.run('DELETE FROM content WHERE id = ?', old.id);
  }

  const stats = {
    refresh(channelId) {
      const channel = ctx.channels.get(channelId);
      if (!channel || channel.stats_via === 'none') return Promise.resolve();
      if (!running.has(channelId)) {
        // Buffer only gets new numbers once a day, and its requests are limited, so do not hammer it.
        const gap = channel.stats_via === 'buffer' ? 15 * 60000 : 15000;
        if (channel.stats_at && ctx.now() - channel.stats_at < gap && !channel.stats_error) return Promise.resolve();
        running.set(channelId, collect(channel).catch((e) => {
          if (!e.kind) ctx.log(e);
          db.run('UPDATE channels SET stats_error = ? WHERE id = ?', e.kind ? e.message : 'Something went wrong while reading these numbers.', channelId);
        }).finally(() => running.delete(channelId)));
      }
      return running.get(channelId);
    },
    refreshAll: () => Promise.all(ctx.channels.list().map((c) => stats.refresh(c.id))),

    lastAuto: 0,
    lastImport: 0,
    /** Regular readings are what the growth chart is drawn from. */
    autoRefresh() {
      const every = db.setting('statsEveryHours', 6) * HOUR;
      const now = ctx.now();
      if (now - stats.lastAuto < 10 * 60000) return;
      stats.lastAuto = now;
      for (const c of ctx.channels.list()) if (c.stats_via !== 'none' && now - (c.stats_at ?? 0) >= every) stats.refresh(c.id);
      if (now - stats.lastImport < IMPORT_EVERY) return;
      stats.lastImport = now;
      for (const c of ctx.connections.list()) {
        const id = `import:${c.account}`;
        if (c.kind !== 'buffer' || running.has(id)) continue;
        running.set(id, ctx.posts.importBuffer(c.account).catch((e) => { if (!e.kind) ctx.log(e); }).finally(() => running.delete(id)));
      }
    },
    idle: () => Promise.all(running.values()),

    report(days, channelIds) {
      const tz = ctx.timeZone();
      const now = ctx.now();
      const channels = ctx.channels.list().filter((c) => !channelIds.length || channelIds.includes(c.id));
      const today = dayKey(now, tz);
      const firstDay = days ? addDays(today, 1 - days) : null;
      const out = { days, today, channels: [], videos: [], daily: [] };
      const gains = new Map();
      for (const c of channels) {
        const rows = db.all('SELECT * FROM content WHERE channel_id = ? ORDER BY published_at DESC', c.id);
        const followers = db.all('SELECT at, followers FROM channel_readings WHERE channel_id = ? ORDER BY at', c.id);
        const before = firstDay ? followers.filter((f) => dayKey(f.at, tz) < firstDay).at(-1) ?? followers[0] : followers[0];
        out.channels.push({
          id: c.id, statsAt: c.stats_at, error: c.stats_error, live: c.stats_via === 'direct', trackedSince: c.stats?.since ?? null,
          followers: followers.at(-1)?.followers ?? null, followersGained: followers.length > 1 ? followers.at(-1).followers - before.followers : null,
        });
        for (const r of rows) {
          if (!firstDay || (r.published_at && dayKey(r.published_at, tz) >= firstDay)) {
            out.videos.push({ id: r.id, channelId: c.id, title: r.title, url: r.url, thumb: r.thumb, publishedAt: r.published_at, metrics: JSON.parse(r.metrics) });
          }
        }
        gains.set(c.id, dailyGains(db, c, tz));
      }
      const start = firstDay ?? [...gains.values()].flatMap((g) => [...g.keys()]).sort()[0] ?? today;
      for (let day = start; day <= today; day = addDays(day, 1)) {
        out.daily.push({ day, views: Object.fromEntries(channels.map((c) => [c.id, gains.get(c.id).get(day) ?? null])) });
      }
      return out;
    },

    history: (contentId) => db.all('SELECT at, views, likes, comments, shares FROM readings WHERE content_id = ? ORDER BY at', contentId),
  };
  return stats;
}

/**
 * Views gained per day across every video on a channel. The first reading of a video that existed before
 * tracking began is a starting point, not a gain. Days with no reading at all are left empty.
 */
function dailyGains(db, channel, tz) {
  const out = new Map();
  const since = channel.stats?.since;
  if (!since) return out;
  // Every refresh inserts only changed numbers, so walk from tracking start to the last refresh with zeros in between.
  const startDay = dayKey(since, tz);
  const endDay = dayKey(channel.stats_at ?? since, tz);
  for (let d = startDay; d <= endDay; d = addDays(d, 1)) out.set(d, 0);
  const rows = db.all('SELECT r.content_id, r.at, r.views, c.published_at FROM readings r JOIN content c ON c.id = r.content_id WHERE c.channel_id = ? AND r.views IS NOT NULL ORDER BY r.content_id, r.at', channel.id);
  let current = null, last = 0;
  for (const r of rows) {
    if (r.content_id !== current) {
      current = r.content_id;
      if (r.published_at >= since) last = 0;
      else { last = r.views; continue; }
    }
    const gain = Math.max(0, r.views - last);
    last = Math.max(last, r.views);
    const d = dayKey(r.at, tz);
    out.set(d, (out.get(d) ?? 0) + gain);
  }
  return out;
}
