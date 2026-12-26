import { UserError } from './errors.js';

// Model Context Protocol over HTTP. No sessions: every request stands on its own.
// Serves the 2026-07-28 revision and the older ones that open with an "initialize" handshake.
const MODERN = '2026-07-28';
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26'];
const META = 'io.modelcontextprotocol/';
const SERVER = { name: 'showtimes', title: 'Showtimes', version: '1.0.0' };
const PATIENCE = 8000;

class RpcError extends Error {
  constructor(code, message, { status = 200, data } = {}) { super(message); Object.assign(this, { code, status, data }); }
}

export function mcp(ctx) {
  const info = { capabilities: { tools: {} }, instructions: ctx.tools.guide };

  async function callTool(params) {
    if (!ctx.tools.has(params.name)) throw new RpcError(-32602, `Unknown tool: ${params.name}`);
    try {
      const out = await ctx.tools.call(params.name, params.arguments ?? {});
      return { content: [{ type: 'text', text: JSON.stringify(out) }], isError: false };
    } catch (e) {
      // The model can read these and correct itself.
      if (!(e instanceof UserError) && !e.kind) ctx.log(e);
      return { content: [{ type: 'text', text: e instanceof UserError || e.kind ? e.message : 'Something went wrong inside Showtimes.' }], isError: true };
    }
  }

  function legacy(req, { method, params = {} }) {
    const version = req.headers['mcp-protocol-version'];
    if (method !== 'initialize' && version && !LEGACY.includes(version)) throw new RpcError(-32022, 'Unsupported protocol version', { status: 400, data: { supported: [MODERN, ...LEGACY], requested: version } });
    if (method === 'initialize') return { protocolVersion: LEGACY.includes(params.protocolVersion) ? params.protocolVersion : LEGACY[0], serverInfo: SERVER, ...info };
    if (method === 'ping') return {};
    if (method === 'tools/list') return { tools: ctx.tools.list };
    if (method === 'tools/call') return callTool(params);
    throw new RpcError(-32601, `Method not found: ${method}`);
  }

  async function modern(req, { method, params = {} }) {
    const meta = params._meta ?? {};
    const version = meta[`${META}protocolVersion`];
    const mirror = (name, want) => {
      let got = req.headers[name.toLowerCase()];
      const coded = /^=\?base64\?(.*)\?=$/.exec(got ?? '');
      if (coded) got = Buffer.from(coded[1], 'base64').toString('utf8');
      if (got !== want) throw new RpcError(-32020, `Header mismatch: ${name} is ${got === undefined ? 'missing' : `"${got}"`}, the body says "${want}"`, { status: 400 });
    };
    if (typeof version !== 'string') throw new RpcError(-32602, `Missing _meta["${META}protocolVersion"]`, { status: 400 });
    mirror('MCP-Protocol-Version', version);
    if (version !== MODERN) throw new RpcError(-32022, 'Unsupported protocol version', { status: 400, data: { supported: [MODERN, ...LEGACY], requested: version } });
    mirror('Mcp-Method', method);
    if (!meta[`${META}clientCapabilities`]) throw new RpcError(-32602, `Missing _meta["${META}clientCapabilities"]`, { status: 400 });
    const done = (result) => ({ resultType: 'complete', ...result, _meta: { [`${META}serverInfo`]: SERVER } });
    if (method === 'server/discover') return done({ supportedVersions: [MODERN, ...LEGACY], ...info, ttlMs: 300000, cacheScope: 'private' });
    if (method === 'tools/list') return done({ tools: ctx.tools.list, ttlMs: 300000, cacheScope: 'private' });
    if (method === 'tools/call') { mirror('Mcp-Name', params.name); return done(await callTool(params)); }
    throw new RpcError(-32601, `Method not found: ${method}`, { status: 404 });
  }

  return async function handle(req, res, body, headers) {
    const json = (status, message) => {
      res.writeHead(status, { ...headers, 'Cache-Control': 'no-store', ...(message ? { 'Content-Type': 'application/json; charset=utf-8' } : {}) });
      res.end(message && JSON.stringify(message));
    };
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return json(405); }
    let msg;
    try { msg = await body(); } catch (e) { return json(e.status ?? 400, { jsonrpc: '2.0', error: { code: -32700, message: e.message } }); }
    if (msg.jsonrpc !== '2.0' || typeof msg.method !== 'string' || (msg.params !== undefined && (typeof msg.params !== 'object' || !msg.params))) return json(400, { jsonrpc: '2.0', error: { code: -32600, message: 'Send one JSON-RPC 2.0 request.' } });
    if (msg.id === undefined) return json(202);

    const isModern = req.headers['mcp-protocol-version'] === MODERN || msg.method === 'server/discover' || msg.params?._meta?.[`${META}protocolVersion`] !== undefined;
    // Bringing in a big video can take a while. Clients give up on silence, so switch to a stream and keep it warm.
    let beat;
    const slow = setTimeout(() => {
      res.writeHead(200, { ...headers, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      res.write(':\n\n');
      beat = setInterval(() => res.write(':\n\n'), PATIENCE);
    }, PATIENCE);
    let status = 200, answer;
    try {
      answer = { jsonrpc: '2.0', id: msg.id, result: await (isModern ? modern : legacy)(req, msg) };
    } catch (e) {
      if (!(e instanceof RpcError)) ctx.log(e);
      status = e.status ?? 200;
      answer = { jsonrpc: '2.0', id: msg.id, error: e instanceof RpcError ? { code: e.code, message: e.message, ...(e.data ? { data: e.data } : {}) } : { code: -32603, message: 'Something went wrong inside Showtimes.' } };
    } finally { clearTimeout(slow); clearInterval(beat); }
    if (res.headersSent) res.end(`event: message\ndata: ${JSON.stringify(answer)}\n\n`);
    else json(status, answer);
  };
}
