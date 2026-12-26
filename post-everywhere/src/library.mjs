// The videos in one folder, with title and text taken from a POSTS.md next to it if there is one.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const TYPES = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm' };

// POSTS.md: a "### Title" heading, a line naming the file as `clip.mp4`, then the post text as a > quote
export function readTexts(md) {
  const out = {};
  for (const part of md.split(/^#{2,4} /m).slice(1)) {
    const file = part.match(/`(?:[^`\n]*\/)?([^`\/\n]+\.(?:mp4|m4v|mov|webm))`/i)?.[1]; if (!file) continue;
    const quote = []; for (const l of part.split('\n')) { if (/^>/.test(l)) quote.push(l.replace(/^> ?/, '')); else if (quote.length) break; }
    out[file] = { title: part.split('\n')[0].trim(), text: quote.join('\n').trim() };
  }
  return out;
}

export function listVideos(folders) {
  const out = [];
  for (const folder of folders) {
    let names; try { names = fs.readdirSync(folder); } catch { continue; }
    let texts = {}; for (const f of [path.join(folder, 'POSTS.md'), path.join(folder, '..', 'POSTS.md')]) { try { texts = readTexts(fs.readFileSync(f, 'utf8')); break; } catch { /* none */ } }
    for (const name of names) {
      if (name.startsWith('.') || !TYPES[path.extname(name).toLowerCase()]) continue;
      const file = path.join(folder, name); let st; try { st = fs.statSync(file); } catch { continue; } if (!st.isFile()) continue;
      out.push({ id: crypto.createHash('sha1').update(file).digest('hex').slice(0, 16), file, name, size: st.size, changed: st.mtimeMs, title: '', text: '', ...texts[name] });
    }
  }
  return out.sort((a, b) => b.changed - a.changed);
}

export function fingerprint(file) {
  return new Promise((ok, no) => { const h = crypto.createHash('sha256'); fs.createReadStream(file).on('data', d => h.update(d)).on('error', no).on('end', () => ok(h.digest('hex'))); });
}
