import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, used_at INTEGER);
CREATE TABLE IF NOT EXISTS oauth_states (state TEXT PRIMARY KEY, service TEXT NOT NULL, verifier TEXT, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS connections (kind TEXT NOT NULL, account TEXT NOT NULL, secret TEXT NOT NULL, info TEXT NOT NULL, error TEXT, PRIMARY KEY (kind, account));
CREATE TABLE IF NOT EXISTS channels (
  id TEXT PRIMARY KEY, service TEXT NOT NULL, name TEXT NOT NULL, handle TEXT, avatar TEXT,
  buffer_channel TEXT, direct_account TEXT,
  publish_via TEXT NOT NULL, stats_via TEXT NOT NULL,
  slots TEXT NOT NULL DEFAULT '[]', paused INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL DEFAULT 0,
  stats_at INTEGER, stats_error TEXT, stats TEXT
);
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, ext TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, hash TEXT,
  duration REAL, width INTEGER, height INTEGER, poster_id TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY, caption TEXT NOT NULL DEFAULT '', media_id TEXT REFERENCES media(id), media_hash TEXT,
  thumb TEXT NOT NULL DEFAULT '{}', remote_thumb TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS targets (
  id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  channel_id TEXT NOT NULL REFERENCES channels(id), caption TEXT, options TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft', due_at INTEGER, next_at INTEGER, attempts INTEGER NOT NULL DEFAULT 0,
  via TEXT, progress TEXT NOT NULL DEFAULT '{}', remote_id TEXT, remote_url TEXT, published_at INTEGER,
  error TEXT, warning TEXT, thumb_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS targets_post_channel ON targets(post_id, channel_id);
CREATE INDEX IF NOT EXISTS targets_next ON targets(status, next_at);
CREATE INDEX IF NOT EXISTS targets_due ON targets(due_at);
CREATE TABLE IF NOT EXISTS ideas (id TEXT PRIMARY KEY, text TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS snippets (id TEXT PRIMARY KEY, name TEXT NOT NULL, text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS content (
  id INTEGER PRIMARY KEY, channel_id TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE, key TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '', url TEXT, thumb TEXT, published_at INTEGER, metrics TEXT NOT NULL DEFAULT '{}', updated_at INTEGER NOT NULL,
  UNIQUE(channel_id, key)
);
CREATE TABLE IF NOT EXISTS readings (
  content_id INTEGER NOT NULL REFERENCES content(id) ON DELETE CASCADE, at INTEGER NOT NULL,
  views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, PRIMARY KEY (content_id, at)
);
CREATE TABLE IF NOT EXISTS channel_readings (
  channel_id TEXT NOT NULL REFERENCES channels(id) ON DELETE CASCADE, at INTEGER NOT NULL, followers INTEGER, PRIMARY KEY (channel_id, at)
);
`;

export function openDb(config) {
  fs.mkdirSync(path.join(config.dataDir, 'media'), { recursive: true, mode: 0o700 });
  const raw = new DatabaseSync(path.join(config.dataDir, 'showtimes.db'), { timeout: 5000 });
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');
  raw.exec(SCHEMA);
  const cache = new Map();
  const prep = (sql) => {
    if (!cache.has(sql)) cache.set(sql, raw.prepare(sql));
    return cache.get(sql);
  };
  const db = {
    get: (sql, ...args) => prep(sql).get(...args),
    all: (sql, ...args) => prep(sql).all(...args),
    run: (sql, ...args) => prep(sql).run(...args),
    tx(fn) {
      raw.exec('BEGIN IMMEDIATE');
      try { const out = fn(); raw.exec('COMMIT'); return out; } catch (e) { raw.exec('ROLLBACK'); throw e; }
    },
    close: () => raw.close(),
  };
  return Object.assign(db, settingsHelpers(db), vault(db, config));
}

function settingsHelpers(db) {
  return {
    setting(key, fallback = null) {
      const row = db.get('SELECT value FROM settings WHERE key = ?', key);
      return row ? JSON.parse(row.value) : fallback;
    },
    setSetting(key, value) {
      db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value));
    },
  };
}

/** Access tokens are encrypted at rest, so a copied database file alone gives nothing away. */
function vault(db, config) {
  const keyFile = path.join(config.dataDir, 'secret.key');
  let key;
  if (config.secret) key = crypto.createHash('sha256').update(config.secret).digest();
  else {
    if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
    key = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'hex');
  }
  return {
    seal(value) {
      const iv = crypto.randomBytes(12);
      const c = crypto.createCipheriv('aes-256-gcm', key, iv);
      const body = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
    },
    unseal(text) {
      const b = Buffer.from(text, 'base64');
      const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
      d.setAuthTag(b.subarray(12, 28));
      return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
    },
    sign: (text) => crypto.createHmac('sha256', key).update(text).digest('base64url'),
  };
}

export const newId = () => crypto.randomBytes(9).toString('base64url').replace(/[-_]/g, 'x');
