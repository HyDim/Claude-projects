// A small client for Buffer's public API (developers.buffer.com).
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';

export const NETWORKS = ['youtube', 'tiktok', 'instagram'];
const ONE_REQUEST = 95_000_000; // Buffer takes up to 100 MB in one request
const PART = 48 * 1024 * 1024;
const wait = ms => new Promise(r => setTimeout(r, ms));

export class BufferError extends Error {
  // unsure: the request may have gone through, so sending it again could post twice
  constructor(message, { status = 0, unsure = false, retryAfter = 0 } = {}) { super(message); Object.assign(this, { status, unsure, retryAfter }); }
}

function explain(status, body, retryAfter) {
  if (status === 401) return 'Buffer did not accept this key. Copy it again from Buffer, Settings, API.';
  if (status === 403) return 'This key is missing a permission. Make a new key in Buffer with every permission ticked, including assets:write.';
  if (status === 429) return `Buffer asked us to slow down. Try again in ${Math.max(1, Math.ceil((retryAfter || 60) / 60))} min.`;
  let said = ''; try { const j = JSON.parse(body); said = j.error?.message || j.error || j.message || j.errors?.[0]?.message || ''; } catch { /* not JSON */ }
  return said ? `Buffer said: ${said}` : `Buffer answered with an error (${status}).`;
}

export class BufferClient {
  constructor(key, { api = process.env.BUFFER_API_URL || 'https://api.buffer.com', uploads = process.env.BUFFER_UPLOAD_URL || 'https://uploads.buffer.com', retryWait = 3000 } = {}) { Object.assign(this, { key, api, uploads, retryWait }); }

