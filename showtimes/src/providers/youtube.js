import { openAsBlob } from 'node:fs';
import { call, form, json, PlatformError, kindOfStatus } from '../http.js';
import { parseTags } from '../../public/js/rules.js';

const SCOPES = ['https://www.googleapis.com/auth/youtube', 'https://www.googleapis.com/auth/yt-analytics.readonly'];
const UPLOAD_TIMEOUT = 45 * 60000;
const TIMER_MARGIN = 10 * 60000;

const REASONS = {
  uploadLimitExceeded: ['YouTube says this channel has reached its upload limit for now.', 'transient'],
  quotaExceeded: ['Your Google project has used up its YouTube quota for today. It resets at midnight Pacific time.', 'transient'],
  rateLimitExceeded: ['YouTube asked us to slow down.', 'transient'],
  youtubeSignupRequired: ['This Google account has no YouTube channel.', 'auth'],
  insufficientPermissions: ['YouTube permission is missing. Reconnect and leave every box ticked.', 'auth'],
  accessNotConfigured: ['Turn on "YouTube Data API v3" and "YouTube Analytics API" in your Google Cloud project.', 'permanent'],
};
function explain(body, status) {
  const reason = body?.error?.errors?.[0]?.reason;
  if (REASONS[reason]) return { message: REASONS[reason][0], kind: REASONS[reason][1] };
  const said = typeof body?.error === 'object' ? body.error.message?.replace(/<[^>]+>/g, '') : null;
  return { message: said ? `YouTube: ${said}` : undefined, kind: kindOfStatus(status) };
}

