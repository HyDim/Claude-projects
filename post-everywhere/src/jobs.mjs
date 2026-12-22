// Posting jobs: one video, several channels. Written to disk at every step, so a restart never posts twice.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { postInput } from './rules.mjs';

const ASSET_LIFE = 6 * 864e5; // Buffer deletes unused uploads after 7 days
const DONE = ['live', 'scheduled', 'draft', 'reminder', 'failed', 'unsure'], TAKEN = ['waiting', 'uploading', 'sending', 'live', 'scheduled', 'reminder', 'unsure'];
export const busy = job => job.targets.some(t => !DONE.includes(t.state));

export class Jobs {
  constructor(file, client, { pollEvery = 10_000 } = {}) {
    Object.assign(this, { file, client, pollEvery, list: [], timer: null });
    try { this.list = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') fs.copyFileSync(file, file + '.broken'); }
    for (const t of this.list.flatMap(j => j.targets)) {
      if (t.state === 'sending' && !t.postId) Object.assign(t, { state: 'unsure', error: 'The app closed while this was being sent. Look in Buffer before you try again.' });
      if (t.state === 'waiting' || t.state === 'uploading') Object.assign(t, { state: 'failed', error: 'The app closed before this was sent.' });
    }
    this.poll();
  }
  save() { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.list, null, 1), { mode: 0o600 }); fs.renameSync(this.file + '.tmp', this.file); }

  // channels that already have this exact video
  taken(hash, ids) { return this.list.filter(j => j.hash === hash).flatMap(j => j.targets.filter(t => ids.includes(t.channelId) && TAKEN.includes(t.state)).map(t => ({ channelId: t.channelId, state: t.state, at: j.at }))); }

  start(video, hash, options, targets) {
    const job = { id: crypto.randomUUID(), at: new Date().toISOString(), name: video.name, file: video.file, hash, options, assets: {}, progress: 0, targets: targets.map(t => ({ channelId: t.channel.id, channel: t.channel, text: t.text, state: 'waiting' })) };
    this.list.unshift(job); this.save(); this.run(job, job.targets); return job;
  }
  retry(id) {
    const job = this.list.find(j => j.id === id), again = job?.targets.filter(t => t.state === 'failed') || []; if (!again.length) return null;
    for (const t of again) { delete t.error; delete t.postId; delete t.help; t.state = 'waiting'; }
    if (job.options.when === 'schedule' && Date.parse(job.options.dueAt) < Date.now() + 60_000) job.options = { ...job.options, when: 'now', dueAt: undefined };
    this.save(); this.run(job, again); return job;
  }

  async run(job, targets) {
    const client = this.client();
    for (const org of new Set(targets.map(t => t.channel.orgId))) {
      const mine = targets.filter(t => t.channel.orgId === org); let asset = job.assets[org];
      if (!asset || Date.now() - asset.at > ASSET_LIFE) {
        mine.forEach(t => { t.state = 'uploading'; }); job.progress = 0; this.save();
        try { const a = await client.upload(job.file, job.name, org, p => { job.progress = p; }); asset = job.assets[org] = { id: a.id, video: a.video, at: Date.now() }; } catch (e) { mine.forEach(t => Object.assign(t, { state: 'failed', error: e.message })); this.save(); continue; }
      }
      for (const t of mine) {
        t.state = 'sending'; this.save();
        try { t.postId = (await client.createPost(postInput(t.channel, asset, { ...job.options, text: t.text }))).id; if (job.options.when !== 'now') t.state = job.options.when === 'draft' ? 'draft' : 'scheduled'; } catch (e) { Object.assign(t, e.unsure ? { state: 'unsure', error: 'Buffer did not answer, so this may or may not have been posted. Look in Buffer before you try again.' } : { state: 'failed', error: e.message }); }
        this.save();
      }
    }
    this.poll();
  }

  // asks Buffer how the open posts are doing, all in one request
  poll(soon = this.pollEvery) {
    clearTimeout(this.timer);
    const now = Date.now(), open = this.list.flatMap(j => j.targets.filter(t => t.postId && (t.state === 'sending' || (t.state === 'scheduled' && Date.parse(j.options.dueAt) < now)))).slice(0, 20);
    const next = Math.min(...this.list.filter(j => j.targets.some(t => t.state === 'scheduled')).map(j => Date.parse(j.options.dueAt)).filter(d => d > now));
    if (!open.length) { if (Number.isFinite(next)) { this.timer = setTimeout(() => this.poll(), Math.min(next - now + 5000, 2 ** 30)); this.timer.unref(); } return; }
    this.timer = setTimeout(async () => {
      let pause = Math.min(this.pollEvery * 30, soon * 1.3);
      try {
        const posts = await this.client().posts(open.map(t => t.postId));
        open.forEach((t, i) => {
          const p = posts[i]; if (!p) { t.missing = (t.missing || 0) + 1; if (t.missing >= 5) Object.assign(t, { state: 'unsure', error: 'Buffer no longer has this post. It may have been deleted there.' }); return; }
          if (p.status === 'sent') Object.assign(t, { state: t.channel.reminder ? 'reminder' : 'live', link: /^https:\/\//.test(p.externalLink || '') ? p.externalLink : null });
          if (p.status === 'error') Object.assign(t, { state: 'failed', error: p.error?.message || 'The network refused this video.', help: /^https:\/\//.test(p.error?.supportUrl || '') ? p.error.supportUrl : null });
        });
        this.save();
      } catch (e) { if (e.retryAfter) pause = e.retryAfter * 1000; }
      this.poll(pause);
    }, soon); this.timer.unref();
  }
}
