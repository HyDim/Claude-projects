import { newId } from './db.js';
import { UserError } from './errors.js';

const plain = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export function channelStore(ctx) {
  const { db, config } = ctx;
  const row = (r) => r && { ...r, slots: JSON.parse(r.slots), stats: r.stats ? JSON.parse(r.stats) : null, paused: Boolean(r.paused) };
  const reachable = () => config.publicUrl.startsWith('https://') || config.demo;

  const channels = {
    get: (id) => row(db.get('SELECT * FROM channels WHERE id = ?', id)),
    list: () => db.all('SELECT * FROM channels ORDER BY position, name').map(row),

    routes(c) {
      return {
        publish: [...(c.direct_account && c.service !== 'tiktok' ? ['direct'] : []), ...(c.buffer_channel ? ['buffer'] : [])],
        stats: [...(c.direct_account ? ['direct'] : []), ...(c.buffer_channel ? ['buffer'] : [])],
      };
    },

    /** Provider plus the ids it needs, for posting or for stats. */
    route(c, via) {
      if (via === 'buffer' && c.buffer_channel) {
        const [account, bufferId] = c.buffer_channel.split(':');
        return { via, provider: ctx.providers.buffer, account, bufferId, service: c.service };
      }
      if (via === 'direct' && c.direct_account) return { via, provider: ctx.providers[c.service], account: c.direct_account, service: c.service };
      return null;
    },

    addBuffer(found) {
      for (const f of found) {
        const ref = `${f.account}:${f.bufferId}`;
        const existing = db.get('SELECT * FROM channels WHERE buffer_channel = ?', ref)
          ?? db.all('SELECT * FROM channels WHERE service = ? AND buffer_channel IS NULL', f.service).find((c) => sameName(c, f));
        if (existing) {
          db.run(`UPDATE channels SET handle = COALESCE(handle, ?), buffer_channel = ?, avatar = COALESCE(avatar, ?), publish_via = CASE publish_via WHEN 'none' THEN 'buffer' ELSE publish_via END,
            stats_via = CASE stats_via WHEN 'none' THEN 'buffer' ELSE stats_via END WHERE id = ?`, f.handle ?? null, ref, f.avatar, existing.id);
          ctx.posts.replan(existing.id);
        } else insert(f, { buffer_channel: ref, publish_via: twin(f.service, 'buffer_channel') ? 'none' : 'buffer', stats_via: 'buffer' });
      }
    },

    addDirect(service, a) {
      const publish = service === 'youtube' || (service === 'instagram' && reachable()) ? 'direct' : null;
      const same = db.all('SELECT * FROM channels WHERE service = ?', service);
      const match = same.find((c) => c.direct_account === a.account)
        ?? same.find((c) => !c.direct_account && sameName(c, a))
        // TikTok reports a display name, not the handle Buffer uses, so a lone channel is the match.
        ?? (service === 'tiktok' && same.length === 1 && !same[0].direct_account ? same[0] : null);
      if (match) {
        // Signing in again must not undo the owner's choice, or the open question whether this is a duplicate.
        const via = match.direct_account === a.account ? null : publish;
        db.run('UPDATE channels SET handle = COALESCE(handle, ?), direct_account = ?, avatar = COALESCE(?, avatar), publish_via = COALESCE(?, publish_via), stats_via = ? WHERE id = ?', a.handle || null, a.account, a.avatar, via, 'direct', match.id);
        ctx.posts.replan(match.id);
        return match.id;
      }
      return insert({ service, name: a.name, handle: a.handle, avatar: a.avatar }, { direct_account: a.account, publish_via: twin(service, 'direct_account') ? 'none' : publish ?? (service === 'instagram' ? 'direct' : 'none'), stats_via: 'direct' });
    },

    update(id, patch) {
      const c = channels.get(id);
      if (!c) throw new UserError('This channel no longer exists.', 404);
      const routes = channels.routes(c);
      if (patch.publishVia !== undefined) {
        if (patch.publishVia !== 'none' && !routes.publish.includes(patch.publishVia)) throw new UserError('This channel is not connected that way.');
        db.run('UPDATE channels SET publish_via = ? WHERE id = ?', patch.publishVia, id);
      }
      if (patch.statsVia !== undefined) {
        if (!routes.stats.includes(patch.statsVia)) throw new UserError('This channel is not connected that way.');
        db.run('UPDATE channels SET stats_via = ?, stats_at = NULL WHERE id = ?', patch.statsVia, id);
      }
      if (patch.paused !== undefined) db.run('UPDATE channels SET paused = ? WHERE id = ?', patch.paused ? 1 : 0, id);
      if (patch.slots !== undefined) db.run('UPDATE channels SET slots = ? WHERE id = ?', JSON.stringify(cleanSlots(patch.slots)), id);
      ctx.posts.replan(id);
    },

    /** Two entries turned out to be one account: move this one's connection, posts and numbers into the other. */
    merge(id, into) {
      const a = channels.get(id), b = channels.get(into);
      if (!a || !b || a.id === b.id || a.service !== b.service) throw new UserError('These two channels cannot be joined.');
      if ((a.direct_account && b.direct_account) || (a.buffer_channel && b.buffer_channel)) throw new UserError('Both are already connected the same way, so they are different accounts.');
      if (db.get("SELECT 1 AS x FROM targets WHERE channel_id = ? AND status = 'publishing'", a.id)) throw new UserError('A post is going out right now. Try again in a minute.', 409);
      if (db.get('SELECT 1 AS x FROM targets x JOIN targets y ON y.post_id = x.post_id WHERE x.channel_id = ? AND y.channel_id = ?', a.id, b.id)) throw new UserError('Some posts go to both of these. Delete one of the two copies first.');
      db.tx(() => {
        db.run('UPDATE targets SET channel_id = ? WHERE channel_id = ?', b.id, a.id);
        // Numbers read twice for the same video: keep the ones already there.
        db.run('UPDATE OR IGNORE content SET channel_id = ? WHERE channel_id = ?', b.id, a.id);
        db.run('UPDATE OR IGNORE channel_readings SET channel_id = ? WHERE channel_id = ?', b.id, a.id);
        db.run('DELETE FROM channels WHERE id = ?', a.id);
        db.run('UPDATE channels SET handle = COALESCE(handle, ?), buffer_channel = COALESCE(buffer_channel, ?), direct_account = COALESCE(direct_account, ?), publish_via = CASE publish_via WHEN \'none\' THEN ? ELSE publish_via END, stats_via = CASE WHEN ? THEN \'direct\' ELSE stats_via END WHERE id = ?',
          a.handle, a.buffer_channel, a.direct_account, a.publish_via, a.direct_account ? 1 : 0, b.id);
        const joined = channels.get(b.id);
        const routes = channels.routes(joined).publish;
        if (joined.publish_via === 'none' && routes.length) db.run('UPDATE channels SET publish_via = ? WHERE id = ?', joined.service === 'instagram' && !reachable() && routes.includes('buffer') ? 'buffer' : routes[0], b.id);
      });
      ctx.posts.replan(b.id);
    },

    /** Forget one sign-in. Channels left with no connection stay, so history is kept. */
    disconnect(kind, account) {
      const affected = channels.list().filter((c) => (kind === 'buffer' ? c.buffer_channel?.startsWith(`${account}:`) : c.service === kind && c.direct_account === account));
      const via = kind === 'buffer' ? 'buffer' : 'direct';
      const waiting = affected.reduce((n, c) => n + db.get("SELECT COUNT(*) AS n FROM targets WHERE channel_id = ? AND (status = 'publishing' OR (status = 'handed_off' AND via = ?))", c.id, via).n, 0);
      if (waiting) throw new UserError(`${waiting} ${waiting === 1 ? 'post is' : 'posts are'} already waiting there. Pull ${waiting === 1 ? 'it' : 'them'} back or let ${waiting === 1 ? 'it' : 'them'} go out first.`);
      ctx.connections.remove(kind, account);
      for (const c of affected) {
        db.run(`UPDATE channels SET ${kind === 'buffer' ? 'buffer_channel' : 'direct_account'} = NULL WHERE id = ?`, c.id);
        const left = channels.routes(channels.get(c.id));
        db.run('UPDATE channels SET publish_via = ?, stats_via = ?, stats_error = NULL WHERE id = ?',
          left.publish.includes(c.publish_via) ? c.publish_via : left.publish[0] ?? 'none', left.stats.includes(c.stats_via) ? c.stats_via : left.stats[0] ?? 'none', c.id);
        ctx.posts.replan(c.id);
      }
    },

    removeChannel(id) {
      const c = channels.get(id);
      if (!c) return;
      if (c.buffer_channel || c.direct_account) throw new UserError('Disconnect this channel first.');
      if (db.get("SELECT 1 AS x FROM targets WHERE channel_id = ? AND status IN ('publishing', 'handed_off')", id)) throw new UserError('Posts for this channel are still on their way out.');
      db.tx(() => {
        db.run('DELETE FROM targets WHERE channel_id = ?', id);
        db.run('DELETE FROM posts WHERE id NOT IN (SELECT post_id FROM targets)');
        db.run('DELETE FROM channels WHERE id = ?', id);
      });
    },
  };

  /** Buffer shows a display name while the platform may give the handle, so compare everything we know. */
  function sameName(a, b) {
    const known = (x) => [x.name, x.handle].filter(Boolean).map(plain).filter(Boolean);
    return known(a).some((n) => known(b).includes(n));
  }
  /** Another channel here could be the same account. Until the owner says so, never post to both. */
  const twin = (service, missing) => Boolean(db.get(`SELECT 1 AS x FROM channels WHERE service = ? AND ${missing} IS NULL`, service));

  function insert(f, extra) {
    const id = newId();
    const order = { tiktok: 0, instagram: 1, youtube: 2 }[f.service];
    db.run('INSERT INTO channels (id, service, name, handle, avatar, buffer_channel, direct_account, publish_via, stats_via, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, f.service, f.name, f.handle || null, f.avatar ?? null, extra.buffer_channel ?? null, extra.direct_account ?? null, extra.publish_via, extra.stats_via, order);
    return id;
  }
  return channels;
}

function cleanSlots(slots) {
  if (!Array.isArray(slots) || slots.length > 100) throw new UserError('These posting times are not valid.');
  return slots.map((s) => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s?.time) || !Array.isArray(s.days)) throw new UserError('These posting times are not valid.');
    const days = [...new Set(s.days)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
    if (!days.length) throw new UserError(`Pick at least one day for ${s.time}.`);
    return { time: s.time, days };
  }).sort((a, b) => a.time.localeCompare(b.time));
}