export function youtube(ctx) {
  const { config, connections } = ctx;
  const api = config.apis;

  async function exchange(fields) {
    const keys = connections.appKeys('youtube');
    if (!keys) throw new PlatformError('Add your Google client ID and secret first.', 'auth');
    const { json: t } = await call('Google', api.googleToken, {
      method: 'POST',
      ...form({ client_id: keys.clientId, client_secret: keys.clientSecret, ...fields }),
      explain: (b, status) => (b?.error === 'invalid_grant'
        ? { message: 'Google ended this sign-in. Reconnect YouTube in Channels.', kind: 'auth' }
        : { message: b?.error_description ? `Google: ${b.error_description}` : undefined, kind: status >= 500 ? 'transient' : 'auth' }),
    });
    return t;
  }

  const refresh = async (secret) => {
    const t = await exchange({ grant_type: 'refresh_token', refresh_token: secret.refreshToken });
    return { accessToken: t.access_token, expiresAt: ctx.now() + t.expires_in * 1000 };
  };

  async function yt(account, url, options = {}) {
    const send = async (force) => call('YouTube', url, {
      explain, ...options,
      headers: { ...options.headers, Authorization: `Bearer ${await connections.token('youtube', account, refresh, { force })}` },
    });
    try { return await send(false); } catch (e) {
      if (e.status !== 401) throw e;
      return send(true);
    }
  }
  const q = (path, params) => `${api.youtube}/${path}?${new URLSearchParams(params)}`;

  /** Ask an upload session where it got to. */
  async function sessionState(account, uri, size) {
    const r = await yt(account, uri, { method: 'PUT', headers: { 'Content-Length': '0', 'Content-Range': `bytes */${size ?? '*'}` }, okStatus: [308, 404, 410] });
    if (r.status === 308) {
      const range = r.headers.get('range');
      return { offset: range ? Number(range.split('-')[1]) + 1 : 0 };
    }
    if (r.status === 404 || r.status === 410) return { gone: true };
    return { videoId: r.json.id };
  }

  const statusOf = async (account, id) => (await yt(account, q('videos', { part: 'status', id }))).json.items?.[0] ?? null;

  const statusPart = (options, publishAt) => ({
    privacyStatus: publishAt ? 'private' : options.visibility,
    ...(publishAt ? { publishAt: new Date(publishAt).toISOString() } : {}),
    selfDeclaredMadeForKids: options.madeForKids,
    containsSyntheticMedia: options.aiGenerated,
  });

  return {
    authUrl(state, redirectUri) {
      const keys = connections.appKeys('youtube');
      return `${api.googleAuth}?${new URLSearchParams({
        client_id: keys.clientId, redirect_uri: redirectUri, response_type: 'code', scope: SCOPES.join(' '),
        access_type: 'offline', prompt: 'consent select_account', state,
      })}`;
    },

    async connect(code, redirectUri) {
      const t = await exchange({ grant_type: 'authorization_code', code, redirect_uri: redirectUri });
      if (!t.refresh_token) throw new PlatformError('Google did not grant lasting access. Try connecting again.', 'auth');
      const { json: me } = await call('YouTube', q('channels', { part: 'snippet,contentDetails', mine: 'true' }), { headers: { Authorization: `Bearer ${t.access_token}` }, explain });
      const ch = me.items?.[0];
      if (!ch) throw new PlatformError('This Google account has no YouTube channel.', 'auth');
      const info = { name: ch.snippet.title, handle: ch.snippet.customUrl ?? '', avatar: ch.snippet.thumbnails?.default?.url ?? null, uploads: ch.contentDetails.relatedPlaylists.uploads };
      connections.save('youtube', ch.id, { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: ctx.now() + t.expires_in * 1000 }, info);
      return { account: ch.id, ...info };
    },

    /** Only public videos can be released by YouTube's own timer. */
    canHandOver: (options) => options.visibility === 'public',

    async publish({ account, target, caption, options, media, progress, save }) {
      if (!progress.videoId) {
        const file = await openAsBlob(ctx.files.path(media), { type: media.mime });
        let offset = 0;
        if (progress.sessionUri) {
          const s = await sessionState(account, progress.sessionUri, progress.size);
          if (s.videoId) save({ videoId: s.videoId });
          else if (s.gone) save({ sessionUri: null });
          else offset = s.offset;
        }
        if (!progress.videoId) {
          if (!progress.sessionUri) {
            offset = 0;
            const ahead = options.visibility === 'public' ? target.due_at - ctx.now() : 0;
            // Too close for YouTube's own timer. Without it the video would be public at once, so wait.
            if (ahead > 0 && ahead <= TIMER_MARGIN) return { state: 'waiting', retryAt: target.due_at };
            const publishAt = ahead > 0 ? target.due_at : null;
            const r = await yt(account, `${api.youtubeUpload}/videos?${new URLSearchParams({ uploadType: 'resumable', part: 'snippet,status', notifySubscribers: String(options.notifySubscribers) })}`, {
              method: 'POST',
              ...json({
                snippet: { title: options.title, description: caption, tags: parseTags(options.tags), categoryId: options.categoryId },
                status: statusPart(options, publishAt),
              }),
              ...{ headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Length': String(media.size), 'X-Upload-Content-Type': media.mime } },
            });
            const sessionUri = r.headers.get('location');
            if (!sessionUri) throw new PlatformError('YouTube did not open an upload.', 'transient');
            save({ sessionUri, publishAt, size: media.size });
          }
          const r = await yt(account, progress.sessionUri, {
            method: 'PUT', body: offset ? file.slice(offset) : file, timeout: UPLOAD_TIMEOUT,
            headers: { 'Content-Type': media.mime, ...(offset ? { 'Content-Range': `bytes ${offset}-${media.size - 1}/${media.size}` } : {}) },
            okStatus: [308],
          });
          if (r.status === 308 || !r.json?.id) throw new PlatformError('The YouTube upload was cut short. It will carry on from where it stopped.', 'transient');
          save({ videoId: r.json.id });
        }
      }
      const result = { remoteId: progress.videoId, remoteUrl: `https://www.youtube.com/watch?v=${progress.videoId}`, wantsThumb: Boolean(progress.thumbImageId) };
      return progress.publishAt ? { state: 'handed_off', ...result } : { state: 'published', ...result };
    },

    /** The video an earlier attempt left behind, if there is one. */
    async find({ account, progress }) {
      const id = progress.videoId ?? (progress.sessionUri ? (await sessionState(account, progress.sessionUri, progress.size)).videoId : null);
      const v = id && await statusOf(account, id);
      return v ? { id, out: v.status.privacyStatus === 'public', url: `https://www.youtube.com/watch?v=${id}` } : null;
    },

    async check({ account, target }) {
      const v = await statusOf(account, target.remote_id);
      if (!v) return { state: 'failed', error: 'The video is no longer on YouTube.' };
      if (v.status.uploadStatus === 'rejected' || v.status.uploadStatus === 'failed') {
        return { state: 'failed', error: `YouTube did not accept the video (${v.status.rejectionReason ?? v.status.failureReason ?? 'no reason given'}).` };
      }
      return v.status.privacyStatus === 'public' ? { state: 'published' } : { state: 'handed_off' };
    },

    /** Custom thumbnails only stick once YouTube has finished processing. Returns true when done. */
    async setThumb({ account, target, image }) {
      const { json: r } = await yt(account, q('videos', { part: 'processingDetails,status', id: target.remote_id }));
      if (!r.items?.length) throw new PlatformError('The video is no longer on YouTube.', 'permanent');
      const processing = r.items[0].processingDetails?.processingStatus;
      if (processing !== 'succeeded') {
        if (processing === 'failed' || processing === 'terminated') throw new PlatformError('YouTube could not process the video.', 'permanent');
        return false;
      }
      await yt(account, `${api.youtubeUpload}/thumbnails/set?${new URLSearchParams({ videoId: target.remote_id })}`, {
        method: 'POST', body: await openAsBlob(ctx.files.path(image), { type: image.mime }), headers: { 'Content-Type': image.mime }, timeout: 120000,
      });
      return true;
    },

    async recall({ account, target }) {
      const v = await statusOf(account, target.remote_id);
      if (!v) return;
      if (v.status.privacyStatus === 'public') throw new PlatformError('This video is already public on YouTube, so it was left alone.', 'permanent', { alreadyOut: true });
      await yt(account, q('videos', { id: target.remote_id }), { method: 'DELETE', okStatus: [404] });
    },

    async move({ account, target, options, dueAt }) {
      await yt(account, q('videos', { part: 'status' }), { method: 'PUT', ...json({ id: target.remote_id, status: statusPart(options, dueAt) }) });
    },

    async stats({ account, since }) {
      const uploads = connections.info('youtube', account).uploads;
      const { json: me } = await yt(account, q('channels', { part: 'snippet,statistics', mine: 'true' }));
      const ids = [];
      let pageToken = '';
      for (let page = 0; page < 10; page++) {
        const { json: r } = await yt(account, q('playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: '50', ...(pageToken ? { pageToken } : {}) }), { okStatus: [404] });
        const items = r?.items ?? [];
        ids.push(...items.map((i) => i.contentDetails.videoId));
        pageToken = r?.nextPageToken;
        if (!pageToken || Date.parse(items.at(-1)?.contentDetails.videoPublishedAt) < since) break;
      }
      const deep = await this.watchStats(account).catch(() => new Map());
      const items = [];
      for (let i = 0; i < ids.length; i += 50) {
        const { json: r } = await yt(account, q('videos', { part: 'snippet,statistics,status', id: ids.slice(i, i + 50).join(','), maxResults: '50' }));
        for (const v of r.items ?? []) {
          if (v.status?.privacyStatus !== 'public') continue;
          const s = v.statistics ?? {};
          items.push({
            key: v.id, title: v.snippet.title, url: `https://www.youtube.com/watch?v=${v.id}`,
            thumb: (v.snippet.thumbnails?.medium ?? v.snippet.thumbnails?.default)?.url ?? null, publishedAt: Date.parse(v.snippet.publishedAt),
            metrics: { views: num(s.viewCount), likes: num(s.likeCount), comments: num(s.commentCount), ...deep.get(v.id) },
          });
        }
      }
      const st = me.items?.[0]?.statistics ?? {};
      return { followers: st.hiddenSubscriberCount ? null : num(st.subscriberCount), items };
    },

    /** Watch time comes from YouTube Analytics, which runs a couple of days behind. */
    async watchStats(account) {
      const day = (ms) => new Date(ms).toISOString().slice(0, 10);
      const { json: r } = await yt(account, `${api.youtubeAnalytics}/reports?${new URLSearchParams({
        ids: 'channel==MINE', startDate: '2006-01-01', endDate: day(ctx.now()), dimensions: 'video', sort: '-views', maxResults: '200',
        metrics: 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,shares,subscribersGained',
      })}`);
      const col = Object.fromEntries((r.columnHeaders ?? []).map((c, i) => [c.name, i]));
      return new Map((r.rows ?? []).map((row) => [row[col.video], {
        shares: row[col.shares], watchMinutes: row[col.estimatedMinutesWatched], avgWatchSeconds: row[col.averageViewDuration],
        avgWatchedPercent: row[col.averageViewPercentage], followersGained: row[col.subscribersGained],
      }]));
    },
  };
}

const num = (v) => (v === undefined || v === null ? null : Number(v));
