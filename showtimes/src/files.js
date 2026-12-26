import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { newId } from './db.js';
import { UserError } from './errors.js';

const TYPES = {
  mp4: ['video', 'video/mp4'], m4v: ['video', 'video/mp4'], mov: ['video', 'video/quicktime'], webm: ['video', 'video/webm'],
  jpg: ['image', 'image/jpeg'], jpeg: ['image', 'image/jpeg'], png: ['image', 'image/png'],
};
const LINK_LIFE = 24 * 3600000;

/** Does the file start like the type its name claims? */
function looksRight(ext, head) {
  if (ext === 'png') return head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (ext === 'jpg' || ext === 'jpeg') return head[0] === 0xff && head[1] === 0xd8;
  if (ext === 'webm') return head.readUInt32BE(0) === 0x1a45dfa3;
  return ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(head.toString('latin1', 4, 8));
}

export function fileStore(ctx) {
  const { db, config } = ctx;
  const dir = path.join(config.dataDir, 'media');
  const pathOf = (m) => path.join(dir, `${m.id}.${m.ext}`);

  const files = {
    path: pathOf,
    get: (id) => (id ? db.get('SELECT * FROM media WHERE id = ?', id) ?? null : null),

    async receive(stream, name, { maxBytes = Infinity } = {}) {
      const ext = path.extname(name).slice(1).toLowerCase();
      if (!TYPES[ext]) throw new UserError('Use an MP4, MOV or WebM video, or a JPG or PNG image.');
      const [kind, mime] = TYPES[ext];
      const id = newId();
      const tmp = path.join(dir, `${id}.part`);
      let size = 0;
      const sum = crypto.createHash('sha256');
      const count = new Transform({
        transform(chunk, _, done) { size += chunk.length; sum.update(chunk); done(size > maxBytes ? new UserError('This file is too big.') : null, chunk); },
      });
      try {
        await pipeline(stream, count, fs.createWriteStream(tmp, { mode: 0o600 }));
        if (size < 16) throw new UserError('This file is empty.');
        const head = Buffer.alloc(16);
        const fd = fs.openSync(tmp, 'r');
        try { fs.readSync(fd, head, 0, 16, 0); } finally { fs.closeSync(fd); }
        if (!looksRight(ext, head)) throw new UserError(`"${name}" does not look like a real .${ext} file.`);
        fs.renameSync(tmp, pathOf({ id, ext }));
      } catch (e) {
        fs.rmSync(tmp, { force: true });
        if (e.code === 'ENOSPC') throw new UserError('The disk is full. Delete some videos from the library first.');
        throw e;
      }
      db.run('INSERT INTO media (id, kind, name, ext, mime, size, hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, kind, name.slice(0, 200), ext, mime, size, sum.digest('hex'), ctx.now());
      return files.get(id);
    },

    /** An older copy of exactly the same file. */
    sameAs: (m) => db.get('SELECT * FROM media WHERE kind = ? AND hash = ? AND id <> ? ORDER BY created_at LIMIT 1', m.kind, m.hash, m.id) ?? null,

    /** Bring a file back from Buffer's storage. */
    async download(url, name) {
      const u = new URL(url);
      const trusted = u.protocol === 'https:' && /(^|\.)(amazonaws\.com|buffer\.com)$/.test(u.hostname);
      if (!trusted && !config.demo) throw new UserError('Buffer gave an unexpected address for this video.');
      const res = await fetch(u, { redirect: 'error', signal: AbortSignal.timeout(10 * 60000) }).catch(() => null);
      if (!res?.ok) throw new UserError('The video could not be fetched from Buffer. Try again in a minute.');
      return files.receive(Readable.fromWeb(res.body), name, { maxBytes: 1024 ** 3 });
    },

    describe(id, { duration, width, height, posterId }) {
      const n = (v) => (Number.isFinite(v) && v > 0 ? v : null);
      const poster = posterId && files.get(posterId)?.kind === 'image' ? posterId : null;
      db.run('UPDATE media SET duration = COALESCE(?, duration), width = COALESCE(?, width), height = COALESCE(?, height), poster_id = COALESCE(?, poster_id) WHERE id = ?', n(duration), n(width), n(height), poster, id);
    },

    users: (id) => db.all(`SELECT t.status FROM posts p LEFT JOIN targets t ON t.post_id = p.id WHERE p.media_id = ?`, id),

    remove(id) {
      const m = files.get(id);
      if (!m) return;
      if (files.users(id).some((t) => t.status !== 'published')) throw new UserError('A draft or scheduled post still uses this video.');
      db.tx(() => {
        db.run('UPDATE posts SET media_id = NULL, remote_thumb = COALESCE(remote_thumb, ?) WHERE media_id = ?', m.poster_id ? `/files/${m.poster_id}` : null, id);
        db.run('DELETE FROM media WHERE id = ?', id);
      });
      fs.rmSync(pathOf(m), { force: true });
    },

    /** Address without a login, valid for a day. Instagram uses it to collect the video. */
    publicUrl(m) {
      const until = Math.floor((ctx.now() + LINK_LIFE) / 1000);
      return `${config.publicUrl || config.baseUrl}/m/${m.id}/${until}/${ctx.db.sign(`${m.id}.${until}`)}/video.${m.ext}`;
    },
    fromPublic(id, until, signature) {
      const expected = Buffer.from(db.sign(`${id}.${until}`));
      const given = Buffer.from(signature);
      if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given) || Number(until) * 1000 < ctx.now()) return null;
      return files.get(id);
    },
  };
  return files;
}
