// The app: a page on this computer only. Start with: node src/server.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { BufferClient } from './buffer.mjs';
import { Jobs } from './jobs.mjs';
import { TYPES, fingerprint, listVideos } from './library.mjs';
import { LABEL, problems } from './rules.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), pub = path.join(here, '..', 'public'), MAX = 1024 ** 3;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
class Refuse extends Error { constructor(status, message, more) { super(message); this.status = status; this.more = more; } }

export function app({ home = process.env.POST_EVERYWHERE_HOME || path.join(os.homedir(), '.post-everywhere'), folder = path.join(here, '..', '..', 'money-fair-shorts', 'videos'), client = {}, jobs: jobOptions } = {}) {
  fs.mkdirSync(path.join(home, 'videos'), { recursive: true, mode: 0o700 });
  const file = path.join(home, 'settings.json'); let settings = {}; try { settings = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* first run */ }
  const save = () => { fs.writeFileSync(file, JSON.stringify(settings, null, 1), { mode: 0o600 }); fs.chmodSync(file, 0o600); };
  const key = () => process.env.BUFFER_API_KEY || settings.key, buffer = () => new BufferClient(key(), client);
  const jobs = new Jobs(path.join(home, 'history.json'), buffer, jobOptions);
  const videos = () => listVideos([settings.folder || folder, path.join(home, 'videos')]);
  let seen = null; const channels = async fresh => { if (!seen || fresh || Date.now() - seen.at > 5 * 60_000) seen = { at: Date.now(), list: await buffer().channels() }; return seen.list; };
  const showJob = j => ({ id: j.id, at: j.at, name: j.name, when: j.when, title: j.options.title, progress: j.progress, targets: j.targets.map(t => ({ channelId: t.channelId, service: t.channel.service, account: t.channel.name, state: t.state, dueAt: t.dueAt, link: t.link, error: t.error, help: t.help })) });

  const api = {
    'GET /api/state': async (q) => {
      const out = { hasKey: !!key(), keyFromEnv: !!process.env.BUFFER_API_KEY, folder: settings.folder || folder, videos: videos().map(({ file: _, ...v }) => v), jobs: jobs.list.slice(0, 30).map(showJob), channels: [] };
      if (out.hasKey) try { out.channels = await channels(q.get('fresh') === '1'); } catch (e) { out.problem = e.message; }
      return out;
    },
    'GET /api/jobs': async () => ({ jobs: jobs.list.slice(0, 30).map(showJob) }),
    'POST /api/key': async (_, b) => {
      const k = String(b.key || '').trim(); if (!/^\S{8,}$/.test(k)) throw new Refuse(400, 'Paste the whole key from Buffer.');
      try { seen = { at: Date.now(), list: await new BufferClient(k, client).channels() }; } catch (e) { throw new Refuse(400, e.message); }
      settings.key = k; save(); return { channels: seen.list };
    },
    'POST /api/forget': async () => { delete settings.key; save(); seen = null; return {}; },
    'POST /api/folder': async (_, b) => {
      const f = path.resolve(String(b.folder || '').trim().replace(/^(['"])(.*)\1$/, '$2').replace(/^~(?=$|[\\/])/, os.homedir())); let ok = false; try { ok = !!b.folder && fs.statSync(f).isDirectory(); } catch { /* no */ }
      if (!ok) throw new Refuse(400, 'There is no folder at that address.'); settings.folder = f; save(); return {};
    },
    'POST /api/post': async (_, b) => {
      const video = videos().find(v => v.id === b.video); if (!video) throw new Refuse(404, 'That video is no longer in the folder.');
      if (video.size > MAX) throw new Refuse(400, 'Buffer takes videos of up to 1 GB.');
      const title = String(b.title || ''), when = ['now', 'schedule', 'draft'].includes(b.when) ? b.when : null; if (!when) throw new Refuse(400, 'Choose when to post.');
      let dueAt; if (when === 'schedule') { const d = new Date(b.dueAt); if (!(d.getTime() > Date.now() + 60_000)) throw new Refuse(400, 'Choose a time in the future.'); dueAt = d.toISOString(); }
      const all = await channels(), targets = [...new Map((Array.isArray(b.targets) ? b.targets : []).map(t => [t.channelId, t])).values()].map(t => ({ channel: all.find(c => c.id === t.channelId), text: String(t.text || '').trim() }));
      if (!targets.length || targets.some(t => !t.channel)) throw new Refuse(400, 'Choose at least one connected account.');
      const off = targets.find(t => t.channel.isDisconnected || t.channel.isLocked); if (off) throw new Refuse(400, `${off.channel.name} is no longer connected. Reconnect it in Buffer.`);
      const wrong = targets.flatMap(t => problems({ service: t.channel.service, title, text: t.text })); if (wrong.length) throw new Refuse(400, wrong.join(' '));
      const mute = when !== 'draft' && targets.find(t => t.channel.reminder && !t.channel.hasActiveMemberDevice); if (mute) throw new Refuse(400, `${mute.channel.name} is a personal Instagram account, so Buffer can only remind you on your phone. Set up the Buffer app there first, or switch to a creator account.`);
      if (b.privacy !== undefined && !['public', 'unlisted', 'private'].includes(b.privacy)) throw new Refuse(400, 'Choose who can see it on YouTube.');
      const hash = await fingerprint(video.file); await jobs.refresh(hash).catch(() => { /* go by what we know */ });
      // no waiting between this check and start(), so two clicks can't both pass
      const agreed = Array.isArray(b.again) ? b.again : [], taken = when === 'draft' ? [] : jobs.taken(hash, targets.map(t => t.channel.id)).filter(t => !agreed.includes(t.channelId));
      if (taken.length) {
        const names = f => [...new Set(taken.filter(f).map(t => LABEL[all.find(c => c.id === t.channelId).service]))].join(' and '), out = names(t => t.state !== 'draft'), drafts = names(t => t.state === 'draft');
        throw new Refuse(409, [out && `This video already went to ${out}.`, drafts && `You have a draft of this video for ${drafts} in Buffer. Publish it there, or you may end up with two.`].filter(Boolean).join(' '), { taken: [...new Set(taken.map(t => t.channelId))] });
      }
      return { job: showJob(jobs.start(video, hash, { title, when, dueAt, coverMs: Math.max(0, Number(b.coverMs) || 0), ai: !!b.ai, privacy: b.privacy || 'public' }, targets)) };
    },
    'POST /api/retry': async (_, b) => { let j; try { j = await jobs.retry(b.job, b.now === true); } catch (e) { throw new Refuse(502, `Could not check with Buffer first. ${e.message}`); } if (!j) throw new Refuse(404, 'That post is no longer listed.'); if (j === 'late') throw new Refuse(409, 'The set time has passed.', { late: true }); return { job: showJob(j) }; },
  };

  async function addFile(req, q) {
    const name = path.basename(String(q.get('name') || '').replaceAll('\\', '/')).replace(/[^\p{L}\p{N} ._()-]/gu, '_').replace(/^\.+/, '').slice(-120), ext = path.extname(name).toLowerCase(); if (!TYPES[ext]) throw new Refuse(400, 'Choose an mp4, mov, m4v or webm video.');
    if (Number(req.headers['content-length']) > MAX) throw new Refuse(413, 'Buffer takes videos of up to 1 GB.');
    let to; const place = () => { to = path.join(home, 'videos', name); for (let i = 2; fs.existsSync(to); i++) to = path.join(home, 'videos', `${path.basename(name, path.extname(name))} (${i})${ext}`); fs.renameSync(part, to); };
    const part = path.join(home, 'videos', `.${crypto.randomUUID()}.part`); let n = 0; const cap = new Transform({ transform(d, _, ok) { n += d.length; ok(n > MAX ? new Refuse(413, 'Buffer takes videos of up to 1 GB.') : null, d); } });
    try { await pipeline(req, cap, fs.createWriteStream(part)); if (!n) throw new Refuse(400, 'That file is empty.'); place(); } catch (e) { fs.rmSync(part, { force: true }); throw e; }
    return { id: videos().find(v => v.file === to).id };
  }
  function sendVideo(req, res, v) {
    const type = TYPES[path.extname(v.name).toLowerCase()], m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''); let a = 0, z = v.size - 1;
    if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) z = Math.min(z, +m[2]); } else a = Math.max(0, v.size - +m[2]); if (a > z) return res.writeHead(416, { 'content-range': `bytes */${v.size}` }).end(); }
    res.writeHead(m ? 206 : 200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': z - a + 1, ...(m ? { 'content-range': `bytes ${a}-${z}/${v.size}` } : {}) });
    const s = fs.createReadStream(v.file, { start: a, end: z }); s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); s.pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    const port = server.address()?.port, hosts = [`127.0.0.1:${port}`, `localhost:${port}`], json = (status, o) => res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(o));
    res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' https: data:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"); res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer');
    try {
      // only this page may talk to the app, not other websites open in the same browser
      if (!hosts.includes(req.headers.host)) throw new Refuse(403, 'Open this app at http://127.0.0.1.');
      const u = new URL(req.url, `http://${req.headers.host}`), write = req.method !== 'GET' && req.method !== 'HEAD';
      if (write && (req.headers['x-post-everywhere'] !== '1' || (req.headers.origin && !hosts.includes(req.headers.origin.replace('http://', ''))))) throw new Refuse(403, 'That request did not come from this app.');
      if (req.method === 'PUT' && u.pathname === '/api/file') return json(200, await addFile(req, u.searchParams));
      const go = api[`${req.method} ${u.pathname}`];
      if (go) { let b = {}; if (write) { let s = ''; req.setEncoding('utf8'); for await (const d of req) { s += d; if (s.length > 1e6) throw new Refuse(413, 'Too much text.'); } try { b = JSON.parse(s || '{}') || {}; } catch { throw new Refuse(400, 'Could not read that request.'); } } return json(200, await go(u.searchParams, b)); }
      if (write) throw new Refuse(404, 'Not found.');
      if (u.pathname.startsWith('/video/')) { const v = videos().find(x => x.id === u.pathname.slice(7)); if (!v) throw new Refuse(404, 'Not found.'); return sendVideo(req, res, v); }
      const f = u.pathname === '/rules.mjs' ? path.join(here, 'rules.mjs') : path.join(pub, path.normalize(decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
      if ((f !== path.join(here, 'rules.mjs') && !f.startsWith(pub + path.sep)) || !MIME[path.extname(f)] || !fs.existsSync(f)) throw new Refuse(404, 'Not found.');
      res.writeHead(200, { 'content-type': MIME[path.extname(f)], 'cache-control': 'no-cache' }).end(fs.readFileSync(f));
    } catch (e) { if (res.headersSent) return res.destroy(); if (!(e instanceof Refuse) && !e.status) console.error(e); const ours = e instanceof Refuse; json(ours ? e.status : 500, { error: ours || e.name === 'BufferError' || e.status !== undefined ? e.message : 'The app had a problem on this computer, so nothing was sent. Check that your disk is not full, then try again.', ...e.more }); }
  });
  return { server, jobs };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8790, { server } = app();
  server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. The app may already be open at http://127.0.0.1:${port}` : e.message); process.exit(1); });
  server.listen(port, '127.0.0.1', () => console.log(`Post everywhere is open at http://127.0.0.1:${port}\nKeep this window open while you post. Press Ctrl+C to stop.`));
}