  // one request; Buffer reports most errors inside a normal 200 answer
  async ask(query, variables = {}) {
    let r, body;
    try {
      r = await fetch(this.api, { method: 'POST', headers: { authorization: `Bearer ${this.key}`, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(60_000) });
      body = await r.text();
    } catch { throw new BufferError('Could not reach Buffer. Check your internet connection.', { unsure: true }); }
    const retryAfter = Number(r.headers.get('retry-after')) || 0;
    if (!r.ok) throw new BufferError(explain(r.status, body, retryAfter), { status: r.status, retryAfter, unsure: r.status >= 500 || r.status === 408 });
    let j; try { j = JSON.parse(body); } catch { /* below */ } if (!j || typeof j !== 'object') throw new BufferError('Buffer sent an answer this app could not read.', { unsure: true });
    const e = j.errors?.[0], code = e?.extensions?.code, status = { UNAUTHENTICATED: 401, UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404, RATE_LIMIT_EXCEEDED: 429 }[code] || 0, wait = Number(e?.extensions?.retryAfterSeconds) || 0;
    // turned down before anything ran; every other error may have done something
    const refused = status || ['BAD_USER_INPUT', 'GRAPHQL_VALIDATION_FAILED', 'GRAPHQL_PARSE_FAILED'].includes(code);
    return { data: j.data, error: e && new BufferError(status && status !== 404 ? explain(status, '', wait) : `Buffer said: ${e.message}`, { status, retryAfter: wait, unsure: !refused }) };
  }
  async gql(query, variables) { const { data, error } = await this.ask(query, variables); if (error) throw error; return data; }

  // the YouTube, TikTok and Instagram channels this key can use
  async channels() {
    const { account } = await this.gql('query { account { organizations { id name } } }');
    const out = [], many = account.organizations.length > 1;
    for (const org of account.organizations) {
      const d = await this.gql('query($input: ChannelsInput!) { channels(input: $input) { id name displayName service type avatar isDisconnected isLocked hasActiveMemberDevice } }', { input: { organizationId: org.id } });
      for (const c of d.channels) if (NETWORKS.includes(c.service)) out.push({ ...c, name: (c.displayName || c.name) + (many ? ` (${org.name})` : ''), orgId: org.id, reminder: c.service === 'instagram' && c.type === 'profile' });
    }
    return out.sort((a, b) => NETWORKS.indexOf(a.service) - NETWORKS.indexOf(b.service));
  }

  send(url, { method, headers = {}, path, start = 0, length = 0, onBytes = () => {} }) {
    return new Promise((resolve, reject) => {
      const lost = () => reject(new BufferError('The connection dropped while sending the video.'));
      const u = new URL(url), req = (u.protocol === 'http:' ? http : https).request(u, { method, headers: { authorization: `Bearer ${this.key}`, 'tus-resumable': '1.0.0', 'content-length': length, ...headers } }, res => {
        let body = ''; res.setEncoding('utf8'); res.on('data', d => { body += d; }); res.on('error', lost); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      });
      req.setTimeout(180_000, () => req.destroy(new Error('timeout'))); req.on('error', lost);
      if (!length) return req.end();
      const file = fs.createReadStream(path, { start, end: start + length - 1 }); let sent = start;
      file.on('data', d => { sent += d.length; onBytes(sent); }); file.on('error', () => { req.destroy(); reject(new BufferError('Could not read the video file.')); }); file.pipe(req);
    });
  }

  // sends a file and returns Buffer's asset: { id, status, video: { width, height, durationMs } }
  async upload(path, name, orgId, onPart = () => {}) {
    const size = fs.statSync(path).size, b64 = s => Buffer.from(s).toString('base64');
    const open = { 'upload-length': size, 'upload-metadata': `filename ${b64(name)},organizationId ${b64(orgId)}` }, url = `${this.uploads}/uploads`, onBytes = n => onPart(n / size);
    const fail = r => { throw new BufferError(explain(r.status, r.body, Number(r.headers['retry-after'])), { status: r.status }); };
    const asset = r => { let a; try { a = JSON.parse(r.body); } catch { /* below */ } if (!a?.id) throw new BufferError('Buffer took the video but did not say where it put it. Try again.'); if (a.status !== 'ready') throw new BufferError('Buffer could not read this video.'); return a; };
    if (size <= ONE_REQUEST) {
      for (let go = 1; ; go++) {
        let r; try { r = await this.send(url, { method: 'POST', headers: { ...open, 'content-type': 'application/offset+octet-stream' }, path, length: size, onBytes }); } catch (e) { if (go === 3) throw e; await wait(this.retryWait * go); continue; }
        if (r.status === 201) return asset(r);
        if (r.status < 500 || go === 3) fail(r);
        await wait(this.retryWait * go);
      }
    }
    const made = await this.send(url, { method: 'POST', headers: open }); if (made.status !== 201 || !made.headers.location) fail(made);
    const to = new URL(made.headers.location, url).href; if (new URL(to).origin !== new URL(url).origin) throw new BufferError('Buffer sent an unexpected upload address, so nothing was sent.');
    for (let at = 0, bad = 0; ;) {
      let r; try { r = await this.send(to, { method: 'PATCH', headers: { 'upload-offset': at, 'content-type': 'application/offset+octet-stream' }, path, start: at, length: Math.min(PART, size - at), onBytes }); } catch (e) { r = { status: 599, error: e }; }
      if (r.status === 200) return asset(r);
      if (r.status === 204) { const to = Number(r.headers['upload-offset']) || at + PART; if (to > at && to < size) { at = to; bad = 0; continue; } } // no progress counts as a failure
      else if (r.status < 500 && r.status !== 409) fail(r);
      if (++bad > 3) throw r.error || new BufferError('The upload kept failing. Try again later.');
      await wait(this.retryWait * bad); // ask how much arrived, then carry on from there
      try { const h = await this.send(to, { method: 'HEAD' }); if (h.headers['upload-offset'] !== undefined) at = Number(h.headers['upload-offset']); } catch { /* try the same part again */ }
    }
  }

  async createPost(input) {
    const { data, error } = await this.ask('mutation($input: CreatePostInput!) { createPost(input: $input) { __typename ... on PostActionSuccess { post { id status } } ... on MutationError { message } } }', { input });
    const got = data?.createPost; if (got?.post?.id) return got.post; // a warning may come along with a post that was made
    if (['InvalidInputError', 'LimitReachedError', 'NotFoundError', 'UnauthorizedError'].includes(got?.__typename)) throw new BufferError(got.message || 'Buffer refused this post without saying why.');
    if (error && !error.unsure) throw error;
    throw new BufferError(got?.message || error?.message || 'Buffer did not say what happened.', { unsure: true });
  }

  // looks up several posts in one request; null means Buffer has no such post
  async posts(ids) {
    const fields = '{ id status dueAt externalLink error { message supportUrl } }', vars = Object.fromEntries(ids.map((id, i) => [`i${i}`, { id }]));
    const { data, error } = await this.ask(`query(${ids.map((_, i) => `$i${i}: PostInput!`).join(', ')}) { ${ids.map((_, i) => `p${i}: post(input: $i${i}) ${fields}`).join(' ')} }`, vars);
    if (!error) return ids.map((_, i) => data[`p${i}`]);
    if (error.status !== 404) throw error;
    if (ids.length === 1) return [null]; // one missing post spoils the whole answer, so ask for each alone
    const out = []; for (const id of ids) out.push((await this.posts([id]))[0]); return out;
  }
}
