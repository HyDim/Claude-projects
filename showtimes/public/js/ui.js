import { MARKS } from './marks.js';
import { SERVICES } from './rules.js';
import { dayKey } from './time.js';

/** Build an element. Text always goes in as text, never as markup. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k in el && !['list', 'form', 'width', 'height', 'type'].includes(k) && typeof v !== 'string') el[k] = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, children);
  return el;
}
function add(el, kids) {
  for (const kid of kids) {
    if (Array.isArray(kid)) add(el, kid);
    else if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  }
}
/** Swap what is inside an element. Like h(), it skips false and null. */
export function fill(el, ...children) { el.replaceChildren(); add(el, children); }
export function svg(tag, attrs, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs ?? {})) if (v !== undefined && v !== null) el.setAttribute(k, v);
  for (const c of children.flat()) if (c) el.append(c);
  return el;
}

const SHAPES = {
  plus: 'M12 5v14M5 12h14', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.500l4.500 4.500L19 7.500',
  clock: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', alert: 'M12 8v5M12 16.500v.01M12 3 2 20h20z', refresh: 'M20 11a8 8 0 1 0-2.300 6.300M20 5v6h-6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900V15h7v-1.100A6 6 0 0 0 12 3z', chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 12h4M16 12h4', plug: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4', out: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  play: 'M8 5v14l11-7z', pause: 'M8 5v14M16 5v14', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', handed: 'M4 12h13M12 7l5 5-5 5M20 5v14',
};
export const icon = (name) => svg('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg('path', { d: SHAPES[name] }));
export const mark = (service, labelled = true) => svg('svg', { viewBox: '0 0 24 24', class: `mark mark-${service}`, ...(labelled ? { role: 'img', 'aria-label': SERVICES[service]?.name ?? 'Buffer' } : { 'aria-hidden': 'true' }) }, svg('path', { d: MARKS[service], fill: 'currentColor' }));

export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, { method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new Error('Showtimes is not answering. Is it still running?'); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/api/login') { location.reload(); return new Promise(() => {}); }
  if (!res.ok) throw new Error(data.error ?? 'That did not work.');
  return data;
}

/** Upload with progress. Returns { promise, abort }. */
export function upload(file, name, onProgress) {
  const xhr = new XMLHttpRequest();
  const promise = new Promise((resolve, reject) => {
    xhr.open('POST', `/api/media?name=${encodeURIComponent(name)}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* keep empty */ }
      if (xhr.status === 200) resolve(data); else reject(new Error(data.error ?? 'The upload did not work.'));
    };
    xhr.onerror = () => reject(new Error('The upload was interrupted. Check that Showtimes is running and try again.'));
    xhr.onabort = () => reject(Object.assign(new Error('Upload cancelled.'), { cancelled: true }));
    xhr.send(file);
  });
  return { promise, abort: () => xhr.abort() };
}

export function toast(message, { bad = false, action } = {}) {
  const box = document.getElementById('toasts');
  const el = h('div', { class: `toast${bad ? ' toast-bad' : ''}` }, bad && icon('alert'), h('p', null, message),
    action && h('button', { class: 'link', onclick: () => { el.remove(); action.run(); } }, action.label),
    h('button', { class: 'quiet', 'aria-label': 'Dismiss', onclick: () => el.remove() }, icon('close')));
  box.append(el);
  setTimeout(() => el.remove(), bad ? 12000 : 6000);
}
/** Run something from a button: locks it while working and reports problems. */
export async function act(button, fn) {
  if (button?.disabled) return undefined;
  if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
  try { return await fn(); } catch (e) { toast(e.message, { bad: true }); return undefined; } finally { if (button) { button.disabled = false; button.removeAttribute('aria-busy'); } }
}

export function dialog(title, content, { kind = 'box', onclose } = {}) {
  const el = h('dialog', { class: `dialog dialog-${kind}`, 'aria-label': title },
    h('header', null, h('h2', null, title), h('button', { class: 'quiet', 'aria-label': 'Close', onclick: () => el.close() }, icon('close'))),
    content);
  el.addEventListener('close', () => { el.remove(); onclose?.(); });
  el.addEventListener('click', (e) => { if (e.target === el) el.close(); });
  document.body.append(el);
  el.showModal();
  return el;
}
export function confirm(title, text, yes, { danger = true } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    const d = dialog(title, h('div', { class: 'stack' }, h('p', null, text), h('div', { class: 'row end' },
      h('button', { onclick: () => d.close() }, 'Cancel'),
      h('button', { class: danger ? 'danger' : 'primary', onclick: () => { answer = true; d.close(); } }, yes))), { onclose: () => resolve(answer) });
  });
}

export const session = { state: null };
export const channel = (id) => session.state.channels.find((c) => c.id === id);
export const tz = () => session.state.timeZone;

const cached = new Map();
const fmt = (options) => {
  const key = JSON.stringify([tz(), options]);
  if (!cached.has(key)) cached.set(key, new Intl.DateTimeFormat(navigator.language, { timeZone: tz(), ...options }));
  return cached.get(key);
};
export const time = (ms) => fmt({ hour: 'numeric', minute: '2-digit' }).format(ms);
export const date = (ms) => fmt({ day: 'numeric', month: 'short', ...(dayKey(ms, tz()).slice(0, 4) !== dayKey(Date.now(), tz()).slice(0, 4) ? { year: 'numeric' } : {}) }).format(ms);
export const dayDate = (ms) => fmt({ weekday: 'short', day: 'numeric', month: 'short' }).format(ms);
export const when = (ms) => `${dayDate(ms)}, ${time(ms)}`;
export const keyDate = (key, options) => new Intl.DateTimeFormat(navigator.language, { timeZone: 'UTC', ...options }).format(new Date(`${key}T00:00:00Z`));
export function ago(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 36 * 60) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
}
export const full = (n) => (n === null || n === undefined ? '–' : Math.round(n).toLocaleString(navigator.language));
export const short = (n) => (n === null || n === undefined ? '–' : new Intl.NumberFormat(navigator.language, { notation: Math.abs(n) >= 10000 ? 'compact' : 'standard', maximumFractionDigits: Math.abs(n) >= 10000 ? 1 : 0 }).format(n));
export const bytes = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
export const length = (s) => (s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '');

export const STATUS = {
  draft: ['Draft', null], scheduled: ['Scheduled', 'clock'], publishing: ['Posting now', 'refresh'], handed_off: ['Handed over', 'handed'], published: ['Posted', 'check'], failed: ['Not posted', 'alert'],
};
export const cover = (src, alt = '') => h('span', { class: 'cover' }, src ? h('img', { src, alt, loading: 'lazy', onerror: (e) => e.target.remove() }) : null);
export const go = (hash) => { location.hash = hash; };

/** Read a video in the browser: size, length, and still frames. */
export async function openVideo(src) {
  const v = h('video', { src, preload: 'auto', playsinline: true });
  v.muted = true;
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('slow')), 20000);
    v.onloadeddata = () => { clearTimeout(t); ok(); };
    v.onerror = () => { clearTimeout(t); no(new Error('This browser cannot show this video. It can still be posted.')); };
  });
  return v;
}
export async function frame(video, seconds) {
  if (seconds !== undefined && Math.abs(video.currentTime - seconds) > 0.001) {
    await new Promise((ok) => { video.addEventListener('seeked', ok, { once: true }); video.currentTime = Math.min(seconds, Math.max(0, video.duration - 0.05)); });
  }
  return draw(video, video.videoWidth, video.videoHeight);
}
/** JPEG at most 1080 wide: small enough for every platform's limit. */
export function draw(source, w, ht) {
  const scale = Math.min(1, 1080 / Math.min(w, ht));
  const c = h('canvas');
  c.width = Math.round(w * scale); c.height = Math.round(ht * scale);
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('This frame could not be saved.'))), 'image/jpeg', 0.9));
}
