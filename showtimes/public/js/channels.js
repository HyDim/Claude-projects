import { h, fill, api, icon, mark, session, act, toast, confirm, go, ago, when } from './ui.js';
import { SERVICES } from './rules.js';
import { loadState } from './app.js';

const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];

export async function channels(main, { query }) {
  const box = h('div', { class: 'channels' });
  main.append(box);
  if (query.get('connected')) toast(`${query.get('connected')} is connected.`);
  if (query.get('problem')) toast(query.get('problem'), { bad: true });
  if (query.size) history.replaceState(null, '', '#/channels');
  const again = async () => { await loadState(); draw(); };

  function draw() {
    const s = session.state;
    const has = (kind) => s.connections.filter((c) => c.kind === kind);
    fill(box, 
      s.channels.length > 0 && h('section', null, h('h1', null, 'Channels'), h('div', { class: 'channel-list' }, s.channels.map(one))),
      h('section', { class: 'connect' }, h(s.channels.length ? 'h2' : 'h1', null, 'Connections'),
        h('p', { class: 'lead' }, s.channels.length ? 'Each platform can be connected directly, through Buffer, or both.' : 'Start with Buffer: one key brings over all three channels and everything you have queued. Then connect the platforms directly, one at a time.'),
        connector('buffer', 'Buffer', 'Posts to TikTok, and works as a fallback for the others', has('buffer'), bufferForm()),
        connector('youtube', 'YouTube', 'Direct posting, custom thumbnails and live numbers', has('youtube'), oauthForm('youtube')),
        connector('instagram', 'Instagram', 'Direct posting, custom covers and live numbers', has('instagram'), instagramForm()),
        connector('tiktok', 'TikTok numbers', 'Live views and followers. Posting stays with Buffer', has('tiktok'), oauthForm('tiktok'))),
      aiAccess(), settings());
  }

  function one(c) {
    const patch = (body, done) => async () => { try { await api('PATCH', `/api/channels/${c.id}`, body); if (done) toast(done); } catch (e) { toast(e.message, { bad: true }); } await again(); };
    const choose = (key, label, routes, value) => (routes.length > 1 ? h('label', null, label, h('select', { onchange: (e) => patch({ [key]: e.target.value }, 'Saved.')() }, routes.map((r) => h('option', { value: r, selected: r === value }, { buffer: 'Buffer', direct: 'Direct', none: 'Nothing yet' }[r]))))
      : h('p', { class: 'route' }, h('span', null, label), h('b', null, { buffer: 'Buffer', direct: 'Direct', none: 'Not connected' }[value])));
    const rows = h('ul', { class: 'slots' });
    const slots = structuredClone(c.slots);
    const store = async () => { await api('PATCH', `/api/channels/${c.id}`, { slots }).then(() => toast('Posting times saved.'), (e) => toast(e.message, { bad: true })); await again(); };
    slots.forEach((slot, i) => rows.append(h('li', null,
      h('input', { type: 'time', value: slot.time, required: true, 'aria-label': 'Posting time', onchange: (e) => { if (e.target.value) { slot.time = e.target.value; store(); } } }),
      h('span', { class: 'days', role: 'group', 'aria-label': `Days for ${slot.time}` }, DAYS.map(([d, l]) => h('button', { 'aria-pressed': String(slot.days.includes(d)), onclick: () => { slot.days = slot.days.includes(d) ? slot.days.filter((x) => x !== d) : [...slot.days, d]; if (!slot.days.length) slots.splice(i, 1); store(); } }, l))),
      h('button', { class: 'quiet', 'aria-label': `Remove ${slot.time}`, onclick: () => { slots.splice(i, 1); store(); } }, icon('close')))));
    const adding = h('input', { type: 'time', value: '12:00', 'aria-label': 'New posting time' });
    return h('article', { class: `channel${c.paused ? ' channel-paused' : ''}` },
      h('header', null, mark(c.service), h('h2', null, c.name), h('span', { class: 'hint' }, SERVICES[c.service].name), h('button', { class: 'push', onclick: patch({ paused: !c.paused }, c.paused ? 'Posting again.' : 'Paused. Nothing new goes out until you resume.') }, icon(c.paused ? 'play' : 'pause'), c.paused ? 'Resume' : 'Pause')),
      c.error && h('p', { class: 'problem' }, c.error),
      ...unsure(c),
      h('div', { class: 'routes' }, choose('publishVia', 'Posts through', c.publishVia === 'none' && c.routes.publish.length ? ['none', ...c.routes.publish] : c.routes.publish, c.publishVia), choose('statsVia', 'Numbers from', c.routes.stats, c.statsVia)),
      h('h3', null, 'Posting times'), slots.length ? rows : h('p', { class: 'hint' }, 'Add the times you usually post. “Next free slot” then fills them in order.'),
      h('div', { class: 'row' }, adding, h('button', { onclick: () => { if (!adding.value) return; slots.push({ time: adding.value, days: [0, 1, 2, 3, 4, 5, 6] }); store(); } }, icon('plus'), 'Add time'), c.nextSlot && h('span', { class: 'hint' }, `Next free: ${when(c.nextSlot)}`)),
      !c.routes.publish.length && !c.routes.stats.length && h('button', { class: 'link', onclick: async () => { if (await confirm('Remove this channel?', 'Its posts and saved numbers are deleted from Showtimes. Nothing changes on the platform.', 'Remove channel')) { try { await api('DELETE', `/api/channels/${c.id}`); } catch (e) { toast(e.message, { bad: true }); } await again(); } } }, 'Remove channel'));
  }

  /** A newly connected account whose name did not match the channel already here. */
  function unsure(c) {
    if (c.publishVia !== 'none' || !c.routes.publish.length) return [];
    const direct = c.routes.stats.includes('direct');
    const others = session.state.channels.filter((o) => o.id !== c.id && o.service === c.service && !o.routes.stats.includes(direct ? 'direct' : 'buffer'));
    return others.map((o) => h('p', { class: 'note' }, `Is this the same account as ${o.name}? Nothing is posted here until you decide, so no video goes out twice. If it is a different account, choose how it posts below. `,
      h('button', { onclick: (e) => act(e.currentTarget, async () => { await api('POST', `/api/channels/${c.id}/merge`, { into: o.id }); toast('Joined into one channel.'); await again(); }) }, 'Same account')));
  }

  function connector(kind, name, what, on, content) {
    return h('details', { class: 'connector', open: !on.length && kind === 'buffer' && !session.state.channels.length },
      h('summary', null, mark(kind, false), h('span', null, h('b', null, name), h('small', null, what)), h('span', { class: `state push${on.some((c) => c.error) ? ' state-bad' : ''}` }, on.length ? [icon(on.some((c) => c.error) ? 'alert' : 'check'), on.some((c) => c.error) ? 'Needs reconnecting' : 'Connected'] : 'Not connected')),
      h('div', { class: 'stack' },
        on.map((c) => h('p', { class: 'row' }, h('b', null, c.name), c.handle, h('button', { class: 'quiet-danger push', onclick: async (e) => { const b = e.currentTarget; if (await confirm(`Disconnect ${c.name}?`, 'Your posts and saved numbers stay in Showtimes.', 'Disconnect')) act(b, async () => { await api('DELETE', `/api/connections/${kind}/${c.account}`); await again(); }); } }, 'Disconnect'))),
        content));
  }
  const steps = (...items) => h('ol', { class: 'steps' }, items.map((i) => h('li', null, i)));
  const ext = (href, text) => h('a', { href, target: '_blank', rel: 'noreferrer' }, text);
  const copyable = (text) => h('span', { class: 'copyable' }, h('code', null, text), h('button', { class: 'quiet', 'aria-label': 'Copy', onclick: () => navigator.clipboard.writeText(text).then(() => toast('Copied.'), () => toast('Select the text and copy it by hand.')) }, icon('copy')));

  function secretForm(label, submit) {
    const input = h('input', { type: 'password', autocomplete: 'off', required: true, spellcheck: 'false' });
    const b = h('button', { class: 'primary' }, 'Connect');
    return h('form', { class: 'row grow', onsubmit: (e) => { e.preventDefault(); act(b, () => submit(input.value)); } }, h('label', null, label, input), b);
  }
  const bufferForm = () => [
    steps(h('span', null, 'Open ', ext('https://publish.buffer.com/settings/api', 'Buffer, Settings, API'), ' and create a key. Tick every permission, including assets and insights.'), 'Paste it here. Everything already scheduled in Buffer appears in your schedule.'),
    secretForm('Buffer API key', async (key) => { const r = await api('POST', '/api/connect/buffer', { key }); toast(`${r.channels} channels connected, ${r.imported} queued posts brought over.`); await again(); }),
  ];
  const instagramForm = () => [
    !session.state.canReachInstagram && h('p', { class: 'note' }, 'Instagram collects each video from this app over the internet, so direct posting needs a public https address (PUBLIC_URL, see the README). Without one, numbers work directly and posting stays with Buffer.'),
    steps('Your Instagram account must be a business or creator account.', h('span', null, 'At ', ext('https://developers.facebook.com/apps', 'developers.facebook.com'), ', create an app and add Instagram with “API setup with Instagram login”.'), 'Add your account there, allow basic, content publishing, comments and insights, and generate a token.', 'Paste the token here. Showtimes keeps it renewed. No app review is needed for your own account.'),
    secretForm('Instagram access token', async (token) => { const r = await api('POST', '/api/connect/instagram', { token }); toast(`${r.name} is connected.`); await again(); }),
  ];
  function oauthForm(service) {
    const s = session.state;
    const id = h('input', { required: true, autocomplete: 'off', spellcheck: 'false' });
    const secret = h('input', { type: 'password', required: true, autocomplete: 'off' });
    const b = h('button', { class: s.apps[service] ? '' : 'primary' }, 'Save and sign in');
    const form = h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); act(b, async () => { await api('PUT', `/api/apps/${service}`, { clientId: id.value, clientSecret: secret.value }); location.href = `/oauth/${service}/start`; }); } },
      h('div', { class: 'fields' }, h('label', null, service === 'youtube' ? 'Client ID' : 'Client key', id), h('label', null, 'Client secret', secret)), h('div', null, b));
    const guide = service === 'youtube' ? steps(
      h('span', null, 'In ', ext('https://console.cloud.google.com/', 'Google Cloud'), ', create a project and turn on “YouTube Data API v3” and “YouTube Analytics API”.'),
      'Under Google Auth Platform, choose the Personal audience if it is offered. Otherwise choose External and press Publish app, or Google signs you out every 7 days.',
      h('span', null, 'Create an OAuth client of type Web application with this redirect address: ', copyable(s.redirects.youtube)),
      'Paste the client ID and secret here and sign in. Google may warn that the app is not verified. It is your own app, so continue.')
      : steps(
        h('span', null, 'At ', ext('https://developers.tiktok.com/apps', 'developers.tiktok.com'), ', create an app, then a Sandbox for it, and add your TikTok account as a target user.'),
        h('span', null, 'Add Login Kit with this redirect address: ', copyable(s.redirects.tiktok)),
        'Add the scopes user.info.basic, user.info.stats and video.list.',
        'Paste the sandbox client key and secret here and sign in. TikTok does not say whether a sandbox may read video numbers. If it refuses, set “Numbers from” to Buffer.');
    return [s.apps[service] && h('p', null, h('a', { class: 'button primary', href: `/oauth/${service}/start` }, s.connections.some((c) => c.kind === service) ? 'Sign in again' : 'Sign in')), s.apps[service] ? h('details', { class: 'inner' }, h('summary', null, 'Setup steps and keys'), h('div', { class: 'stack' }, guide, form)) : [guide, form]];
  }

  let newKey = null;
  function aiAccess() {
    const { url, keys, needsKey } = session.state.ai;
    const token = newKey ?? (needsKey ? 'YOUR_KEY' : null);
    const name = h('input', { required: true, maxlength: 80, placeholder: 'Claude on my laptop' });
    const make = h('button', null, 'Create key');
    return h('section', { class: 'ai', id: 'ai' }, h('h2', null, 'AI access'),
      h('p', { class: 'lead' }, 'Claude and other AI tools can do everything here through MCP: schedule and change posts, set thumbnails, read numbers, save ideas.'),
      h('h3', null, 'Claude Code'), copyable(`claude mcp add --transport http --scope user showtimes ${url}${token ? ` --header "Authorization: Bearer ${token}"` : ''}`),
      h('p', { class: 'hint' }, 'Run it once in a terminal, then ask Claude to “check my schedule in Showtimes”. Other apps that support MCP need only the address and the header.'),
      h('h3', null, 'Scripts and other tools'), copyable(`curl ${token ? `-H "Authorization: Bearer ${token}" ` : ''}${url.replace(/mcp$/, 'api/tools')}`),
      h('p', { class: 'hint' }, 'Lists every tool and what it accepts. POST JSON to /api/tools/<name> to use one.'),
      needsKey && h('div', { class: 'stack' }, h('h3', null, 'Keys'),
        newKey && h('p', { class: 'note' }, 'Your new key is filled in above. Copy it now, because it is not shown again.'),
        keys.length > 0 && h('ul', { class: 'keys' }, keys.map((k) => h('li', { class: 'row' }, h('b', null, k.name), h('span', { class: 'hint' }, k.usedAt ? `Last used ${ago(k.usedAt)}` : 'Not used yet'), h('button', { class: 'quiet-danger push', onclick: async (e) => { const b = e.currentTarget; if (await confirm(`Delete the key “${k.name}”?`, 'Whatever uses it loses access straight away.', 'Delete key')) act(b, async () => { await api('DELETE', `/api/keys/${k.id}`); newKey = null; await again(); }); } }, 'Delete')))),
        h('form', { class: 'row grow', onsubmit: (e) => { e.preventDefault(); act(make, async () => { newKey = (await api('POST', '/api/keys', { name: name.value })).key; await again(); }); } }, h('label', null, 'Name for a new key', name), make)));
  }

  function settings() {
    const s = session.state;
    const save = (body) => api('PATCH', '/api/settings', body).then(() => { toast('Saved.'); return again(); }, (e) => { toast(e.message, { bad: true }); draw(); });
    const zones = Intl.supportedValuesOf('timeZone');
    if (!zones.includes(s.timeZone)) zones.unshift(s.timeZone);
    const pick = (value, items, fn) => h('select', { onchange: (e) => fn(e.target.value) }, items.map(([v, l]) => h('option', { value: v, selected: String(v) === String(value) }, l)));
    return h('section', { class: 'settings' }, h('h2', null, 'Settings'), h('div', { class: 'fields' },
      h('label', null, 'Time zone', pick(s.timeZone, zones.map((z) => [z, z.replaceAll('_', ' ')]), (v) => save({ timeZone: v })), h('small', null, 'Posting times follow this, wherever you are.')),
      h('label', null, 'Hand posts over early', pick(s.settings.handoverHours, [[0, 'At posting time'], [6, '6 hours before'], [24, '1 day before'], [72, '3 days before'], [168, '1 week before']], (v) => save({ handoverHours: Number(v) })), h('small', null, 'YouTube and Buffer hold the post and release it on time, even if Showtimes is off by then.')),
      h('label', null, 'Read numbers by itself', pick(s.settings.statsEveryHours, [[1, 'Every hour'], [3, 'Every 3 hours'], [6, 'Every 6 hours'], [12, 'Every 12 hours'], [24, 'Once a day']], (v) => save({ statsEveryHours: Number(v) })), h('small', null, 'These readings draw the growth chart. Refresh in Analytics works any time.'))));
  }
  draw();
  return {};
}
