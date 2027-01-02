// Try the app without any account: node tools/demo.mjs   (a pretend Buffer; nothing is posted)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { mockBuffer } from '../test/mock-buffer.mjs'; import { app } from '../src/server.mjs';
const m = await mockBuffer({ sendAfter: 2, ...(process.env.DEMO_FAIL ? { fail: { tiktok: 'later' } } : {}) }), home = fs.mkdtempSync(path.join(os.tmpdir(), 'post-everywhere-demo-')), port = Number(process.env.PORT) || 8791;
const { server } = app({ home, client: { api: m.url, uploads: m.url }, jobs: { pollEvery: 2000 } });
server.listen(port, '127.0.0.1', () => console.log(`Demo at http://127.0.0.1:${port}\nThe pretend key is ${m.key}`));
