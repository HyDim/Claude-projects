import fs from 'node:fs';
import path from 'node:path';
import { loadConfig, ROOT } from './src/config.js';
import { createApp } from './src/app.js';

const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

let config;
try { config = loadConfig(); } catch (e) { console.error(e.message); process.exit(1); }
const app = createApp(config);

app.server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${config.port} is already in use. Is Showtimes already running? Otherwise set PORT to another number.` : e.message);
  process.exit(1);
});
app.server.listen(config.port, config.host, () => {
  app.scheduler.start();
  console.log(`Showtimes is running at ${config.password && config.publicUrl ? config.publicUrl : `http://127.0.0.1:${config.port}`}`);
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close().then(() => process.exit(0)));
