// A stand-in for Buffer that follows its documentation. Nothing here reaches the internet.
import http from 'node:http';
import crypto from 'node:crypto';

export async function mockBuffer(o = {}) {
  const m = { key: 'test-key-123', posts: [], assets: {}, uploads: {}, log: [], sendAfter: 2, fail: {}, dropParts: 0, channels: [
    { id: 'c-ig', name: 'the.money.fair', displayName: null, service: 'instagram', type: 'business' }, { id: 'c-yt', name: 'The Money Fair', displayName: 'The Money Fair', service: 'youtube', type: 'channel' },
    { id: 'c-tt', name: 'themoneyfair', displayName: null, service: 'tiktok', type: 'business' }, { id: 'c-x', name: 'other', displayName: null, service: 'twitter', type: 'profile' }].map(c => ({ avatar: '', isDisconnected: false, isLocked: false, hasActiveMemberDevice: true, ...c })), ...o };
  const read = req => new Promise(ok => { const a = []; req.on('data', d => a.push(d)); req.on('end', () => ok(Buffer.concat(a))); });
  const finish = (name, buf) => { const id = 'asset' + (Object.keys(m.assets).length + 1); m.assets[id] = { name, size: buf.length, sha: crypto.createHash('sha256').update(buf).digest('hex') }; return { id, type: 'video', mimeType: 'video/mp4', size: buf.length, status: 'ready', video: { width: 1080, height: 1920, durationMs: 34000 } }; };
  const server = http.createServer(async (req, res) => {
    const body = await read(req), json = (s, j, h = {}) => res.writeHead(s, { 'content-type': 'application/json', ...h }).end(JSON.stringify(j)); m.log.push(`${req.method} ${req.url}`);
    if (req.headers.authorization !== `Bearer ${m.key}`) return json(401, { error: 'Unauthorized' });
    if (req.url.startsWith('/uploads')) {
      if (m.noUpload) return json(403, { error: 'Missing scope assets:write' });
      const meta = Object.fromEntries((req.headers['upload-metadata'] || '').split(',').filter(Boolean).map(p => { const [k, v] = p.split(' '); return [k, Buffer.from(v, 'base64').toString()]; }));
      if (req.method === 'POST') {
        if (req.headers['tus-resumable'] !== '1.0.0' || !meta.filename || meta.organizationId !== 'org1') return json(400, { error: 'Bad upload headers' }); const size = +req.headers['upload-length'];
        if (body.length > 100e6) return json(413, { error: 'Too large' }); if (body.length === size) return json(201, finish(meta.filename, body));
        const id = String(Object.keys(m.uploads).length + 1); m.uploads[id] = { size, name: meta.filename, buf: [body], at: body.length }; return res.writeHead(201, { location: `/uploads/${id}`, 'upload-offset': body.length }).end();
      }
      const u = m.uploads[req.url.split('/')[2]]; if (!u) return json(404, { error: 'No such upload' }); if (req.method === 'HEAD') return res.writeHead(200, { 'upload-offset': u.at, 'upload-length': u.size }).end();
      if (!body.length) return res.writeHead(204, { 'upload-offset': u.at }).end();
      if (m.dropParts-- > 0) return req.socket.destroy(); if (+req.headers['upload-offset'] !== u.at) return json(409, { error: 'Wrong offset' });
      u.buf.push(body); u.at += body.length; if (u.at === u.size && m.loseLast) return req.socket.destroy(); return u.at === u.size ? json(200, finish(u.name, Buffer.concat(u.buf))) : res.writeHead(204, { 'upload-offset': u.at }).end();
    }
    const { query, variables: v } = JSON.parse(body);
    if (query.includes('organizations')) return json(200, { data: { account: { organizations: [{ id: 'org1', name: 'Mine' }] } } });
    if (query.includes('channels(')) return json(200, { data: { channels: m.channels } });
    if (query.includes('createPost')) {
      const i = v.input, ch = m.channels.find(c => c.id === i.channelId), f = m.fail[ch.service];
      if (f === 'refuse') return json(200, { data: { createPost: { __typename: 'InvalidInputError', message: 'Video is too long for this account.' } } });
      const made = () => { const p = { id: 'p' + (m.posts.length + 1), input: i, service: ch.service, status: 'sent', asked: 0 }; m.posts.push(p); return p; };
      if (f === 'unexpected') { made(); return json(200, { data: null, errors: [{ message: 'Something went wrong', extensions: { code: 'UNEXPECTED' } }] }); }
      if (f === 'proxy' || f === 'typed') { made(); return json(200, { data: { createPost: { __typename: f === 'proxy' ? 'RestProxyError' : 'UnexpectedError', message: 'Hm' } } }); }
      if (f === 'warning') return json(200, { data: { createPost: { __typename: 'PostActionSuccess', post: { id: made().id, status: 'sending' } } }, errors: [{ message: 'A warning', extensions: { code: 'UNEXPECTED' } }] });
      if (f === 'hang') { m.posts.push({ id: 'p' + (m.posts.length + 1), input: i, status: 'sending', asked: 0 }); return req.socket.destroy(); }
      if (!m.assets[i.assets[0].video.id]) return json(200, { data: { createPost: { __typename: 'InvalidInputError', message: 'Asset not found.' } } });
      const p = { id: 'p' + (m.posts.length + 1), input: i, service: ch.service, status: i.saveToDraft ? 'draft' : i.mode === 'shareNow' ? 'sending' : 'scheduled', asked: 0 }; m.posts.push(p); return json(200, { data: { createPost: { __typename: 'PostActionSuccess', post: { id: p.id, status: p.status } } } });
    }
    if (query.includes('post(input')) {
      if (m.limited) return json(429, { error: 'Too many' }, { 'retry-after': '2592000' }); if (m.sick) return json(200, { data: null, errors: [{ message: 'Oops', extensions: { code: 'UNEXPECTED' } }] });
      const data = {}; for (const [k, { id }] of Object.entries(v)) {
        const p = m.posts.find(x => x.id === id); if (!p) return json(200, { data: null, errors: [{ message: 'Post not found', extensions: { code: 'NOT_FOUND' } }] });
        if (!['draft', 'error', 'sent'].includes(p.status) && !(p.input.mode === 'customScheduled' && Date.parse(p.dueAt || p.input.dueAt) > Date.now()) && ++p.asked >= m.sendAfter) p.status = m.fail[p.service] === 'later' ? 'error' : 'sent';
        data[k.replace('i', 'p')] = { id, status: p.status, dueAt: p.dueAt || p.input.dueAt || null, externalLink: p.status === 'sent' ? `https://example.com/${p.service}/${id}` : null, error: p.status === 'error' ? { message: 'TikTok could not process this video.', supportUrl: 'https://support.buffer.com/' } : null };
      } return json(200, { data });
    }
    json(400, { error: 'Unknown query' });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); m.url = `http://127.0.0.1:${server.address().port}`; m.close = () => { server.closeAllConnections(); server.close(); }; return m;
}
