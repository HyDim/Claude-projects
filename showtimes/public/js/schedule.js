import { h, fill, api, icon, mark, session, channel, tz, time, keyDate, cover, STATUS, toast, go } from './ui.js';
import { dayKey, addDays, weekdayOf, zonedToUtc, clockKey } from './time.js';
import { openPost } from './post.js';

const remember = { view: localStorage.getItem('view') || (innerWidth < 760 ? 'list' : 'week'), off: new Set() };
const weekStart = (key) => addDays(key, -((weekdayOf(key) + 6) % 7));
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
/** The week board starts today, so what is coming is always in view. Other weeks are whole steps from there. */
const boardStart = (key) => { const today = dayKey(Date.now(), tz()); return addDays(today, Math.floor(daysBetween(today, key) / 7) * 7); };

export async function schedule(main, { query }) {
  let anchor = /^\d{4}-\d\d-\d\d$/.test(query.get('day') ?? '') ? query.get('day') : dayKey(Date.now(), tz());
  let posts = [];
  const body = h('div', { class: 'board-wrap' });
  const title = h('h1', { class: 'period' });
  const attention = h('div');

  const range = () => {
    if (remember.view === 'month') { const first = `${anchor.slice(0, 7)}-01`; const from = weekStart(first); const last = addDays(`${addDays(first, 31).slice(0, 7)}-01`, -1); return [from, addDays(weekStart(last), 6)]; }
    if (remember.view === 'list') return [anchor, addDays(anchor, 30)];
    const from = boardStart(anchor);
    return [from, addDays(from, 6)];
  };
  const step = (n) => {
    if (remember.view === 'month') anchor = n > 0 ? `${addDays(`${anchor.slice(0, 7)}-01`, 31).slice(0, 7)}-01` : `${addDays(`${anchor.slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
    else anchor = addDays(anchor, n * (remember.view === 'list' ? 30 : 7));
    load();
  };

  async function load() {
    const [from, to] = range();
    const [a, b] = await Promise.all([
      api('GET', `/api/posts?from=${zonedToUtc(from, '00:00', tz())}&to=${zonedToUtc(addDays(to, 1), '00:00', tz())}`),
      session.state.attention ? api('GET', '/api/posts?view=attention') : { posts: [] },
    ]);
    posts = a.posts;
    draw(from, to);
    fill(attention, (b.posts.length ? [needsYou(b.posts, load)] : []));
  }

  function draw(from, to) {
    title.textContent = remember.view === 'month' ? keyDate(anchor, { month: 'long', year: 'numeric' })
      : new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', day: 'numeric', month: 'long' }).formatRange(Date.parse(from), Date.parse(to));
    const days = [];
    for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
    const shows = grouped(posts);
    fill(body, { week: () => week(days, shows, load), month: () => month(days, shows, anchor, load), list: () => list(days, shows, load) }[remember.view]());
    // On narrow screens the week scrolls sideways; start at today.
    const today = body.querySelector('.day-today');
    const board = body.querySelector('.board');
    if (today && board && board.scrollWidth > board.clientWidth) board.scrollLeft = today.offsetLeft - 16;
  }

  const views = h('div', { class: 'segmented', role: 'group', 'aria-label': 'View' }, [['week', 'Week'], ['month', 'Month'], ['list', 'List']].map(([id, label]) => h('button', {
    'aria-pressed': String(remember.view === id),
    onclick: (e) => { remember.view = id; localStorage.setItem('view', id); views.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.target))); load(); },
  }, label)));

  main.append(
    attention,
    h('div', { class: 'bar' },
      title,
      h('div', { class: 'row' }, h('button', { class: 'square', 'aria-label': 'Earlier', onclick: () => step(-1) }, icon('left')), h('button', { onclick: () => { anchor = dayKey(Date.now(), tz()); load(); } }, 'Today'), h('button', { class: 'square', 'aria-label': 'Later', onclick: () => step(1) }, icon('right'))),
      h('div', { class: 'row push' },
        session.state.channels.length > 1 && h('div', { class: 'row filters', role: 'group', 'aria-label': 'Channels shown' }, session.state.channels.map((c) => h('button', {
          class: 'chip', 'aria-pressed': String(!remember.off.has(c.id)), title: c.name,
          onclick: (e) => { remember.off[remember.off.has(c.id) ? 'delete' : 'add'](c.id); e.currentTarget.setAttribute('aria-pressed', String(!remember.off.has(c.id))); draw(...range()); },
        }, mark(c.service)))),
        views)),
    body);
  if (!session.state.channels.length) {
    fill(body, h('div', { class: 'empty' }, h('h2', null, 'Connect a channel to start'), h('p', null, 'The quickest way in is your Buffer key. It brings over your three channels and everything already queued.'), h('a', { class: 'button primary', href: '#/channels' }, 'Open Channels')));
    title.textContent = 'Schedule';
    return {};
  }
  await load();
  return { refresh: () => { if (!document.querySelector('.dragging')) return load(); return undefined; } };
}

