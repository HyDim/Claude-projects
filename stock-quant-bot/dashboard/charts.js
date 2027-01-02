// Small SVG chart kit for the qbot dashboard. No dependencies.
// Follows the dataviz method: 2px lines, hairline solid grid, 10% area washes, <=24px bars with
// 4px rounded data ends, direct end labels, crosshair + tooltip on lines, per-bar tooltips,
// keyboard access (arrow keys), and every value also reachable through a table view.

const SVGNS = "http://www.w3.org/2000/svg";
const tooltipEl = () => document.getElementById("tooltip");

export function svgEl(tag, attrs = {}, parent) {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}

// ---------- formatting helpers shared with charts ----------
const fmtUTCDay = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const fmtUTCMonth = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short" });
const fmtUTCMonthYear = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", year: "2-digit" });
const fmtUTCDayShort = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", day: "numeric", month: "short" });
const fmtETTime = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
const fmtETHour = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric" });

export function parseDay(s) {
  if (typeof s === "number") return s;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : Date.parse(s);
}

export function xTitle(ms, kind) {
  return kind === "time" ? fmtETTime.format(ms) + " ET" : fmtUTCDay.format(ms);
}

// ---------- scales and ticks ----------
function niceStep(span, count) {
  const raw = span / Math.max(1, count);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const r = raw / p;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * p;
}

function linearTicks(min, max, count) {
  if (min === max) { min -= 1; max += 1; }
  const step = niceStep(max - min, count);
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

function logTicks(min, max, maxCount) {
  const lo = Math.floor(Math.log10(min)), hi = Math.ceil(Math.log10(max));
  for (const mults of [[1, 2, 5], [1, 3], [1]]) {
    const out = [];
    for (let e = lo; e <= hi; e++) for (const m of mults) {
      const v = m * Math.pow(10, e);
      if (v >= min * 0.999 && v <= max * 1.001) out.push(v);
    }
    if (out.length <= maxCount && out.length >= 2) return out;
    if (out.length < 2 && mults.length === 3) {
      // very narrow range: fall back to linear ticks inside a log scale
      return linearTicks(min, max, 4).filter((v) => v > 0);
    }
  }
  const out = [];
  for (let e = lo; e <= hi; e++) out.push(Math.pow(10, e));
  return out;
}

function timeTicks(x0, x1, kind, maxCount) {
  const span = x1 - x0, day = 864e5;
  const out = [];
  if (kind === "time") {
    const hour = 36e5;
    const step = span > 5 * hour ? hour : span > 2 * hour ? hour / 2 : hour / 4;
    for (let t = Math.ceil(x0 / step) * step; t <= x1; t += step) out.push({ v: t, label: fmtETTime.format(t).replace(":00", "") });
    return thin(out, maxCount);
  }
  if (span > 3 * 365 * day) {
    const y0 = new Date(x0).getUTCFullYear(), y1 = new Date(x1).getUTCFullYear();
    for (let y = y0; y <= y1 + 1; y++) {
      const t = Date.UTC(y, 0, 1);
      if (t >= x0 && t <= x1) out.push({ v: t, label: String(y) });
    }
    return thin(out, maxCount);
  }
  if (span > 75 * day) {
    const d = new Date(x0);
    let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
    for (;;) {
      if (m > 11) { m = 0; y++; }
      const t = Date.UTC(y, m, 1);
      if (t > x1) break;
      out.push({ v: t, label: m === 0 ? fmtUTCMonthYear.format(t) : fmtUTCMonth.format(t) });
      m++;
    }
    return thin(out, maxCount);
  }
  const stepDays = span > 40 * day ? 14 : span > 14 * day ? 7 : span > 6 * day ? 2 : 1;
  for (let t = Math.ceil(x0 / day) * day; t <= x1; t += day * stepDays) out.push({ v: t, label: fmtUTCDayShort.format(t) });
  return thin(out, maxCount);
}

function thin(ticks, maxCount) {
  if (ticks.length <= maxCount) return ticks;
  const k = Math.ceil(ticks.length / maxCount);
  return ticks.filter((_, i) => i % k === 0);
}

function bisect(xs, x) {
  let lo = 0, hi = xs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] < x) lo = mid; else hi = mid;
  }
  return Math.abs(xs[lo] - x) <= Math.abs(xs[hi] - x) ? lo : hi;
}

function textWidth(s, px = 12) { return String(s).length * px * 0.56 + 2; }

