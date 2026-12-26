import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { ROOT } from './config.js';
import { openDb } from './db.js';
import { UserError } from './errors.js';
import { connectionStore } from './connections.js';
import { fileStore } from './files.js';
import { channelStore } from './channels.js';
import { postStore, mediaView } from './posts.js';
import { scheduler } from './scheduler.js';
import { statsStore } from './stats.js';
import { auth } from './auth.js';
import { videoTools } from './video.js';
import { toolbox } from './tools.js';
import { mcp } from './mcp.js';
import { newId } from './db.js';
import { youtube } from './providers/youtube.js';
import { instagram } from './providers/instagram.js';
import { tiktok } from './providers/tiktok.js';
import { buffer } from './providers/buffer.js';
import { isTimeZone } from '../public/js/time.js';

const STATIC = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const SECURITY = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' https: data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
};

const KEYS_STAY_OUT = /^\/(oauth|api\/(keys|connect|connections|apps|logout|channels\/[\w-]+\/merge))(\/|$)/;

export function createApp(config, overrides = {}) {
  const ctx = {
    config, now: () => Date.now(), wait: (ms) => ms,
    log: (e) => console.error(new Date().toISOString(), e instanceof Error ? e.stack : e),
    ...overrides,
  };
  ctx.db = openDb(config);
  ctx.timeZone = () => ctx.db.setting('timeZone', Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  ctx.connections = connectionStore(ctx);
  ctx.files = fileStore(ctx);
  ctx.providers = { youtube: youtube(ctx), instagram: instagram(ctx), tiktok: tiktok(ctx), buffer: buffer(ctx) };
  ctx.channels = channelStore(ctx);
  ctx.posts = postStore(ctx);
  ctx.stats = statsStore(ctx);
  ctx.scheduler = scheduler(ctx);
  ctx.auth = auth(ctx);
  ctx.video = videoTools(ctx);
  ctx.tools = toolbox(ctx);
  ctx.mcp = mcp(ctx);
  const routes = buildRoutes(ctx);

  ctx.server = http.createServer((req, res) => {
    handle(ctx, routes, req, res).catch((e) => {
      const known = e instanceof UserError || e.kind;
      if (!known) ctx.log(e);
      if (res.headersSent) return res.destroy();
      send(res, e.status >= 400 && e instanceof UserError ? e.status : e.kind ? 502 : 500, { error: known ? e.message : 'Something went wrong inside Showtimes.' });
      // An upload we refused may still be arriving.
      if (!req.complete) req.resume();
    });
  });
  // Large uploads over slow connections must not be cut off.
  ctx.server.requestTimeout = 0;
  ctx.close = async () => {
    await ctx.scheduler.stop();
    ctx.server.closeAllConnections?.();
    await new Promise((r) => (ctx.server.listening ? ctx.server.close(r) : r()));
    ctx.db.close();
  };
  return ctx;
}

function send(res, status, body, headers = {}) {
  const text = JSON.stringify(body ?? { ok: true });
  res.writeHead(status, { ...SECURITY, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(text);
}
function redirect(res, to) { res.writeHead(302, { ...SECURITY, Location: to, 'Cache-Control': 'no-store' }); res.end(); }

async function readJson(req) {
  if (!/^application\/json/.test(req.headers['content-type'] ?? '')) throw new UserError('Send JSON.', 415);
  const parts = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 1024 * 1024) throw new UserError('That is too much text.', 413); parts.push(c); }
  try {
    const v = JSON.parse(Buffer.concat(parts).toString('utf8'));
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch { /* fall through */ }
  throw new UserError('That request could not be read.');
}

/** Send a file, honouring Range so videos can be scrubbed and Instagram can fetch in pieces. */
function sendFile(req, res, file, type, headers = {}) {
  let stat;
  try { stat = fs.statSync(file); } catch { throw new UserError('Not found.', 404); }
  const base = { ...SECURITY, ...headers, 'Content-Type': type, 'Accept-Ranges': 'bytes' };
  let start = 0, end = stat.size - 1, status = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2])); } else start = Math.max(0, stat.size - Number(m[2]));
    if (start > end || start >= stat.size) { res.writeHead(416, { ...base, 'Content-Range': `bytes */${stat.size}` }); return res.end(); }
    status = 206;
    base['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
  }
  res.writeHead(status, { ...base, 'Content-Length': stat.size ? end - start + 1 : 0 });
  if (req.method === 'HEAD' || !stat.size) return res.end();
  pipeline(fs.createReadStream(file, { start, end }), res, () => {});
}

