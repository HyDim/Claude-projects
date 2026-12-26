import { LABEL, TITLE_MAX, problems, textFor } from '/rules.mjs';

const $ = id => document.getElementById(id), S = { channels: [], videos: [], jobs: [], cover: 0, own: {}, off: new Set(), known: new Set(), current: null, sending: false, taken: [] };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k !== null && k !== undefined)); return e; };
async function call(method, url, body) {
  let r; try { r = await fetch(url, { method, headers: { 'x-post-everywhere': '1', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); } catch { throw new Error('The app has stopped. Start it again, then reload this page.'); }
  const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error), j, { status: r.status }); return j;
}
const clock = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`, when = d => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const warn = m => { $('problem').textContent = m || ''; $('problem').hidden = !m; };
const video = () => S.videos.find(v => v.id === $('pick').value), chosen = () => S.channels.filter(c => !S.off.has(c.id) && usable(c)), usable = c => !c.isDisconnected && !c.isLocked;
// which accounts are ticked is remembered; a second account on the same network starts unticked
function ticks() {
  let m = {}; try { m = JSON.parse(localStorage.ticks || '{}'); } catch { /* start fresh */ } const seen = new Set();
  for (const c of S.channels) { if (!S.known.has(c.id)) { S.known.add(c.id); if (m[c.id] === false || (m[c.id] === undefined && seen.has(c.service))) S.off.add(c.id); } seen.add(c.service); }
}
const keepTicks = () => { try { localStorage.ticks = JSON.stringify(Object.fromEntries(S.channels.map(c => [c.id, !S.off.has(c.id)]))); } catch { /* private window */ } };
const forgetWarning = () => { $('again').hidden = true; S.taken = []; };
const edited = () => { const v = S.videos.find(x => x.id === $('player').dataset.id); return v ? $('title').value !== v.title || $('text').value !== v.text || Object.keys(S.own).length > 0 : !!($('title').value || $('text').value); };
const textOf = c => S.own[c.id] ?? textFor(c.service, $('text').value), mode = () => document.querySelector('[name=when]:checked').value;

async function load(fresh, pick) {
  const s = await call('GET', '/api/state' + (fresh ? '?fresh=1' : '')); Object.assign(S, { channels: s.channels, videos: s.videos, jobs: s.jobs }); ticks(); if (!S.set) { S.set = true; if (!S.jobs.length) document.querySelector('[value=draft]').checked = true; }
  warn(s.problem); $('setup').hidden = s.hasKey; $('booth').hidden = !s.hasKey; $('folder').value = s.folder; $('forget').hidden = s.keyFromEnv;
  const keep = pick || $('pick').value; $('pick').replaceChildren(...(S.videos.length ? S.videos.map(v => el('option', { value: v.id, textContent: v.title ? `${v.title} (${v.name})` : v.name })) : [el('option', { value: '', textContent: 'No videos in this folder yet' })]));
  if (S.videos.some(v => v.id === keep)) $('pick').value = keep; choose(!!pick); draw(); history();
}
function choose(force) {
  const v = video(); $('novideo').hidden = !!v; $('player').hidden = !v; if (!v) { $('player').removeAttribute('src'); return; }
  if ($('player').dataset.id === v.id && !force) return;
  $('player').dataset.id = v.id; $('player').src = '/video/' + v.id; $('title').value = v.title; $('text').value = v.text; S.own = {}; S.cover = 0; S.current = null; $('covertime').textContent = clock(0); $('wrong').textContent = ''; forgetWarning();
}

const STATE = { waiting: 'Waiting', uploading: 'Uploading', sending: 'Publishing', live: 'Live', scheduled: 'Scheduled', draft: 'In your drafts', reminder: 'Finish on your phone', removed: 'Deleted in Buffer', failed: 'Not posted', unsure: 'Check in Buffer' };
function stub(c) {
  const job = S.jobs.find(j => j.id === S.current), t = job?.targets.find(x => x.channelId === c.id);
  if (!usable(c)) return [el('span', { textContent: 'Reconnect in Buffer' })];
  if (!t) return S.off.has(c.id) ? [el('span', { textContent: 'Skipped' })] : [el('span', { textContent: c.reminder ? 'Phone reminder' : 'Ready' }), c.reminder ? el('small', { textContent: c.hasActiveMemberDevice ? 'Personal account' : 'Needs the Buffer app' }) : null].filter(Boolean);
  return [el('span', { textContent: STATE[t.state] }), t.state === 'uploading' ? el('progress', { max: 1, value: job.progress, ariaLabel: 'Upload' }) : null, t.link ? el('a', { href: t.link, target: '_blank', rel: 'noopener', textContent: 'Open' }) : null].filter(Boolean);
}
function draw() {
  const have = S.channels.map(c => c.service), rows = S.channels.map(c => {
    const box = el('input', { type: 'checkbox', checked: !S.off.has(c.id) && usable(c), disabled: !usable(c), onchange: () => { box.checked ? S.off.delete(c.id) : S.off.add(c.id); keepTicks(); S.current = null; forgetWarning(); $('wrong').textContent = ''; stubs(); } });
    const area = el('textarea', { rows: 5, value: textOf(c), ariaLabel: `Text for ${LABEL[c.service]}`, oninput: () => { S.own[c.id] = area.value; forgetWarning(); stubs(); } });
    const more = el('details', {}, el('summary', { textContent: `Change the text for ${LABEL[c.service]}` }), area); area.dataset.channel = c.id;
    const row = el('div', { className: 'ticket ' + c.service }, el('div', { className: 'stubbed' }, el('label', { className: 'who' }, box, el('span', { className: 'net', textContent: LABEL[c.service] }), el('span', { className: 'handle', textContent: c.name })), more), el('div', { className: 'stub' })); row.dataset.id = c.id; row.lastChild.setAttribute('role', 'status'); return row;
  });
  for (const n of Object.keys(LABEL)) if (!have.includes(n)) rows.push(el('div', { className: `ticket off ${n}` }, el('div', { className: 'stubbed' }, el('span', { className: 'net', textContent: LABEL[n] }), el('p', { className: 'hint' }, 'Add it in ', el('a', { href: 'https://publish.buffer.com/channels', target: '_blank', rel: 'noopener', textContent: 'Buffer' }), ', then check the accounts again in Settings.')), el('div', { className: 'stub' }, 'Not connected')));
  $('tickets').replaceChildren(...rows); stubs();
}
function stubs() {
  const job = S.jobs.find(j => j.id === S.current);
  for (const c of S.channels) {
    const row = document.querySelector(`.ticket[data-id="${CSS.escape(c.id)}"]`); if (!row) continue; const t = job?.targets.find(x => x.channelId === c.id), s = row.lastChild, sig = JSON.stringify([t, t?.state === 'uploading' && job.progress, S.off.has(c.id)]);
    if (s.dataset.sig !== sig) { s.dataset.sig = sig; s.replaceChildren(...stub(c)); }
    row.classList.toggle('off', S.off.has(c.id) || !usable(c)); row.classList.toggle('torn', t?.state === 'live'); row.classList.toggle('bad', ['failed', 'unsure'].includes(t?.state));
  }
  for (const a of document.querySelectorAll('.ticket textarea')) { const c = S.channels.find(x => x.id === a.dataset.channel); if (S.own[c.id] === undefined) a.value = textOf(c); }
  const n = $('title').value.length, list = chosen(), k = list.length, m = mode(), names = k === 1 ? LABEL[list[0].service] : `${k} accounts`, running = job?.targets.some(t => ['waiting', 'uploading', 'sending'].includes(t.state));
  $('titlecount').textContent = `${n} / ${TITLE_MAX}`; $('titlecount').classList.toggle('over', n > TITLE_MAX); $('timebox').hidden = m !== 'schedule';
  $('post').textContent = !k ? 'Choose an account' : m === 'draft' ? `Save drafts for ${names}` : m === 'schedule' ? `Schedule for ${names}` : `Post now to ${names}`; $('post').disabled = !k || !video() || S.sending || running;
  if (job) $('wrong').textContent = job.targets.filter(t => t.error).map(t => `${LABEL[t.service]}: ${t.error}`).join(' ');
}
function history() {
  $('nojobs').hidden = S.jobs.length > 0;
  $('jobs').replaceChildren(...S.jobs.map(j => el('li', {}, el('div', {}, el('b', { textContent: j.title || j.name }), el('span', { className: 'hint', textContent: when(j.at) })),
    el('div', {}, ...j.targets.map(t => el('p', { className: 'res' }, `${LABEL[t.service]}: ${STATE[t.state].toLowerCase()}${t.state === 'scheduled' && t.dueAt ? ' for ' + when(t.dueAt) : ''} `, t.link ? el('a', { href: t.link, target: '_blank', rel: 'noopener', textContent: 'Open', ariaLabel: `Open on ${LABEL[t.service]}` }) : null, t.error ? el('span', { className: 'hint', textContent: t.error + ' ' }) : null, t.help ? el('a', { href: t.help, target: '_blank', rel: 'noopener', textContent: 'How to fix it' }) : null))),
    j.targets.some(t => t.state === 'failed') ? el('button', { type: 'button', textContent: 'Try the failed ones again', onclick: async e => { const b = e.target; b.disabled = true; warn(); try { take((await call('POST', '/api/retry', { job: j.id })).job); } catch (x) { if (x.late && confirm('The time you set has passed. Post it publicly right now?')) try { take((await call('POST', '/api/retry', { job: j.id, now: true })).job); } catch (y) { warn(y.message); } else if (!x.late) warn(x.message); } b.disabled = false; } }) : null)));
}
const take = job => { S.jobs = [job, ...S.jobs.filter(j => j.id !== job.id)].sort((a, b) => b.at.localeCompare(a.at)); S.current = job.id; stubs(); history(); watch(); };
let timer; function watch() {
  clearTimeout(timer); const any = list => S.jobs.some(j => j.targets.some(t => list.includes(t.state))), live = any(['waiting', 'uploading', 'sending']); if (!live && !any(['scheduled'])) return;
  timer = setTimeout(async () => { try { S.jobs = (await call('GET', '/api/jobs')).jobs; stubs(); history(); } catch (e) { warn(e.message); return; } watch(); }, live ? 1500 : 20_000);
}
async function post(again) {
  const agreed = again ? S.taken : [], list = chosen(), title = $('title').value, m = mode(), wrong = list.flatMap(c => problems({ service: c.service, title, text: textOf(c) })); forgetWarning(); S.current = null; $('wrong').textContent = wrong.join(' ');
  if (m === 'schedule' && !$('dueat').value) $('wrong').textContent = 'Choose a date and time.'; if ($('wrong').textContent) return stubs();
  S.sending = true; stubs();
  try { take((await call('POST', '/api/post', { video: video().id, title, when: m, dueAt: m === 'schedule' ? new Date($('dueat').value).toISOString() : undefined, coverMs: Math.round(S.cover * 1000), ai: $('ai').checked, privacy: $('privacy').value, again: agreed, targets: list.map(c => ({ channelId: c.id, text: textOf(c) })) })).job); } catch (e) { $('wrong').textContent = e.message; if (e.taken) { S.taken = [...agreed, ...e.taken]; $('again').hidden = false; } }
  S.sending = false; stubs();
}

// Enter in a text box must never post
$('form').addEventListener('submit', e => e.preventDefault()); $('post').onclick = () => post(false); $('again').onclick = () => post(true);
$('form').addEventListener('input', e => { if (e.target.closest('.ticket')) return; if (e.target.id !== 'pick' && e.target.id !== 'file') { forgetWarning(); if (!S.current) $('wrong').textContent = ''; } stubs(); }); $('pick').onchange = () => { choose(); draw(); };
$('setcover').onclick = () => { S.cover = $('player').currentTime || 0; $('covertime').textContent = clock(S.cover); };
$('keyform').addEventListener('submit', async e => { e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true; try { await call('POST', '/api/key', { key: $('key').value }); $('key').value = ''; await load(); } catch (x) { warn(x.message); } b.disabled = false; });
$('folderform').addEventListener('submit', async e => { e.preventDefault(); try { await call('POST', '/api/folder', { folder: $('folder').value }); await load(); } catch (x) { warn(x.message); } });
$('refresh').onclick = () => load(true).catch(e => warn(e.message)); $('forget').onclick = async () => { if (confirm('Remove the Buffer key from this computer? You can paste it again later.')) { await call('POST', '/api/forget'); await load(); } };
$('file').onchange = () => {
  const f = $('file').files[0]; if (!f) return; const x = new XMLHttpRequest(); x.open('PUT', '/api/file?name=' + encodeURIComponent(f.name)); x.setRequestHeader('x-post-everywhere', '1');
  x.upload.onprogress = e => { $('adding').textContent = `Adding ${f.name}: ${Math.round(e.loaded / e.total * 100)}%`; }; x.onerror = () => { $('adding').textContent = 'The video could not be added.'; };
  x.onload = async () => { let r = {}; try { r = JSON.parse(x.responseText); } catch { /* below */ } $('adding').textContent = x.status === 200 ? '' : r.error || 'The video could not be added.'; if (x.status === 200) { const busy = edited(); await load(false, busy ? null : r.id); if (busy) $('adding').textContent = `${f.name} is in the list. Choose it when you're done with this one.`; } }; x.send(f); $('file').value = '';
};
load().then(watch).catch(e => warn(e.message));
