import { PlatformError } from './http.js';

/** Stored sign-ins. Refreshes are shared, because TikTok invalidates the old refresh token each time. */
export function connectionStore(ctx) {
  const { db } = ctx;
  const refreshing = new Map();

  function open(sealed) {
    try { return db.unseal(sealed); } catch { throw new PlatformError('The saved sign-in cannot be read, because the key that locked it has changed (APP_SECRET or secret.key). Connect again in Channels.', 'auth'); }
  }

  const store = {
    save(kind, account, secret, info) {
      db.run(`INSERT INTO connections (kind, account, secret, info, error) VALUES (?, ?, ?, ?, NULL)
        ON CONFLICT(kind, account) DO UPDATE SET secret = excluded.secret, info = excluded.info, error = NULL`,
      kind, account, db.seal(secret), JSON.stringify(info));
    },
    secret(kind, account) {
      const row = db.get('SELECT secret FROM connections WHERE kind = ? AND account = ?', kind, account);
      if (!row) throw new PlatformError('This account is not connected any more. Connect it again in Channels.', 'auth');
      return open(row.secret);
    },
    info(kind, account) {
      const row = db.get('SELECT info FROM connections WHERE kind = ? AND account = ?', kind, account);
      return row ? JSON.parse(row.info) : null;
    },
    list: () => db.all('SELECT kind, account, info, error FROM connections').map((r) => ({ ...r, info: JSON.parse(r.info) })),
    setSecret: (kind, account, secret) => db.run('UPDATE connections SET secret = ?, error = NULL WHERE kind = ? AND account = ?', db.seal(secret), kind, account),
    setError: (kind, account, error) => db.run('UPDATE connections SET error = ? WHERE kind = ? AND account = ?', error, kind, account),
    remove: (kind, account) => db.run('DELETE FROM connections WHERE kind = ? AND account = ?', kind, account),

    /** Current access token, refreshed through `refresh(secret)` when it is close to expiring. */
    async token(kind, account, refresh, { margin = 5 * 60000, force = false } = {}) {
      const secret = store.secret(kind, account);
      if (!force && secret.expiresAt - margin > ctx.now()) return secret.accessToken;
      const id = `${kind}:${account}`;
      if (!refreshing.has(id)) {
        refreshing.set(id, (async () => {
          try {
            const next = { ...secret, ...(await refresh(secret)) };
            store.setSecret(kind, account, next);
            return next.accessToken;
          } catch (e) {
            if (e.kind === 'auth') store.setError(kind, account, e.message);
            throw e;
          } finally { refreshing.delete(id); }
        })());
      }
      return refreshing.get(id);
    },

    appKeys(service) {
      const sealed = db.setting(`app.${service}`);
      return sealed ? open(sealed) : null;
    },
    hasAppKeys: (service) => Boolean(db.setting(`app.${service}`)),
    setAppKeys: (service, keys) => db.setSetting(`app.${service}`, keys ? db.seal(keys) : null),
  };
  return store;
}
