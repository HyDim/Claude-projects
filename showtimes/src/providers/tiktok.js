import crypto from 'node:crypto';
import { call, form, json, PlatformError, kindOfStatus } from '../http.js';
import { firstLine } from './instagram.js';

// Read-only. TikTok does not approve personal tools for public posting, so posting goes through Buffer.
const SCOPES = 'user.info.basic,user.info.stats,video.list';

const explain = (body, status) => {
  const code = body?.error?.code ?? body?.error;
  if (['access_token_invalid', 'scope_not_authorized', 'invalid_grant'].includes(code)) return { message: 'TikTok ended this sign-in or a permission is missing. Reconnect TikTok stats in Channels.', kind: 'auth' };
  const said = body?.error?.message || body?.error_description;
  return { message: said ? `TikTok: ${said}` : undefined, kind: code === 'rate_limit_exceeded' ? 'transient' : kindOfStatus(status) };
};

export function tiktok(ctx) {
  const { config, connections } = ctx;
  const api = config.apis;

  async function exchange(fields) {
    const keys = connections.appKeys('tiktok');
    if (!keys) throw new PlatformError('Add your TikTok client key and secret first.', 'auth');
    const { json: t } = await call('TikTok', `${api.tiktok}/oauth/token/`, { method: 'POST', ...form({ client_key: keys.clientId, client_secret: keys.clientSecret, ...fields }), explain });
    // TikTok reports some sign-in errors with status 200.
    if (!t?.access_token) { const e = explain(t, 401); throw new PlatformError(e.message ?? 'TikTok refused the sign-in.', 'auth'); }
    return { account: t.open_id, accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: ctx.now() + t.expires_in * 1000 };
  }
  const refresh = async (s) => { const { account: _, ...next } = await exchange({ grant_type: 'refresh_token', refresh_token: s.refreshToken }); return next; };

  async function tt(account, path, options = {}) {
    const headers = { ...options.headers, Authorization: `Bearer ${await connections.token('tiktok', account, refresh)}` };
    const { json: r } = await call('TikTok', `${api.tiktok}/${path}`, { explain, ...options, headers });
    if (r?.error && r.error.code !== 'ok') { const e = explain(r, 400); throw new PlatformError(e.message ?? 'TikTok refused the request.', e.kind); }
    return r.data;
  }

  return {
    /** A redirect to this computer is a "desktop" app to TikTok: PKCE is required, and it wants the hash as hex. */
    authUrl(state, redirectUri, verifier) {
      const keys = connections.appKeys('tiktok');
      return `${api.tiktokAuth}?${new URLSearchParams({
        client_key: keys.clientId, scope: SCOPES, response_type: 'code', redirect_uri: redirectUri, state,
        ...(verifier ? { code_challenge: crypto.createHash('sha256').update(verifier).digest('hex'), code_challenge_method: 'S256' } : {}),
      })}`;
    },

    async connect(code, redirectUri, verifier) {
      const { account, ...secret } = await exchange({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier });
      connections.save('tiktok', account, secret, { name: 'TikTok' });
      const { user } = await tt(account, `user/info/?${new URLSearchParams({ fields: 'open_id,display_name,avatar_url' })}`);
      const info = { name: user.display_name, handle: '', avatar: user.avatar_url ?? null };
      connections.save('tiktok', account, secret, info);
      return { account, ...info };
    },

    async stats({ account, since }) {
      const { user } = await tt(account, `user/info/?${new URLSearchParams({ fields: 'follower_count' })}`);
      const items = [];
      let cursor;
      for (let page = 0; page < 25; page++) {
        const d = await tt(account, `video/list/?${new URLSearchParams({ fields: 'id,title,video_description,create_time,cover_image_url,share_url,view_count,like_count,comment_count,share_count' })}`, { method: 'POST', ...json({ max_count: 20, ...(cursor ? { cursor } : {}) }) });
        for (const v of d.videos ?? []) {
          items.push({
            key: String(v.id), title: firstLine(v.title || v.video_description), url: v.share_url, thumb: v.cover_image_url ?? null, publishedAt: v.create_time * 1000,
            metrics: { views: v.view_count ?? null, likes: v.like_count ?? null, comments: v.comment_count ?? null, shares: v.share_count ?? null },
          });
        }
        cursor = d.cursor;
        if (!d.has_more || items.at(-1)?.publishedAt < since) break;
      }
      return { followers: user.follower_count ?? null, items };
    },
  };
}