// ---------- tooltip ----------
export function showTooltip(title, rows, clientX, clientY) {
  const tt = tooltipEl();
  if (!tt) return;
  tt.replaceChildren();
  const h = document.createElement("div");
  h.className = "tt-title";
  h.textContent = title;
  tt.appendChild(h);
  for (const r of rows) {
    const row = document.createElement("div");
    row.className = "tt-row";
    const key = document.createElement("span");
    key.className = "tt-key";
    key.style.background = r.color;
    const val = document.createElement("span");
    val.className = "tt-val";
    val.textContent = r.value;
    const name = document.createElement("span");
    name.className = "tt-name";
    name.textContent = r.name;
    row.append(key, val, name);
    tt.appendChild(row);
  }
  tt.hidden = false;
  const w = tt.offsetWidth, hgt = tt.offsetHeight;
  let x = clientX + 14, y = clientY - hgt - 12;
  if (x + w > window.innerWidth - 8) x = clientX - w - 14;
  if (x < 8) x = 8;
  if (y < 8) y = clientY + 16;
  tt.style.left = `${x}px`;
  tt.style.top = `${y}px`;
}
export function hideTooltip() { const tt = tooltipEl(); if (tt) tt.hidden = true; }
window.addEventListener("scroll", hideTooltip, { passive: true });

// resolve a CSS colour variable to a concrete colour (for the tooltip keys)
function cssColor(el, c) {
  const m = /^var\((--[\w-]+)\)$/.exec(c);
  return m ? getComputedStyle(el).getPropertyValue(m[1]).trim() || c : c;
}

// ---------- responsive mount ----------
function mount(el, draw) {
  let raf = 0, lastW = 0;
  const ro = new ResizeObserver(() => {
    const w = Math.round(el.clientWidth);
    if (w === lastW || w === 0) return;
    lastW = w;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => draw(w));
  });
  ro.observe(el);
  const w = Math.round(el.clientWidth);
  if (w > 0) { lastW = w; draw(w); }
  return { redraw: () => draw(Math.round(el.clientWidth) || lastW), destroy: () => ro.disconnect() };
}

/**
 * Line chart with optional area wash, log scale, reference lines and end labels.
 * opts: { x:number[], kind:'date'|'time', series:[{name, values, color, width, area, areaTo}],
 *         yFormat(v), tickFormat(v), log, height, refLines:[{y,label}], endLabels, yMin, yMax,
 *         includeZero, ariaLabel }
 */
