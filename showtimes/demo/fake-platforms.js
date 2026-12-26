import fs from 'node:fs';
import http from 'node:http';
import crypto from 'node:crypto';

/**
 * Stands in for Google, YouTube, Instagram, TikTok and Buffer on this computer.
 * Follows the request and answer shapes in their public docs. Used by the tests and `npm run demo`.
 *
 * faults: [{ on: /regex on "METHOD /path"/, times: 1, do: 'drop' | 'process-then-drop' | { status, body, headers } }]
 */
export function fakePlatforms({ now = () => Date.now() } = {}) {
  let n = 1000;
  const id = (p = '') => `${p}${++n}`;
  const videoId = () => crypto.randomBytes(8).toString('base64url').slice(0, 11).padEnd(11, 'x');
  const state = {
    faults: [], log: [], processing: false,
    youtube: { channel: { id: 'UCfake', title: 'The Money Fair', subs: 1840 }, videos: [], sessions: {}, thumbs: {}, tokens: 0 },
    instagram: { user: { user_id: '178414', username: 'themoneyfair', followers_count: 960 }, containers: {}, media: [], comments: [], containerSteps: 1, fetched: [] },
    tiktok: { user: { open_id: 'tt-open', display_name: 'The Money Fair', follower_count: 4210 }, videos: [], refreshToken: 'tt-r0' },
    buffer: {
      org: { id: 'a'.repeat(24), name: 'My organization', limits: { scheduledPosts: 10 } }, assets: {}, posts: [],
      channels: [['b1', 'tiktok', 'themoneyfair', 'account'], ['b2', 'instagram', 'themoneyfair', 'business'], ['b3', 'youtube', 'TheMoneyFair', 'channel']]
        .map(([i, service, name, type]) => ({ id: i, name, displayName: name, service, type, avatar: null, isDisconnected: false })),
    },
  };
  let base = '';

  const settle = () => {
    for (const v of state.youtube.videos) if (v.status.publishAt && Date.parse(v.status.publishAt) <= now()) { v.status.privacyStatus = 'public'; v.snippet.publishedAt = v.status.publishAt; delete v.status.publishAt; }
    for (const p of state.buffer.posts) if (p.status === 'scheduled' && Date.parse(p.dueAt) <= now()) sendBuffer(p);
  };
  function sendBuffer(p) {
    p.status = 'sent';
    p.sentAt = new Date(now()).toISOString();
    const key = String(7000000000000000000n + BigInt(++n));
    p.externalLink = { tiktok: `https://www.tiktok.com/@themoneyfair/video/${key}`, instagram: `https://www.instagram.com/reel/C${n}abc/`, youtube: `https://www.youtube.com/watch?v=${videoId()}` }[p.channelService];
    p.metrics = [];
  }

  async function route(req, url, raw) {
    const at = url.pathname, q = url.searchParams, M = req.method;
    const js = () => JSON.parse(raw.toString() || '{}');
    const f = () => Object.fromEntries(new URLSearchParams(raw.toString()));
    settle();

    if (at === '/google/auth' || at === '/tiktok/auth/') return { status: 302, headers: { Location: `${q.get('redirect_uri')}?${new URLSearchParams({ code: 'good-code', state: q.get('state') })}` } };
    if (at === '/google/token') {
      const b = f();
      if (b.grant_type === 'authorization_code' && b.code !== 'good-code') return { status: 400, json: { error: 'invalid_grant' } };
      state.youtube.tokens++;
      return { json: { access_token: `yt-${state.youtube.tokens}`, expires_in: 3600, ...(b.grant_type === 'authorization_code' ? { refresh_token: 'yt-r' } : {}) } };
    }

    // ---- YouTube
    if (at.includes('/youtube/v3') && !/^Bearer yt-/.test(req.headers.authorization ?? '')) return { status: 401, json: { error: { code: 401, message: 'Invalid Credentials', errors: [{ reason: 'authError' }] } } };
    if (at === '/youtube/v3/channels') return { json: { items: [{ id: state.youtube.channel.id, snippet: { title: state.youtube.channel.title, customUrl: '@themoneyfair', thumbnails: {} }, contentDetails: { relatedPlaylists: { uploads: 'UUfake' } }, statistics: { subscriberCount: String(state.youtube.channel.subs) } }] } };
    if (at === '/youtube/v3/playlistItems') return { json: { items: state.youtube.videos.map((v) => ({ contentDetails: { videoId: v.id, videoPublishedAt: v.snippet.publishedAt } })) } };
    if (at === '/youtube/v3/videos' && M === 'GET') {
      const ids = q.get('id').split(',');
      return { json: { items: state.youtube.videos.filter((v) => ids.includes(v.id)).map((v) => ({ ...v, processingDetails: { processingStatus: state.processing ? 'processing' : 'succeeded' } })) } };
    }
    if (at === '/youtube/v3/videos' && M === 'DELETE') { state.youtube.videos = state.youtube.videos.filter((v) => v.id !== q.get('id')); return { status: 204 }; }
    if (at === '/youtube/v3/videos' && M === 'PUT') { const b = js(); const v = state.youtube.videos.find((x) => x.id === b.id); v.status = { uploadStatus: 'processed', ...b.status }; return { json: v }; }
    if (at === '/upload/youtube/v3/videos') {
      const s = id('s');
      state.youtube.sessions[s] = { meta: js(), size: Number(req.headers['x-upload-content-length']), got: 0, video: null };
      return { status: 200, headers: { Location: `${base}/upload/youtube/v3/session/${s}` } };
    }
    if (at.startsWith('/upload/youtube/v3/session/')) {
      const s = state.youtube.sessions[at.split('/').at(-1)];
      if (!s) return { status: 404 };
      if (raw.length) {
        const from = Number(/bytes (\d+)-/.exec(req.headers['content-range'] ?? '')?.[1] ?? 0);
        if (from !== s.got) return { status: 400, json: { error: { message: 'wrong offset' } } };
        s.got += state.youtube.cutUploadAt ? Math.min(raw.length, state.youtube.cutUploadAt) : raw.length;
        if (state.youtube.cutUploadAt) { state.youtube.cutUploadAt = 0; return { status: 503 }; }
      }
      if (s.got < s.size) return { status: 308, headers: s.got ? { Range: `bytes=0-${s.got - 1}` } : {} };
      if (!s.video) {
        s.video = { id: videoId(), snippet: { ...s.meta.snippet, publishedAt: new Date(now()).toISOString(), thumbnails: {} }, status: { uploadStatus: 'uploaded', ...s.meta.status }, statistics: { viewCount: '0', likeCount: '0', commentCount: '0' } };
        state.youtube.videos.unshift(s.video);
      }
      return { status: 200, json: s.video };
    }
    if (at === '/upload/youtube/v3/thumbnails/set') { state.youtube.thumbs[q.get('videoId')] = raw.length; return { json: {} }; }
    if (at === '/youtubeanalytics/v2/reports') {
      const names = ['video', 'views', 'estimatedMinutesWatched', 'averageViewDuration', 'averageViewPercentage', 'shares', 'subscribersGained'];
      return { json: { columnHeaders: names.map((name) => ({ name })), rows: state.youtube.videos.filter((v) => v.deep).map((v) => [v.id, ...v.deep]) } };
    }

    // ---- Instagram
    if (at === '/instagram/refresh_access_token') return { json: { access_token: `ig-${id()}`, expires_in: 5184000 } };
    if (at.startsWith('/instagram/v27.0/')) {
      const ig = state.instagram;
      if (!/^Bearer ig-/.test(req.headers.authorization ?? '')) return { status: 400, json: { error: { code: 190, message: 'Invalid OAuth access token' } } };
      const [, , , a, b] = at.split('/');
      if (a === 'me') return { json: ig.user };
      if (a === ig.user.user_id && b === 'media' && M === 'POST') {
        const body = f();
        const res = await fetch(body.video_url).catch(() => null);
        ig.fetched.push(res?.status ?? 0);
        const c = id('c');
        ig.containers[c] = { ...body, left: ig.containerSteps, status_code: res?.ok ? 'IN_PROGRESS' : 'ERROR' };
        await res?.arrayBuffer();
        return { json: { id: c } };
      }
      if (a === ig.user.user_id && b === 'media') return { json: { data: ig.media } };
      if (a === ig.user.user_id && b === 'media_publish') {
        const c = ig.containers[f().creation_id];
        if (c.status_code !== 'FINISHED') return { status: 400, json: { error: { code: 9007, message: 'Media ID is not available' } } };
        c.status_code = 'PUBLISHED';
        const m = { id: id('m'), caption: c.caption, media_product_type: 'REELS', permalink: `https://www.instagram.com/reel/C${n}xyz/`, timestamp: new Date(now()).toISOString(), like_count: 0, comments_count: 0, insights: {} };
        ig.media.unshift(m);
        return { json: { id: m.id } };
      }
      if (ig.containers[a]) { const c = ig.containers[a]; if (c.status_code === 'IN_PROGRESS' && c.left-- <= 0) c.status_code = 'FINISHED'; return { json: { status_code: c.status_code, id: a } }; }
      const m = ig.media.find((x) => x.id === a);
      if (m && b === 'comments') { ig.comments.push({ media: a, message: f().message }); return { json: { id: id('cm') } }; }
      if (m && b === 'insights') return { json: { data: Object.entries(m.insights).map(([name, value]) => ({ name, period: 'lifetime', values: [{ value }] })) } };
      if (m) return { json: m };
      return { status: 400, json: { error: { code: 100, message: `Object ${a} does not exist` } } };
    }

    // ---- TikTok (read only)
    if (at === '/tiktok/v2/oauth/token/') {
      const b = f(), t = state.tiktok;
      if (b.grant_type === 'refresh_token' && b.refresh_token !== t.refreshToken) return { json: { error: 'invalid_grant', error_description: 'Refresh token is invalid or expired.' } };
      t.refreshToken = `tt-r${id()}`;
      t.exchange = b;
      return { json: { access_token: `tt-${n}`, expires_in: 7200, refresh_token: t.refreshToken, open_id: t.user.open_id } };
    }
    if (at === '/tiktok/v2/user/info/') return { json: { data: { user: state.tiktok.user }, error: { code: 'ok' } } };
    if (at === '/tiktok/v2/video/list/') {
      const { max_count = 10, cursor } = js();
      const rest = state.tiktok.videos.filter((v) => !cursor || v.create_time * 1000 < cursor);
      const page = rest.slice(0, max_count);
      return { json: { data: { videos: page, cursor: (page.at(-1)?.create_time ?? 0) * 1000, has_more: rest.length > page.length }, error: { code: 'ok' } } };
    }

    // ---- Buffer
    if (at === '/buffer' || at.startsWith('/buffer-uploads')) {
      const B = state.buffer;
      if (req.headers.authorization !== 'Bearer buffer-key') return { status: 401, json: {} };
      if (at === '/buffer-uploads/uploads') {
        const a = { id: id('asset'), type: 'video', mimeType: 'video/mp4', size: Number(req.headers['upload-length']), status: 'ready' };
        B.assets[a.id] = { ...a, got: raw.length };
        if (!raw.length) return { status: 201, headers: { Location: `/buffer-uploads/uploads/${a.id}` } };
        return { status: 201, json: a };
      }
      if (at.startsWith('/buffer-uploads/uploads/')) {
        const a = B.assets[at.split('/').at(-1)];
        if (Number(req.headers['upload-offset']) !== a.got) return { status: 409 };
        a.got += raw.length;
        return a.got === a.size ? { json: { id: a.id, status: 'ready' } } : { status: 204 };
      }
      const { query, variables: v } = js();
      const op = /(?:query|mutation)\s*(\w*)/.exec(query)[1];
      const node = (p) => ({ ...p, metadata: p.metadata ?? null, assets: p.assets.map((a) => ({ __typename: 'VideoAsset', mimeType: 'video/mp4', video: {}, ...a })) });
      const data = {
        '': () => ({ account: { id: 'acc', organizations: [B.org] } }),
        Channels: () => ({ channels: B.channels }),
        Posts: () => {
          const { filter: { channelIds, status, dueAt } } = v.input;
          const hits = B.posts.filter((p) => channelIds.includes(p.channelId) && status.includes(p.status) && (!dueAt?.start || p.dueAt >= dueAt.start)).sort((a, b) => (b.dueAt ?? '').localeCompare(a.dueAt ?? ''));
          const from = Number(v.after ?? 0);
          return { posts: { edges: hits.slice(from, from + v.first).map((p) => ({ node: node(p) })), pageInfo: { hasNextPage: hits.length > from + v.first, endCursor: String(from + v.first) } } };
        },
        Post: () => { const p = B.posts.find((x) => x.id === v.input.id); return p ? { post: node(p) } : null; },
        Create: () => {
          const i = v.input;
          const ch = B.channels.find((c) => c.id === i.channelId);
          if (i.mode === 'customScheduled' && B.posts.filter((p) => p.channelId === ch.id && p.status === 'scheduled').length >= B.org.limits.scheduledPosts) return { createPost: { __typename: 'LimitReachedError', message: 'You have reached the limit of scheduled posts.' } };
          if (!B.assets[i.assets[0].video.id]) return { createPost: { __typename: 'InvalidInputError', message: 'Asset not found.' } };
          const p = { id: id('p'), status: 'scheduled', text: i.text, dueAt: i.dueAt ?? new Date(now()).toISOString(), channelId: ch.id, channelService: ch.service, assets: i.assets.map((a) => ({ id: a.video.id, input: a.video })), input: i, externalLink: null, error: null };
          B.posts.push(p);
          if (i.mode === 'shareNow') sendBuffer(p);
          return { createPost: { __typename: 'PostActionSuccess', post: p } };
        },
        Edit: () => { const p = B.posts.find((x) => x.id === v.input.id); if (v.input.mode === 'shareNow') sendBuffer(p); else p.dueAt = v.input.dueAt; return { editPost: { __typename: 'PostActionSuccess', post: { id: p.id } } }; },
        Delete: () => { if (!B.posts.some((p) => p.id === v.input.id)) return { deletePost: { __typename: 'VoidMutationError', message: 'Post not found' } }; B.posts = B.posts.filter((p) => p.id !== v.input.id); return { deletePost: { __typename: 'DeletePostSuccess' } }; },
      }[op]();
      return { json: data ? { data } : { data: null, errors: [{ message: 'Post not found', extensions: { code: 'NOT_FOUND' } }] } };
    }

    if (at === '/sample.mp4') return { headers: { 'Content-Type': 'video/mp4' }, text: fs.readFileSync(new URL('sample.mp4', import.meta.url)) };
    if (at.startsWith('/poster/')) return { headers: { 'Content-Type': 'image/svg+xml' }, text: poster(at.split('/').at(-1)) };
    return { status: 404, json: { error: 'no such fake endpoint' } };
  }

  const server = http.createServer(async (req, res) => {
    const parts = [];
    for await (const c of req) parts.push(c);
    const url = new URL(req.url, 'http://x');
    const line = `${req.method} ${url.pathname}`;
    const raw = Buffer.concat(parts);
    state.log.push(line + (url.pathname === '/buffer' ? ` ${/(?:query|mutation)\s*(\w*)/.exec(JSON.parse(raw.toString()).query)[1]}` : ''));
    const fault = state.faults.find((x) => x.times > 0 && x.on.test(state.log.at(-1)));
    if (fault) fault.times--;
    if (fault?.do === 'drop') return req.socket.destroy();
    let out;
    if (fault && typeof fault.do === 'object') out = { status: fault.do.status, json: fault.do.body, headers: fault.do.headers };
    else out = await route(req, url, raw).catch((e) => { console.error('fake platform:', e); return { status: 500, json: {} }; });
    if (fault?.do === 'process-then-drop') return req.socket.destroy();
    res.writeHead(out.status ?? 200, { 'Content-Type': 'application/json', ...out.headers });
    res.end(out.text ?? (out.json === undefined ? '' : JSON.stringify(out.json)));
  });

  return {
    state,
    async start(port = 0) { await new Promise((r) => server.listen(port, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`; return base; },
    stop: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }),
  };
}

/** Sample 9:16 covers, so the demo has something to look at. */
function poster(name) {
  const [index, ...words] = decodeURIComponent(name).split('~');
  const looks = [['#1f6f5c', '#f3d36b'], ['#c8453a', '#fff1d6'], ['#23408e', '#ffc83d'], ['#f0a429', '#2a1f14'], ['#5b2a6e', '#ffd9e8'], ['#0e7c86', '#fdf3d0'], ['#e8dfc8', '#8c2f39']];
  const [bg, fg] = looks[Number(index) % looks.length];
  const rows = words.map((w, i) => `<text x="18" y="${300 - (words.length - 1 - i) * 42}" font-size="38">${w.replace(/[&<>]/g, '')}</text>`).join('');
  const shape = [
    `<circle cx="112" cy="110" r="62"/><circle cx="112" cy="110" r="46" fill="${bg}"/><path d="M100 84h24v52h-24z"/>`,
    '<path d="M20 180 70 120l36 30 80-96v126z"/>', '<path d="M24 60h34v120H24zM76 100h34v80H76zM128 30h34v150h-34z"/>',
    '<path d="M30 84h165v78H30z"/>',
  ][Number(index) % 4];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 225 400" width="225" height="400"><rect width="225" height="400" fill="${bg}"/><g fill="${fg}">${shape}<g font-family="Arial Narrow, Arial, sans-serif" font-weight="700">${rows}</g></g></svg>`;
}
