import { maybeOut } from './posts.js';

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const BACKOFF = [1, 2, 5, 10, 20, 30].map((m) => m * MINUTE);
const MISSED_AFTER = 6 * HOUR;
const MISSED = 'Showtimes was not running when this was due, so it was not posted. Post it now or pick a new time.';
const GIVE_UP_AFTER = 45 * MINUTE;
const AT_ONCE = 4;
/** Uploads for later posts never take every place, so a post that is due now can always start. */
const EARLY_AT_ONCE = 2;
const SOON = 10 * MINUTE;

/**
 * Moves targets through: scheduled -> publishing -> (handed_off ->) published, or failed.
 * Each provider saves its progress before and after every step that cannot be undone, so a crash or a lost
 * answer resumes from there and never starts a second copy.
 */
export function scheduler(ctx) {
  const { db, posts } = ctx;
  const running = new Map();
  let timer = null;

  const set = (id, fields) => db.run(`UPDATE targets SET ${Object.keys(fields).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...Object.values(fields), id);

  function fail(t, message) {
    set(t.id, { status: 'failed', error: message, next_at: null });
    ctx.log(`Post ${t.id} failed: ${message}`);
  }

  async function publish(t) {
    const channel = ctx.channels.get(t.channel_id);
    const p = posts.row(t.post_id);
    const now = ctx.now();
    const started = maybeOut(t.progress);
    const missed = now - t.due_at > MISSED_AFTER;
    if (missed && !started) return fail(t, MISSED);

    // Something may already be out there under the first route, so never switch route halfway.
    const via = started && t.via ? t.via : channel.publish_via;
    const route = ctx.channels.route(channel, via);
    if (!route) return fail(t, 'This channel is not connected for posting. Connect it in Channels, then retry.');

    if (route.via === 'buffer' && !started && t.due_at > now) {
      const limit = ctx.connections.info('buffer', route.account)?.queueLimit ?? 10;
      const held = db.get("SELECT COUNT(*) AS n FROM targets WHERE channel_id = ? AND status = 'handed_off' AND via = 'buffer'", channel.id).n;
      if (held >= limit) return set(t.id, { status: 'scheduled', next_at: Math.min(t.due_at, now + 30 * MINUTE) });
    }

    // An attempt from back then may have gone through. If not, finishing it now would be a surprise.
    if (missed && !await route.provider.find({ account: route.account, bufferId: route.bufferId, progress: t.progress })) {
      set(t.id, { progress: '{}', via: null });
      return fail(t, MISSED);
    }

    const media = ctx.files.get(p.media_id);
    if (!media) return fail(t, 'The video for this post is missing.');
    const progress = t.progress;
    const save = (patch) => {
      Object.assign(progress, patch);
      set(t.id, { progress: JSON.stringify(progress) });
    };
    if (t.via !== route.via) set(t.id, { via: route.via });
    if (route.via === 'direct' && channel.service === 'youtube' && !progress.sessionUri && !progress.videoId) save({ thumbImageId: p.thumb.imageId ?? null });

    const caption = posts.captionOf(t, p);
    save({ text: caption });
    const result = await route.provider.publish({
      account: route.account, bufferId: route.bufferId, service: channel.service, target: t, caption, options: t.options, media,
      image: p.thumb.own ? ctx.files.get(p.thumb.imageId) : null, thumbOffset: p.thumb.offsetMs ?? null, progress, save,
    });
    if (result.state === 'waiting') return set(t.id, { status: 'scheduled', next_at: result.retryAt, error: null });
    const done = {
      caption, via: route.via, remote_id: result.remoteId, remote_url: result.remoteUrl ?? null, attempts: 0, error: null, warning: result.warning ?? null,
      thumb_at: result.wantsThumb ? now + ctx.wait(MINUTE) : null,
    };
    if (result.state === 'published') return set(t.id, { ...done, status: 'published', published_at: ctx.now(), next_at: null });
    return set(t.id, { ...done, status: 'handed_off', next_at: Math.max(t.due_at + ctx.wait(90000), ctx.now() + ctx.wait(20000)) });
  }

  async function publishStep(t) {
    try { await publish(t); } catch (e) {
      const now = ctx.now();
      const attempts = t.attempts + (e.queueFull ? 0 : 1);
      if (e.kind === 'transient' || e.kind === 'auth') {
        const wait = e.queueFull || e.kind === 'auth' ? 30 * MINUTE : Math.max(e.retryAfter ?? 0, BACKOFF[Math.min(attempts, BACKOFF.length) - 1]);
        // Late is fine for a while; after that a person should decide.
        if (now + wait <= t.due_at + GIVE_UP_AFTER) return set(t.id, { status: 'scheduled', attempts, next_at: now + wait, error: e.message });
        // Never sleep past the due time without one last try at it.
        if (now < t.due_at) return set(t.id, { status: 'scheduled', attempts, next_at: t.due_at, error: e.message });
      } else if (e.kind !== 'permanent') ctx.log(e);
      fail(t, e.kind ? e.message : 'Something went wrong inside Showtimes. Check the log, then retry.');
    }
  }

  /** The post was changed after an attempt that got no answer. Take that copy back, then the new version can go. */
  async function untangleStep(t) {
    const now = ctx.now();
    try {
      const copy = await posts.untangle(t);
      if (copy?.out) {
        const { provider } = ctx.channels.route(ctx.channels.get(t.channel_id), t.via);
        return set(t.id, {
          remote_id: copy.id, remote_url: copy.url, caption: t.progress.text ?? t.caption, error: null, progress: JSON.stringify({ ...t.progress, stale: undefined }),
          warning: 'An earlier attempt had already gone out, so your last change is not online.',
          ...(provider.check ? { status: 'handed_off', next_at: now } : { status: 'published', published_at: Math.min(now, t.progress.containerAt ?? now), next_at: null }),
        });
      }
      const fresh = posts.target(t.id);
      if (!fresh) return;
      const next = fresh.status === 'scheduled' ? posts.startAt({ ...fresh, progress: {} }, ctx.channels.get(fresh.channel_id)) : null;
      set(t.id, { progress: '{}', via: null, attempts: 0, error: null, next_at: next });
    } catch (e) {
      if (!e.kind) ctx.log(e);
      const message = `An earlier attempt may have gone through, and Showtimes could not check yet. ${e.kind ? e.message : ''}`.trim();
      if (t.status === 'scheduled' && now > t.due_at + GIVE_UP_AFTER) return fail(t, message);
      set(t.id, { attempts: t.attempts + 1, next_at: now + BACKOFF[Math.min(t.attempts, BACKOFF.length - 1)], error: message });
    }
  }

  /** Did YouTube or Buffer really post it? */
  async function checkStep(t) {
    const now = ctx.now();
    const late = now - t.due_at;
    const again = late < 20 * MINUTE ? 2 * MINUTE : late < 3 * HOUR ? 15 * MINUTE : 6 * HOUR;
    try {
      const route = ctx.channels.route(ctx.channels.get(t.channel_id), t.via);
      if (!route) return set(t.id, { next_at: now + 6 * HOUR, error: 'Reconnect this channel to see whether this post went out.' });
      const r = await route.provider.check({ account: route.account, target: t });
      if (r.state === 'published') return set(t.id, { status: 'published', published_at: r.publishedAt ?? Math.min(t.due_at ?? now, now), remote_url: r.remoteUrl ?? t.remote_url, next_at: null, error: null });
      if (r.state === 'failed') return fail(t, r.error);
      set(t.id, { next_at: now + ctx.wait(again), error: late > HOUR ? 'This should be out by now, but it has not been confirmed. Check the channel.' : null });
    } catch (e) {
      if (!e.kind) ctx.log(e);
      set(t.id, { next_at: now + again, error: late > HOUR ? `Could not confirm this post: ${e.message}` : t.error });
    }
  }

  async function thumbStep(t) {
    const now = ctx.now();
    const image = ctx.files.get(t.progress.thumbImageId);
    const route = ctx.channels.route(ctx.channels.get(t.channel_id), t.via);
    if (!image || !route?.provider.setThumb) return set(t.id, { thumb_at: null });
    const since = t.progress.thumbSince ?? now;
    if (!t.progress.thumbSince) set(t.id, { progress: JSON.stringify({ ...t.progress, thumbSince: now }) });
    try {
      const done = await route.provider.setThumb({ account: route.account, target: t, image });
      if (done) return set(t.id, { thumb_at: null });
      if (now - since > 24 * HOUR) return set(t.id, { thumb_at: null, warning: 'YouTube was still processing after a day, so the thumbnail was not set.' });
      set(t.id, { thumb_at: now + ctx.wait(MINUTE) });
    } catch (e) {
      if (!e.kind) ctx.log(e);
      if (e.kind === 'permanent' || now - since > 24 * HOUR) {
        const hint = e.status === 403 ? ' Verify your phone number at youtube.com/verify to allow custom thumbnails.' : '';
        return set(t.id, { thumb_at: null, warning: `The thumbnail was not set. ${e.message}${hint}` });
      }
      set(t.id, { thumb_at: now + 10 * MINUTE });
    }
  }

  function start(id, step, early = false) {
    const work = step().catch((e) => ctx.log(e)).finally(() => running.delete(id));
    running.set(id, { work, early });
  }

  const self = {
    /** After a restart, anything that was mid-flight carries on from its saved progress. */
    recover() {
      db.run("UPDATE targets SET status = 'scheduled', next_at = ? WHERE status = 'publishing' OR (status = 'scheduled' AND next_at IS NULL)", ctx.now());
    },
    tick() {
      const now = ctx.now();
      const free = () => AT_ONCE - running.size;
      // Even on a paused channel: a forgotten copy would go out by itself.
      for (const { id } of db.all("SELECT id FROM targets WHERE status IN ('scheduled', 'draft') AND next_at <= ? AND json_extract(progress, '$.stale') = 1 ORDER BY due_at LIMIT ?", now, AT_ONCE)) {
        if (free() > 0 && !running.has(id)) start(id, () => untangleStep(posts.target(id)));
      }
      if (free() > 0) {
        const due = db.all(`SELECT t.id, t.due_at FROM targets t JOIN channels c ON c.id = t.channel_id
          WHERE t.status = 'scheduled' AND t.next_at <= ? AND c.paused = 0 AND json_extract(t.progress, '$.stale') IS NULL ORDER BY t.due_at LIMIT ?`, now, AT_ONCE * 2);
        for (const { id, due_at: dueAt } of due) {
          const early = dueAt > now + SOON;
          if (free() <= 0 || (early && [...running.values()].filter((r) => r.early).length >= EARLY_AT_ONCE)) break;
          if (running.has(id)) continue;
          if (!db.run("UPDATE targets SET status = 'publishing' WHERE id = ? AND status = 'scheduled'", id).changes) continue;
          start(id, () => publishStep(posts.target(id)), early);
        }
      }
      for (const { id } of db.all("SELECT id FROM targets WHERE status = 'handed_off' AND next_at <= ? ORDER BY next_at LIMIT ?", now, Math.max(0, free()))) {
        if (!running.has(id)) start(id, () => checkStep(posts.target(id)));
      }
      for (const { id } of db.all("SELECT id FROM targets WHERE status IN ('handed_off', 'published') AND thumb_at <= ? LIMIT ?", now, Math.max(0, free()))) {
        if (!running.has(id)) start(id, () => thumbStep(posts.target(id)));
      }
      ctx.stats?.autoRefresh();
    },
    idle: () => Promise.all([...running.values()].map((r) => r.work)),
    start(every = 5000) {
      self.recover();
      const loop = () => { try { self.tick(); } catch (e) { ctx.log(e); } timer = setTimeout(loop, every); };
      loop();
    },
    async stop() { clearTimeout(timer); await Promise.race([Promise.all([self.idle(), ctx.stats.idle()]), new Promise((r) => setTimeout(r, 8000).unref())]); },
  };
  return self;
}