export function lineChart(el, opts) {
  el.classList.add("chart");
  el.replaceChildren();
  const height = opts.height || 300;
  const kind = opts.kind || "date";
  const xs = opts.x;
  let state = { idx: null };

  function draw(W) {
    el.replaceChildren();
    if (!xs || xs.length < 2) return;
    const log = !!opts.log;
    // y domain
    let lo = Infinity, hi = -Infinity;
    for (const s of opts.series) for (const v of s.values) if (v != null && isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (const r of opts.refLines || []) { lo = Math.min(lo, r.y); hi = Math.max(hi, r.y); }
    if (opts.includeZero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (opts.yMin != null) lo = opts.yMin;
    if (opts.yMax != null) hi = Math.max(hi, opts.yMax);
    if (log && lo <= 0) lo = Math.max(1e-6, hi / 1000);
    let ticks;
    if (log) {
      lo = lo / 1.04; hi = hi * 1.04;
      ticks = logTicks(lo, hi, Math.max(3, Math.floor(height / 45)));
    } else {
      const pad = (hi - lo) * 0.06 || Math.abs(hi) * 0.02 || 1;
      if (opts.yMin == null && !(opts.includeZero && lo === 0)) lo -= pad;
      if (!(opts.includeZero && hi === 0)) hi += pad;
      ticks = linearTicks(lo, hi, Math.max(3, Math.floor(height / 55)));
      lo = Math.min(lo, ticks[0]); hi = Math.max(hi, ticks[ticks.length - 1]);
    }
    let tf = opts.tickFormat || opts.yFormat || String;
    if (new Set(ticks.map((t) => tf(t))).size < ticks.length) tf = opts.yFormat || String; // compact labels collided
    const left = Math.max(...ticks.map((t) => textWidth(tf(t)))) + 10;
    const endW = opts.endLabels ? Math.min(150, Math.max(...opts.series.map((s) => textWidth(s.name, 12.5), 0), ...opts.series.map((s) => textWidth(opts.yFormat(last(s.values)), 12)))) + 14 : 8;
    const m = { l: left, r: W < 480 && opts.endLabels ? Math.min(endW, 96) : endW, t: 12, b: 26 };
    const iw = Math.max(40, W - m.l - m.r), ih = height - m.t - m.b;
    const x0 = xs[0], x1 = xs[xs.length - 1];
    const X = (v) => m.l + ((v - x0) / (x1 - x0 || 1)) * iw;
    const ly0 = log ? Math.log(lo) : lo, ly1 = log ? Math.log(hi) : hi;
    const Y = (v) => m.t + ih - (((log ? Math.log(v) : v) - ly0) / (ly1 - ly0 || 1)) * ih;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${height}`, height, role: "img", "aria-label": opts.ariaLabel || "Line chart", tabindex: 0 });
    const grid = svgEl("g", { class: "grid" }, svg);
    for (const t of ticks) {
      const y = Y(t);
      if (y < m.t - 1 || y > m.t + ih + 1) continue;
      svgEl("line", { x1: m.l, x2: m.l + iw, y1: y.toFixed(1), y2: y.toFixed(1) }, grid);
      const tx = svgEl("text", { x: m.l - 8, y: (y + 4).toFixed(1), "text-anchor": "end" }, svg);
      tx.textContent = tf(t);
    }
    // x axis
    const xt = timeTicks(x0, x1, kind, Math.max(2, Math.floor(iw / 70)));
    for (const t of xt) {
      const x = X(t.v);
      const tx = svgEl("text", { x: x.toFixed(1), y: height - 6, "text-anchor": "middle" }, svg);
      tx.textContent = t.label;
      svgEl("line", { x1: x, x2: x, y1: m.t + ih, y2: m.t + ih + 4, class: "baseline" }, svg);
    }
    const baseV = !log && lo <= 0 && hi >= 0 ? 0 : lo;
    svgEl("line", { x1: m.l, x2: m.l + iw, y1: Y(baseV), y2: Y(baseV), class: "baseline" }, svg);

    // series
    const resolved = opts.series.map((s) => ({ ...s, cc: cssColor(el, s.color) }));
    for (const s of resolved) {
      let d = "", started = false;
      const pts = [];
      for (let i = 0; i < xs.length; i++) {
        const v = s.values[i];
        if (v == null || !isFinite(v) || (log && v <= 0)) { started = false; continue; }
        const px = X(xs[i]).toFixed(1), py = Y(v).toFixed(1);
        d += (started ? "L" : "M") + px + " " + py;
        pts.push([px, py]);
        started = true;
      }
      if (s.area && pts.length) {
        const by = Y(s.areaTo != null ? s.areaTo : baseV).toFixed(1);
        const ad = `M${pts[0][0]} ${by}L` + pts.map((p) => p.join(" ")).join("L") + `L${pts[pts.length - 1][0]} ${by}Z`;
        svgEl("path", { d: ad, fill: s.color, "fill-opacity": s.areaOpacity ?? 0.1, stroke: "none" }, svg);
      }
      svgEl("path", { d, fill: "none", stroke: s.color, "stroke-width": s.width || 2, "stroke-linejoin": "round", "stroke-linecap": s.dash ? "butt" : "round", "stroke-dasharray": s.dash || null }, svg);
    }
    // reference lines: dashed, secondary ink, named with their number
    for (const r of opts.refLines || []) {
      const y = Y(r.y);
      svgEl("line", { x1: m.l, x2: m.l + iw, y1: y, y2: y, class: "ref" }, svg);
      const t = svgEl("text", { x: m.l + iw - 2, y: y - 6, "text-anchor": "end", class: "halo" }, svg);
      t.textContent = r.label;
    }
    // end labels, with leader lines when they would collide
    if (opts.endLabels) {
      const labels = resolved.map((s) => {
        const i = lastIndex(s.values);
        return { s, i, y: Y(s.values[i]), x: X(xs[i]) };
      }).filter((l) => l.i >= 0).sort((a, b) => a.y - b.y);
      const minGap = 30;
      labels.forEach((l) => { l.ty = l.y; });
      for (let k = 1; k < labels.length; k++) if (labels[k].ty - labels[k - 1].ty < minGap) labels[k].ty = labels[k - 1].ty + minGap;
      // if pushed below the plot, shift the whole stack up
      const overflow = labels.length ? labels[labels.length - 1].ty - (m.t + ih + 2) : 0;
      if (overflow > 0) labels.forEach((l) => { l.ty -= overflow; });
      for (const l of labels) {
        l.ty = Math.max(l.ty, m.t + 8);
        svgEl("circle", { cx: l.x, cy: l.y, r: 4, fill: l.s.color, class: "hover-dot" }, svg);
        if (Math.abs(l.ty - l.y) > 3) svgEl("path", { d: `M${l.x + 5} ${l.y}L${l.x + 9} ${l.ty - 4}`, stroke: "var(--axis)", fill: "none" }, svg);
        const t = svgEl("text", { x: l.x + 10, y: l.ty - 2, class: "end-label halo" }, svg);
        t.textContent = l.s.name;
        const v = svgEl("tspan", { x: l.x + 10, dy: 14, class: "sub" }, t);
        v.textContent = opts.yFormat(l.s.values[l.i]);
      }
    }

    // hover layer: crosshair snaps to the nearest x, tooltip lists every series
    const hover = svgEl("g", { visibility: "hidden" }, svg);
    const cross = svgEl("line", { y1: m.t, y2: m.t + ih, class: "crosshair" }, hover);
    const dots = resolved.map((s) => svgEl("circle", { r: 4, fill: s.color, class: "hover-dot" }, hover));
    const hit = svgEl("rect", { x: m.l, y: 0, width: iw, height, fill: "transparent" }, svg);
    function showAt(i, clientX, clientY) {
      state.idx = i;
      const x = X(xs[i]);
      cross.setAttribute("x1", x); cross.setAttribute("x2", x);
      resolved.forEach((s, k) => {
        const v = s.values[i];
        if (v == null || !isFinite(v) || (log && v <= 0)) { dots[k].setAttribute("visibility", "hidden"); return; }
        dots[k].setAttribute("visibility", "visible");
        dots[k].setAttribute("cx", x); dots[k].setAttribute("cy", Y(v));
      });
      hover.setAttribute("visibility", "visible");
      const rows = resolved.filter((s) => s.values[i] != null).map((s) => ({ name: s.name, value: opts.yFormat(s.values[i]), color: s.cc }));
      if (opts.extraRows) rows.push(...opts.extraRows(i));
      if (clientX == null) {
        const box = svg.getBoundingClientRect();
        clientX = box.left + (x / W) * box.width; clientY = box.top + m.t + 20;
      }
      showTooltip(xTitle(xs[i], kind), rows, clientX, clientY);
    }
    function hide() { hover.setAttribute("visibility", "hidden"); hideTooltip(); }
    hit.addEventListener("pointermove", (e) => {
      const box = svg.getBoundingClientRect();
      const px = ((e.clientX - box.left) / box.width) * W;
      const xv = x0 + ((px - m.l) / iw) * (x1 - x0);
      showAt(bisect(xs, xv), e.clientX, e.clientY);
    });
    hit.addEventListener("pointerleave", hide);
    svg.addEventListener("keydown", (e) => {
      const n = xs.length;
      let i = state.idx == null ? n - 1 : state.idx;
      const step = e.shiftKey ? Math.max(1, Math.round(n / 20)) : 1;
      if (e.key === "ArrowLeft") i = Math.max(0, i - step);
      else if (e.key === "ArrowRight") i = Math.min(n - 1, i + step);
      else if (e.key === "Home") i = 0;
      else if (e.key === "End") i = n - 1;
      else if (e.key === "Escape") { hide(); return; }
      else return;
      e.preventDefault();
      showAt(i);
    });
    svg.addEventListener("focus", () => showAt(state.idx == null ? xs.length - 1 : state.idx));
    svg.addEventListener("blur", hide);
    el.appendChild(svg);
  }
  return mount(el, draw);
}

function lastIndex(vals) { for (let i = vals.length - 1; i >= 0; i--) if (vals[i] != null && isFinite(vals[i])) return i; return -1; }
function last(vals) { const i = lastIndex(vals); return i >= 0 ? vals[i] : 0; }

/**
 * Grouped column chart from a zero baseline (annual returns etc).
 * opts: { categories:[], series:[{name, values, color}], yFormat, height, ariaLabel }
 */
export function columnChart(el, opts) {
  el.classList.add("chart");
  let active = null;
  function draw(W) {
    el.replaceChildren();
    const height = opts.height || 260;
    const cats = opts.categories;
    let lo = 0, hi = 0;
    for (const s of opts.series) for (const v of s.values) if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const ticks = linearTicks(lo, hi, Math.max(3, Math.floor(height / 55)));
    lo = Math.min(lo, ticks[0]); hi = Math.max(hi, ticks[ticks.length - 1]);
    let tf = opts.tickFormat || opts.yFormat;
    if (new Set(ticks.map((t) => tf(t))).size < ticks.length) tf = opts.yFormat;
    const m = { l: Math.max(...ticks.map((t) => textWidth(tf(t)))) + 10, r: 4, t: 10, b: 26 };
    const iw = W - m.l - m.r, ih = height - m.t - m.b;
    const Y = (v) => m.t + ih - ((v - lo) / (hi - lo || 1)) * ih;
    const band = iw / cats.length;
    const nS = opts.series.length;
    const bw = Math.max(3, Math.min(24, (band * 0.72 - 2 * (nS - 1)) / nS));
    const groupW = bw * nS + 2 * (nS - 1);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${height}`, height, role: "img", "aria-label": opts.ariaLabel || "Column chart", tabindex: 0 });
    const grid = svgEl("g", { class: "grid" }, svg);
    for (const t of ticks) {
      svgEl("line", { x1: m.l, x2: m.l + iw, y1: Y(t), y2: Y(t) }, grid);
      const tx = svgEl("text", { x: m.l - 8, y: Y(t) + 4, "text-anchor": "end" }, svg);
      tx.textContent = tf(t);
    }
    const every = Math.ceil(cats.length / Math.max(2, Math.floor(iw / 44)));
    const groups = [];
    cats.forEach((c, ci) => {
      const gx = m.l + band * ci + (band - groupW) / 2;
      const g = svgEl("g", { class: "bar-group" }, svg);
      opts.series.forEach((s, si) => {
        const v = s.values[ci];
        if (v == null) return;
        const x = gx + si * (bw + 2);
        const y0 = Y(0), y1 = Y(v);
        svgEl("path", { d: roundedBar(x, y0, bw, y1, 4), fill: s.color, class: "bar" }, g);
      });
      if (ci % every === 0) {
        const t = svgEl("text", { x: m.l + band * ci + band / 2, y: height - 6, "text-anchor": "middle" }, svg);
        t.textContent = c;
      }
      // generous hit target: the whole band
      const hit = svgEl("rect", { x: m.l + band * ci, y: m.t, width: band, height: ih, fill: "transparent" }, g);
      hit.addEventListener("pointermove", (e) => showGroup(ci, e.clientX, e.clientY));
      hit.addEventListener("pointerleave", () => { setActive(null); hideTooltip(); });
      groups.push(g);
    });
    svgEl("line", { x1: m.l, x2: m.l + iw, y1: Y(0), y2: Y(0), class: "baseline" }, svg);
    function setActive(ci) {
      groups.forEach((g, i) => g.querySelectorAll(".bar").forEach((b) => b.classList.toggle("active", i === ci)));
      active = ci;
    }
    function showGroup(ci, cx, cy) {
      setActive(ci);
      const rows = opts.series.map((s) => ({ name: s.name, value: s.values[ci] == null ? "n/a" : opts.yFormat(s.values[ci]), color: cssColor(el, s.color) }));
      if (cx == null) {
        const box = svg.getBoundingClientRect();
        cx = box.left + ((m.l + band * ci + band / 2) / W) * box.width; cy = box.top + 30;
      }
      showTooltip(String(cats[ci]), rows, cx, cy);
    }
    svg.addEventListener("keydown", (e) => {
      let i = active == null ? cats.length - 1 : active;
      if (e.key === "ArrowLeft") i = Math.max(0, i - 1);
      else if (e.key === "ArrowRight") i = Math.min(cats.length - 1, i + 1);
      else if (e.key === "Home") i = 0;
      else if (e.key === "End") i = cats.length - 1;
      else if (e.key === "Escape") { setActive(null); hideTooltip(); return; }
      else return;
      e.preventDefault();
      showGroup(i);
    });
    svg.addEventListener("focus", () => showGroup(active == null ? cats.length - 1 : active));
    svg.addEventListener("blur", () => { setActive(null); hideTooltip(); });
    el.appendChild(svg);
  }
  return mount(el, draw);
}