async function handle(ctx, routes, req, res) {
  const url = new URL(req.url, 'http://x');
  const reading = req.method === 'GET' || req.method === 'HEAD';

  const pub = /^\/m\/([\w]+)\/(\d+)\/([\w-]+)\/video\.\w+$/.exec(url.pathname);
  if (pub && reading) {
    const m = ctx.files.fromPublic(pub[1], pub[2], pub[3]);
    if (!m) throw new UserError('This link has expired.', 404);
    return sendFile(req, res, ctx.files.path(m), m.mime, { 'Cache-Control': 'private, max-age=3600' });
  }
  if (!ctx.auth.hostAllowed(req)) throw new UserError('Open Showtimes on the computer it runs on, or set APP_PASSWORD to open it from elsewhere.', 403);
  if (url.pathname === '/health') return send(res, 200, { ok: true });
  if (!reading && !ctx.auth.originAllowed(req)) throw new UserError('This request came from another site.', 403);

  if (url.pathname === '/api/login' && req.method === 'POST') {
    if (!ctx.config.password) return send(res, 200);
    return send(res, 200, null, { 'Set-Cookie': ctx.auth.login((await readJson(req)).password, req) });
  }
  const isApp = url.pathname.startsWith('/api/') || url.pathname.startsWith('/files/') || url.pathname.startsWith('/oauth/') || url.pathname === '/mcp';
  if (!isApp) {
    if (!reading) throw new UserError('Not found.', 404);
    const wanted = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    const root = path.join(ROOT, 'public');
    const file = path.normalize(path.join(root, wanted));
    if (!file.startsWith(root + path.sep) || !STATIC[path.extname(file)]) throw new UserError('Not found.', 404);
    return sendFile(req, res, file, STATIC[path.extname(file)], { ...(ctx.config.imageOrigin ? { 'Content-Security-Policy': SECURITY['Content-Security-Policy'].replace('https:', `https: ${ctx.config.imageOrigin}`) } : {}), 'Cache-Control': file.endsWith('.woff2') ? 'public, max-age=31536000, immutable' : 'no-cache' });
  }
  const byKey = ctx.auth.validKey(req);
  // A key can run the app. It cannot make more keys or touch the platform sign-ins.
  if (byKey && KEYS_STAY_OUT.test(url.pathname)) throw new UserError('Do this in Showtimes itself. An API key cannot change connections or keys.', 403);
  if (!byKey && !ctx.auth.signedIn(req)) {
    if (url.pathname.startsWith('/oauth/')) return redirect(res, '/');
    throw new UserError(url.pathname === '/mcp' || req.headers.authorization ? 'This needs an API key from Showtimes, Channels, AI access. Send it as Authorization: Bearer <key>.' : 'Sign in first.', 401);
  }
  if (url.pathname === '/mcp') return ctx.mcp(req, res, () => readJson(req), SECURITY);
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  for (const [m, pattern, fn] of routes) {
    if (m !== method) continue;
    const hit = pattern.exec(url.pathname);
    if (!hit) continue;
    const out = await fn({ req, res, url, args: hit.slice(1), body: () => readJson(req) });
    if (!res.headersSent && !res.writableEnded) send(res, 200, out);
    return;
  }
  throw new UserError('Not found.', 404);
}

