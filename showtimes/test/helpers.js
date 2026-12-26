import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createApp } from '../src/app.js';
import { fakeApis } from '../src/config.js';
import { fakePlatforms } from '../demo/fake-platforms.js';

export const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const START = Date.UTC(2027, 0, 11, 9, 0); // a Monday

export async function world(t, { password = '', slots } = {}) {
  const clock = { now: START };
  const platforms = fakePlatforms({ now: () => clock.now });
  const base = await platforms.start();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showtimes-test-'));
  const config = { host: '127.0.0.1', port: 0, password, publicUrl: '', baseUrl: '', dataDir, secret: '', apis: fakeApis(base), demo: true };
  const logged = [];
  const make = () => createApp(config, { now: () => clock.now, log: (e) => logged.push(e) });
  const w = { clock, platforms, state: platforms.state, config, logged, app: make() };
  const listen = async () => {
    await new Promise((r) => w.app.server.listen(0, '127.0.0.1', r));
    w.url = `http://127.0.0.1:${w.app.server.address().port}`;
    config.publicUrl = config.baseUrl = w.url;
  };
  await listen();
  w.app.db.setSetting('timeZone', 'Europe/Sofia');
  /** Throw the process away and start again on the same data. */
  w.restart = async () => { await w.app.close(); w.app = make(); await listen(); w.app.scheduler.recover(); };
  /** Let the scheduler work until nothing is due at the current time. */
  w.settle = async () => { for (let i = 0; i < 12; i++) { w.app.scheduler.tick(); await w.app.scheduler.idle(); } };
  w.at = async (ms) => { clock.now = ms; await w.settle(); };
  w.connectAll = async () => {
    const { app } = w;
    app.channels.addBuffer(await app.providers.buffer.connect('buffer-key'));
    app.connections.setAppKeys('youtube', { clientId: 'a', clientSecret: 'b' });
    app.channels.addDirect('youtube', await app.providers.youtube.connect('good-code', 'x'));
    app.channels.addDirect('instagram', await app.providers.instagram.connect('ig-first'));
    for (const c of app.channels.list()) if (slots) app.channels.update(c.id, { slots });
    w.ch = Object.fromEntries(app.channels.list().map((c) => [c.service, c.id]));
  };
  w.video = (size = 3000, name = 'clip.mp4') => {
    const b = Buffer.alloc(size, 7);
    b.write('ftypisom', 4, 'latin1');
    return w.app.files.receive(Readable.from([b]), name);
  };
  w.image = () => { const b = Buffer.alloc(500, 1); b[0] = 0xff; b[1] = 0xd8; return w.app.files.receive(Readable.from([b]), 'cover.jpg'); };
  w.post = async (service, when, { options = {}, caption = 'Hello there', thumb, media } = {}) => {
    const m = media ?? await w.video();
    const opts = service === 'youtube' ? { title: 'A title', ...options } : options;
    const id = w.app.posts.save(null, { caption, mediaId: m.id, thumb, targets: [{ channelId: w.ch[service], options: opts, when }] });
    return { id, t: () => w.app.posts.targetsOf(id)[0], media: m };
  };
  t.after(async () => { await w.app.close(); await platforms.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  return w;
}
