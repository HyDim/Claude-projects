import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { fakeApis } from '../src/config.js';
import { fakePlatforms } from './fake-platforms.js';
import { seed } from './seed.js';

// A full copy of the app with pretend accounts. Nothing here reaches a real platform.
const port = Number(process.env.PORT || 4401);
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showtimes-demo-'));
const platforms = fakePlatforms();
const base = await platforms.start();
const url = `http://127.0.0.1:${port}`;
const app = createApp({ host: '127.0.0.1', port, password: '', publicUrl: url, baseUrl: url, dataDir, secret: '', apis: fakeApis(base), demo: true, imageOrigin: base });
await seed(app, platforms.state, base);
app.server.listen(port, '127.0.0.1', () => {
  app.scheduler.start(2000);
  console.log(`Demo with pretend accounts: ${url}\nPress Ctrl+C to stop. Everything in it is thrown away.`);
});
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, async () => { await app.close(); await platforms.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); process.exit(0); });