function buildRoutes(ctx) {
  const { db, posts, channels, connections, stats, files } = ctx;
  const R = [];
  const on = (method, pattern, fn) => R.push([method, new RegExp(`^${pattern.replace(/:id/g, '([\\w-]+)')}$`), fn]);
  const redirectUri = (service) => `${ctx.config.baseUrl}/oauth/${service}/callback`;
  const need = (v, message) => { if (!v) throw new UserError(message); return v; };
  const clean = (v) => (typeof v === 'string' ? v.trim() : '');

  on('GET', '/api/state', () => ({
    now: ctx.now(), timeZone: ctx.timeZone(), timeZoneSet: Boolean(db.setting('timeZone')), demo: ctx.config.demo, hasPassword: Boolean(ctx.config.password),
    settings: { handoverHours: db.setting('handoverHours', 24), statsEveryHours: db.setting('statsEveryHours', 6) },
    canReachInstagram: ctx.config.publicUrl.startsWith('https://') || ctx.config.demo,
    redirects: { youtube: redirectUri('youtube'), tiktok: redirectUri('tiktok') },
    channels: channels.list().map((c) => ({
      id: c.id, service: c.service, name: c.name, avatar: c.avatar, publishVia: c.publish_via, statsVia: c.stats_via, routes: channels.routes(c), slots: c.slots, paused: c.paused,
      nextSlot: c.slots.length ? posts.nextSlot(c) : null,
      error: connections.list().find((x) => x.error && (x.kind === 'buffer' ? c.buffer_channel?.startsWith(`${x.account}:`) && 'buffer' === c.publish_via : x.account === c.direct_account))?.error ?? null,
    })),
    connections: connections.list().map((c) => ({ kind: c.kind, account: c.account, name: c.info.name, handle: c.info.handle ?? '', error: c.error, queueLimit: c.info.queueLimit ?? null })),
    apps: { youtube: connections.hasAppKeys('youtube'), tiktok: connections.hasAppKeys('tiktok') },
    snippets: db.all('SELECT * FROM snippets ORDER BY name'),
    attention: posts.attention().length,
    ai: { url: `${ctx.config.baseUrl}/mcp`, keys: ctx.auth.keys(), needsKey: Boolean(ctx.config.password) },
  }));
  on('POST', '/api/keys', async ({ body }) => ({ key: ctx.auth.createKey(need(clean((await body()).name), 'Give the key a name.')) }));
  on('DELETE', '/api/keys/:id', ({ args: [id] }) => ctx.auth.deleteKey(id));
  // The same tools AI apps get over MCP, for scripts and anything else that speaks plain HTTP.
  on('GET', '/api/tools', () => ({ guide: ctx.tools.guide, tools: ctx.tools.list }));
  on('POST', '/api/tools/:id', async ({ args: [name], body }) => {
    if (!ctx.tools.has(name)) throw new UserError(`There is no tool called ${name}. GET /api/tools lists them.`, 404);
    return ctx.tools.call(name, await body());
  });
  on('POST', '/api/logout', ({ res }) => { send(res, 200, null, { 'Set-Cookie': ctx.auth.logout() }); });
  on('PATCH', '/api/settings', async ({ body }) => {
    const b = await body();
    if (b.timeZone !== undefined) { if (!isTimeZone(b.timeZone)) throw new UserError('This time zone is not known.'); db.setSetting('timeZone', b.timeZone); }
    if (b.handoverHours !== undefined) { if (!(b.handoverHours >= 0 && b.handoverHours <= 168)) throw new UserError('Pick between 0 and 168 hours.'); db.setSetting('handoverHours', b.handoverHours); posts.replan(); }
    if (b.statsEveryHours !== undefined) { if (!(b.statsEveryHours >= 1 && b.statsEveryHours <= 24)) throw new UserError('Pick between 1 and 24 hours.'); db.setSetting('statsEveryHours', b.statsEveryHours); }
  });

  // Connections
  on('POST', '/api/connect/buffer', async ({ body }) => {
    const found = await ctx.providers.buffer.connect(need(clean((await body()).key), 'Paste your Buffer API key.'));
    channels.addBuffer(found);
    let imported = 0;
    for (const account of new Set(found.map((f) => f.account))) imported += await posts.importBuffer(account);
    stats.refreshAll();
    return { channels: found.length, imported };
  });
  on('POST', '/api/connect/instagram', async ({ body }) => {
    const a = await ctx.providers.instagram.connect(need(clean((await body()).token), 'Paste your Instagram access token.'));
    stats.refresh(channels.addDirect('instagram', a));
    return { name: a.name };
  });
  on('PUT', '/api/apps/(youtube|tiktok)', async ({ args: [service], body }) => {
    const b = await body();
    connections.setAppKeys(service, { clientId: need(clean(b.clientId), 'Paste both values.'), clientSecret: need(clean(b.clientSecret), 'Paste both values.') });
  });
  on('GET', '/oauth/(youtube|tiktok)/start', ({ res, args: [service] }) => {
    try { if (!connections.appKeys(service)) return redirect(res, '/#/channels'); } catch (e) { return redirect(res, `/#/channels?problem=${encodeURIComponent('Paste the client ID and secret again. The saved ones cannot be read any more.')}`); }
    const { state, verifier } = ctx.auth.startOauth(service);
    // TikTok asks for PKCE only when the redirect goes to this computer.
    const pkce = service === 'tiktok' && !ctx.config.baseUrl.startsWith('https://') ? verifier : null;
    redirect(res, ctx.providers[service].authUrl(state, redirectUri(service), pkce));
  });
  on('GET', '/oauth/(youtube|tiktok)/callback', async ({ res, url, args: [service] }) => {
    let note;
    try {
      const verifier = ctx.auth.finishOauth(service, url.searchParams.get('state'));
      if (url.searchParams.get('error')) throw new UserError('The sign-in was cancelled.');
      const a = await ctx.providers[service].connect(url.searchParams.get('code') ?? '', redirectUri(service), ctx.config.baseUrl.startsWith('https://') ? undefined : verifier);
      stats.refresh(channels.addDirect(service, a));
      note = `connected=${encodeURIComponent(a.name)}`;
    } catch (e) {
      if (!(e instanceof UserError) && !e.kind) ctx.log(e);
      note = `problem=${encodeURIComponent(e instanceof UserError || e.kind ? e.message : 'The sign-in did not work.')}`;
    }
    redirect(res, `/#/channels?${note}`);
  });
  on('DELETE', '/api/connections/(youtube|instagram|tiktok|buffer)/:id', ({ args: [kind, account] }) => channels.disconnect(kind, account));
  on('PATCH', '/api/channels/:id', async ({ args: [id], body }) => channels.update(id, await body()));
  on('POST', '/api/channels/:id/merge', async ({ args: [id], body }) => channels.merge(id, (await body()).into));
  on('DELETE', '/api/channels/:id', ({ args: [id] }) => channels.removeChannel(id));

  // Library
  on('GET', '/api/media', () => ({ media: db.all("SELECT * FROM media WHERE kind = 'video' ORDER BY created_at DESC").map((m) => ({ ...mediaView(m), inUse: files.users(m.id).some((t) => t.status !== 'published'), posts: files.users(m.id).length })) }));
  on('POST', '/api/media', async ({ req, url }) => {
    const m = await files.receive(req, url.searchParams.get('name') ?? '');
    return m.kind === 'video' ? mediaView(m) : { id: m.id, url: `/files/${m.id}` };
  });
  on('PATCH', '/api/media/:id', async ({ args: [id], body }) => { files.describe(id, await body()); return mediaView(need(files.get(id), 'This video is no longer in the library.')); });
  on('DELETE', '/api/media/:id', ({ args: [id] }) => files.remove(id));
  on('GET', '/files/:id', ({ req, res, args: [id] }) => {
    const m = files.get(id);
    if (!m) throw new UserError('Not found.', 404);
    sendFile(req, res, files.path(m), m.mime, { 'Cache-Control': 'private, max-age=86400' });
  });

  // Posts
  on('GET', '/api/posts', ({ url }) => {
    const view = url.searchParams.get('view');
    if (view === 'drafts') return { posts: posts.drafts() };
    if (view === 'attention') return { posts: posts.attention() };
    const from = Number(url.searchParams.get('from')), to = Number(url.searchParams.get('to'));
    if (!(from < to)) throw new UserError('Pick a date range.');
    return { posts: posts.between(from, to) };
  });
  on('GET', '/api/posts/:id', ({ args: [id] }) => posts.getView(id));
  on('POST', '/api/posts', async ({ body }) => { const id = posts.save(null, await body()); ctx.scheduler.tick(); return posts.getView(id); });
  on('PUT', '/api/posts/:id', async ({ args: [id], body }) => { posts.save(id, await body()); ctx.scheduler.tick(); return posts.getView(id); });
  on('DELETE', '/api/posts/:id', ({ args: [id] }) => posts.remove(id));
  on('POST', '/api/posts/:id/duplicate', ({ args: [id] }) => posts.getView(posts.duplicate(id)));
  on('POST', '/api/targets/:id/move', async ({ args: [id], body }) => { await posts.move(id, (await body()).dueAt); });
  on('POST', '/api/targets/:id/now', async ({ args: [id] }) => { await posts.postNow(id); ctx.scheduler.tick(); });
  on('POST', '/api/targets/:id/retry', ({ args: [id] }) => { posts.retry(id); ctx.scheduler.tick(); });
  on('POST', '/api/targets/:id/pull-back', async ({ args: [id] }) => ({ postId: await posts.pullBack(id) }));

  // Ideas and saved text
  on('GET', '/api/ideas', () => ({ ideas: db.all('SELECT * FROM ideas ORDER BY updated_at DESC') }));
  on('POST', '/api/ideas', async ({ body }) => {
    const text = need(clean((await body()).text), 'Write something first.').slice(0, 10000);
    const id = newId();
    db.run('INSERT INTO ideas (id, text, created_at, updated_at) VALUES (?, ?, ?, ?)', id, text, ctx.now(), ctx.now());
    return { id };
  });
  on('PUT', '/api/ideas/:id', async ({ args: [id], body }) => { db.run('UPDATE ideas SET text = ?, updated_at = ? WHERE id = ?', need(clean((await body()).text), 'Write something first.').slice(0, 10000), ctx.now(), id); });
  on('DELETE', '/api/ideas/:id', ({ args: [id] }) => { db.run('DELETE FROM ideas WHERE id = ?', id); });
  on('POST', '/api/snippets', async ({ body }) => {
    const b = await body();
    const id = newId();
    db.run('INSERT INTO snippets (id, name, text) VALUES (?, ?, ?)', id, need(clean(b.name), 'Give it a name.').slice(0, 80), need(clean(b.text), 'Write the text to save.').slice(0, 5000));
    return { id };
  });
  on('DELETE', '/api/snippets/:id', ({ args: [id] }) => { db.run('DELETE FROM snippets WHERE id = ?', id); });

  // Analytics
  const reportOf = (url) => {
    const days = Number(url.searchParams.get('days') ?? 28);
    if (![0, 7, 28, 90, 365].includes(days)) throw new UserError('Pick one of the listed periods.');
    return stats.report(days, (url.searchParams.get('channels') ?? '').split(',').filter(Boolean));
  };
  on('GET', '/api/analytics', ({ url }) => reportOf(url));
  on('POST', '/api/analytics/refresh', async ({ url }) => { await stats.refreshAll(); return reportOf(url); });
  on('GET', '/api/analytics/video/:id', ({ args: [id] }) => ({ readings: stats.history(Number(id) || 0) }));
  on('GET', '/api/analytics.csv', ({ res, url }) => {
    const names = Object.fromEntries(channels.list().map((c) => [c.id, c]));
    const cols = ['views', 'likes', 'comments', 'shares', 'saves', 'reach', 'watchMinutes', 'avgWatchSeconds', 'avgWatchedPercent', 'followersGained'];
    // A leading apostrophe stops spreadsheets from running a caption as a formula.
    const cell = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) && typeof v !== 'number' ? `'${s}` : s).replace(/"/g, '""')}"`; };
    const lines = reportOf(url).videos.map((v) => [names[v.channelId].service, names[v.channelId].name, v.title, v.url, v.publishedAt ? new Date(v.publishedAt).toISOString() : '', ...cols.map((c) => v.metrics[c] ?? '')].map(cell).join(','));
    res.writeHead(200, { ...SECURITY, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="showtimes-analytics.csv"', 'Cache-Control': 'no-store' });
    res.end(`\ufeff${['platform', 'channel', 'title', 'url', 'published', ...cols].join(',')}\n${lines.join('\n')}\n`);
  });
  return R;
}
