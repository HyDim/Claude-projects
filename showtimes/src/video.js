import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { newId } from './db.js';
import { UserError } from './errors.js';

const exec = promisify(execFile);
const EXT = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'image/jpeg': 'jpg', 'image/png': 'png' };

/**
 * Work the browser does when a person uploads: stills, length and size. For videos that arrive through the
 * tools instead. FFmpeg is optional; without it videos still post, only without a preview.
 */
export function videoTools(ctx) {
  const { files, config } = ctx;
  const run = (cmd, args) => exec(cmd, args, { timeout: 60000, maxBuffer: 4 * 1024 * 1024 });

  /** One JPEG out of FFmpeg, or null when FFmpeg is missing or cannot read the file. */
  async function jpeg(input, name) {
    const out = path.join(config.dataDir, 'media', `${newId()}.tmp.jpg`);
    try {
      await run('ffmpeg', ['-v', 'error', '-protocol_whitelist', 'file', ...input, '-frames:v', '1', '-vf', "scale=w='min(1080,iw)':h=-2", '-q:v', '3', '-y', out]);
      return await files.receive(fs.createReadStream(out), name);
    } catch { return null; } finally { fs.rmSync(out, { force: true }); }
  }

  const self = {
    /** Only when the caller is on this computer does a path mean the same file to both of us. */
    localFiles: !config.password,

    frame: (media, seconds) => jpeg(['-ss', String(seconds), '-i', files.path(media)], 'frame.jpg'),

    async describe(media) {
      try {
        const { stdout } = await run('ffprobe', ['-v', 'error', '-protocol_whitelist', 'file', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation:format=duration', '-of', 'json', files.path(media)]);
        const { streams: [s], format } = JSON.parse(stdout);
        const turned = Math.abs(s.side_data_list?.find((d) => d.rotation)?.rotation ?? 0) % 180 === 90;
        const duration = Number(format.duration);
        const poster = await self.frame(media, Math.min(0.5, duration / 4 || 0));
        files.describe(media.id, { duration, width: turned ? s.height : s.width, height: turned ? s.width : s.height, posterId: poster?.id });
      } catch { /* No FFmpeg here. */ }
      return files.get(media.id);
    },

    /** Read a file from a path on this computer or a web address. */
    async fetch(source) {
      if (/^https?:\/\//i.test(source)) {
        const url = new URL(source);
        const res = await fetch(url, { signal: AbortSignal.timeout(10 * 60000) }).catch(() => null);
        if (!res?.ok) throw new UserError(`Nothing could be downloaded from that address${res ? ` (it answered ${res.status})` : ''}.`);
        const type = (res.headers.get('content-type') ?? '').split(';')[0];
        const named = [url.pathname, ...url.searchParams.values()].map((p) => path.posix.basename(p)).find((n) => /\.(mp4|m4v|mov|webm|jpe?g|png)$/i.test(n));
        return files.receive(Readable.fromWeb(res.body), named ?? `download.${EXT[type] ?? 'mp4'}`);
      }
      if (!self.localFiles) throw new UserError('Files on your computer have to be uploaded first: POST the file to /api/media?name=clip.mp4 with the same key, then use the id it returns. A public web address also works.');
      let file = source.startsWith('file://') ? fileURLToPath(source) : source;
      if (file.startsWith('~')) file = path.join(os.homedir(), file.slice(1));
      if (!path.isAbsolute(file)) throw new UserError(`"${source}" is not a video in the library, a web address or a full file path.`);
      if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) throw new UserError(`There is no file at ${file}.`);
      return files.receive(fs.createReadStream(file), path.basename(file));
    },

    /** A library video from an id, a path or an address. The same file twice gives the same library entry. */
    async take(source) {
      const known = /^\w+$/.test(source) && files.get(source);
      if (known) { if (known.kind !== 'video') throw new UserError('That is an image, not a video.'); return known; }
      const media = await self.fetch(source);
      if (media.kind !== 'video') { files.remove(media.id); throw new UserError('That is an image, not a video.'); }
      const same = files.sameAs(media);
      if (same) { files.remove(media.id); return same; }
      return self.describe(media);
    },

    /** A cover image, as the JPEG every platform accepts. */
    async cover(source) {
      const known = /^\w+$/.test(source) && files.get(source);
      const image = known || await self.fetch(source);
      if (image.kind !== 'image') { if (!known) files.remove(image.id); throw new UserError('The thumbnail must be a JPG or PNG image.'); }
      const done = await jpeg(['-i', files.path(image)], 'cover.jpg');
      if (done) { if (!known) files.remove(image.id); return done; }
      if (image.mime !== 'image/jpeg') throw new UserError('Without FFmpeg installed, the thumbnail has to be a JPG.');
      return image;
    },
  };
  return self;
}
