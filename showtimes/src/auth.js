import crypto from 'node:crypto';
import { newId } from './db.js';
import { UserError } from './errors.js';
import { isPrivate } from './download.js';

const LIFE = 30 * 86400000;
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
const COOKIE = 'showtimes';

export function auth(ctx) {
  const { db, config } = ctx;
  let failures = [];
  // Tied to the password, so changing it signs everyone out.
  const session = (token) => hash(`${token}\n${config.password}`);

  const self = {
    /**
     * Without a password the app only answers to this computer's own names. That also stops other websites
     * from reaching it through DNS tricks, and keeps it closed when only the media links are tunnelled.
     */
    hostAllowed(req) {
      if (config.password) return true;
      const host = (req.headers.host ?? '').replace(/:\d+$/, '');
      return ['127.0.0.1', 'localhost', '[::1]'].includes(host);
    },
    /** Changes must come from our own page. */
    originAllowed(req) {
      const site = req.headers['sec-fetch-site'];
      if (site && site !== 'same-origin') return false;
      const origin = req.headers.origin;
      if (!origin) return true;
      try { return new URL(origin).host === req.headers.host; } catch { return false; }
    },
    signedIn(req) {
      if (!config.password) return true;
      const token = (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
      if (!token) return false;
      const row = db.get('SELECT expires_at FROM sessions WHERE token_hash = ?', session(token));
      return Boolean(row && row.expires_at > ctx.now());
    },
    /** Keys for AI tools and scripts. Only a fingerprint is stored, so a key is shown once. */
    keys: () => db.all('SELECT id, name, created_at AS createdAt, used_at AS usedAt FROM api_keys ORDER BY created_at'),
    createKey(name) {
      const key = `showtimes_${crypto.randomBytes(32).toString('base64url')}`;
      db.run('INSERT INTO api_keys (id, name, token_hash, created_at) VALUES (?, ?, ?, ?)', newId(), name.slice(0, 80), hash(key), ctx.now());
      return key;
    },
    deleteKey: (id) => { db.run('DELETE FROM api_keys WHERE id = ?', id); },
    validKey(req) {
      const key = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
      const row = key && db.get('SELECT id, used_at FROM api_keys WHERE token_hash = ?', hash(key));
      if (!row) return false;
      if (ctx.now() - (row.used_at ?? 0) > 60000) db.run('UPDATE api_keys SET used_at = ? WHERE id = ?', ctx.now(), row.id);
      return true;
    },
    /** Ten tries per visitor, so a stranger guessing cannot lock the owner out. The total covers faked addresses. */
    login(password, req) {
      const now = ctx.now();
      // Only a proxy in front of us may say who the visitor is. Anyone else could make addresses up.
      const socket = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
      const proxied = config.publicUrl.startsWith('https://') && isPrivate(socket);
      const from = (proxied && (req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim()) || socket;
      failures = failures.filter((f) => now - f.at < 15 * 60000);
      if (failures.length >= 300 || failures.filter((f) => f.from === from).length >= 10) throw new UserError('Too many wrong passwords. Wait 15 minutes and try again.', 429);
      const same = crypto.timingSafeEqual(Buffer.from(hash(String(password ?? ''))), Buffer.from(hash(config.password)));
      if (!same) { failures.push({ at: now, from }); throw new UserError('That password is not right.', 401); }
      const token = crypto.randomBytes(32).toString('base64url');
      db.run('DELETE FROM sessions WHERE expires_at < ?', now);
      db.run('INSERT INTO sessions (token_hash, expires_at) VALUES (?, ?)', session(token), now + LIFE);
      return self.cookie(token, LIFE / 1000);
    },
    logout: () => { db.run('DELETE FROM sessions'); return self.cookie('', 0); },
    cookie: (value, age) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${config.publicUrl.startsWith('https://') ? '; Secure' : ''}`,

    /** One-time ticket that ties a Google or TikTok sign-in to the click that started it. */
    startOauth(service) {
      const state = crypto.randomBytes(24).toString('base64url');
      const verifier = crypto.randomBytes(48).toString('base64url');
      db.run('DELETE FROM oauth_states WHERE expires_at < ?', ctx.now());
      db.run('INSERT INTO oauth_states (state, service, verifier, expires_at) VALUES (?, ?, ?, ?)', state, service, verifier, ctx.now() + 15 * 60000);
      return { state, verifier };
    },
    finishOauth(service, state) {
      const row = db.get('SELECT * FROM oauth_states WHERE state = ? AND service = ?', String(state), service);
      if (row) db.run('DELETE FROM oauth_states WHERE state = ?', row.state);
      if (!row || row.expires_at < ctx.now()) throw new UserError('This sign-in took too long or was already used. Start it again from Channels.');
      return row.verifier;
    },
  };
  return self;
}
