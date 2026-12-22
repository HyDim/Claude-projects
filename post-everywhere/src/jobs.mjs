// Posting jobs: one video, several channels. Written to disk at every step, so a restart never posts twice.
// States: waiting, uploading, sending, live, scheduled, draft, reminder, failed (safe to retry), unsure (may be out), removed (deleted in Buffer).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { postInput } from './rules.mjs';
import { fingerprint } from './library.mjs';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, ASSET_LIFE = 6 * DAY; // Buffer deletes unused uploads after 7 days
const TAKEN = ['waiting', 'uploading', 'sending', 'live', 'scheduled', 'draft', 'reminder', 'unsure'];
const web = u => /^https:\/\//.test(u || '') ? u : null, nap = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const UNSURE = 'Buffer did not confirm this, so it may or may not have been posted. Look in Buffer before you try again.';

export class Jobs {
  constructor(file, client, { pollEvery = 10_000, slow = 5 * MIN } = {}) {
    Object.assign(this, { file, client, pollEvery, slow, list: [], timer: null, hold: 0 });
    try { this.list = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') fs.copyFileSync(file, file + '.broken'); }
    for (const t of this.targets()) {
      if (t.state === 'sending' && !t.postId) Object.assign(t, { state: 'unsure', error: 'The app closed while this was being sent. Look in Buffer before you try again.' });
      if (t.state === 'waiting' || t.state === 'uploading') Object.assign(t, { state: 'failed', error: 'The app closed before this was sent.' });
      if (t.state === 'sending') this.follow(t);
    }
    this.poll();
  }
  targets() { return this.list.flatMap(j => j.targets); }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    for (let i = 1; ; i++) try { fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.list, null, 1), { mode: 0o600 }); return fs.renameSync(this.file + '.tmp', this.file); } catch (e) { if (i === 6) throw e; nap(30 * i); } // antivirus and sync tools can hold the file for a moment
  }
  note() { try { this.save(); } catch (e) { console.error('Could not save the history:', e.message); } }

  // channels that already have this exact video
  taken(hash, ids) { return this.list.filter(j => j.hash === hash).flatMap(j => j.targets.filter(t => ids.includes(t.channelId) && TAKEN.includes(t.state)).map(t => ({ channelId: t.channelId, state: t.state, at: j.at }))); }

  // what Buffer says about posts that someone may have changed there
  async refresh(hash) {
    const look = this.list.filter(j => j.hash === hash).flatMap(j => j.targets).filter(t => t.postId && ['draft', 'failed', 'scheduled', 'unsure'].includes(t.state)).slice(0, 20); if (!look.length) return;
    const posts = await this.client().posts(look.map(t => t.postId)); look.forEach((t, i) => this.learn(t, posts[i])); this.note(); this.poll();
  }
  learn(t, p) {
    if (!p) { if (['draft', 'scheduled'].includes(t.state)) Object.assign(t, { state: 'removed', error: null }); else if (t.state === 'sending' && (t.missing = (t.missing || 0) + 1) >= 5) Object.assign(t, { state: 'unsure', error: 'Buffer no longer has this post. It may have been deleted there.' }); return; }
    delete t.missing; const to = (state, more) => Object.assign(t, { state, error: null, help: null }, more);
    if (p.status === 'sent') to(t.channel.reminder ? 'reminder' : 'live', { link: web(p.externalLink) });
    if (p.status === 'error') to('failed', { error: p.error?.message || 'The network refused this video.', help: web(p.error?.supportUrl) });
    if (p.status === 'draft' || p.status === 'needs_approval') to('draft');
    if (p.status === 'sending' && t.state !== 'sending') { to('sending'); this.follow(t); }
    if (p.status === 'scheduled' && t.state !== 'sending') { const due = p.dueAt || t.dueAt; if (t.state !== 'scheduled' || Date.parse(due) !== Date.parse(t.dueAt)) { to('scheduled', { dueAt: due }); this.follow(t); } }
  }

  start(video, hash, options, targets) {
    const { when, dueAt, ...rest } = options;
    const job = { id: crypto.randomUUID(), at: new Date().toISOString(), name: video.name, file: video.file, hash, options: rest, when, dueAt, assets: {}, progress: 0, targets: targets.map(t => ({ channelId: t.channel.id, channel: t.channel, text: t.text, when, dueAt, state: 'waiting' })) };
    this.list.unshift(job); try { this.save(); } catch (e) { this.list.shift(); throw e; } this.go(job, job.targets); return job;
  }
  // sends only what failed. Returns 'late' if a set time has passed and nobody said to post now
  async retry(id, now) {
    const job = this.list.find(j => j.id === id); if (!job) return null; if (job.targets.some(t => t.state === 'failed' && t.postId)) await this.refresh(job.hash);
    const again = job.targets.filter(t => t.state === 'failed'); if (!again.length) return job;
    const late = again.filter(t => t.when === 'schedule' && !(Date.parse(t.dueAt) > Date.now() + MIN)); if (late.length && !now) return 'late';
    for (const t of late) Object.assign(t, { when: 'now', dueAt: undefined });
    for (const t of again) { for (const k of ['error', 'help', 'postId', 'missing', 'since', 'next', 'wait']) delete t[k]; t.state = 'waiting'; }
    this.note(); this.go(job, again); return job;
  }
  go(job, targets) {
    this.run(job, targets).catch(e => { console.error(e); for (const t of targets) { if (['waiting', 'uploading'].includes(t.state)) Object.assign(t, { state: 'failed', error: 'The app had a problem before this was sent.' }); if (t.state === 'sending' && !t.postId) Object.assign(t, { state: 'unsure', error: UNSURE }); } this.note(); this.poll(); });
  }

  async run(job, targets) {
    const client = this.client(), stop = (list, error) => { list.forEach(t => Object.assign(t, { state: 'failed', error })); this.note(); };
    for (const org of new Set(targets.map(t => t.channel.orgId))) {
      const mine = targets.filter(t => t.channel.orgId === org); let asset = job.assets[org];
      if (!asset || Date.now() - asset.at > ASSET_LIFE) {
        mine.forEach(t => { t.state = 'uploading'; }); job.progress = 0; this.note();
        try {
          if (await fingerprint(job.file).catch(() => null) !== job.hash) { stop(mine, 'The video file has changed or moved. Post it as a new video.'); continue; }
          const a = await client.upload(job.file, job.name, org, p => { job.progress = p; }); asset = job.assets[org] = { id: a.id, video: a.video, at: Date.now() };
        } catch (e) { stop(mine, e.message); continue; }
      }
      for (const t of mine) {
        if (t.when === 'schedule' && !(Date.parse(t.dueAt) > Date.now())) { stop([t], 'The set time passed before this could be sent.'); continue; }
        t.state = 'sending'; try { this.save(); } catch { stop([t], 'The app could not save its history, so it did not post. Check that your disk is not full.'); continue; } // never post what a restart would forget
        try { t.postId = (await client.createPost(postInput(t.channel, asset, { ...job.options, text: t.text, when: t.when, dueAt: t.dueAt }))).id; t.state = { now: 'sending', schedule: 'scheduled', draft: 'draft' }[t.when]; this.follow(t); } catch (e) { Object.assign(t, e.unsure ? { state: 'unsure', error: UNSURE } : { state: 'failed', error: e.message }); }
        this.note();
      }
    }
    this.poll();
  }

  // when to ask about a post: often at first, every few minutes for two hours, then four times a day for a week
  follow(t) { const now = Date.now(); Object.assign(t, { since: Math.max(now, t.state === 'scheduled' ? Date.parse(t.dueAt) || now : now), wait: this.pollEvery }); t.next = t.since + this.pollEvery; }
  poll() {
    clearTimeout(this.timer); const open = this.targets().filter(t => t.postId && ['sending', 'scheduled'].includes(t.state)); if (!open.length) return;
    for (const t of open) if (!t.next) this.follow(t);
    const at = Math.max(this.hold, Math.min(...open.map(t => t.next)));
    this.timer = setTimeout(async () => {
      const now = Date.now(), due = open.filter(t => t.next <= now + this.pollEvery / 2 && ['sending', 'scheduled'].includes(t.state)).slice(0, 20); if (!due.length || this.hold > now) return this.poll();
      for (const t of due) { t.wait = Math.min(this.slow, t.wait * 1.3); t.next = now + (now - t.since > 2 * HOUR ? 6 * HOUR : t.wait); }
      try {
        const posts = await this.client().posts(due.map(t => t.postId)); due.forEach((t, i) => this.learn(t, posts[i]));
        for (const t of due) if (['sending', 'scheduled'].includes(t.state) && now - t.since > 7 * DAY) Object.assign(t, { state: 'unsure', error: 'Buffer has not published this after a week. Look at it there.' });
        this.note();
      } catch (e) { if (e.retryAfter) this.hold = Date.now() + Math.min(e.retryAfter * 1000, 6 * HOUR); }
      this.poll();
    }, Math.min(Math.max(at - Date.now(), 5), DAY)); this.timer.unref();
  }
}
