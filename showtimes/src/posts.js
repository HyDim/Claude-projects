import { newId } from './db.js';
import { UserError } from './errors.js';
import { PlatformError } from './http.js';
import { cleanOptions, problems, SERVICES } from '../public/js/rules.js';
import { nextFreeSlot } from '../public/js/time.js';

const HOUR = 3600000;
const EDITABLE = ['draft', 'scheduled', 'failed'];

export function postStore(ctx) {
  const { db } = ctx;
  const target = (r) => r && { ...r, options: JSON.parse(r.options), progress: JSON.parse(r.progress) };

  const posts = {
    target: (id) => target(db.get('SELECT * FROM targets WHERE id = ?', id)),
    targetsOf: (postId) => db.all('SELECT t.* FROM targets t JOIN channels c ON c.id = t.channel_id WHERE t.post_id = ? ORDER BY c.position, c.name', postId).map(target),
    row(id) {
      const p = db.get('SELECT * FROM posts WHERE id = ?', id);
      return p && { ...p, thumb: JSON.parse(p.thumb) };
    },
    captionOf: (t, p) => t.caption ?? p.caption,

    /** Shape sent to the browser. */
    view(p) {
      const media = ctx.files.get(p.media_id);
      const cover = p.thumb.imageId ?? media?.poster_id;
      return {
        id: p.id, caption: p.caption, thumb: p.thumb, createdAt: p.created_at, updatedAt: p.updated_at,
        cover: cover ? `/files/${cover}` : p.remote_thumb,
        media: media && mediaView(media),
        targets: posts.targetsOf(p.id).map((t) => ({
          id: t.id, channelId: t.channel_id, caption: t.caption, options: t.options, status: t.status, dueAt: t.due_at, publishedAt: t.published_at,
          via: t.via, url: t.remote_url, error: t.error, warning: t.warning, attempts: t.attempts, nextAt: t.next_at,
          imported: Boolean(t.progress.source),
        })),
      };
    },
    getView(id) {
      const p = posts.row(id);
      if (!p) throw new UserError('This post no longer exists.', 404);
      return posts.view(p);
    },
    query(where, ...args) {
      return db.all(`SELECT DISTINCT p.* FROM posts p LEFT JOIN targets t ON t.post_id = p.id WHERE ${where}`, ...args)
        .map((p) => posts.view({ ...p, thumb: JSON.parse(p.thumb) }));
    },
    between: (from, to) => posts.query("t.status <> 'draft' AND COALESCE(t.published_at, t.due_at) >= ? AND COALESCE(t.published_at, t.due_at) < ?", from, to),
    drafts: () => posts.query("NOT EXISTS (SELECT 1 FROM targets x WHERE x.post_id = p.id AND x.status <> 'draft') OR t.status = 'draft' ORDER BY p.updated_at DESC"),
    attention: () => posts.query("t.status = 'failed' OR (t.error IS NOT NULL AND t.status IN ('scheduled', 'handed_off')) ORDER BY t.due_at DESC"),

    /** When the scheduler should first touch a scheduled target. */
    startAt(t, channel) {
      const now = ctx.now();
      if (t.progress?.stale) return now;
      const route = ctx.channels.route(channel, channel.publish_via);
      if (!route) return t.due_at;
      if (route.provider.canHandOver(t.options)) return Math.min(t.due_at, Math.max(now, t.due_at - db.setting('handoverHours', 24) * HOUR));
      return Math.min(t.due_at, Math.max(now, t.due_at - (route.provider.prepareAhead ?? 0)));
    },
    /** Settings that affect timing changed: work the start times out again. */
    replan(channelId = null) {
      const rows = db.all(`SELECT * FROM targets WHERE status = 'scheduled' ${channelId ? 'AND channel_id = ?' : ''}`, ...(channelId ? [channelId] : [])).map(target);
      for (const t of rows) db.run("UPDATE targets SET next_at = ? WHERE id = ? AND status = 'scheduled'", posts.startAt(t, ctx.channels.get(t.channel_id)), t.id);
    },

    /**
     * Create or update a post. Targets already on their way out are left exactly as they are.
     * input: { caption, mediaId, thumb, targets: [{ channelId, caption, options, when: 'draft' | 'now' | 'slot' | 'same' | ms }] }
     * 'same' keeps the time and the state, so a failed post stays failed.
     */
    save(id, input) {
      const now = ctx.now();
      const caption = text(input.caption);
      const media = input.mediaId ? ctx.files.get(input.mediaId) : null;
      if (input.mediaId && media?.kind !== 'video') throw new UserError('This video is no longer in the library.');
      const thumb = cleanThumb(ctx, input.thumb);
      const wanted = Array.isArray(input.targets) ? input.targets : [];
      if (new Set(wanted.map((t) => t.channelId)).size !== wanted.length) throw new UserError('A channel is listed twice.');

      return db.tx(() => {
        const old = id ? posts.row(id) : null;
        if (id && !old) throw new UserError('This post no longer exists.', 404);
        const existing = id ? posts.targetsOf(id) : [];
        const postId = id ?? newId();
        // Freeze the text on targets that already left, so later edits do not rewrite history.
        for (const t of existing) if (!EDITABLE.includes(t.status) && t.caption === null) db.run('UPDATE targets SET caption = ? WHERE id = ?', old.caption, t.id);
        // The fingerprint outlives the file, so a repeat is still recognised after the video is deleted from the library.
        const hash = media ? media.hash : old && !old.media_id ? old.media_hash : null;
        if (old) db.run('UPDATE posts SET caption = ?, media_id = ?, media_hash = ?, thumb = ?, updated_at = ? WHERE id = ?', caption, media?.id ?? null, hash, JSON.stringify(thumb), now, postId);
        else db.run('INSERT INTO posts (id, caption, media_id, media_hash, thumb, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', postId, caption, media?.id ?? null, hash, JSON.stringify(thumb), now, now);
        const sameFile = old && old.media_id === (media?.id ?? null) && JSON.stringify(old.thumb) === JSON.stringify(thumb);

        const errors = [];
        for (const w of wanted) {
          const channel = ctx.channels.get(w.channelId);
          if (!channel) throw new UserError('One of the channels no longer exists.');
          const have = existing.find((t) => t.channel_id === channel.id);
          if (have && !EDITABLE.includes(have.status)) continue;
          const options = cleanOptions(channel.service, w.options);
          const own = typeof w.caption === 'string' ? text(w.caption) : null;
          if (w.when === 'same') {
            if (!have) throw new UserError('Choose when to post.');
            const untouched = sameFile && own === have.caption && (own !== null || caption === old.caption) && JSON.stringify(options) === JSON.stringify(cleanOptions(channel.service, have.options));
            if (untouched) continue;
            if (have.status === 'failed') { db.run('UPDATE targets SET caption = ?, options = ? WHERE id = ?', own, JSON.stringify(options), have.id); continue; }
          }
          const draft = w.when === 'draft' || (w.when === 'same' && have.status === 'draft');
          let due = w.when === 'same' ? have.due_at : null;
          if (w.when === 'now') due = now;
          else if (w.when === 'slot') {
            due = posts.nextSlot(channel, have?.id);
            if (!due) throw new UserError(`Add posting times for ${channel.name} on ${SERVICES[channel.service].name} first, or pick a time yourself.`);
          } else if (Number.isFinite(w.when)) due = Math.floor(w.when / 60000) * 60000;
          else if (draft && Number.isFinite(w.dueAt)) due = Math.floor(w.dueAt / 60000) * 60000;
          if (!draft) {
            if (due === null) throw new UserError('Choose when to post.');
            const unmoved = have?.status === 'scheduled' && have.due_at === due;
            if (w.when !== 'now' && !unmoved && due < now - 60000) throw new UserError('That time has already passed.');
            if (channel.publish_via === 'none') errors.push(`${channel.name}: ${SERVICES[channel.service].name} is not connected for posting.`);
            errors.push(...problems({ service: channel.service, via: channel.publish_via, caption: own ?? caption, options, media }));
          }
          const tid = have?.id ?? newId();
          const status = draft ? 'draft' : 'scheduled';
          // Failed after it was accepted: that copy is dead, so start clean.
          const left = have?.remote_id ? {} : unresolved(have?.progress);
          const next = left.stale ? now : draft ? null : posts.startAt({ due_at: due, options }, channel);
          const progress = JSON.stringify(left);
          if (have) {
            db.run('UPDATE targets SET caption = ?, options = ?, status = ?, due_at = ?, next_at = ?, attempts = 0, progress = ?, error = NULL, warning = NULL, remote_id = NULL, remote_url = NULL, via = ? WHERE id = ?',
              own, JSON.stringify(options), status, due, next, progress, left.stale ? have.via : null, tid);
          } else {
            db.run('INSERT INTO targets (id, post_id, channel_id, caption, options, status, due_at, next_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', tid, postId, channel.id, own, JSON.stringify(options), status, due, next);
          }
        }
        for (const t of existing) {
          if (!EDITABLE.includes(t.status) || wanted.some((w) => w.channelId === t.channel_id)) continue;
          if (!t.remote_id && maybeOut(t.progress)) errors.push(`${SERVICES[ctx.channels.get(t.channel_id).service].name}: the last attempt got no answer, so a copy may already be waiting there. Keep it on this post for now, or delete the whole post.`);
          else db.run('DELETE FROM targets WHERE id = ?', t.id);
        }
        if (errors.length) throw new UserError([...new Set(errors)].join('\n'));
        return postId;
      });
    },

    taken: (channelId, exceptId = '') => db.all("SELECT due_at FROM targets WHERE channel_id = ? AND id <> ? AND due_at IS NOT NULL AND status IN ('scheduled', 'publishing', 'handed_off')", channelId, exceptId).map((r) => r.due_at),
    nextSlot: (channel, exceptId) => nextFreeSlot(channel.slots, posts.taken(channel.id, exceptId), ctx.now() + 60000, ctx.timeZone()),

    async move(id, dueAt) {
      const t = need(id);
      const now = ctx.now();
      const due = Math.floor(dueAt / 60000) * 60000;
      if (!Number.isFinite(due) || due < now) throw new UserError('That time has already passed.');
      if (t.status === 'scheduled') {
        const progress = unresolved(t.progress);
        db.run("UPDATE targets SET due_at = ?, next_at = ?, attempts = 0, error = NULL, progress = ? WHERE id = ? AND status = 'scheduled'", due, posts.startAt({ ...t, due_at: due, progress }, ctx.channels.get(t.channel_id)), JSON.stringify(progress), id);
        return;
      }
      await outside(t, async (route) => {
        await route.provider.move({ account: route.account, target: t, options: t.options, dueAt: due });
        db.run('UPDATE targets SET due_at = ?, next_at = ?, error = NULL WHERE id = ?', due, due + 90000, id);
      });
    },

    async postNow(id) {
      const t = need(id);
      const now = ctx.now();
      if (['scheduled', 'draft'].includes(t.status)) {
        ready(t);
        db.run("UPDATE targets SET status = 'scheduled', due_at = ?, next_at = ?, attempts = 0, error = NULL, progress = ? WHERE id = ?", now, now, JSON.stringify(resumed(t, now)), id);
        return;
      }
      await outside(t, async (route) => {
        await route.provider.move({ account: route.account, target: t, options: t.options, dueAt: null });
        db.run('UPDATE targets SET due_at = ?, next_at = ?, error = NULL WHERE id = ?', now, now + ctx.wait(20000), id);
      });
    },

    retry(id) {
      const t = need(id);
      if (t.status !== 'failed') throw new UserError('This post has not failed.', 409);
      ready(t);
      // A post that failed after it was accepted (remote_id set) needs a fresh copy. Otherwise carry on where it stopped.
      const now = ctx.now();
      const progress = t.remote_id ? {} : resumed(t, now);
      db.run("UPDATE targets SET status = 'scheduled', due_at = ?, next_at = ?, attempts = 0, error = NULL, warning = NULL, remote_id = NULL, remote_url = NULL, via = ?, progress = ? WHERE id = ? AND status = 'failed'", now, now, maybeOut(progress) ? t.via : null, JSON.stringify(progress), id);
    },

    /** Take a post back from YouTube or Buffer and turn it into a draft that can be edited. */
    async pullBack(id) {
      const t = need(id);
      await outside(t, async (route) => {
        const p = posts.row(t.post_id);
        if (!p.media_id && t.progress.source) await fetchImported(p, t.progress.source);
        await route.provider.recall({ account: route.account, target: t });
        // The text was frozen when it was handed over. If it is still the shared text, follow edits again.
        db.run("UPDATE targets SET caption = NULLIF(caption, (SELECT caption FROM posts WHERE id = targets.post_id)), status = 'draft', next_at = NULL, via = NULL, remote_id = NULL, remote_url = NULL, error = NULL, warning = NULL, thumb_at = NULL, progress = '{}' WHERE id = ?", id);
      });
      return t.post_id;
    },

    /**
     * Find what an attempt without an answer left behind and take it back. Returns the copy when it is
     * already public and has to stay, otherwise nothing is left out there.
     */
    async untangle(t) {
      const route = ctx.channels.route(ctx.channels.get(t.channel_id), t.via);
      if (!route) throw new PlatformError('Connect this channel again the way it was, so the earlier attempt can be checked.', 'auth');
      const copy = await route.provider.find({ account: route.account, bufferId: route.bufferId, progress: t.progress });
      if (!copy || copy.out) return copy;
      await route.provider.recall({ account: route.account, target: { ...t, remote_id: copy.id } });
      return null;
    },

    async remove(postId) {
      // Hold the scheduler off while we look, and let go again if the post turns out to stay.
      const paused = [];
      try { await takeAllBack(postId, paused); } catch (e) {
        for (const t of paused) db.run("UPDATE targets SET next_at = ? WHERE id = ? AND next_at IS NULL AND status IN ('scheduled', 'draft')", t.status === 'scheduled' ? ctx.now() : t.next_at, t.id);
        throw e;
      }
      if (posts.targetsOf(postId).some((t) => t.status === 'publishing')) throw new UserError('This post is going out right now. Try again in a minute.', 409);
      db.run('DELETE FROM posts WHERE id = ?', postId);
    },

    duplicate(postId) {
      const p = posts.row(postId);
      if (!p) throw new UserError('This post no longer exists.', 404);
      if (!p.media_id && p.remote_thumb) throw new UserError('This post’s video is not in your library, so it cannot be copied.');
      return db.tx(() => {
        const id = newId();
        const now = ctx.now();
        db.run('INSERT INTO posts (id, caption, media_id, media_hash, thumb, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', id, p.caption, p.media_id, p.media_hash, JSON.stringify(p.thumb), now, now);
        for (const t of posts.targetsOf(postId)) {
          db.run("INSERT INTO targets (id, post_id, channel_id, caption, options, status) VALUES (?, ?, ?, ?, ?, 'draft')", newId(), id, t.channel_id, t.caption, JSON.stringify(t.options));
        }
        return id;
      });
    },

    /** Show what is already queued in Buffer, and follow changes made there. */
    async importBuffer(account) {
      const mine = ctx.channels.list().filter((c) => c.buffer_channel?.startsWith(`${account}:`));
      const byRemote = new Map(mine.map((c) => [c.buffer_channel.split(':')[1], c]));
      const held = db.all("SELECT id, channel_id, remote_id FROM targets WHERE status = 'handed_off' AND via = 'buffer' AND due_at > ?", ctx.now() + 5 * 60000);
      const queue = await ctx.providers.buffer.list(account, { channelIds: [...byRemote.keys()], status: ['scheduled'] }, { max: 300 });
      let added = 0;
      for (const r of queue) {
        const channel = byRemote.get(r.channelId);
        const due = Date.parse(r.dueAt);
        if (!channel || !Number.isFinite(due)) continue;
        const known = db.get("SELECT * FROM targets WHERE channel_id = ? AND (remote_id = ? OR json_extract(progress, '$.postId') = ?)", channel.id, r.id, r.id);
        if (known) {
          if (known.status === 'handed_off' && known.due_at !== due) db.run('UPDATE targets SET due_at = ?, next_at = ? WHERE id = ?', due, due + 90000, known.id);
          continue;
        }
        const asset = r.assets?.find((a) => a.__typename === 'VideoAsset');
        if (!asset) continue;
        // One of ours whose answer got lost. The scheduler will recognise it on its next try.
        if (db.get("SELECT 1 AS x FROM targets WHERE json_extract(progress, '$.assetId') = ? AND remote_id IS NULL", asset.id)) continue;
        db.tx(() => {
          const now = ctx.now();
          const sibling = db.get("SELECT t.post_id FROM targets t WHERE json_extract(t.progress, '$.source.assetId') = ? AND NOT EXISTS (SELECT 1 FROM targets x WHERE x.post_id = t.post_id AND x.channel_id = ?)", asset.id, channel.id);
          let postId = sibling?.post_id;
          if (!postId) {
            postId = newId();
            db.run('INSERT INTO posts (id, caption, remote_thumb, thumb, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', postId, r.text ?? '', asset.thumbnail ?? null, JSON.stringify(asset.video?.thumbnailOffset != null ? { offsetMs: asset.video.thumbnailOffset } : {}), now, now);
          }
          const m = r.metadata ?? {};
          const options = cleanOptions(channel.service, {
            title: m.title, categoryId: m.category?.categoryId, madeForKids: m.madeForKids, aiGenerated: m.isAiGenerated, notifySubscribers: m.notifySubscribers, visibility: m.privacy,
            firstComment: m.firstComment, shareToFeed: m.shouldShareToFeed, trial: { manual: 'MANUAL', automatic: 'SS_PERFORMANCE' }[m.trialReelGraduationStrategy], brandOrganic: m.isBrandOrganic, brandedContent: m.isBrandedContent,
          });
          const extras = [m.collaborators?.length && 'collaborators', m.audio && 'music', m.geolocation && 'location'].filter(Boolean);
          const warning = extras.length ? `Set in Buffer: ${extras.join(', ')}. Showtimes cannot carry that over, so editing here would drop it.` : null;
          const source = { assetId: asset.id, url: asset.source, thumbnail: asset.thumbnail, durationMs: asset.video?.durationMs, width: asset.video?.width, height: asset.video?.height };
          db.run("INSERT INTO targets (id, post_id, channel_id, caption, options, status, due_at, next_at, via, remote_id, warning, progress) VALUES (?, ?, ?, ?, ?, 'handed_off', ?, ?, 'buffer', ?, ?, ?)",
            newId(), postId, channel.id, r.text ?? '', JSON.stringify(options), due, Math.max(due + 90000, now), r.id, warning, JSON.stringify({ postId: r.id, assetId: asset.id, source }));
        });
        added++;
      }
      // Gone from Buffer's queue before its time: look at it now, not when it was due.
      if (queue.length < 300) {
        for (const t of held) if (mine.some((c) => c.id === t.channel_id) && !queue.some((r) => r.id === t.remote_id)) db.run("UPDATE targets SET next_at = ? WHERE id = ? AND status = 'handed_off'", ctx.now(), t.id);
      }
      return added;
    },
  };

  const busy = new Set();
  async function takeAllBack(postId, paused) {
    for (const t of posts.targetsOf(postId)) {
      if (t.status === 'publishing') throw new UserError('This post is going out right now. Try again in a minute.', 409);
      if (EDITABLE.includes(t.status) && !t.remote_id && maybeOut(t.progress)) {
        // Without the connection nothing can be checked, and the owner still has to be able to delete.
        if (!ctx.channels.route(ctx.channels.get(t.channel_id), t.via)) continue;
        paused.push(t);
        db.run('UPDATE targets SET next_at = NULL WHERE id = ?', t.id);
        const copy = await posts.untangle(t);
        if (!copy) db.run("UPDATE targets SET progress = '{}' WHERE id = ?", t.id);
      }
      if (t.status === 'handed_off' && t.due_at > ctx.now() - HOUR) {
        await outside(t, async (route) => {
          await route.provider.recall({ account: route.account, target: t });
          db.run('DELETE FROM targets WHERE id = ?', t.id);
        });
      }
    }
  }

  /** Run a change on a post that YouTube or Buffer is holding. One change at a time. */
  async function outside(t, fn) {
    if (t.status !== 'handed_off') throw new UserError(t.status === 'publishing' ? 'This post is going out right now.' : 'This post cannot be changed any more.', 409);
    if (t.due_at <= ctx.now() + 30000) throw new UserError('This post is due now, so it cannot be changed.', 409);
    const route = ctx.channels.route(ctx.channels.get(t.channel_id), t.via);
    if (!route) throw new UserError('Reconnect this channel first.');
    if (busy.has(t.id)) throw new UserError('This post is already being changed.', 409);
    busy.add(t.id);
    try { return await fn(route); } catch (e) {
      // It went out before its time, so confirm that now.
      if (e.alreadyOut) db.run('UPDATE targets SET next_at = ? WHERE id = ?', ctx.now(), t.id);
      throw e;
    } finally { busy.delete(t.id); }
  }

  async function fetchImported(p, source) {
    const media = await ctx.files.download(source.url, 'from-buffer.mp4');
    const poster = source.thumbnail ? await ctx.files.download(source.thumbnail, 'poster.jpg').catch(() => null) : null;
    ctx.files.describe(media.id, { duration: source.durationMs / 1000, width: source.width, height: source.height, posterId: poster?.id });
    db.run('UPDATE posts SET media_id = ?, media_hash = ? WHERE id = ? AND media_id IS NULL', media.id, media.hash, p.id);
  }

  function need(id) {
    const t = posts.target(id);
    if (!t) throw new UserError('This post no longer exists.', 404);
    return t;
  }
  function ready(t) {
    const p = posts.row(t.post_id);
    const channel = ctx.channels.get(t.channel_id);
    const list = problems({ service: channel.service, via: channel.publish_via, caption: posts.captionOf(t, p), options: t.options, media: ctx.files.get(p.media_id) });
    if (channel.publish_via === 'none') list.push('This channel is not connected for posting.');
    if (list.length) throw new UserError(list.join('\n'));
  }
  return posts;
}

