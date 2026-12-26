import { call, form, PlatformError, kindOfStatus } from '../http.js';

const PREPARE_AHEAD = 10 * 60000;

function explain(body, status) {
  const e = body?.error;
  if (!e) return { kind: kindOfStatus(status) };
  if (e.code === 190) return { message: 'Instagram ended this sign-in. Paste a new access token in Channels.', kind: 'auth' };
  if ([10, 200].includes(e.code)) return { message: `Instagram permission is missing: ${e.message}`, kind: 'auth' };
  const busy = e.is_transient || [1, 2, 4, 17, 32, 613].includes(e.code) || status >= 500;
  return { message: `Instagram: ${e.error_user_msg ?? e.message}`, kind: busy ? 'transient' : 'permanent' };
}

export function instagram(ctx) {
  const { config, connections } = ctx;
  const root = `${config.apis.instagram}/${config.apis.instagramVersion}`;

  const refresh = async (secret) => {
    const { json: t } = await call('Instagram', `${config.apis.instagram}/refresh_access_token?${new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: secret.accessToken })}`, { explain });
    return { accessToken: t.access_token, expiresAt: ctx.now() + t.expires_in * 1000, refreshedAt: ctx.now() };
  };
  /** Tokens last 60 days and can be renewed once they are a day old. Renew weekly; a failed renewal is not fatal while the token still works. */
  async function token(account) {
    const s = connections.secret('instagram', account);
    if (ctx.now() - s.refreshedAt < 7 * 86400000) return s.accessToken;
    try { return await connections.token('instagram', account, refresh, { force: true }); } catch (e) {
      if (s.expiresAt > ctx.now()) return s.accessToken;
      throw e;
    }
  }
  async function ig(account, path, { method = 'GET', fields = {} } = {}) {
    const auth = { Authorization: `Bearer ${await token(account)}` };
    if (method === 'GET') return (await call('Instagram', `${root}/${path}?${new URLSearchParams(fields)}`, { headers: auth, explain })).json;
    const f = form(fields);
    return (await call('Instagram', `${root}/${path}`, { method, body: f.body, headers: { ...f.headers, ...auth }, explain })).json;
  }

  async function findPublished(account, caption, after) {
    const r = await ig(account, `${account}/media`, { fields: { fields: 'id,caption,permalink,timestamp', limit: '10' } });
    return r.data?.find((m) => (m.caption ?? '').trim() === caption.trim() && Date.parse(m.timestamp) >= after - 120000);
  }

  return {
    async connect(accessToken) {
      const { json: me } = await call('Instagram', `${root}/me?${new URLSearchParams({ fields: 'user_id,username,name,account_type,profile_picture_url' })}`, { headers: { Authorization: `Bearer ${accessToken}` }, explain });
      const info = { name: me.username, handle: `@${me.username}`, avatar: me.profile_picture_url ?? null };
      // A pasted token was just made, so it is treated as fresh and renewed a day from now to learn its real expiry.
      connections.save('instagram', String(me.user_id), { accessToken, expiresAt: ctx.now() + 59 * 86400000, refreshedAt: ctx.now() - 6 * 86400000 }, info);
      return { account: String(me.user_id), ...info };
    },

    canHandOver: () => false,
    prepareAhead: PREPARE_AHEAD,

    async publish({ account, target, caption, options, media, image, thumbOffset, progress, save }) {
      if (!config.publicUrl.startsWith('https://') && !config.demo) {
        throw new PlatformError('Instagram downloads the video from this app, so the app needs a public https address (PUBLIC_URL). Or send Instagram through Buffer in Channels.', 'permanent');
      }
      if (!progress.mediaId) {
        if (!progress.containerId) {
          const r = await ig(account, `${account}/media`, {
            method: 'POST',
            fields: {
              media_type: 'REELS', video_url: ctx.files.publicUrl(media), caption, share_to_feed: options.shareToFeed,
              ...(image ? { cover_url: ctx.files.publicUrl(image) } : thumbOffset ? { thumb_offset: Math.round(thumbOffset) } : {}),
              ...(options.aiGenerated ? { is_ai_generated: true } : {}),
              ...(options.trial ? { trial_params: JSON.stringify({ graduation_strategy: options.trial }) } : {}),
            },
          });
          save({ containerId: r.id, containerAt: ctx.now() });
          return { state: 'waiting', retryAt: ctx.now() + ctx.wait(20000) };
        }
        const c = await ig(account, progress.containerId, { fields: { fields: 'status_code,status' } });
        if (c.status_code === 'EXPIRED') { save({ containerId: null, publishTried: false }); return { state: 'waiting', retryAt: ctx.now() }; }
        if (c.status_code === 'ERROR') { save({ containerId: null }); throw new PlatformError(`Instagram could not use the video. ${c.status ?? ''}`.trim(), 'permanent'); }
        if (c.status_code === 'IN_PROGRESS') {
          if (ctx.now() - progress.containerAt > 60 * 60000) { save({ containerId: null }); throw new PlatformError('Instagram has been processing the video for over an hour. Starting over.', 'transient'); }
          return { state: 'waiting', retryAt: ctx.now() + ctx.wait(20000) };
        }
        if (c.status_code === 'PUBLISHED') {
          // A previous attempt went through but we never heard back. Look it up; never publish again.
          const found = await findPublished(account, caption, progress.containerAt);
          save({ mediaId: found?.id ?? 'unknown', permalink: found?.permalink ?? null });
        } else {
          if (target.due_at > ctx.now()) return { state: 'waiting', retryAt: target.due_at };
          save({ publishTried: true });
          const r = await ig(account, `${account}/media_publish`, { method: 'POST', fields: { creation_id: progress.containerId } });
          save({ mediaId: r.id });
        }
      }
      const known = progress.mediaId !== 'unknown';
      const warnings = [];
      if (known && !progress.permalink) {
        await ig(account, progress.mediaId, { fields: { fields: 'permalink' } }).then((m) => save({ permalink: m.permalink }), () => {});
      }
      if (options.firstComment.trim() && !progress.commentTried) {
        save({ commentTried: true });
        try {
          if (!known) throw new Error('the post could not be found');
          await ig(account, `${progress.mediaId}/comments`, { method: 'POST', fields: { message: options.firstComment.trim() } });
        } catch (e) { warnings.push(`The reel is live, but the first comment was not added: ${e.message}`); }
      }
      return { state: 'published', remoteId: progress.mediaId, remoteUrl: progress.permalink ?? null, warning: warnings.join(' ') || null };
    },

    /** The reel an earlier attempt published, if it went through. */
    async find({ account, progress }) {
      if (progress.mediaId) return { id: progress.mediaId, out: true, url: progress.permalink ?? null };
      if (!progress.publishTried || !progress.containerId) return null;
      const c = await ig(account, progress.containerId, { fields: { fields: 'status_code' } }).catch((e) => { if (e.kind === 'permanent') return null; throw e; });
      if (c?.status_code !== 'PUBLISHED') return null;
      const found = await findPublished(account, progress.text ?? '', progress.containerAt);
      return { id: found?.id ?? 'unknown', out: true, url: found?.permalink ?? null };
    },

    async stats({ account, since }) {
      const me = await ig(account, 'me', { fields: { fields: 'followers_count' } });
      const found = [];
      let after = '';
      for (let page = 0; page < 5; page++) {
        const r = await ig(account, `${account}/media`, { fields: { fields: 'id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count', limit: '50', ...(after ? { after } : {}) } });
        found.push(...(r.data ?? []));
        after = r.paging?.next ? r.paging.cursors?.after : '';
        if (!after || Date.parse(found.at(-1)?.timestamp) < since) break;
      }
      const recent = found.filter((m) => Date.parse(m.timestamp) >= since);
      const items = [];
      let next = 0;
      await Promise.all(Array.from({ length: 5 }, async () => {
        while (next < recent.length) {
          const m = recent[next++];
          const reel = m.media_product_type === 'REELS';
          const insight = await ig(account, `${m.id}/insights`, { fields: { metric: `views,reach,saved,shares,total_interactions${reel ? ',ig_reels_avg_watch_time,ig_reels_video_view_total_time' : ''}` } })
            .then((r) => Object.fromEntries(r.data.map((d) => [d.name, d.values?.[0]?.value ?? d.total_value?.value ?? null])), (e) => { if (e.kind !== 'permanent') throw e; return {}; });
          items.push({
            key: keyFromUrl(m.permalink) ?? m.id, title: firstLine(m.caption), url: m.permalink, thumb: m.thumbnail_url ?? m.media_url ?? null, publishedAt: Date.parse(m.timestamp),
            metrics: {
              views: insight.views ?? null, likes: m.like_count ?? null, comments: m.comments_count ?? null, shares: insight.shares ?? null, saves: insight.saved ?? null, reach: insight.reach ?? null,
              avgWatchSeconds: insight.ig_reels_avg_watch_time != null ? insight.ig_reels_avg_watch_time / 1000 : null,
              watchMinutes: insight.ig_reels_video_view_total_time != null ? insight.ig_reels_video_view_total_time / 60000 : null,
            },
          });
        }
      }));
      return { followers: me.followers_count ?? null, items };
    },
  };
}

export const firstLine = (text) => (text ?? '').trim().split('\n')[0].slice(0, 200);

/** One stable key per video, whichever API reported it. */
export function keyFromUrl(url) {
  if (!url) return null;
  return url.match(/(?:youtu\.be\/|[?&]v=|youtube\.com\/shorts\/)([\w-]{11})/)?.[1]
    ?? url.match(/instagram\.com\/(?:[\w.]+\/)?(?:p|reels?|tv)\/([\w-]+)/)?.[1]
    ?? url.match(/tiktok\.com\/.*\/(?:video|photo)\/(\d+)/)?.[1]
    ?? null;
}