/** One poster per post per day, carrying a line for every channel. */
function grouped(posts) {
  const out = new Map();
  for (const p of posts) {
    for (const t of p.targets) {
      if (t.status === 'draft' || remember.off.has(t.channelId)) continue;
      const at = t.publishedAt ?? t.dueAt;
      const day = dayKey(at, tz());
      const key = `${day}|${p.id}`;
      if (!out.has(key)) out.set(key, { day, post: p, targets: [], at });
      const g = out.get(key);
      g.targets.push({ ...t, at });
      g.at = Math.min(g.at, at);
    }
  }
  const all = [...out.values()].sort((a, b) => a.at - b.at);
  for (const g of all) g.targets.sort((a, b) => a.at - b.at);
  return all;
}
export const titleOf = (p) => p.targets.find((t) => t.options.title)?.options.title || (p.caption || p.targets.find((t) => t.caption)?.caption || '').split('\n')[0] || 'No caption yet';
const movable = (t) => (t.status === 'scheduled' || t.status === 'handed_off') && t.dueAt > Date.now() + 60000;

function poster(show, reload) {
  const canMove = show.targets.some(movable);
  const bad = show.targets.some((t) => t.status === 'failed');
  return h('button', {
    class: `poster${bad ? ' poster-bad' : ''}${show.targets.every((t) => t.status === 'published') ? ' poster-done' : ''}`, draggable: canMove ? 'true' : null,
    onclick: () => openPost(show.post.id, reload),
    ondragstart: (e) => { e.dataTransfer.setData('text/plain', JSON.stringify({ post: show.post.id, day: show.day })); e.dataTransfer.effectAllowed = 'move'; e.currentTarget.classList.add('dragging'); },
    ondragend: (e) => e.currentTarget.classList.remove('dragging'),
  },
  cover(show.post.cover),
  h('span', { class: 'poster-title' }, titleOf(show.post)),
  h('span', { class: 'lines' }, show.targets.map((t) => h('span', { class: `line line-${t.status}` }, mark(channel(t.channelId)?.service ?? 'tiktok'), h('b', null, time(t.at)), STATUS[t.status][1] && t.status !== 'scheduled' ? h('span', { class: 'line-state', title: STATUS[t.status][0] }, icon(STATUS[t.status][1]), h('span', { class: 'sr' }, STATUS[t.status][0])) : null))));
}

/** Posting times nobody has filled yet, one button per distinct time. */
function openSlots(day, shows) {
  const now = Date.now();
  const times = new Map();
  for (const c of session.state.channels) {
    if (remember.off.has(c.id) || c.paused) continue;
    for (const s of c.slots) {
      if (!s.days.includes(weekdayOf(day))) continue;
      const at = zonedToUtc(day, s.time, tz());
      if (at <= now || shows.some((g) => g.targets.some((t) => t.channelId === c.id && Math.abs(t.at - at) < 60000))) continue;
      times.set(at, [...(times.get(at) ?? []), c]);
    }
  }
  return [...times].sort((a, b) => a[0] - b[0]).map(([at, cs]) => ({ at, channels: cs }));
}
const slotButton = (s) => h('a', { class: 'slot', href: `#/new?at=${s.at}&channels=${s.channels.map((c) => c.id).join(',')}`, 'aria-label': `New post at ${time(s.at)} on ${s.channels.map((c) => c.service).join(', ')}` }, h('b', null, time(s.at)), h('span', null, s.channels.map((c) => mark(c.service, false))), icon('plus'));

function dropZone(el, day, shows, reload) {
  el.addEventListener('dragover', (e) => { if (day >= dayKey(Date.now(), tz())) { e.preventDefault(); el.classList.add('over'); } });
  el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('over'); });
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('over');
    let d;
    try { d = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; }
    const show = shows.find((g) => g.post.id === d.post && g.day === d.day);
    if (show && d.day !== day) moveShow(show, day, reload);
  });
}
async function moveShow(show, day, reload) {
  const moves = show.targets.filter(movable).map((t) => ({ id: t.id, from: t.dueAt, to: zonedToUtc(day, clockKey(t.dueAt, tz()), tz()) }));
  const run = async (list) => {
    let done = 0;
    try { for (const m of list) { await api('POST', `/api/targets/${m.id}/move`, { dueAt: m.to }); done++; } } catch (e) {
      toast(done ? `Only ${done} of ${list.length} moved. ${e.message}` : e.message, { bad: true });
      await reload();
      return false;
    }
    await reload();
    return true;
  };
  if (await run(moves)) toast(`Moved to ${keyDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}.`, { action: { label: 'Undo', run: () => run(moves.map((m) => ({ ...m, to: m.from }))) } });
}

