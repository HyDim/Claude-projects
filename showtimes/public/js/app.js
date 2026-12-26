import { h, fill, api, icon, session, toast, act, go } from './ui.js';
import { schedule } from './schedule.js';
import { composer } from './composer.js';
import { ideas } from './ideas.js';
import { analytics } from './analytics.js';
import { library } from './library.js';
import { channels } from './channels.js';

const PAGES = { schedule, ideas, analytics, library, channels, new: composer, edit: composer };
const NAV = [['schedule', 'Schedule', 'calendar'], ['ideas', 'Ideas', 'bulb'], ['analytics', 'Analytics', 'chart'], ['library', 'Library', 'film'], ['channels', 'Channels', 'plug']];
const root = document.getElementById('app');
let current = null;
let shown = '';

export async function loadState() {
  session.state = await api('GET', '/api/state');
  document.querySelectorAll('[data-attention]').forEach((el) => { el.hidden = !session.state.attention; });
  return session.state;
}

function shell(main, name) {
  const s = session.state;
  const problems = s.channels.filter((c) => c.error);
  fill(root, 
    h('a', { class: 'skip', href: '#main', onclick: (e) => { e.preventDefault(); document.getElementById('main').focus(); } }, 'Skip to content'),
    h('header', { class: 'top' },
      h('a', { class: 'brand', href: '#/schedule' }, h('img', { src: '/icon.svg', alt: '', class: 'brand-icon' }), 'Showtimes'),
      h('nav', { 'aria-label': 'Main' }, NAV.map(([id, label, ic]) => h('a', { href: `#/${id}`, 'aria-current': name === id ? 'page' : null }, icon(ic), h('span', null, label), id === 'schedule' && h('i', { class: 'nav-dot', 'data-attention': true, hidden: !s.attention, title: 'Some posts need you' })))),
      h('a', { class: 'button primary new', href: '#/new' }, icon('plus'), h('span', null, 'New post')),
      s.hasPassword && h('button', { class: 'quiet signout', onclick: async () => { await api('POST', '/api/logout', {}); location.reload(); } }, 'Sign out')),
    s.demo && h('p', { class: 'strip' }, 'Demo with pretend accounts. Nothing here is posted for real.'),
    problems.length > 0 && h('p', { class: 'strip strip-bad' }, icon('alert'), h('span', null, `${problems[0].name}: ${problems[0].error} `, h('a', { href: '#/channels' }, 'Open Channels'))),
    main);
}

async function render() {
  const hash = location.hash || '#/schedule';
  const [route, query = ''] = hash.slice(2).split('?');
  const [name, arg] = route.split('/');
  const page = PAGES[name] ?? schedule;
  if (current?.leave && !(await current.leave())) { history.replaceState(null, '', shown); return; }
  current?.stop?.();
  shown = hash;
  const main = h('main', { id: 'main', class: `page page-${name in PAGES ? name : 'schedule'}`, tabindex: '-1' });
  try {
    await loadState();
    if (!session.state.timeZoneSet) { await api('PATCH', '/api/settings', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }); await loadState(); }
    if (shown !== hash) return;
    shell(main, name in PAGES ? name : 'schedule');
    current = await page(main, { arg, query: new URLSearchParams(query) }) ?? null;
  } catch (e) {
    if (e.locked) return;
    fill(main, h('div', { class: 'empty' }, h('h1', null, 'This page did not load'), h('p', null, e.message), h('button', { onclick: render }, 'Try again')));
    if (!main.isConnected) fill(root, main);
  }
  window.scrollTo(0, 0);
}

function login() {
  const input = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true, autofocus: true });
  const button = h('button', { class: 'primary' }, 'Sign in');
  fill(root, h('main', { class: 'login' }, h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); act(button, async () => { await api('POST', '/api/login', { password: input.value }); location.reload(); }); } },
    h('h1', null, 'Showtimes'), h('label', null, 'Password', input), button)));
  input.focus();
}

const first = await fetch('/api/state').catch(() => null);
if (first?.status === 401) login();
else {
  window.addEventListener('hashchange', render);
  render();
  // Keep statuses current while a page is open and visible.
  setInterval(async () => {
    if (document.hidden || document.querySelector('dialog[open]')) return;
    try { await loadState(); await current?.refresh?.(); } catch { /* shown on the next click */ }
  }, 15000);
}
export { go, toast };
