import { h, svg, full, keyDate } from './ui.js';

const nice = (max) => { const raw = max / 4 || 1; const p = 10 ** Math.floor(Math.log10(raw)); const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw); return Math.max(1, step); };
const compact = (v, top) => (top >= 10000000 ? `${v / 1000000}M` : top >= 10000 && v ? `${v / 1000}K` : full(v));

/**
 * Lines over time with a crosshair. series: [{ name, service, values: [number|null] }], labels: [string], one per x.
 */
export function lineChart({ series, labels, tips = labels, name, height = 260 }) {
  const box = h('div', { class: 'chart', tabindex: '0', role: 'group', 'aria-label': `${name}. Use the left and right arrow keys to read values.` });
  const tip = h('div', { class: 'tip', hidden: true });
  const say = h('p', { class: 'sr', 'aria-live': 'polite' });
  let at = null, geometry = null;

  function draw() {
    const w = box.clientWidth;
    if (!w) return;
    const top = nice(Math.max(1, ...series.flatMap((s) => s.values.map((v) => v ?? 0))));
    const max = top * Math.ceil(Math.max(1, ...series.flatMap((s) => s.values.map((v) => v ?? 0))) / top);
    const L = 46, R = 12, T = 10, B = 26;
    const x = (i) => (labels.length === 1 ? (L + w - R) / 2 : L + (i * (w - L - R)) / (labels.length - 1));
    const y = (v) => T + (1 - v / max) * (height - T - B);
    geometry = { x, y, w, L, R };
    const g = svg('svg', { viewBox: `0 0 ${w} ${height}`, width: w, height, 'aria-hidden': 'true' });
    for (let v = 0; v <= max; v += top) g.append(svg('line', { x1: L, x2: w - R, y1: y(v), y2: y(v), class: 'grid' }), label(L - 8, y(v) + 4, compact(v, max), 'end'));
    const every = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor((w - L) / 78))));
    labels.forEach((t, i) => { if ((labels.length - 1 - i) % every === 0) g.append(label(x(i), height - 6, t, i === labels.length - 1 && labels.length > 1 ? 'end' : 'middle')); });
    for (const s of series) {
      let d = '', pen = false;
      s.values.forEach((v, i) => { if (v === null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; });
      g.append(svg('path', { d, class: `series series-${s.service}` }));
      const last = s.values.findLastIndex((v) => v !== null);
      if (last >= 0) g.append(svg('circle', { cx: x(last), cy: y(s.values[last]), r: 4, class: `dot dot-${s.service}` }));
    }
    g.append(svg('g', { class: 'cross' }));
    box.replaceChildren(g, tip, say);
    if (at !== null) point(at);
  }
  const label = (px, py, text, anchor) => { const t = svg('text', { x: px, y: py, 'text-anchor': anchor }); t.textContent = text; return t; };
  function point(i) {
    at = i;
    const cross = box.querySelector('.cross');
    cross.replaceChildren();
    if (i === null) { tip.hidden = true; return; }
    const { x, y, w } = geometry;
    cross.append(svg('line', { x1: x(i), x2: x(i), y1: 10, y2: height - 26 }));
    for (const s of series) if (s.values[i] !== null) cross.append(svg('circle', { cx: x(i), cy: y(s.values[i]), r: 5, class: `dot dot-${s.service}` }));
    const rows = [...series].sort((a, b) => (b.values[i] ?? -1) - (a.values[i] ?? -1));
    tip.replaceChildren(h('b', null, tips[i]), ...rows.map((s) => h('span', null, h('i', { class: `key key-${s.service}` }), h('strong', null, s.values[i] === null ? 'No reading' : full(s.values[i])), s.name)));
    tip.hidden = false;
    const left = x(i) + 14 + tip.offsetWidth > w ? x(i) - 14 - tip.offsetWidth : x(i) + 14;
    tip.style.left = `${Math.max(0, left)}px`;
  }
  box.addEventListener('pointermove', (e) => { if (!geometry) return; const { L, R, w } = geometry; const px = e.clientX - box.getBoundingClientRect().left; point(Math.max(0, Math.min(labels.length - 1, Math.round(((px - L) / (w - L - R)) * (labels.length - 1) || 0)))); });
  box.addEventListener('pointerleave', () => point(null));
  box.addEventListener('blur', () => point(null));
  box.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!d) return;
    e.preventDefault();
    point(at === null ? labels.length - 1 : Math.max(0, Math.min(labels.length - 1, at + d)));
    say.textContent = `${tips[at]}: ${series.map((s) => `${s.name} ${s.values[at] === null ? 'no reading' : full(s.values[at])}`).join(', ')}`;
  });
  new ResizeObserver(draw).observe(box);
  return box;
}
export const legend = (series) => h('ul', { class: 'legend' }, series.map((s) => h('li', null, h('i', { class: `key key-${s.service}` }), s.name)));
export const dayLabel = (key) => keyDate(key, { day: 'numeric', month: 'short' });