function week(days, shows, reload) {
  const today = dayKey(Date.now(), tz());
  return h('div', { class: 'board' }, days.map((day) => {
    const mine = shows.filter((g) => g.day === day);
    const el = h('section', { class: `day${day === today ? ' day-today' : ''}${day < today ? ' day-past' : ''}`, 'aria-label': keyDate(day, { weekday: 'long', day: 'numeric', month: 'long' }) },
      day === today && h('span', { class: 'awning', 'aria-hidden': 'true' }),
      h('header', null, h('span', { class: 'day-name' }, day === today ? 'Today' : keyDate(day, { weekday: 'long' })), h('span', { class: 'day-number' }, keyDate(day, { day: 'numeric' }))),
      h('div', { class: 'day-body' }, mine.map((g) => poster(g, reload)), openSlots(day, shows).map(slotButton)));
    dropZone(el, day, shows, reload);
    return el;
  }));
}

function month(days, shows, anchor, reload) {
  const today = dayKey(Date.now(), tz());
  return h('div', { class: 'month' },
    days.slice(0, 7).map((d) => h('span', { class: 'month-head' }, keyDate(d, { weekday: 'short' }))),
    days.map((day) => {
      const mine = shows.filter((g) => g.day === day);
      const el = h('section', { class: `cell${day.slice(0, 7) !== anchor.slice(0, 7) ? ' cell-other' : ''}${day === today ? ' cell-today' : ''}`, 'aria-label': keyDate(day, { weekday: 'long', day: 'numeric', month: 'long' }) },
        h('span', { class: 'cell-number' }, keyDate(day, { day: 'numeric' })),
        h('div', { class: 'cell-posts' }, mine.slice(0, 4).map((g) => h('button', {
          class: `mini${g.targets.some((t) => t.status === 'failed') ? ' poster-bad' : ''}`, title: `${time(g.at)} ${titleOf(g.post)}`, 'aria-label': `${time(g.at)} ${titleOf(g.post)}`, draggable: g.targets.some(movable) ? 'true' : null, onclick: () => openPost(g.post.id, reload),
          ondragstart: (e) => { e.dataTransfer.setData('text/plain', JSON.stringify({ post: g.post.id, day: g.day })); e.currentTarget.classList.add('dragging'); }, ondragend: (e) => e.currentTarget.classList.remove('dragging'),
        }, cover(g.post.cover), h('span', { class: 'mini-marks' }, g.targets.map((t) => mark(channel(t.channelId).service, false))))), mine.length > 4 && h('span', { class: 'more' }, `+${mine.length - 4}`)));
      dropZone(el, day, shows, reload);
      return el;
    }));
}

function list(days, shows, reload) {
  const today = dayKey(Date.now(), tz());
  const rows = days.map((day) => ({ day, mine: shows.filter((g) => g.day === day), open: openSlots(day, shows) })).filter((r, i) => r.mine.length || (r.open.length && i < 14));
  if (!rows.length) return h('div', { class: 'empty' }, h('h2', null, 'Nothing planned here'), h('p', null, 'Make a post, or set posting times in Channels so free slots show up.'), h('a', { class: 'button primary', href: '#/new' }, 'New post'));
  return h('div', { class: 'list' }, rows.map((r) => h('section', { class: 'list-day' },
    h('h2', null, r.day === today ? 'Today' : keyDate(r.day, { weekday: 'long' }), h('span', null, keyDate(r.day, { day: 'numeric', month: 'short' }))),
    h('div', { class: 'list-posts' }, r.mine.map((g) => poster(g, reload)), r.open.map(slotButton)))));
}

function needsYou(posts, reload) {
  const rows = posts.flatMap((p) => p.targets.filter((t) => t.status === 'failed' || t.error).map((t) => ({ p, t })));
  return h('section', { class: 'needs', 'aria-label': 'Needs you' }, h('h2', null, icon('alert'), rows.length === 1 ? 'One post needs you' : `${rows.length} posts need you`),
    h('ul', null, rows.slice(0, 5).map(({ p, t }) => h('li', null, mark(channel(t.channelId).service), h('span', null, h('b', null, titleOf(p)), h('br'), t.error), h('button', { onclick: () => openPost(p.id, reload) }, 'Open')))));
}
export { go };