// A bar from baseline y0 to data end y1; 4px rounded corners only at the data end.
function roundedBar(x, y0, w, y1, r) {
  const h = Math.abs(y1 - y0);
  r = Math.min(r, h, w / 2);
  if (y1 <= y0) { // positive: rounded top
    return `M${x} ${y0}V${y1 + r}Q${x} ${y1} ${x + r} ${y1}H${x + w - r}Q${x + w} ${y1} ${x + w} ${y1 + r}V${y0}Z`;
  }
  return `M${x} ${y0}V${y1 - r}Q${x} ${y1} ${x + r} ${y1}H${x + w - r}Q${x + w} ${y1} ${x + w} ${y1 - r}V${y0}Z`;
}

/**
 * One forest-plot row: a horizontal scale with the interval band, the point estimate,
 * optional open circles (expected live), and the benchmark tick.
 */
export function forestSVG(el, { domain, est, ci, bench, live = [], from = null, fmt, zero = false, delay = 0 }) {
  function draw(W) {
    el.replaceChildren();
    const H = 60, padL = 8, padR = 8;
    let [lo, hi] = domain;
    const X = (v) => padL + ((v - lo) / (hi - lo || 1)) * (W - padL - padR);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "forest-svg", "aria-hidden": "true" });
    const ay = 32;
    svgEl("line", { x1: X(lo), x2: X(hi), y1: ay, y2: ay, class: "axis" }, svg);
    const ticks = linearTicks(lo, hi, W < 300 ? 3 : 5).filter((t) => t >= lo && t <= hi);
    for (const t of ticks) {
      svgEl("line", { x1: X(t), x2: X(t), y1: ay + 6, y2: ay + 10, class: "tick" }, svg);
      const tx = svgEl("text", { x: X(t), y: H - 2, "text-anchor": "middle" }, svg);
      tx.textContent = fmt(t);
    }
    if (zero && lo < 0 && hi > 0) svgEl("line", { x1: X(0), x2: X(0), y1: 10, y2: ay + 6, class: "zero" }, svg);
    if (ci && ci.length === 2 && ci[0] != null) {
      const a = X(Math.min(...ci)), b = X(Math.max(...ci));
      const ex = est != null && isFinite(est) ? X(est) : (a + b) / 2;
      const ox = `${(((ex - a) / Math.max(1, b - a)) * 100).toFixed(0)}%`;
      const style = `--ox:${ox};--d:${delay}s`;
      svgEl("rect", { x: a, y: ay - 7, width: Math.max(2, b - a), height: 14, rx: 3, class: "band", style }, svg);
      svgEl("path", { d: `M${a} ${ay - 7}v14M${b} ${ay - 7}v14`, class: "whisk", style }, svg);
    }
    if (bench != null && isFinite(bench)) {
      svgEl("line", { x1: X(bench), x2: X(bench), y1: ay - 12, y2: ay + 12, class: "bench" }, svg);
    }
    if (from != null && isFinite(from)) {
      const target = Math.max(...live.filter((l) => l != null && isFinite(l)));
      svgEl("circle", { cx: X(from), cy: ay, r: 6.5, class: "ghost" }, svg);
      if (isFinite(target) && Math.abs(X(from) - X(target)) > 16) {
        const x1 = X(from), x2 = X(target) + (from > target ? 8 : -8), dir = from > target ? 1 : -1;
        svgEl("path", { d: `M${x1} ${ay - 13}H${x2}m${dir * 5} -4l${-dir * 5} 4l${dir * 5} 4`, class: "haircut" }, svg);
      }
    }
    for (const l of live) if (l != null && isFinite(l)) svgEl("circle", { cx: X(l), cy: ay, r: 5, class: "live" }, svg);
    if (est != null && isFinite(est)) svgEl("circle", { cx: X(est), cy: ay, r: 6.5, class: "est" }, svg);
    el.appendChild(svg);
  }
  return mount(el, draw);
}

/** Tiny sparkline as an SVG string-free element. */
export function sparkline(values, { width = 96, height = 24, base } = {}) {
  const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, class: "spark", "aria-hidden": "true" });
  const v = values.filter((x) => x != null && isFinite(x));
  if (v.length < 2) return svg;
  const lo = Math.min(...v, base ?? Infinity), hi = Math.max(...v, base ?? -Infinity);
  const X = (i) => 1 + (i / (v.length - 1)) * (width - 2);
  const Y = (x) => height - 2 - ((x - lo) / (hi - lo || 1)) * (height - 4);
  if (base != null) svgEl("line", { x1: 0, x2: width, y1: Y(base), y2: Y(base), class: "spark-base" }, svg);
  svgEl("path", { d: v.map((x, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(x).toFixed(1)}`).join("") }, svg);
  return svg;
}