/** Could an attempt have reached the platform without us hearing back? */
export const maybeOut = (p = {}) => Boolean(p.videoId || p.sessionUri || p.postId || p.createTried || p.mediaId || p.publishTried);

/**
 * What must survive a change. If an attempt may have gone through, keep its traces and mark them stale: the
 * scheduler then finds that copy and takes it back before anything new is sent. Otherwise start clean.
 */
const unresolved = (progress) => (maybeOut(progress) ? { ...progress, stale: true } : {});

/**
 * Posting now without a change. A lost copy that was due already is simply adopted, with its thumbnail and first
 * comment still to do. One set for a later time has to be replaced.
 */
const resumed = (t, now) => (maybeOut(t.progress) && !t.progress.stale && t.due_at <= now ? t.progress : unresolved(t.progress));

const text = (v) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').slice(0, 20000) : '');

function cleanThumb(ctx, t) {
  if (!t || typeof t !== 'object') return {};
  const out = {};
  if (Number.isFinite(t.offsetMs) && t.offsetMs >= 0) out.offsetMs = Math.round(t.offsetMs);
  if (t.imageId && ctx.files.get(t.imageId)?.kind === 'image') { out.imageId = t.imageId; out.own = Boolean(t.own); }
  return out;
}

export const mediaView = (m) => ({
  id: m.id, name: m.name, mime: m.mime, size: m.size, duration: m.duration, width: m.width, height: m.height, createdAt: m.created_at,
  url: `/files/${m.id}`, poster: m.poster_id ? `/files/${m.poster_id}` : null,
});
