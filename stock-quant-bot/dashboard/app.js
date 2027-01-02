// qbot control room: vanilla ES module, no build step.
// All data is inserted with textContent (never innerHTML), since tickers, names and messages come from the API.
import { lineChart as lineChart0, columnChart as columnChart0, forestSVG as forestSVG0, sparkline as sparkline0, parseDay, hideTooltip } from "./charts.js";

// ============================================================ helpers
const $ = (sel, root = document) => root.querySelector(sel);

/** h("div", {class:"x", onclick}, "text", child, [children]) */
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "dataset") Object.assign(el.dataset, v);
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
      else if (v === true) el.setAttribute(k, "");
      else el.setAttribute(k, v);
    }
  }
  append(el, children);
  return el;
}
function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const MINUS = "\u2212";
// The market being shown: currency symbol and benchmark name. Renderers call useMarket() first.
const MK = { id: "us", sym: "$", code: "USD", bench: "SPY" };
const BENCH_NAMES = { SPY: "SPY", "SXR8.DE": "S&P 500 (SXR8)", "BTC-EUR": "Bitcoin" };
// what the crypto-plus-fund account holds, in plain words
const HOLDING = { "SXR8.DE": "the S&P 500 fund (SXR8)", "BTC-EUR": "Bitcoin", "ETH-EUR": "Ether" };
const BENCH_SHORT = { SPY: "SPY", "SXR8.DE": "S&P 500", "BTC-EUR": "Bitcoin" };
const benchify = (label) => String(label).replace(/\bSPY\b/g, MK.bench);
const nf0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const isNum = (v) => typeof v === "number" && isFinite(v);
const sign = (v, s) => (v < 0 ? MINUS + s : s);

const fmt = {
  money(v, opts = {}) {
    if (!isNum(v)) return "n/a";
    const a = Math.abs(v);
    const s = a < (MK.id === "mixed" ? 10000 : 100) && !opts.noCents && !Number.isInteger(a) ? nf2.format(a) : nf0.format(a);
    return (v < 0 ? MINUS : opts.signed && v > 0 ? "+" : "") + MK.sym + s;
  },
  moneyCompact(v) {
    if (!isNum(v)) return "n/a";
    const a = Math.abs(v);
    let s;
    if (a >= 1e9) s = (a / 1e9).toFixed(a >= 1e10 ? 0 : 1).replace(/\.0$/, "") + "B";
    else if (a >= 1e6) s = (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
    else if (a >= 1e4) s = (a / 1e3).toFixed(0) + "K";
    else if (a >= 1e3) s = (a / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
    else s = nf0.format(a);
    return sign(v, MK.sym + s);
  },
  pct(v, d = 1, opts = {}) {
    if (!isNum(v)) return "n/a";
    const s = Math.abs(v * 100).toFixed(d) + "%";
    return v < 0 && Math.abs(v * 100).toFixed(d) !== (0).toFixed(d) ? MINUS + s : opts.signed && v > 0 ? "+" + s : s;
  },
  // probabilities near 0 or 1 keep a decimal so 0.997 never reads as a certain 100%
  prob(v) { return !isNum(v) ? "n/a" : fmt.pct(v, v > 0.99 || v < 0.01 ? 1 : 0); },
  num(v, d = 2) { return isNum(v) ? sign(v, Math.abs(v).toFixed(d)) : "n/a"; },
  int(v) { return isNum(v) ? sign(v, nf0.format(Math.abs(v))) : "n/a"; },
  shares(v) {
    if (!isNum(v)) return "n/a";
    const a = Math.abs(v);
    if (MK.id === "mixed" && a < 1) return a.toLocaleString("en-US", { maximumFractionDigits: 6 }); // 300 euros buy thousandths of a coin
    return Number.isInteger(a) ? nf0.format(a) : a.toLocaleString("en-US", { maximumFractionDigits: 3 });
  },
  day(s) {
    if (!s) return "n/a";
    const ms = parseDay(String(s).slice(0, 10));
    return isNaN(ms) ? String(s) : new Intl.DateTimeFormat("en-US", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(ms);
  },
  etDateTime(s, opts = { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) {
    const ms = Date.parse(s);
    return isNaN(ms) ? "n/a" : new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", ...opts }).format(ms);
  },
  duration(ms) {
    if (!isNum(ms)) return "";
    const m = Math.max(0, Math.round(ms / 60000));
    const d = Math.floor(m / 1440), hh = Math.floor((m % 1440) / 60), mm = m % 60;
    if (d) return `${d}d ${hh}h`;
    if (hh) return `${hh}h ${mm}m`;
    return `${mm}m`;
  },
  ago(ms) {
    if (!isNum(ms)) return "n/a";
    const s = Math.round(ms / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return `${Math.round(s / 86400)} days ago`;
  },
};
const maxDD = (v) => (isNum(v) ? -Math.abs(v) : v); // drawdowns may arrive signed either way

class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}
async function api(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method, headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined, cache: "no-store",
    });
  } catch {
    throw new ApiError("Can’t reach the qbot server. Check that it’s still running on this PC, then try again.", 0);
  }
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    let msg = data && (data.detail || data.error || data.message);
    if (Array.isArray(msg)) msg = msg.map((d) => (d.loc ? `${d.loc.slice(1).join(".")}: ${d.msg}` : d.msg || JSON.stringify(d))).join("; ");
    const err = new ApiError(msg ? String(msg) : `The server answered ${res.status} for ${path}.`, res.status);
    err.data = data;
    throw err;
  }
  return data;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 3500);
}

// ============================================================ labels
const METRICS = {
  final_equity: ["Final equity", (v) => fmt.money(v)],
  total_return: ["Total return", (v) => fmt.pct(v, Math.abs(v) < 0.1 ? 2 : 1, { signed: true })],
  cagr: ["Yearly return (CAGR)", (v) => fmt.pct(v, 1)],
  vol: ["Volatility per year", (v) => fmt.pct(v, 1)],
  sharpe: ["Sharpe ratio", (v) => fmt.num(v)],
  sortino: ["Sortino ratio", (v) => fmt.num(v)],
  max_drawdown: ["Worst drop from a peak", (v) => fmt.pct(maxDD(v), 1)],
  max_dd_days: ["Longest stretch below a peak", (v) => (isNum(v) ? `${nf0.format(v)} days` : "n/a")],
  calmar: ["Calmar ratio", (v) => fmt.num(v)],
  ulcer: ["Ulcer index", (v) => fmt.pct(v, 1)],
  turnover_annual: ["Turnover per year", (v) => (isNum(v) ? `${v.toFixed(1)}×` : "n/a")],
  cost_drag_annual: ["Cost drag per year", (v) => fmt.pct(v, 2)],
  hit_rate: ["Days with a gain", (v) => fmt.pct(v, 1)],
  crypto_share_avg: ["Average share in crypto", (v) => fmt.pct(v, 0)],
  exposure: ["Average share invested", (v) => fmt.pct(v, 0)],
  beta: ["Beta to SPY", (v) => fmt.num(v)],
  alpha_annual: ["Alpha per year", (v) => fmt.pct(v, 1)],
  alpha_t: ["Alpha t-statistic", (v) => fmt.num(v)],
  psr: ["Probabilistic Sharpe (PSR)", (v) => fmt.prob(v)],
  dsr: ["Deflated Sharpe (DSR)", (v) => fmt.prob(v)],
  best_year: ["Best calendar year", (v) => fmt.pct(v, 1, { signed: true })],
  worst_year: ["Worst calendar year", (v) => fmt.pct(v, 1, { signed: true })],
  dsr_trials: ["Configurations counted for DSR", (v) => fmt.int(v)],
  benchmark_return: ["SPY over the same days", (v) => fmt.pct(v, Math.abs(v) < 0.1 ? 2 : 1, { signed: true })],
  days_live: ["Trading days so far", (v) => fmt.int(v)],
  trades: ["Trades", (v) => fmt.int(v)],
};
const COSTS = {
  commission: ["Commissions", "What the broker charges per order."],
  sec_fee: ["SEC fee", "Section 31 fee on the value of every sale."],
  finra_taf: ["FINRA trading activity fee", "Per share sold, capped per trade."],
  cat_fee: ["CAT fee", "Consolidated audit trail fee per share."],
  spread: ["Bid-ask spread", "Half the gap between bid and ask, paid on every fill."],
  impact: ["Market impact", "How much our own orders move the price."],
  margin_interest: ["Margin interest", "Interest on borrowed money above 1× leverage."],
  borrow_fee: ["Stock borrow fees", "Cost of borrowing shares to sell short."],
  fixed_fees: ["Fixed monthly costs", "Data, hosting and other bills you entered."],
  holding_fee: ["Fee inside the crypto products", "1.5% a year of what is held in crypto, taken out a little each day."],
  dividend_withholding: ["Dividend withholding", "Tax held back from dividends for non-US residents."],
  taxes: ["Income and capital-gains tax", "Yearly tax on realised gains and dividends."],
};
const INCOME = {
  dividends: ["Dividends received", "Paid by the holdings and reinvested."],
  cash_interest: ["Interest on idle cash", "What the broker pays on uninvested cash."],
};
const COST_META_KEYS = new Set(["total_costs", "costs_pct_of_capital", "unrealized_gain", "deferred_tax_estimate", "wash_sale_disallowed", "benchmark_total_costs"]);
const humanize = (k) => k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

// ============================================================ state
const state = {
  meta: null,
  status: null,
  clockOffset: 0,
  bt: { running: false, result: null, charts: [], market: "us" },
  sw: { running: false, capitalsBy: { us: [1000, 5000, 10000, 25000, 100000, 1000000], eu: [100, 250, 500, 1000, 5000, 25000], crypto: [100, 250, 500, 1000, 5000, 25000], mixed: [100, 300, 500, 1000, 5000, 25000] } },
  paper: { list: [], selected: null, detail: null, charts: [], timer: null, showAllTrades: false },
};
// the comparison's starting sums are kept per market and follow the Backtest tab's market
Object.defineProperty(state.sw, "capitals", { get() { const mk = btMarket(); return (this.capitalsBy[mk] ||= []); } });
const allBrokers = () => [...(state.meta?.brokers || []), ...(state.meta?.markets || []).flatMap((m) => m.brokers || [])];
const brokerName = (id) => allBrokers().find((b) => b.id === id)?.name || id || "n/a";
const marketInfo = (id) => state.meta?.markets?.find((m) => m.id === (id || "us")) || null;
const brokersFor = (id) => marketInfo(id)?.brokers || state.meta?.brokers || [];
const strategyName = (id, mk) => marketInfo(mk)?.strategies?.find((s) => s.id === id)?.name || humanize(id);
/** Run `fn` with money and benchmark labels set to market `mk`, then put the current market back. */
function inMarket(mk, fn) {
  const prev = { ...MK };
  useMarket(mk);
  try { return fn(); } finally { Object.assign(MK, prev); }
}
const moneyIn = (mk, v, opts) => inMarket(mk, () => fmt.money(v, opts));
/** Bind `fn` to the market current now, for code that runs later (chart tooltips and redraws,
    tables built on click), so it never picks up another view's currency. */
function atMarket(fn) {
  const id = MK.id;
  return (...a) => inMarket(id, () => fn(...a));
}
/** Charts call their formatters lazily (hover, resize); bind every function option at creation. */
const bindChart = (chart) => (host, opts, ...rest) => {
  const o = { ...opts };
  for (const [k, v] of Object.entries(o)) if (typeof v === "function") o[k] = atMarket(v);
  return chart(host, o, ...rest);
};
const lineChart = bindChart(lineChart0), columnChart = bindChart(columnChart0), forestSVG = bindChart(forestSVG0), sparkline = bindChart(sparkline0);
/** Point money formatting and benchmark labels at one market. */
function useMarket(id) {
  const m = marketInfo(id);
  MK.id = m?.id || "us";
  MK.sym = m?.currency_symbol || "$";
  MK.code = m?.currency || "USD";
  MK.bench = BENCH_NAMES[m?.benchmark] || m?.benchmark || "SPY";
  return m;
}
const sleeveName = (id) => state.meta?.sleeves?.find((s) => s.id === id)?.name || humanize(id);
const overlayName = (id) => state.meta?.overlays?.find((s) => s.id === id)?.name || humanize(id);

// ============================================================ theme
function initTheme() {
  const btn = $("#themeToggle");
  const saved = localStorage.getItem("qbot-theme");
  if (saved) document.documentElement.dataset.theme = saved;
  const isDark = () => document.documentElement.dataset.theme === "dark" ||
    (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  const sync = () => {
    const dark = isDark();
    btn.setAttribute("aria-pressed", String(dark));
    $("#themeLabel").textContent = dark ? "Light" : "Dark";
    btn.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
  };
  btn.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("qbot-theme", next);
    sync();
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", sync);
  sync();
}

// ============================================================ tabs
const VIEWS = ["backtest", "sweep", "paper", "research", "lab"];
function initTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const select = (view, focus = false) => {
    if (!VIEWS.includes(view)) view = "backtest";
    for (const t of tabs) {
      const on = t.dataset.view === view;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      $("#" + t.getAttribute("aria-controls")).hidden = !on;
      if (on && focus) t.focus();
      if (on) t.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    hideTooltip();
    if (location.hash.slice(1).split("/")[0] !== view) history.replaceState(null, "", "#" + view);
    onViewShown(view);
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t.dataset.view));
    t.addEventListener("keydown", (e) => {
      let j = null;
      if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
      else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") j = 0;
      else if (e.key === "End") j = tabs.length - 1;
      if (j != null) { e.preventDefault(); select(tabs[j].dataset.view, true); }
    });
  });
  window.addEventListener("hashchange", () => select(location.hash.slice(1).split("/")[0]));
  select(location.hash.slice(1).split("/")[0] || "backtest");
}
const loaded = { research: false, paper: false };
function onViewShown(view) {
  if (view === "research" && !loaded.research) { loaded.research = true; loadResearch(); }
  if (view === "paper") { loaded.paper = true; refreshPaper(); }
  if (view === "sweep") updateSweepUsing();
  if (view === "lab") loadLab();
}

// ============================================================ status strip
async function refreshStatus() {
  try {
    const s = await api("/api/status");
    state.status = s;
    const now = Date.parse(s.now_et);
    state.clockOffset = isNaN(now) ? 0 : now - Date.now();
    renderStatus();
  } catch (e) {
    state.status = null;
    renderStatus(e.message);
  }
}
function cell(label, ...value) { return h("div", { class: "status-cell" }, h("dt", null, label), h("dd", null, ...value)); }
function renderStatus(error) {
  const list = $("#statusList");
  const msgs = $("#statusMessages");
  const s = state.status;
  if (!s) {
    list.replaceChildren(cell("Server", h("span", { class: "state-bad" }, h("span", { class: "dot", "aria-hidden": "true" }), "Not reachable")));
    msgs.replaceChildren(h("p", { class: "msg warning" }, h("span", { class: "msg-icon", "aria-hidden": "true" }, "!"), h("span", null, error || "No status yet.")));
    msgs.hidden = false;
    return;
  }
  const nowMs = Date.now() + state.clockOffset;
  const open = !!s.market_open;
  const nextLabel = open ? "Closes" : "Next open";
  const nextTs = open ? s.next_close : s.next_open;
  const nextMs = Date.parse(nextTs);
  const refreshMs = Date.parse(s.last_data_refresh);
  list.replaceChildren(
    cell("Market", h("span", { class: open ? "state-open" : "state-closed" }, h("span", { class: "dot" + (open ? " on" : ""), "aria-hidden": "true" }), h("span", { class: "label" }, open ? "Open" : "Closed"))),
    cell("New York", h("span", { id: "nyClock" }, fmt.etDateTime(new Date(nowMs).toISOString(), { hour: "numeric", minute: "2-digit", second: "2-digit" }))),
    cell(nextLabel, isNaN(nextMs) ? "n/a" : `${fmt.etDateTime(nextTs, open ? { hour: "numeric", minute: "2-digit" } : { weekday: "short", hour: "numeric", minute: "2-digit" })}, in ${fmt.duration(nextMs - nowMs)}`),
    cell("Prices refreshed", h("span", { title: s.last_data_refresh || "" }, isNaN(refreshMs) ? "n/a" : fmt.ago(nowMs - refreshMs))),
    cell("Last signal", s.last_signal_date ? fmt.day(s.last_signal_date) : "None yet"),
    cell("Runner", s.runner_alive
      ? h("span", { class: "state-open" }, h("span", { class: "dot on", "aria-hidden": "true" }), h("span", { class: "label" }, "Running"))
      : h("span", { class: "state-bad" }, h("span", { class: "dot", "aria-hidden": "true" }), h("span", { class: "label" }, "Stopped"))),
  );
  const items = (s.messages || []).map((m) => (typeof m === "string" ? { level: "info", text: m } : m));
  if (!s.runner_alive) items.unshift({ level: "warning", text: "The runner isn’t running, so paper sessions won’t trade or update. Start it again on the PC that hosts the bot." });
  msgs.replaceChildren(...items.map((m) => {
    const lvl = ["warning", "error"].includes(m.level) ? m.level : "info";
    return h("p", { class: `msg ${lvl}` }, h("span", { class: "msg-icon", "aria-hidden": "true" }, lvl === "info" ? "i" : "!"),
      h("span", null, h("span", { class: "sr-only" }, lvl === "info" ? "Note: " : "Warning: "), m.text || m.message || JSON.stringify(m)));
  }));
  msgs.hidden = items.length === 0;
}
function tickClock() {
  const el = $("#nyClock");
  if (el) el.textContent = fmt.etDateTime(new Date(Date.now() + state.clockOffset).toISOString(), { hour: "numeric", minute: "2-digit", second: "2-digit" });
}

// ============================================================ backtest form
const PICKS_BY = { us: [1000, 5000, 10000, 25000, 100000], eu: [100, 500, 1000, 5000, 25000], crypto: [100, 500, 1000, 5000, 25000], mixed: [100, 300, 500, 1000, 5000] };
const MARKET_SHORT = { us: "US stocks", eu: "EU funds", crypto: "Crypto", mixed: "Crypto + S&P 500" };
const marketShort = (id) => MARKET_SHORT[id] || marketInfo(id)?.name || humanize(id || "us");
/** Quick-pick buttons; `getPicks` is read again on every sync so they follow the market. */
function buildPicks(container, input, getMarket = () => "us") {
  let shown = "";
  const sync = () => {
    const mk = getMarket();
    const picks = PICKS_BY[mk] || PICKS_BY.us;
    const key = mk + picks.join();
    if (key !== shown) {
      shown = key;
      container.replaceChildren(...picks.map((v) => h("button", {
        type: "button", class: "pick", "data-v": v, "aria-pressed": "false",
        onclick: () => { input.value = v; input.dispatchEvent(new Event("input", { bubbles: true })); },
      }, inMarket(mk, () => fmt.moneyCompact(v)))));
    }
    container.querySelectorAll(".pick").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.v === +input.value)));
  };
  input.addEventListener("input", sync);
  sync();
  return sync;
}
function buildChecks(container, items, values, prefix) {
  container.replaceChildren(...(items || []).map((it) => h("label", { class: "check" },
    h("input", { type: "checkbox", id: `${prefix}-${it.id}`, "data-id": it.id, checked: values?.[it.id] ?? it.default_on }),
    h("span", null, h("b", null, it.name), it.description ? h("small", null, it.description) : null))));
}
/** Strategy sleeves: the built-in ones first, then the lab's signals folded away unless one is on. */
function buildSleeveChecks(container, sleeves, values, prefix) {
  const core = (sleeves || []).filter((s) => !s.lab);
  const labs = (sleeves || []).filter((s) => s.lab);
  // a combination switched on in saved settings (added from the lab before a reload) keeps its box
  for (const [id, on] of Object.entries(values || {})) {
    if (on && id.includes("+") && !labs.some((s) => s.id === id)) {
      labs.push({ id, name: specName(id), lab: true, default_on: false, description: "Combined signal from the lab: top 20%, monthly." });
    }
  }
  buildChecks(container, core, values, prefix);
  if (!labs.length) return;
  const inner = h("div", { class: "checks" });
  buildChecks(inner, labs, values, prefix);
  const anyOn = labs.some((s) => values?.[s.id] ?? s.default_on);
  container.appendChild(h("details", { class: "more lab-sleeves", open: anyOn },
    h("summary", null, `Signals from the lab (${labs.length})`),
    h("p", { class: "hint" }, "Each holds the top 20% of stocks by that signal, rebalanced monthly. Test them in the Strategy lab tab first."),
    inner));
}
function readChecks(container) {
  const out = {};
  container.querySelectorAll("input[type=checkbox]").forEach((c) => { out[c.dataset.id] = c.checked; });
  return out;
}
/** The three markets as one switch: name, then currency and benchmark underneath. */
function buildMarketSwitch(container, name, value, onPick) {
  const ms = state.meta.markets?.length ? state.meta.markets : [{ id: "us", currency: "USD", benchmark: "SPY" }];
  container.setAttribute("role", "radiogroup");
  container.setAttribute("aria-label", "Market");
  container.replaceChildren(...ms.map((m) => h("label", null,
    h("input", { type: "radio", name, value: m.id, checked: m.id === value, onchange: () => onPick(m.id) }),
    h("span", null, h("b", null, marketShort(m.id)), h("small", null, `${m.currency}, vs ${BENCH_SHORT[m.benchmark] || m.benchmark}`)))));
}
/** Strategy radios for a market. In the US the sleeve portfolio (value "") comes first. */
function buildStrategyRadios(container, mk, value, name, onPick) {
  const m = marketInfo(mk);
  const items = [];
  if (m ? m.sleeve_portfolio : mk === "us") items.push({ id: "", name: "Sleeve portfolio (the original bot)",
    description: "Momentum, low-volatility and trend sleeves with the risk overlays below. Built to fall less than the index in a crash, not to beat it." });
  items.push(...(m?.strategies || []));
  const pick = items.some((i) => i.id === (value ?? "")) ? (value ?? "") : (m?.defaults?.strategy ?? items[0]?.id ?? "");
  container.replaceChildren(...items.map((it) => h("label", { class: "check" },
    h("input", { type: "radio", name, value: it.id, checked: it.id === pick, onchange: onPick }),
    h("span", null, h("b", null, it.name), it.description ? h("small", null, it.description) : null))));
}
/** Show only the controls that apply to this market and strategy inside one form. */
function syncMarketControls(form, mk, strategy) {
  useMarket(mk);
  form.querySelectorAll(".cur").forEach((e) => { e.textContent = MK.sym; });
  form.querySelectorAll(".us-only").forEach((e) => { e.hidden = mk !== "us"; });
  form.querySelectorAll(".us-portfolio").forEach((e) => { e.hidden = !(mk === "us" && !strategy); });
  form.querySelectorAll(".mixed-only").forEach((e) => { e.hidden = mk !== "mixed"; });
  form.querySelectorAll(".not-mixed").forEach((e) => { e.hidden = mk === "mixed"; });
  const note = form.querySelector(".margin-note");
  if (mk === "mixed" && note) note.replaceChildren(...verdictNote());
  form.querySelectorAll(".pie-only").forEach((e) => { e.hidden = !(mk === "us" && strategy === "pie"); });
}
/** Why the crypto-plus-fund strategy is for paper only (text from the server). */
function verdictNote(text) {
  text ||= marketInfo("mixed")?.strategies?.find((s) => s.verdict)?.verdict || "";
  return [h("p", null, h("b", null, "Paper testing only. "), text)];
}
const readCap = (name) => ({ crypto_cap: +(document.querySelector(`input[name="${name}"]:checked`)?.value || 0.3) });
/** A strategy's preferred broker preset (the pie defaults to Trading 212). */
const strategyBroker = (mk, id) => marketInfo(mk)?.strategies?.find((s) => s.id === id)?.default_broker || null;
function preferBroker(select, mk, id) {
  const b = strategyBroker(mk, id);
  if (b && [...select.options].some((o) => o.value === b)) select.value = b;
}
const pctIn = (v) => (isNum(v) ? +(v * 100).toFixed(2) : "");
const pctOut = (s) => (s === "" || s == null ? 0 : +s / 100);
let syncBtPicks = () => {};
const btMarket = () => $("#btMarket input:checked")?.value || "us";
const btStrategy = () => $("#btStrategies input:checked")?.value ?? "";
const savedRequest = (mk) => {
  try { return JSON.parse(localStorage.getItem(`qbot-bt-request:${mk}`) || (mk === "us" ? localStorage.getItem("qbot-bt-request") : "null") || "null"); } catch { return null; }
};
const marketDefaults = (mk) => marketInfo(mk)?.defaults || state.meta.defaults;

function syncBacktestMarket() {
  const mk = btMarket();
  syncMarketControls($("#btForm"), mk, btStrategy());
  const data = marketInfo(mk)?.data || (mk === "us" ? state.meta.data : null);
  const range = $("#btDataRange");
  for (const el of [$("#btStart"), $("#btEnd")]) { el.min = data?.first_date || ""; el.max = data?.last_date || ""; }
  if (data) {
    const what = mk === "us" ? `${nf0.format(data.n_stocks || data.n_instruments || 0)} stocks and ETFs` : `${nf0.format(data.n_instruments || 0)} instruments`;
    range.textContent = `Price data runs from ${fmt.day(data.first_date)} to ${fmt.day(data.last_date)} (${what}). Leave the dates empty to use all of it.`;
  } else {
    range.textContent = `No ${marketShort(mk)} prices downloaded yet. Run qbot download --market ${mk} first.`;
  }
  $("#btMoreSummary").textContent = mk === "us" ? (btStrategy() ? "Taxes and fixed costs" : "Taxes, fixed costs and leverage") : "Fixed costs";
  syncBtPicks();
  updateSweepUsing();
}

function fillBacktestForm(req) {
  const m = state.meta;
  const mk = req.market || "us";
  buildMarketSwitch($("#btMarket"), "btMarketPick", mk, switchBacktestMarket);
  buildStrategyRadios($("#btStrategies"), mk, req.strategy, "btStrategyPick", () => { preferBroker($("#btBroker"), btMarket(), btStrategy()); syncBacktestMarket(); });
  useMarket(mk);
  const brokers = brokersFor(mk);
  $("#btBroker").replaceChildren(...brokers.map((b) => h("option", { value: b.id }, b.name)));
  $("#btBroker").value = brokers.some((b) => b.id === req.broker) ? req.broker : (marketInfo(mk)?.default_broker || brokers[0]?.id);
  const data = marketInfo(mk)?.data || (mk === "us" ? m.data : null);
  $("#btCapital").value = req.capital ?? 10000;
  $("#btMonthly").value = req.monthly_contribution || "";
  $("#btStart").value = req.start && !(data && req.start < data.first_date) ? req.start : "";
  $("#btEnd").value = req.end || "";
  for (const r of document.querySelectorAll('#btForm input[name="execution"]')) r.checked = r.value === (req.execution || "open");
  buildSleeveChecks($("#btSleeves"), m.sleeves, req.sleeves, "bt-sleeve");
  buildChecks($("#btOverlays"), m.overlays, req.overlays, "bt-overlay");
  const tx = req.taxes || {};
  $("#btTaxes").checked = !!tx.enabled;
  $("#btTaxST").value = pctIn(tx.short_term_rate);
  $("#btTaxLT").value = pctIn(tx.long_term_rate);
  $("#btTaxDiv").value = pctIn(tx.dividend_rate);
  $("#btFixed").value = req.monthly_fixed ?? 0;
  $("#btWithhold").value = pctIn(req.dividend_withholding ?? 0);
  $("#btLev").value = req.max_leverage ?? 1;
  if (mk === "mixed") for (const r of document.querySelectorAll('input[name="btCap"]')) r.checked = +r.value === (req.params?.crypto_cap ?? 0.3);
  if (mk === "us") setPie(req.params?.holdings ? req.params : null);
  syncTaxFields();
  syncBacktestMarket();
}
/** Keep what was typed for the market being left, then load the other market's last settings. */
function switchBacktestMarket(mk) {
  const prev = state.bt.market;
  if (prev && prev !== mk) {
    const { req } = readBacktestForm(prev);
    localStorage.setItem(`qbot-bt-request:${prev}`, JSON.stringify(req));
  }
  state.bt.market = mk;
  fillBacktestForm({ ...marketDefaults(mk), ...(savedRequest(mk) || {}), market: mk });
}
function syncTaxFields() {
  const on = $("#btTaxes").checked;
  $("#btTaxRates").querySelectorAll("input").forEach((i) => { i.disabled = !on; });
}
function readBacktestForm(mkOverride) {
  const f = $("#btForm");
  const errs = [];
  const mk = mkOverride || btMarket();
  const strategy = btStrategy() || null;
  const usPortfolio = mk === "us" && !strategy;
  useMarket(mk);
  const capital = +$("#btCapital").value;
  $("#btCapital").removeAttribute("aria-invalid");
  if (!isNum(capital) || capital < 100) { errs.push(`Enter a starting sum of at least ${fmt.money(100)}.`); $("#btCapital").setAttribute("aria-invalid", "true"); }
  const monthly = +$("#btMonthly").value || 0;
  if (monthly < 0) errs.push("The monthly top-up can’t be negative.");
  const start = $("#btStart").value || null, end = $("#btEnd").value || null;
  if (start && end && start >= end) errs.push("The “From” date needs to be before the “To” date.");
  const lev = usPortfolio ? +$("#btLev").value || 1 : 1;
  if (lev < 1) errs.push("Maximum leverage can’t be below 1.0 (1.0 means no borrowing).");
  const sleeves = readChecks($("#btSleeves"));
  if (usPortfolio && !Object.values(sleeves).some(Boolean)) errs.push("Turn on at least one strategy sleeve.");
  const pie = mk === "us" && strategy === "pie" ? readPie() : null;
  if (pie) errs.push(...pie.errs);
  const req = {
    market: mk, strategy,
    capital, start, end,
    monthly_contribution: monthly,
    broker: $("#btBroker").value,
    execution: f.querySelector('input[name="execution"]:checked')?.value || "open",
    taxes: {
      enabled: mk === "us" && $("#btTaxes").checked,
      short_term_rate: pctOut($("#btTaxST").value),
      long_term_rate: pctOut($("#btTaxLT").value),
      dividend_rate: pctOut($("#btTaxDiv").value),
    },
    monthly_fixed: +$("#btFixed").value || 0,
    dividend_withholding: mk === "us" ? pctOut($("#btWithhold").value) : 0,
    sleeves,
    overlays: readChecks($("#btOverlays")),
    max_leverage: lev,
  };
  if (pie) req.params = pie.params;
  if (mk === "mixed") { req.params = readCap("btCap"); req.execution = "close"; }
  if (!start) delete req.start; // the server takes no null start: leaving it out means "from the first data"
  return { req, errs };
}

// ============================================================ pie editor
// Rows are kept in state.pie and edited in place, so typing never loses focus; weights are
// percentages here and fractions on the wire.
state.pie = { rows: [], rebalance: "drift" };
const PIE_TICKER = /^[A-Z0-9][A-Z0-9.\-]{0,9}$/;
const piePresets = () => marketInfo("us")?.pie_presets || [];
const round2 = (x) => Math.round(x * 100) / 100;
const pieSum = () => state.pie.rows.reduce((a, r) => a + (isNum(+r.w) && r.w !== "" ? +r.w : 0), 0);
const REBALANCE_HINTS = {
  drift: "Like a Trading 212 pie you never rebalance: bought once, then the weights run. Monthly top-ups and dividends go to the holdings below their target.",
  monthly: "Sold and bought back to the target weights at the end of every month.",
  none: "Bought once and never touched. Top-ups and dividends stay as cash.",
};

function setPie(params) {
  const presets = piePresets();
  if (params?.holdings) {
    state.pie.rows = Object.entries(params.holdings).map(([t, w]) => ({ t, w: round2(w * 100) }));
    state.pie.rebalance = params.rebalance || "drift";
    $("#piePreset").value = "";
  } else if (!state.pie.rows.length && presets.length) {
    applyPreset(presets[0].id, false);
    return;
  }
  renderPie();
}
function applyPreset(id, announce = true) {
  const pr = piePresets().find((p) => p.id === id);
  if (!pr) return;
  state.pie.rows = pr.weights_pct.map(([t, w]) => ({ t, w: round2(w) }));
  // rounding can leave the rows 0.01 off 100; put the difference on the first row
  const diff = round2(100 - pieSum());
  if (diff && state.pie.rows.length) state.pie.rows[0].w = round2(state.pie.rows[0].w + diff);
  state.pie.rebalance = pr.params?.rebalance || "drift";
  $("#piePreset").value = id;
  renderPie();
  if (announce) toast(`Loaded “${pr.name}”.`);
}
function renderPie() {
  const host = $("#pieRows");
  host.replaceChildren(...state.pie.rows.map((r, i) => h("div", { class: "pie-row", "data-i": i },
    h("input", { type: "text", value: r.t, maxlength: 10, autocapitalize: "characters", autocomplete: "off", spellcheck: "false",
      "aria-label": `Ticker ${i + 1}`, "data-k": "t", placeholder: "NVDA" }),
    h("span", { class: "pct-input" }, h("input", { type: "number", value: r.w, min: 0, max: 100, step: 0.01, inputmode: "decimal",
      "aria-label": `Weight of ${r.t || `holding ${i + 1}`} in percent`, "data-k": "w" }), h("span", { "aria-hidden": "true" }, "%")),
    h("button", { type: "button", class: "pie-remove", "aria-label": `Remove ${r.t || `holding ${i + 1}`}`, "data-remove": i }, "×"))));
  for (const r of document.querySelectorAll('#btPieGroup input[name="pieRebalance"]')) r.checked = r.value === state.pie.rebalance;
  $("#pieRebalanceHint").textContent = REBALANCE_HINTS[state.pie.rebalance] || "";
  const pr = piePresets().find((p) => p.id === $("#piePreset").value);
  $("#piePresetNote").textContent = pr?.note || "";
  $("#piePresetNote").hidden = !pr;
  renderPieTotal();
  syncPaperPieNote();
}
function renderPieTotal() {
  const sum = round2(pieSum());
  const n = state.pie.rows.filter((r) => r.t.trim()).length;
  const off = Math.abs(sum - 100) >= 0.005;
  const status = !n ? "Add at least one holding." : !off ? "Adds up to 100%." : sum < 100 ? `${nf2.format(100 - sum)}% left to place.` : `${nf2.format(sum - 100)}% too much.`;
  const el = $("#pieTotal");
  el.classList.toggle("off", off || !n);
  el.replaceChildren(
    h("span", null, `Total, ${n} holding${n === 1 ? "" : "s"}`),
    h("b", { class: "num" }, `${nf2.format(sum)}%`),
    h("div", { class: "progress-track", role: "meter", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(Math.min(sum, 100)), "aria-label": "Weights placed" },
      h("div", { class: "progress-fill", style: { width: `${Math.max(0, Math.min(100, sum))}%` } })),
    h("small", null, status));
}
function equalWeights() {
  const rows = state.pie.rows.filter((r) => r.t.trim());
  if (!rows.length) return;
  const cents = Math.floor(10000 / rows.length);
  let extra = 10000 - cents * rows.length;
  state.pie.rows = rows.map((r) => ({ t: r.t, w: (cents + (extra-- > 0 ? 1 : 0)) / 100 }));
  $("#piePreset").value = "";
  renderPie();
}
/** "NVDA 20\nMSFT 15", "NVDA 20, MSFT 15", "NVDA: 20%", tabs from a spreadsheet; no weights = equal. */
function parsePieList(text) {
  const parts = text.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
  if (!parts.length) throw new Error("Paste at least one ticker.");
  if (parts.length > 50) throw new Error("A pie can hold at most 50 stocks.");
  const rows = [];
  for (const part of parts) {
    const m = part.match(/^([A-Za-z0-9][A-Za-z0-9.\-]{0,9})(?:\s*[:=\s]\s*(\d+(?:\.\d+)?)\s*%?)?$/);
    if (!m) throw new Error(`Couldn’t read “${part.slice(0, 30)}”. Write a ticker, then its weight.`);
    const t = m[1].toUpperCase();
    if (rows.some((r) => r.t === t)) throw new Error(`${t} is in the list twice.`);
    rows.push({ t, w: m[2] == null ? null : +m[2] });
  }
  const given = rows.filter((r) => r.w != null).length;
  if (given && given < rows.length) throw new Error("Give every ticker a weight, or none of them for equal weights.");
  if (!given) return { rows, equal: true };
  const sum = rows.reduce((a, r) => a + r.w, 0);
  if (!(sum > 0)) throw new Error("The weights add up to zero.");
  // fractions (0.2, 0.15) or any total: scale to 100%
  return { rows: rows.map((r) => ({ t: r.t, w: round2((r.w / sum) * 100) })), equal: false };
}
function readPie() {
  const errs = [];
  const rows = state.pie.rows.filter((r) => r.t.trim() || (r.w !== "" && +r.w));
  const holdings = {};
  for (const r of rows) {
    const t = r.t.trim().toUpperCase();
    if (!PIE_TICKER.test(t)) { errs.push(t ? `“${t}” isn’t a ticker (letters, digits, dot or dash, up to 10).` : "One row has a weight but no ticker."); continue; }
    if (t in holdings) { errs.push(`${t} is in the pie twice.`); continue; }
    if (!(+r.w > 0)) { errs.push(`Give ${t} a weight above zero, or remove it.`); continue; }
    holdings[t] = +r.w / 100;
  }
  if (!rows.length) errs.push("Add at least one holding to the pie.");
  const sum = round2(pieSum());
  if (rows.length && Math.abs(sum - 100) >= 0.005) errs.push(`The pie’s weights add up to ${nf2.format(sum)}%; they need to make 100%.`);
  return { params: { holdings, rebalance: state.pie.rebalance }, errs: [...new Set(errs)] };
}
function syncPaperPieNote() {
  const el = $("#pnPieNote");
  if (!el) return;
  const n = state.pie.rows.filter((r) => r.t.trim()).length;
  el.textContent = n ? `Uses the pie from the Backtest tab: ${state.pie.rows.filter((r) => r.t.trim()).slice(0, 6).map((r) => r.t.toUpperCase()).join(", ")}${n > 6 ? ` and ${n - 6} more` : ""}, ${state.pie.rebalance === "drift" ? "left to drift" : state.pie.rebalance === "monthly" ? "rebalanced monthly" : "never rebalanced"}.`
    : "Build the pie in the Backtest tab first; the session uses it.";
}
function initPieEditor() {
  const presets = piePresets();
  $("#piePreset").replaceChildren(h("option", { value: "" }, presets.length ? "Your own list" : "No examples available"),
    ...presets.map((p) => h("option", { value: p.id }, p.name)));
  $("#piePreset").addEventListener("change", (e) => { if (e.target.value) applyPreset(e.target.value); else renderPie(); });
  $("#pieRows").addEventListener("input", (e) => {
    const row = e.target.closest(".pie-row");
    if (!row) return;
    const r = state.pie.rows[+row.dataset.i];
    if (e.target.dataset.k === "t") {
      const caret = e.target.selectionStart;
      e.target.value = e.target.value.toUpperCase();
      e.target.setSelectionRange(caret, caret);
      r.t = e.target.value;
    } else r.w = e.target.value === "" ? "" : +e.target.value;
    $("#piePreset").value = "";
    $("#piePresetNote").hidden = true;
    renderPieTotal();
    syncPaperPieNote();
  });
  $("#pieRows").addEventListener("click", (e) => {
    const b = e.target.closest("[data-remove]");
    if (!b) return;
    const i = +b.dataset.remove;
    state.pie.rows.splice(i, 1);
    $("#piePreset").value = "";
    renderPie();
    const next = $(`#pieRows .pie-row[data-i="${Math.min(i, state.pie.rows.length - 1)}"] input`);
    (next || $("#pieAdd")).focus();
  });
  $("#pieAdd").addEventListener("click", () => {
    if (state.pie.rows.length >= 50) { toast("A pie can hold at most 50 stocks."); return; }
    state.pie.rows.push({ t: "", w: "" });
    renderPie();
    $(`#pieRows .pie-row[data-i="${state.pie.rows.length - 1}"] input`).focus();
  });
  $("#pieEqual").addEventListener("click", equalWeights);
  $("#piePasteUse").addEventListener("click", () => {
    const err = $("#piePasteError");
    try {
      const { rows, equal } = parsePieList($("#piePaste").value);
      state.pie.rows = rows.map((r) => ({ t: r.t, w: r.w ?? "" }));
      if (equal) equalWeights();
      else {
        const diff = round2(100 - pieSum());
        if (diff) state.pie.rows[0].w = round2(state.pie.rows[0].w + diff);
      }
      $("#piePreset").value = "";
      renderPie();
      err.hidden = true;
      toast(`Pie set to ${rows.length} holding${rows.length === 1 ? "" : "s"}.`);
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    }
  });
  for (const r of document.querySelectorAll('#btPieGroup input[name="pieRebalance"]')) {
    r.addEventListener("change", () => { state.pie.rebalance = r.value; $("#pieRebalanceHint").textContent = REBALANCE_HINTS[r.value]; syncPaperPieNote(); });
  }
}

function initBacktestForm() {
  initPieEditor();
  syncBtPicks = buildPicks($("#btPicks"), $("#btCapital"), btMarket);
  let last = null;
  try { last = JSON.parse(localStorage.getItem("qbot-bt-request") || "null"); } catch { last = null; }
  const mk = last?.market && marketInfo(last.market) ? last.market : "us";
  state.bt.market = mk;
  fillBacktestForm({ ...marketDefaults(mk), ...(savedRequest(mk) || {}), market: mk });
  $("#btTaxes").addEventListener("change", syncTaxFields);
  $("#btReset").addEventListener("click", () => {
    const mk = btMarket();
    localStorage.removeItem(`qbot-bt-request:${mk}`);
    if (mk === "us") localStorage.removeItem("qbot-bt-request");
    fillBacktestForm({ ...marketDefaults(mk), market: mk });
    toast("Settings reset to the pre-registered defaults.");
  });
  $("#btForm").addEventListener("submit", (e) => { e.preventDefault(); runBacktest(); });
  $("#btForm").addEventListener("change", updateSweepUsing);
  renderBtState("empty");
}

// ============================================================ jobs
async function runJob(kind, body, onProgress) {
  const post = kind === "sweep" ? "/api/capital-sweep" : "/api/backtest";
  const { job_id: id } = await api(post, { method: "POST", body });
  if (!id) throw new ApiError("The server didn’t return a job id.", 500);
  // The sweep shares the backtest job store on some servers; try the specific route first.
  const routes = kind === "sweep" ? [`/api/capital-sweep/${id}`, `/api/backtest/${id}`, `/api/jobs/${id}`] : [`/api/backtest/${id}`];
  let r = 0, wait = 600;
  const t0 = Date.now();
  for (;;) {
    let job;
    try {
      job = await api(routes[r]);
    } catch (e) {
      if (e.status === 404 && r < routes.length - 1) { r++; continue; }
      throw e;
    }
    if (job.status === "done") return job.result;
    if (job.status === "error") throw new ApiError(job.error || "The run stopped with an error, without a message.", 500);
    onProgress(job.progress ?? null, Date.now() - t0, job.message || job.stage || null);
    await sleep(wait);
    wait = Math.min(2000, wait * 1.25);
  }
}

function stateBox({ title, body = [], tone, extra }) {
  return h("div", { class: "state-box" + (tone ? " " + tone : "") }, h("h3", null, title), ...body.map((p) => h("p", null, p)), extra || null);
}
function progressBlock(p, elapsed, label) {
  const pct = isNum(p) ? Math.round(p * 100) : null;
  return h("div", { class: "progress" },
    h("div", { class: "progress-track", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct ?? undefined, "aria-label": label },
      h("div", { class: "progress-fill", style: { width: `${pct ?? 8}%` } })),
    h("div", { class: "progress-label" }, h("span", null, pct != null ? `${pct}% done` : "Working…"), h("span", null, `${Math.round(elapsed / 1000)} s`)));
}

function renderBtState(kind, info = {}) {
  const st = $("#btState");
  if (kind === "empty") {
    st.replaceChildren(stateBox({
      title: "No backtest yet",
      body: [
        "Pick a starting sum and the settings on the left, then press Run backtest. The defaults are the configuration chosen from the research before any backtest was run.",
        `Every result shows its uncertainty and costs next to its returns, and ${MK.bench} over the same dates for comparison.`,
      ],
    }));
  } else if (kind === "running") {
    st.replaceChildren(stateBox({
      title: "Running the backtest",
      body: [info.stage ? `Now: ${info.stage}.` : "Replaying every trading day with share-level fills, fees and dividends. Long periods take a minute or two."],
      extra: progressBlock(info.progress, info.elapsed || 0, "Backtest progress"),
    }));
  } else if (kind === "missing") {
    const list = info.tickers || [];
    const btn = h("button", { class: "btn primary", type: "button" }, "Fetch missing prices");
    btn.addEventListener("click", () => fetchMissing(list, btn));
    st.replaceChildren(stateBox({
      title: "Some prices aren’t downloaded yet",
      body: [`There is no price history on file for ${andList(list)}. Fetch ${list.length === 1 ? "it" : "them"} from Yahoo Finance (a few seconds each) and the backtest runs again.`,
        "Check the spelling first: tickers are the US listing’s symbol, such as GOOG, BRK.B or TSM."],
      extra: btn,
    }));
  } else if (kind === "fetching") {
    st.replaceChildren(stateBox({ title: `Fetching ${andList(info.tickers || [])}`, body: ["Downloading the full daily history from Yahoo Finance, then reloading the price data."],
      extra: progressBlock(null, info.elapsed || 0, "Download progress") }));
  } else if (kind === "error") {
    st.replaceChildren(stateBox({
      title: "The backtest didn’t finish", tone: "error",
      body: [info.message, "Change the settings if the message points at one, then run it again."],
      extra: h("button", { class: "btn ghost", type: "button", onclick: runBacktest }, "Run backtest again"),
    }));
  } else st.replaceChildren();
}

const andList = (a) => (a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
/** Tickers named by a missing-data refusal (the 400 body, or the job error's text). */
function missingTickers(e) {
  if (Array.isArray(e?.data?.missing_tickers)) return e.data.missing_tickers;
  const m = String(e?.message || "").match(/missing price data for: ([A-Z0-9., \-]+?)\./);
  return m ? m[1].split(",").map((x) => x.trim()).filter(Boolean) : null;
}
async function fetchMissing(tickers, btn) {
  if (btn) { btn.disabled = true; btn.textContent = "Fetching…"; }
  const t0 = Date.now();
  renderBtState("fetching", { tickers, elapsed: 0 });
  const tick = setInterval(() => renderBtState("fetching", { tickers, elapsed: Date.now() - t0 }), 1000);
  try {
    const res = await api("/api/download-tickers", { method: "POST", body: { tickers } });
    clearInterval(tick);
    const failed = (res?.results || []).filter((r) => !r.ok);
    if (failed.length) {
      $("#btState").replaceChildren(stateBox({ title: `Couldn’t fetch ${andList(failed.map((f) => f.ticker))}`, tone: "error",
        body: [...failed.map((f) => `${f.ticker}: ${f.error || "no data"}.`), "Correct the ticker or remove it from the pie, then run the backtest again."],
        extra: h("button", { class: "btn ghost", type: "button", onclick: runBacktest }, "Run backtest again") }));
      return;
    }
    toast(`Fetched ${andList(tickers)}.`);
    await runBacktest();
  } catch (e) {
    clearInterval(tick);
    renderBtState("error", { message: e.message });
  }
}

async function runBacktest() {
  if (state.bt.running) return;
  const { req, errs } = readBacktestForm();
  const errEl = $("#btFormError");
  if (errs.length) { errEl.textContent = errs.join(" "); errEl.hidden = false; return; }
  errEl.hidden = true;
  localStorage.setItem("qbot-bt-request", JSON.stringify(req));
  localStorage.setItem(`qbot-bt-request:${req.market}`, JSON.stringify(req));
  state.bt.running = true;
  const btn = $("#btRun");
  btn.disabled = true;
  btn.textContent = "Running…";
  const body = $("#btBody");
  if (!body.hidden) body.classList.add("holding"); // keep the previous render, dimmed
  renderBtState("running", { progress: 0, elapsed: 0 });
  if (matchMedia("(max-width: 880px)").matches) $("#btResults").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  try {
    const result = await runJob("backtest", req, (progress, elapsed, stage) => renderBtState("running", { progress, elapsed, stage }));
    state.bt.result = result;
    renderBtState("none");
    renderBacktest(result);
  } catch (e) {
    const miss = req.strategy === "pie" ? missingTickers(e) : null;
    if (miss?.length) renderBtState("missing", { tickers: miss });
    else renderBtState("error", { message: e.message });
  } finally {
    state.bt.running = false;
    btn.disabled = false;
    btn.textContent = "Run backtest";
    body.classList.remove("holding");
  }
}

// ============================================================ backtest results
function section(title, desc, ...content) {
  return h("section", { class: "sheet-section" },
    h("div", { class: "section-head" }, h("div", null, h("h3", null, title), desc ? h("p", null, desc) : null)), ...content);
}
function sectionWithTools(title, desc, tools, ...content) {
  return h("section", { class: "sheet-section" },
    h("div", { class: "section-head" }, h("div", null, h("h3", null, title), desc ? h("p", null, desc) : null), h("div", { class: "section-tools" }, ...tools)), ...content);
}
function legend(items) {
  return h("div", { class: "chart-legend" }, ...items.map((it) => h("span", null,
    h("span", { class: it.rect ? "legend-rect" : "key-swatch", style: { background: it.color } }), it.name)));
}

/** A "Show as table" toggle that builds its table lazily. */
function tableToggle(build, label = "Show as table") {
  build = atMarket(build);
  const holder = h("div", { class: "chart-table", hidden: true });
  const btn = h("button", { type: "button", class: "btn link table-toggle", "aria-expanded": "false" }, label);
  btn.addEventListener("click", () => {
    const open = holder.hidden;
    if (open && !holder.firstChild) holder.appendChild(build());
    holder.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    btn.textContent = open ? "Hide table" : label;
  });
  return [btn, holder];
}

/** Generic ledger table. cols: [{key, label, align:'r', fmt:(v,row)=>string|Node, cls}] */
function table(cols, rows, { caption, cls = "", scroll = false, totalRow } = {}) {
  const t = h("table", { class: cls },
    caption ? h("caption", null, caption) : null,
    h("thead", null, h("tr", null, ...cols.map((c) => h("th", { scope: "col", class: [c.align === "r" ? "r" : "", c.hideSm ? "hide-sm" : ""].join(" ").trim() || null }, c.label)))),
    h("tbody", null, ...rows.map((r) => h("tr", { class: r.__cls || null }, ...cols.map((c) => {
      const v = c.fmt ? c.fmt(r[c.key], r) : r[c.key];
      return h("td", { class: [c.align === "r" ? "r" : "", c.hideSm ? "hide-sm" : "", c.cls ? (typeof c.cls === "function" ? c.cls(r) : c.cls) : ""].join(" ").trim() || null }, v ?? "");
    }))), totalRow || null));
  return h("div", { class: "table-wrap" + (scroll ? " scroll" : ""), tabindex: scroll ? 0 : null, role: scroll ? "region" : null, "aria-label": scroll ? caption || "Table" : null }, t);
}

/** Generic columns for an array of objects whose keys we may not know (pending orders, etc.). */
// The server's JSON keys arrive sorted alphabetically; show the familiar ones first.
const COL_ORDER = ["date", "ticker", "side", "shares", "qty", "price", "est_price", "value", "notional", "est_notional", "weight", "when", "reason"];
function autoCols(rows) {
  const keys = [];
  for (const r of rows) for (const k of Object.keys(r)) if (!keys.includes(k)) keys.push(k);
  const rank = (k) => (COL_ORDER.includes(k) ? COL_ORDER.indexOf(k) : COL_ORDER.length);
  keys.sort((a, b) => rank(a) - rank(b));
  return keys.map((k) => {
    const sample = rows.find((r) => r[k] != null)?.[k];
    const numeric = typeof sample === "number";
    const money = /price|value|notional|equity|capital|cost|fee|commission|slippage|amount/i.test(k);
    const pctK = /weight|pct|return|share_of/i.test(k);
    return {
      key: k, label: humanize(k), align: numeric ? "r" : null,
      fmt: (v) => (v == null ? "" : !numeric ? (k === "side" ? humanize(String(v)) : /date|created/.test(k) ? fmt.day(v) : String(v))
        : k === "shares" || k === "qty" ? fmt.shares(v) : money ? fmt.money(v) : pctK ? fmt.pct(v, 1) : String(+v.toFixed(4))),
    };
  });
}

function destroyCharts(list) { list.forEach((c) => c.destroy()); list.length = 0; }

function renderBacktest(res) {
  const body = $("#btBody");
  destroyCharts(state.bt.charts);
  const m = res.metrics || {}, b = res.benchmark_metrics || {}, s = res.series || {}, req = res.request || {};
  const mk = res.market?.id || req.market || "us";
  useMarket(mk);
  const cap = req.capital ?? s.equity?.[0];
  const paidIn = isNum(m.contributions) && m.contributions > 0 ? m.contributions : 0;
  const dates = s.dates || [];
  if (mk === "mixed") delete s.exposure; // always fully invested, so the chart would say nothing
  const sheet = h("div", { class: "sheet" });

  // ---- 1. verdict in plain words
  const costs = res.costs || {};
  const years = dates.length > 1 ? (parseDay(dates[dates.length - 1]) - parseDay(dates[0])) / (365.25 * 864e5) : null;
  const live = m.expected_live_sharpe || {};
  const v1 = paidIn
    ? `Starting with ${fmt.money(cap)} on ${fmt.day(dates[0])} and adding ${fmt.money(req.monthly_contribution)} a month (${fmt.money(cap + paidIn)} paid in all told), the strategy ended at ${fmt.money(m.final_equity)} on ${fmt.day(dates[dates.length - 1])}. Its time-weighted yearly return was ${fmt.pct(m.cagr)}${isNum(m.money_weighted_return) ? `, and the return on your money as you paid it in was ${fmt.pct(m.money_weighted_return)} a year` : ""}. The same payments into ${MK.bench} would have ended at ${fmt.money(b.final_equity)} (${fmt.pct(b.cagr)} a year).`
    : `Starting with ${fmt.money(cap)} on ${fmt.day(dates[0])}, the strategy ended at ${fmt.money(m.final_equity)} on ${fmt.day(dates[dates.length - 1])}, a yearly return of ${fmt.pct(m.cagr)}. Holding ${MK.bench} instead would have ended at ${fmt.money(b.final_equity)} (${fmt.pct(b.cagr)} a year).`;
  const v2 = `Along the way it paid ${fmt.money(costs.total_costs)} in trading costs${req.taxes?.enabled ? " and taxes" : ""}, ${paidIn && isNum(costs.total_costs) ? `${fmt.pct(costs.total_costs / (cap + paidIn), 1)} of the money paid in` : `${fmt.pct(costs.costs_pct_of_capital, 1)} of the starting sum`} or about ${fmt.pct(m.cost_drag_annual, 2)} a year. Its worst drop was ${fmt.pct(Math.abs(m.max_drawdown ?? NaN), 1)}, against ${fmt.pct(Math.abs(b.max_drawdown ?? NaN), 1)} for ${MK.bench}.`;
  const v3 = isNum(live.realistic)
    ? `Don’t expect the backtest Sharpe ratio of ${fmt.num(m.sharpe)} live. After allowing for the configurations tried and the usual decay of published effects, a realistic estimate is ${fmt.num(live.realistic)}${isNum(live.pessimistic) ? ` and a cautious one ${fmt.num(live.pessimistic)}` : ""}.`
    : null;
  const metaBits = [
    `Market: ${marketShort(mk)} in ${MK.code}`,
    req.strategy ? `Strategy: ${strategyName(req.strategy, mk)}` : null,
    `Broker preset: ${brokerName(req.broker)}`,
    mk === "mixed" ? `Most crypto: ${fmt.pct(req.params?.crypto_cap ?? 0.3, 0)} of the account` : null,
    mk === "mixed" ? "Fills: at each day’s Xetra close" : `Fills: next ${mk === "crypto" ? "day’s 00:00 UTC open" : `day’s ${req.execution === "close" ? "close" : "open"}`}`,
    req.strategy ? null : `Sleeves: ${Object.entries(req.sleeves || {}).filter(([, on]) => on).map(([k]) => sleeveName(k)).join(", ") || "none"}`,
    req.strategy ? null : `Overlays: ${Object.entries(req.overlays || {}).filter(([, on]) => on).map(([k]) => overlayName(k)).join(", ") || "none"}`,
    mk !== "us" ? null : req.taxes?.enabled ? `Taxes on (${fmt.pct(req.taxes.short_term_rate, 1)} short-term)` : "Taxes off",
    years ? `${years.toFixed(1)} years` : null,
  ].filter(Boolean);
  sheet.appendChild(h("section", { class: "sheet-section" },
    h("h2", { class: "sr-only" }, "Backtest result"),
    mk === "mixed" ? h("div", { class: "margin-note" }, ...verdictNote()) : null,
    h("p", { class: "verdict" }, v1),
    h("p", { class: "verdict sub" }, v2),
    v3 ? h("p", { class: "verdict sub" }, v3) : null,
    h("div", { class: "run-meta" }, ...metaBits.map((t) => h("span", null, t)))));

  if (res.pie) sheet.appendChild(pieSection(res));

  // ---- 2. forest plot + strategy/SPY ledger
  sheet.appendChild(section("How sure can we be?",
    `Each row shows the backtest’s estimate, the range it could plausibly have been with different luck (bootstrap confidence interval), and ${MK.bench} over the same dates.`,
    buildForest(m, b)));
  sheet.appendChild(section(`Every measure, strategy and ${MK.bench}`, "The full ledger behind the summary above. All figures are after costs.", buildStatLedger(m, b)));

  // ---- 3. equity, drawdown, exposure
  const xs = dates.map(parseDay);
  const eqHost = h("div");
  let log = localStorage.getItem("qbot-log") !== "0";
  const logToggle = h("label", { class: "toggle" }, h("input", { type: "checkbox", checked: log }), "Log scale");
  const drawEq = atMarket(() => {
    state.bt.charts = state.bt.charts.filter((c) => c !== drawEq.chart);
    drawEq.chart?.destroy();
    drawEq.chart = lineChart(eqHost, {
      x: xs, kind: "date", log, height: 340, endLabels: true, yFormat: (v) => fmt.money(v), tickFormat: fmt.moneyCompact,
      refLines: isNum(cap) ? [{ y: cap, label: `Starting sum ${fmt.moneyCompact(cap)}` }] : [],
      ariaLabel: `Account value from ${fmt.day(dates[0])} to ${fmt.day(dates[dates.length - 1])}, strategy against ${MK.bench}. Use arrow keys to read values.`,
      series: [
        { name: MK.bench, values: s.benchmark || [], color: "var(--bench)", width: 1.5 },
        { name: "Strategy", values: s.equity || [], color: "var(--blue)", width: 2 },
      ],
    });
    state.bt.charts.push(drawEq.chart);
  });
  logToggle.querySelector("input").addEventListener("change", (e) => { log = e.target.checked; localStorage.setItem("qbot-log", log ? "1" : "0"); drawEq(); });

  // SPY drawdown computed from its curve so both can be compared on one axis
  const bdd = [];
  let peak = -Infinity;
  for (const v of s.benchmark || []) { peak = Math.max(peak, v); bdd.push(v / peak - 1); }
  const dd = (s.drawdown || []).map(maxDD);
  const ddHost = h("div"), exHost = h("div");
  const monthly = () => {
    const rows = [];
    for (let i = 0; i < dates.length; i++) {
      if (i === dates.length - 1 || dates[i].slice(0, 7) !== dates[i + 1].slice(0, 7)) rows.push({ date: dates[i], eq: s.equity?.[i], bm: s.benchmark?.[i], dd: dd[i], bdd: bdd[i], ex: s.exposure?.[i] });
    }
    return table([
      { key: "date", label: "Month end", fmt: (v) => fmt.day(v) },
      { key: "eq", label: "Strategy", align: "r", fmt: (v) => fmt.money(v) },
      { key: "bm", label: MK.bench, align: "r", fmt: (v) => fmt.money(v) },
      { key: "dd", label: "Strategy below peak", align: "r", fmt: (v) => fmt.pct(v, 1) },
      { key: "bdd", label: `${MK.bench} below peak`, align: "r", fmt: (v) => fmt.pct(v, 1) },
      { key: "ex", label: "Invested", align: "r", fmt: (v) => fmt.pct(v, 0) },
    ], rows.reverse(), { caption: "Account value at each month end, newest first", scroll: true });
  };
  sheet.appendChild(sectionWithTools("Growth of the account",
    `${fmt.money(cap)}${paidIn ? ` plus ${fmt.money(req.monthly_contribution)} a month` : ""} invested in the strategy and in ${MK.bench}, after every cost. On a log scale equal distances mean equal percentage moves.`,
    [logToggle],
    legend([{ name: "Strategy", color: "var(--blue)" }, { name: `${MK.bench} (total return)`, color: "var(--bench)" }]),
    eqHost,
    h("div", { class: "chart-stack", style: { marginTop: "1.5rem" } },
      h("div", null, h("p", { class: "chart-caption" }, "Distance below the previous peak"), legend([{ name: "Strategy", color: "var(--blue)" }, { name: MK.bench, color: "var(--bench)" }]), ddHost),
      s.exposure?.length ? h("div", null, h("p", { class: "chart-caption" }, "Share of the account invested (the rest is cash)"), exHost) : null),
    ...tableToggle(monthly)));

  // ---- 4. costs
  sheet.appendChild(costSection(costs, cap, m, req));

  // ---- 5. annual returns
  const annual = res.annual || [];
  const anHost = h("div");
  const worse = annual.filter((a) => isNum(a.strategy) && isNum(a.benchmark) && a.strategy < a.benchmark).length;
  sheet.appendChild(section("Year by year",
    !annual.length ? null : worse * 2 > annual.length
      ? `The strategy trailed ${MK.bench} in ${worse} of ${annual.length} calendar years. Expect to spend many years behind the benchmark.`
      : `The strategy trailed ${MK.bench} in ${worse} of ${annual.length} calendar years. Even a strategy that wins over the whole period loses some years, often several in a row.`,
    legend([{ name: "Strategy", color: "var(--blue)", rect: true }, { name: MK.bench, color: "var(--bench)", rect: true }]),
    anHost,
    ...tableToggle(() => table([
      { key: "year", label: "Year" },
      { key: "strategy", label: "Strategy", align: "r", fmt: (v) => fmt.pct(v, 1) },
      { key: "benchmark", label: MK.bench, align: "r", fmt: (v) => fmt.pct(v, 1) },
      { key: "diff", label: "Difference", align: "r", fmt: (_, r) => fmt.pct(r.strategy - r.benchmark, 1, { signed: true }) },
    ], [...annual].reverse(), { caption: "Calendar-year returns after costs" }))));

  // ---- 6. sleeves, positions, trades
  if (mk !== "mixed") sheet.appendChild(sleevesSection(res.sleeves || []));
  sheet.appendChild(positionsSection(res.positions || [], "Holdings at the end of the backtest", `What the account held on ${fmt.day(dates[dates.length - 1])}.`));
  sheet.appendChild(tradesSection(res.trades || [], "Most recent trades", "The last trades of the backtest with what each one cost. Slippage is the spread and impact paid on that fill."));

  body.replaceChildren(sheet);
  body.hidden = false;
  // charts need to be in the DOM to measure
  drawEq();
  state.bt.charts.push(lineChart(ddHost, {
    x: xs, kind: "date", height: 170, yFormat: (v) => fmt.pct(v, 1), tickFormat: (v) => fmt.pct(v, 0), includeZero: true,
    ariaLabel: `Drawdown: distance below the previous peak, strategy against ${MK.bench}.`,
    series: [
      { name: MK.bench, values: bdd, color: "var(--bench)", width: 1.5 },
      { name: "Strategy", values: dd, color: "var(--blue)", width: 2, area: true, areaTo: 0 },
    ],
  }));
  if (s.exposure?.length) state.bt.charts.push(lineChart(exHost, {
    x: xs, kind: "date", height: 120, yFormat: (v) => fmt.pct(v, 0), includeZero: true, yMax: 1,
    ariaLabel: "Share of the account invested over time.",
    series: [{ name: "Invested", values: s.exposure, color: "var(--blue)", width: 1.5, area: true, areaTo: 0 }],
  }));
  if (annual.length) state.bt.charts.push(columnChart(anHost, {
    categories: annual.map((a) => a.year), height: 250, yFormat: (v) => fmt.pct(v, 1), tickFormat: (v) => fmt.pct(v, 0),
    ariaLabel: `Calendar-year returns, strategy against ${MK.bench}. Use arrow keys to read each year.`,
    series: [
      { name: "Strategy", values: annual.map((a) => a.strategy), color: "var(--blue)" },
      { name: MK.bench, values: annual.map((a) => a.benchmark), color: "var(--bench)" },
    ],
  }));
  const forest = sheet.querySelector(".forest");
  if (forest) { forest.classList.add("animate"); setTimeout(() => forest.classList.remove("animate"), 1600); }
}

function pieSection(res) {
  const pie = res.pie;
  const conc = pie.concentration || {};
  const full = pie.comparison?.full, since = pie.comparison?.since_2022;
  const warnText = String(pie.hindsight_text || "").replace(/^Hindsight warning:\s*/, "").replace(/^./, (c) => c.toUpperCase());
  const cmp = (block, caption) => {
    if (!block) return null;
    const rows = [
      { name: "Your pie", ...block.pie, __cls: "pie-own" },
      { name: "SPY", ...block.spy },
      block.qqq ? { name: "QQQ", ...block.qqq } : null,
    ].filter(Boolean);
    return table([
      { key: "name", label: "Held", fmt: (v, r) => (r.__cls ? h("b", null, v) : v) },
      { key: "cagr", label: "Yearly return", align: "r", fmt: (v) => fmt.pct(v, 1) },
      { key: "sharpe", label: "Sharpe", align: "r", fmt: (v) => fmt.num(v) },
      { key: "max_drawdown", label: "Worst drop", align: "r", fmt: (v) => fmt.pct(maxDD(v), 1) },
      { key: "worst_year", label: "Worst year", align: "r", fmt: (v) => fmt.pct(v, 1) },
    ], rows, { caption, cls: "stat-ledger pie-compare", scroll: true });
  };
  const holdings = pie.holdings || [];
  const late = holdings.filter((x) => x.listed_after_start);
  const top1 = conc.top1 || {}, top3 = conc.top3 || {};
  const concText = isNum(top1.share)
    ? `${top1.tickers?.[0]} alone made ${fmt.pct(top1.share, 0)} of the money the holdings gained; the top three (${andList(top3.tickers || [])}) made ${fmt.pct(top3.share, 0)}.`
    : "The holdings lost money in total, so there is no gain to split between them.";
  const meter = (label, v) => h("div", null,
    h("div", { class: "meter-label" }, h("span", null, label), h("b", { class: "num" }, fmt.pct(v, 0))),
    h("div", { class: "progress-track", role: "meter", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round((v || 0) * 100), "aria-label": label },
      h("div", { class: "progress-fill", style: { width: `${Math.max(0, Math.min(1, v || 0)) * 100}%` } })));
  const years = () => table([
    { key: "year", label: "Year", fmt: (v, r) => (r.partial ? `${v} (part)` : String(v)) },
    { key: "pie", label: "Your pie", align: "r", fmt: (v) => fmt.pct(v, 1) },
    { key: "spy", label: "SPY", align: "r", fmt: (v) => fmt.pct(v, 1) },
    { key: "qqq", label: "QQQ", align: "r", fmt: (v) => (v == null ? "n/a" : fmt.pct(v, 1)) },
  ], [...(pie.annual || [])].reverse(), { caption: "Calendar-year returns after costs, newest first" });
  return section("The pie, holding by holding",
    `Each holding at its target weight and what it earned for the account. The pie sits next to SPY (the S&P 500) and QQQ (the Nasdaq-100), held over the same dates with the same deposits and costs.`,
    h("div", { class: "pie-warning", role: "note" }, h("p", null, h("b", null, "Hindsight warning. "), warnText)),
    h("div", { class: "ledger-pair" },
      cmp(full, `Whole run, ${fmt.day(full?.start)} to ${fmt.day(full?.end)}`),
      since ? cmp(since, `From ${fmt.day(since.start)}, through the 2022 fall`) : h("p", { class: "muted small" }, "The run starts in 2022 or later, so there is no separate from-2022 comparison.")),
    h("div", { class: "pie-concentration" },
      h("p", null, concText),
      isNum(top1.share) ? h("div", { class: "meters" }, meter(`Top holding (${top1.tickers?.[0]})`, top1.share), meter("Top three holdings", top3.share)) : null),
    table([
      { key: "ticker", label: "Ticker", fmt: (v) => h("b", null, v) },
      { key: "weight", label: "Target", align: "r", fmt: (v) => meterCell(v) },
      { key: "final_weight", label: "At the end", align: "r", hideSm: true, fmt: (v) => fmt.pct(v, 1) },
      { key: "first_date", label: "First price", align: "r", hideSm: true, fmt: (v, r) => (r.listed_after_start ? h("b", null, fmt.day(v)) : fmt.day(v)) },
      { key: "gain", label: "Gained", align: "r", fmt: (v) => fmt.money(v) },
      { key: "share_of_gain", label: "Share of gain", align: "r", fmt: (v) => (isNum(v) ? meterCell(v) : "n/a") },
    ], holdings, { caption: "Holdings, largest gain first", scroll: holdings.length > 16 }),
    h("p", { class: "cost-zero" }, [
      late.length ? `Bought later, when they first had a price: ${late.map((x) => `${x.ticker} (${fmt.day(x.first_date)})`).join(", ")}. All holdings exist from ${fmt.day(pie.all_listed_from)}.` : null,
      `Rebalancing: ${pie.rebalance === "drift" ? "drift" : pie.rebalance === "monthly" ? "monthly" : "never"}.`,
      pie.costs_modelled || null,
    ].filter(Boolean).join(" ")),
    ...tableToggle(years, "Show each year against SPY and QQQ"));
}

function buildForest(m, b) {
  const rows = [];
  const wrap = h("div", null);
  const forest = h("div", { class: "forest", role: "list" });
  const pad = (lo, hi, frac = 0.12) => { const d = (hi - lo) || Math.abs(hi) || 1; return [lo - d * frac, hi + d * frac]; };
  const finite = (...a) => a.flat().filter(isNum);

  // CAGR
  if (isNum(m.cagr)) {
    const vals = finite(m.cagr, m.cagr_ci || [], b.cagr, 0);
    rows.push({ name: "Yearly return", help: "CAGR after all costs", value: fmt.pct(m.cagr), sub: m.cagr_ci ? `${fmt.pct(m.cagr_ci[0])} to ${fmt.pct(m.cagr_ci[1])}` : null,
      domain: pad(Math.min(...vals), Math.max(...vals)), est: m.cagr, ci: m.cagr_ci, bench: b.cagr, fmt: (v) => fmt.pct(v, 0), zero: true,
      sr: `Yearly return ${fmt.pct(m.cagr)}, interval ${m.cagr_ci ? fmt.pct(m.cagr_ci[0]) + " to " + fmt.pct(m.cagr_ci[1]) : "not available"}, ${MK.bench} ${fmt.pct(b.cagr)}.` });
  }
  // Sharpe and expected-live Sharpe share one scale so the haircut is visible
  const live = m.expected_live_sharpe || {};
  if (isNum(m.sharpe)) {
    const vals = finite(m.sharpe, m.sharpe_ci || [], b.sharpe, live.realistic, live.pessimistic, 0);
    const dom = pad(Math.min(...vals), Math.max(...vals));
    rows.push({ name: "Sharpe ratio, backtest", help: "Return per unit of risk", value: fmt.num(m.sharpe), sub: m.sharpe_ci ? `${fmt.num(m.sharpe_ci[0])} to ${fmt.num(m.sharpe_ci[1])}` : null,
      domain: dom, est: m.sharpe, ci: m.sharpe_ci, bench: b.sharpe, fmt: (v) => fmt.num(v, 1), zero: true,
      sr: `Backtest Sharpe ${fmt.num(m.sharpe)}, interval ${m.sharpe_ci ? fmt.num(m.sharpe_ci[0]) + " to " + fmt.num(m.sharpe_ci[1]) : "not available"}, ${MK.bench} ${fmt.num(b.sharpe)}.` });
    if (isNum(live.realistic)) {
      const lo = isNum(live.pessimistic) ? live.pessimistic : live.realistic;
      rows.push({ name: "Sharpe ratio, expected live", help: "After overfitting and decay haircuts", value: fmt.num(live.realistic), sub: isNum(live.pessimistic) ? `cautious ${fmt.num(live.pessimistic)}` : null,
        domain: dom, est: null, ci: [lo, live.realistic], live: [live.pessimistic, live.realistic], from: m.sharpe, bench: b.sharpe, fmt: (v) => fmt.num(v, 1), zero: true,
        sr: `Expected live Sharpe: realistic ${fmt.num(live.realistic)}, cautious ${fmt.num(live.pessimistic)}.` });
    }
  }
  // Max drawdown (drawn as a negative number)
  if (isNum(m.max_drawdown)) {
    const ci = m.maxdd_ci ? m.maxdd_ci.map(maxDD).sort((a, c) => a - c) : null;
    const vals = finite(maxDD(m.max_drawdown), ci || [], maxDD(b.max_drawdown), 0);
    rows.push({ name: "Worst drop", help: "Largest fall from a peak", value: fmt.pct(maxDD(m.max_drawdown), 1), sub: ci ? `${fmt.pct(ci[0], 0)} to ${fmt.pct(ci[1], 0)}` : null,
      domain: [Math.min(...vals) * 1.12, 0], est: maxDD(m.max_drawdown), ci, bench: maxDD(b.max_drawdown), fmt: (v) => fmt.pct(v, 0),
      sr: `Worst drop ${fmt.pct(maxDD(m.max_drawdown), 1)}, ${MK.bench} ${fmt.pct(maxDD(b.max_drawdown), 1)}.` });
  }
  rows.forEach((r, i) => {
    const plot = h("div", { class: "forest-plot" });
    forest.appendChild(h("div", { class: "forest-row", role: "listitem" },
      h("div", { class: "forest-name" }, r.name, h("small", null, r.help)),
      h("div", { class: "forest-value" }, r.value, r.sub ? h("small", null, r.sub) : null),
      plot, h("span", { class: "sr-only" }, r.sr)));
    r.plot = plot;
    r.delay = i * 0.08;
  });
  wrap.appendChild(forest);
  wrap.appendChild(h("p", { class: "forest-scale-note" },
    h("span", { class: "forest-key" }, keySvg("est"), "Backtest estimate"),
    h("span", { class: "forest-key" }, keySvg("band"), "Confidence interval"),
    h("span", { class: "forest-key" }, keySvg("live"), "Expected live, after the haircut"),
    h("span", { class: "forest-key" }, keySvg("bench"), MK.bench)));
  // probability meters
  const meters = [];
  if (isNum(m.psr)) meters.push(["Chance the true Sharpe is above zero (PSR)", m.psr]);
  if (isNum(m.dsr)) meters.push(["Same, after counting every configuration tried (DSR)", m.dsr]);
  if (meters.length) wrap.appendChild(h("div", { class: "meters", style: { marginTop: "1.1rem", display: "grid", gap: ".6rem" } },
    ...meters.map(([label, v]) => h("div", null,
      h("div", { style: { display: "flex", justifyContent: "space-between", gap: "1rem", fontSize: "var(--t-sm)" } }, h("span", null, label), h("b", { class: "num" }, fmt.prob(v))),
      h("div", { class: "progress-track", role: "meter", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(v * 100), "aria-label": label },
        h("div", { class: "progress-fill", style: { width: `${Math.max(0, Math.min(1, v)) * 100}%` } }))))));
  // mount the plots once attached
  requestAnimationFrame(() => rows.forEach((r) => state.bt.charts.push(forestSVG(r.plot, r))));
  return wrap;
}
function keySvg(kind) {
  const NS = "http://www.w3.org/2000/svg";
  const s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 22 16"); s.setAttribute("width", "22"); s.setAttribute("height", "16");
  s.setAttribute("class", "forest-svg"); s.setAttribute("aria-hidden", "true");
  s.style.height = "16px"; s.style.width = "22px";
  const add = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); s.appendChild(e); };
  if (kind === "est") add("circle", { cx: 11, cy: 8, r: 6, class: "est" });
  if (kind === "band") { add("rect", { x: 1, y: 2, width: 20, height: 12, rx: 3, class: "band" }); add("path", { d: "M1 2v12M21 2v12", class: "whisk" }); }
  if (kind === "live") add("circle", { cx: 11, cy: 8, r: 5, class: "live" });
  if (kind === "bench") add("line", { x1: 11, x2: 11, y1: 1, y2: 15, class: "bench" });
  return s;
}

function buildStatLedger(m, b) {
  const keys = ["final_equity", "total_return", "cagr", "vol", "sharpe", "sortino", "max_drawdown", "max_dd_days", "calmar", "ulcer",
    "turnover_annual", "cost_drag_annual", "hit_rate", "exposure", "beta", "alpha_annual", "alpha_t", "psr", "dsr"];
  const extra = Object.keys(m).filter((k) => !keys.includes(k) && isNum(m[k]));
  const rows = [...keys, ...extra].filter((k) => k in m).map((k) => ({ k, label: benchify(METRICS[k]?.[0] || humanize(k)), s: m[k], b: b[k] }));
  const f = (k, v) => (v == null ? "n/a" : (METRICS[k]?.[1] || ((x) => (isNum(x) ? String(+x.toFixed(3)) : String(x))))(v));
  const cols = [
    { key: "label", label: "Measure" },
    { key: "s", label: "Strategy", align: "r", fmt: (v, r) => f(r.k, v) },
    { key: "b", label: MK.bench, align: "r", fmt: (v, r) => f(r.k, v) },
  ];
  const half = Math.ceil(rows.length / 2);
  return h("div", { class: "ledger-pair" },
    table(cols, rows.slice(0, half), { cls: "stat-ledger", caption: "Returns and risk" }),
    table(cols, rows.slice(half), { cls: "stat-ledger", caption: "Trading, exposure and confidence" }));
}

function costSection(costs, cap, m = {}, req = {}, { compact = false } = {}) {
  const costRows = [], income = [];
  for (const [k, v] of Object.entries(costs || {})) {
    if (COST_META_KEYS.has(k) || !isNum(v)) continue;
    if (INCOME[k]) income.push({ k, v, label: INCOME[k][0], help: INCOME[k][1] });
    else costRows.push({ k, v: Math.abs(v), label: COSTS[k]?.[0] || humanize(k), help: COSTS[k]?.[1] || null });
  }
  if (!costRows.length && !income.length) {
    return section("Where the money went", null, h("p", { class: "muted" }, "No costs recorded yet. They appear after the first fills."));
  }
  const paid = costRows.filter((r) => r.v > 0).sort((a, c) => c.v - a.v);
  const zero = costRows.filter((r) => !(r.v > 0));
  const total = isNum(costs.total_costs) ? costs.total_costs : paid.reduce((a, r) => a + r.v, 0);
  const max = Math.max(...paid.map((r) => r.v), ...income.map((r) => r.v), 1);
  const pctCap = isNum(costs.costs_pct_of_capital) ? costs.costs_pct_of_capital : isNum(cap) ? total / cap : null;
  const bar = (v, cls = "") => h("div", { class: `cost-bar ${cls}`, style: { width: `${Math.max(0.5, (v / max) * 100)}%` } });
  const shareOf = (v) => (total > 0 ? fmt.pct(v / total, 0) : "");
  const tbl = h("table", { class: "cost-table" },
    h("caption", { class: "sr-only" }, "Costs paid and income received"),
    h("thead", null, h("tr", null, h("th", { scope: "col" }, "Item"), h("th", { scope: "col", class: "r" }, "Amount"), h("th", { scope: "col", class: "r" }, "Share"), h("th", { scope: "col" }, h("span", { class: "sr-only" }, "Relative size")))),
    h("tbody", null,
      ...paid.map((r) => h("tr", null,
        h("td", { class: "wrap" }, h("span", null, r.label), r.help && !compact ? h("small", { class: "muted", style: { display: "block", fontSize: "var(--t-xs)" } }, r.help) : null),
        h("td", { class: "r amt" }, fmt.money(r.v)), h("td", { class: "r muted" }, shareOf(r.v)), h("td", { class: "bar-cell" }, bar(r.v)))),
      h("tr", { class: "total" }, h("td", null, "Total paid away"), h("td", { class: "r amt" }, fmt.money(total)), h("td", { class: "r" }, pctCap != null ? `${fmt.pct(pctCap, 1)} of start` : ""), h("td", null)),
      income.length ? h("tr", { class: "group" }, h("td", { colspan: 4 }, "Money coming in (already inside the returns)")) : null,
      ...income.map((r) => h("tr", { class: "income" },
        h("td", { class: "wrap" }, h("span", null, r.label), !compact ? h("small", { class: "muted", style: { display: "block", fontSize: "var(--t-xs)" } }, r.help) : null),
        h("td", { class: "r amt" }, fmt.money(r.v)), h("td", null), h("td", { class: "bar-cell" }, bar(r.v, "income"))))));
  const drag = m.cost_drag_annual;
  const headline = `Costs took ${fmt.money(total)}${pctCap != null ? `, ${fmt.pct(pctCap, 1)} of the starting sum` : ""}${isNum(drag) ? `. That is a drag of about ${fmt.pct(drag, 2)} on every year’s return` : ""}.`;
  return section("Where the money went",
    compact ? null : MK.id === "mixed" ? "Every cost the backtest charged, largest first: 0.20% of each crypto trade, 0.05% of each fund trade, and the crypto products’ own yearly fee."
      : "Every cost the backtest charged, largest first. Spread and impact are estimates from each stock’s liquidity; fees follow the current SEC and FINRA schedules.",
    h("p", { class: "cost-headline" }, headline),
    h("div", { class: "table-wrap" }, tbl),
    zero.length ? h("p", { class: "cost-zero" }, `Also modelled, and ${fmt.money(0)} with these settings: ${zero.map((r) => r.label.toLowerCase()).join(", ")}.`) : null,
    costs.taxes > 0 && isNum(costs.deferred_tax_estimate) ? h("p", { class: "cost-zero" },
      `Taxes above are the ones paid each year. Selling everything at the end would add about ${fmt.money(costs.deferred_tax_estimate)} more${costs.wash_sale_disallowed > 0 ? `; ${fmt.money(costs.wash_sale_disallowed)} of losses were deferred by the wash-sale rule along the way` : ""}.`) : null);
}

function sleevesSection(sleeves) {
  if (!sleeves.length) return h("div");
  return section("Sleeves", "How each part of the strategy did on its own, and how much of the account it got on average.",
    table([
      { key: "id", label: "Sleeve", fmt: (v) => sleeveName(v) },
      { key: "weight_avg", label: "Average weight", align: "r", fmt: (v) => meterCell(v) },
      { key: "cagr", label: "Yearly return", align: "r", fmt: (v) => fmt.pct(v, 1) },
      { key: "sharpe", label: "Sharpe", align: "r", fmt: (v) => fmt.num(v) },
    ], sleeves));
}
function meterCell(v) {
  return h("span", { class: "cell-meter" }, fmt.pct(v, 0), h("i", { "aria-hidden": "true" }, h("b", { style: { width: `${Math.min(1, Math.max(0, v || 0)) * 100}%` } })));
}
function positionsSection(positions, title, desc) {
  const rows = [...positions].sort((a, c) => (c.value || 0) - (a.value || 0));
  const total = rows.reduce((a, r) => a + (r.value || 0), 0);
  const known = ["ticker", "shares", "value", "weight"];
  const extraCols = autoCols(rows).filter((c) => !known.includes(c.key));
  return section(title, rows.length ? `${desc} ${rows.length} position${rows.length === 1 ? "" : "s"} worth ${fmt.money(total)}.` : desc,
    rows.length ? table([
      { key: "ticker", label: "Ticker", fmt: (v) => h("b", null, v) },
      { key: "shares", label: "Shares", align: "r", fmt: (v) => fmt.shares(v) },
      { key: "value", label: "Value", align: "r", fmt: (v) => fmt.money(v) },
      { key: "weight", label: "Weight", align: "r", fmt: (v) => meterCell(v) },
      ...extraCols,
    ], rows, { scroll: rows.length > 14, caption: title }) : h("p", { class: "muted" }, "No positions: the account is all cash."));
}
function tradesSection(trades, title, desc, { showAllKey } = {}) {
  const all = [...trades].sort((a, c) => String(c.date).localeCompare(String(a.date)));
  const holder = h("div");
  let showAll = false;
  const draw = () => {
    const rows = showAll ? all : all.slice(0, 25);
    holder.replaceChildren(
      table([
        { key: "date", label: "Date", fmt: (v) => fmt.day(v) },
        { key: "ticker", label: "Ticker", fmt: (v) => h("b", null, v) },
        { key: "shares", label: "Side", fmt: (v) => (v < 0 ? "Sell" : "Buy"), cls: (r) => (r.shares < 0 ? "side-sell" : "side-buy") },
        { key: "shares", label: "Shares", align: "r", fmt: (v) => fmt.shares(v) },
        { key: "price", label: "Price", align: "r", fmt: (v) => fmt.money(v) },
        { key: "notional", label: "Value", align: "r", fmt: (v) => fmt.money(v) },
        { key: "commission", label: "Commission", align: "r", fmt: (v) => fmt.money(v) },
        { key: "fees", label: "Fees", align: "r", fmt: (v) => fmt.money(v) },
        { key: "slippage", label: "Slippage", align: "r", fmt: (v) => fmt.money(v) },
        { key: "_cost", label: "Total cost", align: "r", cls: "cost", fmt: (_, r) => fmt.money((r.commission || 0) + (r.fees || 0) + (r.slippage || 0)) },
      ], rows, { scroll: showAll, caption: title }),
      ...(all.length <= 25 ? [] : [h("button", { type: "button", class: "btn link table-toggle", onclick: () => { showAll = !showAll; draw(); } }, showAll ? "Show the latest 25" : `Show all ${all.length} trades`)]));
  };
  if (all.length) draw();
  return section(title, desc, all.length ? holder : h("p", { class: "muted" }, "No trades yet."));
}

// ============================================================ capital sweep
function renderChips() {
  useMarket(btMarket());
  const ul = $("#swChips");
  ul.replaceChildren(...state.sw.capitals.map((c, i) => h("li", { class: "chip" }, fmt.money(c),
    h("button", { type: "button", "aria-label": `Remove ${fmt.money(c)}`, onclick: () => { state.sw.capitals.splice(i, 1); renderChips(); } }, "×"))));
}
function updateSweepUsing() {
  if (!state.meta) return;
  const { req } = readBacktestForm();
  renderChips();
  $("#swUsing").textContent = `Uses the settings from the Backtest tab: ${marketShort(req.market)}, ${req.strategy ? strategyName(req.strategy, req.market) : "the sleeve portfolio"}, ${brokerName(req.broker)}, ${req.start ? "from " + fmt.day(req.start) : "full history"}${req.end ? " to " + fmt.day(req.end) : ""}, fills at ${req.market === "mixed" ? "that day’s Xetra" : "the next"} ${req.execution === "close" ? "close" : "open"}${req.taxes.enabled ? ", taxes on" : ""}${req.monthly_fixed ? `, ${fmt.money(req.monthly_fixed)} a month in fixed costs` : ""}.`;
}
function initSweep() {
  renderChips();
  const add = () => {
    const v = +$("#swAdd").value;
    if (!isNum(v) || v < 100) { useMarket(btMarket()); $("#swFormError").textContent = `Enter an amount of at least ${fmt.money(100)} to add.`; $("#swFormError").hidden = false; return; }
    $("#swFormError").hidden = true;
    if (!state.sw.capitals.includes(v)) state.sw.capitals.push(v);
    state.sw.capitals.sort((a, b) => a - b);
    $("#swAdd").value = "";
    renderChips();
  };
  $("#swAddBtn").addEventListener("click", add);
  $("#swAdd").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } });
  $("#swForm").addEventListener("submit", (e) => { e.preventDefault(); runSweep(); });
  $("#swState").replaceChildren(stateBox({ title: "No comparison yet", body: ["Press Compare starting sums to run one backtest per amount. With six amounts this takes a few minutes."] }));
}
const swCharts = [];
async function runSweep() {
  if (state.sw.running) return;
  const err = $("#swFormError");
  if (state.sw.capitals.length < 2) { err.textContent = "Add at least two starting sums to compare."; err.hidden = false; return; }
  const { req, errs } = readBacktestForm();
  if (errs.length) { err.textContent = "Fix the Backtest tab first: " + errs.join(" "); err.hidden = false; return; }
  err.hidden = true;
  state.sw.running = true;
  const btn = $("#swRun");
  btn.disabled = true; btn.textContent = "Comparing…";
  const body = $("#swBody");
  if (!body.hidden) body.classList.add("holding");
  const show = (p, el, stage) => $("#swState").replaceChildren(stateBox({
    title: `Running ${state.sw.capitals.length} backtests`,
    body: [stage ? `Now: ${stage}.` : "Same settings, different starting sums."],
    extra: progressBlock(p, el, "Comparison progress"),
  }));
  show(0, 0);
  try {
    const result = await runJob("sweep", { ...req, capitals: state.sw.capitals }, show);
    state.sw.lastMarket = req.market;
    $("#swState").replaceChildren();
    renderSweep(result);
  } catch (e) {
    $("#swState").replaceChildren(stateBox({ title: "The comparison didn’t finish", tone: "error", body: [e.message, "Check the Backtest tab’s settings, then try again."] }));
  } finally {
    state.sw.running = false;
    btn.disabled = false; btn.textContent = "Compare starting sums";
    body.classList.remove("holding");
  }
}
function renderSweep(result) {
  destroyCharts(swCharts);
  useMarket(result?.market?.id || state.sw.lastMarket || "us");
  const rows = [...(result?.rows || [])].sort((a, b) => a.capital - b.capital);
  const body = $("#swBody");
  if (!rows.length) { body.replaceChildren(stateBox({ title: "The comparison came back empty", body: ["The server returned no rows. Try fewer or larger amounts."] })); body.hidden = false; return; }
  const small = rows[0], large = rows[rows.length - 1];
  const best = Math.max(...rows.map((r) => r.cagr));
  const flat = rows.find((r) => best - r.cagr < 0.0025);
  const why = [
    `At ${fmt.money(small.capital)} the bot earned ${fmt.pct(small.cagr)} a year; at ${fmt.money(large.capital)}, ${fmt.pct(large.cagr)}. The strategy is identical, so the gap is costs and rounding.`,
    `Cost drag goes from ${fmt.pct(small.cost_drag_annual, 2)} a year to ${fmt.pct(large.cost_drag_annual, 2)}. Small accounts can’t match the target weights with whole shares, orders under the broker’s minimum get skipped, and fixed costs are a bigger slice of a small balance.${isNum(small.tracking_error_vs_large) ? ` The smallest account drifts ${fmt.pct(small.tracking_error_vs_large, 1)} a year from the largest one (tracking error).` : ""}`,
    flat ? `From about ${fmt.money(flat.capital)} up, more money changes the yearly return by less than a quarter of a percentage point.` : null,
    large.cagr < best - 0.0003 ? `At the top end, market impact starts to take a little back: large orders move prices.` : null,
  ].filter(Boolean);
  const cagrHost = h("div"), dragHost = h("div");
  const sheet = h("div", { class: "sheet" },
    h("section", { class: "sheet-section why" }, h("h3", { style: { marginBottom: ".6rem" } }, "What changes with the starting sum"), ...why.map((t) => h("p", null, t))),
    h("section", { class: "sheet-section" }, h("div", { class: "sweep-charts" },
      h("div", null, h("p", { class: "chart-caption" }, "Yearly return after costs"), cagrHost),
      h("div", null, h("p", { class: "chart-caption" }, "Cost drag per year"), dragHost))),
    h("section", { class: "sheet-section" }, table([
      { key: "capital", label: "Starting sum", fmt: (v) => h("b", null, fmt.money(v)) },
      { key: "final_equity", label: "Final equity", align: "r", fmt: (v) => fmt.money(v) },
      { key: "cagr", label: "Yearly return", align: "r", fmt: (v) => fmt.pct(v, 2) },
      { key: "sharpe", label: "Sharpe", align: "r", fmt: (v) => fmt.num(v) },
      { key: "max_drawdown", label: "Worst drop", align: "r", fmt: (v) => fmt.pct(maxDD(v), 1) },
      { key: "cost_drag_annual", label: "Cost drag per year", align: "r", cls: "cost", fmt: (v) => fmt.pct(v, 2) },
      { key: "costs_pct", label: "Costs, % of start", align: "r", cls: "cost", fmt: (v) => fmt.pct(v, 1) },
      { key: "tracking_error_vs_large", label: "Drift from largest", align: "r", fmt: (v) => fmt.pct(v, 2) },
    ], rows, { caption: "Same strategy, different starting sums" })));
  body.replaceChildren(sheet);
  body.hidden = false;
  const cats = rows.map((r) => fmt.moneyCompact(r.capital));
  swCharts.push(columnChart(cagrHost, { categories: cats, height: 220, yFormat: (v) => fmt.pct(v, 2), tickFormat: (v) => fmt.pct(v, 0),
    ariaLabel: "Yearly return by starting sum", series: [{ name: "Yearly return", values: rows.map((r) => r.cagr), color: "var(--blue)" }] }));
  swCharts.push(columnChart(dragHost, { categories: cats, height: 220, yFormat: (v) => fmt.pct(v, 2), tickFormat: (v) => fmt.pct(v, 1),
    ariaLabel: "Cost drag per year by starting sum", series: [{ name: "Cost drag per year", values: rows.map((r) => r.cost_drag_annual), color: "var(--red)" }] }));
}

// ============================================================ paper trading
const pnMarket = () => $("#pnMarket input:checked")?.value || "us";
const pnStrategy = () => $("#pnStrategies input:checked")?.value ?? "";
function initPaper() {
  const m = state.meta;
  const syncPicks = buildPicks($("#pnPicks"), $("#pnCapital"), pnMarket);
  const syncForm = () => { syncMarketControls($("#paperNew"), pnMarket(), pnStrategy()); syncPicks(); };
  const fillMarket = (mk) => {
    const d = marketDefaults(mk) || {};
    buildStrategyRadios($("#pnStrategies"), mk, d.strategy, "pnStrategyPick", () => { preferBroker($("#pnBroker"), pnMarket(), pnStrategy()); syncForm(); });
    const brokers = brokersFor(mk);
    $("#pnBroker").replaceChildren(...brokers.map((b) => h("option", { value: b.id }, b.name)));
    $("#pnBroker").value = marketInfo(mk)?.default_broker || d.broker || brokers[0]?.id;
    $("#pnCapital").value = d.capital ?? 10000;
    buildSleeveChecks($("#pnSleeves"), m.sleeves, d.sleeves, "pn-sleeve");
    buildChecks($("#pnOverlays"), m.overlays, d.overlays, "pn-overlay");
    syncForm();
  };
  const openForm = (open) => {
    $("#paperNew").hidden = !open;
    $("#paperNewBtn").setAttribute("aria-expanded", String(open));
    if (open) {
      const mk = btMarket(); // start from the market the Backtest tab is on
      buildMarketSwitch($("#pnMarket"), "pnMarketPick", mk, fillMarket);
      fillMarket(mk);
      $("#pnName").value = "";
      $("#pnError").hidden = true;
      $("#pnName").focus();
    } else $("#paperNewBtn").focus();
  };
  $("#paperNewBtn").addEventListener("click", () => openForm($("#paperNew").hidden));
  $("#pnCancel").addEventListener("click", () => openForm(false));
  $("#paperNew").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("#pnError");
    const name = $("#pnName").value.trim();
    const capital = +$("#pnCapital").value;
    const problems = [];
    const mk = pnMarket(), strategy = pnStrategy() || null;
    useMarket(mk);
    if (!name) problems.push("Give the session a name so you can tell it apart.");
    if (!isNum(capital) || capital < 100) problems.push(`Enter a starting sum of at least ${fmt.money(100)}.`);
    const sleeves = readChecks($("#pnSleeves"));
    if (mk === "us" && !strategy && !Object.values(sleeves).some(Boolean)) problems.push("Turn on at least one strategy sleeve.");
    const pie = mk === "us" && strategy === "pie" ? readPie() : null;
    if (pie?.errs.length) problems.push(`Fix the pie in the Backtest tab first: ${pie.errs.join(" ")}`);
    if (problems.length) { err.textContent = problems.join(" "); err.hidden = false; return; }
    const broker = $("#pnBroker").value;
    const btn = $("#pnSubmit");
    btn.disabled = true; btn.textContent = "Starting…";
    try {
      const { req } = readBacktestForm();
      const same = req.market === mk; // taxes, fixed costs and leverage come from the Backtest tab when it shows the same market
      const config = { ...(marketDefaults(mk) || {}), market: mk, strategy, execution: "open", capital, broker, sleeves, overlays: readChecks($("#pnOverlays")),
        ...(same ? { taxes: req.taxes, monthly_fixed: req.monthly_fixed, dividend_withholding: req.dividend_withholding, max_leverage: req.max_leverage } : {}) };
      delete config.start; delete config.end;
      if (pie) config.params = pie.params; else if (mk === "mixed") config.params = readCap("pnCap"); else delete config.params;
      const s = await api("/api/paper", { method: "POST", body: { name, capital, broker, config } });
      openForm(false);
      toast(`Session “${name}” started.`);
      state.paper.selected = s?.id || state.paper.selected;
      await refreshPaper();
    } catch (ex) {
      err.textContent = ex.message; err.hidden = false;
    } finally {
      btn.disabled = false; btn.textContent = "Start session";
    }
  });
  state.paper.timer = setInterval(() => {
    if ($("#view-paper").hidden || $("#confirmDialog").open || !$("#paperNew").hidden) return;
    // don't pull the page out from under someone typing or choosing
    const a = document.activeElement;
    if (a && $("#view-paper").contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) return;
    refreshPaper(true);
  }, 60000);
}

// Re-rendering replaces the nodes; remember which control had focus and put it back.
function focusKey() {
  const a = document.activeElement;
  const view = $("#view-paper");
  if (!a || a === document.body || !view.contains(a)) return null;
  const scope = $("#paperList").contains(a) ? "#paperList" : $("#paperDetail").contains(a) ? "#paperDetail" : null;
  if (!scope) return null;
  const same = [...$(scope).querySelectorAll(a.tagName)].filter((el) => el.textContent.trim() === a.textContent.trim());
  return { scope, tag: a.tagName, text: a.textContent.trim(), nth: same.indexOf(a) };
}
function restoreFocus(k) {
  if (!k) return;
  const same = [...$(k.scope).querySelectorAll(k.tag)].filter((el) => el.textContent.trim() === k.text);
  (same[k.nth] || same[0])?.focus({ preventScroll: true });
}

async function refreshPaper(quiet = false) {
  const fk = quiet ? focusKey() : null;
  try { await refreshPaperInner(quiet); } finally { restoreFocus(fk); }
}
async function refreshPaperInner(quiet) {
  const listEl = $("#paperList");
  if (!quiet && !state.paper.list.length) listEl.replaceChildren(h("p", { class: "muted" }, "Loading paper sessions…"));
  try {
    const list = await api("/api/paper");
    state.paper.list = Array.isArray(list) ? list : list?.sessions || [];
    if (state.paper.selected && !state.paper.list.some((s) => s.id === state.paper.selected)) state.paper.selected = null;
    if (!state.paper.selected && state.paper.list.length) state.paper.selected = state.paper.list[0].id;
    renderPaperList();
    if (state.paper.selected) await loadPaperDetail(state.paper.selected, quiet);
    else $("#paperDetail").replaceChildren();
    $("#paperUpdated").textContent = `Updated ${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })}. Refreshes every minute.`;
  } catch (e) {
    listEl.replaceChildren(stateBox({ title: "Couldn’t load paper sessions", tone: "error", body: [e.message],
      extra: h("button", { type: "button", class: "btn ghost", onclick: () => refreshPaper() }, "Try again") }));
  }
}

function renderPaperList() {
  const list = state.paper.list;
  const el = $("#paperList");
  if (!list.length) {
    el.replaceChildren(stateBox({ title: "No paper sessions yet",
      body: ["Start one to follow the strategy in today’s market with pretend money. You can run several at once, for example $1,000, $10,000 and $100,000, to see how the starting sum plays out live."],
      extra: h("button", { type: "button", class: "btn primary", onclick: () => $("#paperNewBtn").click() }, "New session") }));
    $("#paperDetail").replaceChildren();
    return;
  }
  const select = (id) => { state.paper.selected = id; renderPaperList(); loadPaperDetail(id); };
  const lost = (r) => r.status === "error" && !r.market; // unreadable settings: no market, so no currency either
  const rows = list.map((s) => ({ ...s, __sel: s.id === state.paper.selected }));
  const tbl = table([
    { key: "name", label: "Session", fmt: (v, r) => h("button", { type: "button", class: "session-name", "aria-pressed": String(r.__sel), onclick: (e) => { e.stopPropagation(); select(r.id); } }, v || r.id) },
    { key: "created", label: "Started", fmt: (v) => fmt.day(v), hideSm: true },
    { key: "market", label: "Market", fmt: (v, r) => (lost(r) ? "Unknown" : marketShort(v)), hideSm: true },
    { key: "capital", label: "Starting sum", align: "r", fmt: (v, r) => (lost(r) ? nf2.format(v) : moneyIn(r.market, v)), hideSm: true },
    { key: "broker", label: "Broker preset", fmt: (v) => brokerName(v), hideSm: true },
    { key: "equity", label: "Now", align: "r", fmt: (v, r) => h("b", null, moneyIn(r.market, v)) },
    { key: "return_pct", label: "Since start", align: "r", fmt: (v) => fmt.pct(v, 2, { signed: true }) },
    { key: "day_pct", label: "Today", align: "r", fmt: (v) => fmt.pct(v, 2, { signed: true }) },
    { key: "status", label: "Status", fmt: (v, r) => statusBadge(v, r.market), hideSm: true },
  ], rows, { cls: "session-table", caption: "Your paper sessions" });
  tbl.querySelectorAll("tbody tr").forEach((tr, i) => {
    tr.setAttribute("aria-selected", String(rows[i].__sel));
    tr.addEventListener("click", () => select(rows[i].id));
  });
  el.replaceChildren(tbl);
}
function statusBadge(v, mk) {
  const s = String(v || "unknown").toLowerCase();
  const map = { active: ["Trading", "state-open", true], running: ["Trading", "state-open", true], waiting: [mk === "mixed" ? "Waiting for first trade" : "Waiting for open", "state-closed", false],
    paused: ["Paused", "state-closed", false], stopped: ["Stopped", "state-bad", false], error: ["Error", "state-bad", false] };
  const [label, cls, on] = map[s] || [humanize(s), "state-closed", false];
  return h("span", { class: `badge ${cls}` }, h("span", { class: "dot" + (on ? " on" : ""), "aria-hidden": "true" }), h("span", { class: "label", style: { color: "var(--ink)" } }, label));
}

async function loadPaperDetail(id, quiet = false) {
  const el = $("#paperDetail");
  if (!quiet) el.classList.add("holding");
  try {
    const d = await api(`/api/paper/${encodeURIComponent(id)}`);
    if (state.paper.selected !== id) return;
    state.paper.detail = d;
    renderPaperDetail(d);
  } catch (e) {
    el.replaceChildren(stateBox({ title: "Couldn’t load this session", tone: "error", body: [e.message] }));
  } finally {
    el.classList.remove("holding");
  }
}

function renderPaperDetail(d) {
  destroyCharts(state.paper.charts);
  const mk = d.market || "us";
  useMarket(mk);
  const el = $("#paperDetail");
  const s = d.series || {};
  const dates = s.dates || [];
  const hasSeries = dates.length > 1;
  const metrics = d.metrics || {};
  const spyRet = isNum(metrics.benchmark_return) ? metrics.benchmark_return
    : hasSeries && isNum(s.benchmark?.[0]) ? s.benchmark[s.benchmark.length - 1] / s.benchmark[0] - 1 : null;
  const del = h("button", { type: "button", class: "btn ghost" }, "Delete session");
  del.addEventListener("click", () => confirmDelete(d));
  if (d.status === "error") {
    const unreadable = !d.market; // otherwise the session is fine and only its prices failed to load
    el.replaceChildren(h("div", { class: "sheet" }, h("section", { class: "sheet-section" },
      h("div", { class: "detail-head" }, h("div", null, h("h3", null, d.name || d.id),
        h("p", { class: "muted small" }, `Started ${fmt.day(d.created)}. Session ID `, h("code", null, d.id), ".")), unreadable ? del : null),
      h("div", { style: { marginTop: "1rem" } }, stateBox({ title: unreadable ? "This session can’t be shown" : "This session can’t be shown right now", tone: "error", body: [`${d.error.charAt(0).toUpperCase()}${d.error.slice(1)}.`, unreadable ? "Nothing trades in it. You can delete it here; your other sessions aren’t affected."
        : "Its settings and history are safe. This page tries again every minute."] })))));
    return;
  }
  const head = h("div", { class: "detail-head" },
    h("div", null, h("h3", null, d.name || d.id),
      h("p", { class: "muted small" }, `Started ${fmt.day(d.created)} with ${fmt.money(d.capital)} using the ${brokerName(d.broker)} cost preset. Session ID `, h("code", null, d.id), ...(mk === "mixed" ? ["."] : [" (for ", h("code", null, "qbot alpaca"), ")."]))),
    del);
  if (d.plan) { renderMixedDetail(d, el, head); return; }
  const parts = [h("section", { class: "sheet-section" }, head,
    h("p", { class: "verdict", style: { marginTop: "1rem" } },
      `Now ${fmt.money(d.equity)}, ${!d.return_pct ? "unchanged" : `${d.return_pct > 0 ? "up" : "down"} ${fmt.pct(Math.abs(d.return_pct), 2)}`} since the start${isNum(spyRet) ? `. ${MK.bench} is ${spyRet >= 0 ? "up" : "down"} ${fmt.pct(Math.abs(spyRet), 2)} over the same days` : ""}.${d.day_pct ? ` Today: ${fmt.pct(d.day_pct, 2, { signed: true })}.` : ""}`),
    hasSeries && dates.length < 60 ? h("p", { class: "verdict sub" }, `${dates.length} trading days is far too short to judge the strategy; a single month mostly shows noise. Compare sessions with each other and with ${MK.bench}, and give it a year.`) : null)];

  const nextOpen = state.status?.next_open;
  if (!hasSeries) {
    parts.push(h("section", { class: "sheet-section" }, stateBox({ title: "Waiting for the first fills",
      body: [mk === "crypto" ? "Crypto trades every day. This session fills at the next 00:00 UTC open, once the previous day’s bar is final. Charts, positions and costs appear after its first fill."
        : mk === "eu" ? "This session fills at the next Xetra open (09:00 Frankfurt time), using signals from the previous US close. Charts, positions and costs appear after its first trading day."
        : `This session starts trading at the next market open${nextOpen ? ` (${fmt.etDateTime(nextOpen)} New York time)` : ""}. Charts, positions and costs appear after its first trading day.`] })));
  }
  const eqHost = h("div"), dayHost = h("div");
  const intr = d.intraday || {};
  const hasIntraday = (intr.times || []).length > 1;
  if (hasSeries || hasIntraday) {
    parts.push(h("section", { class: "sheet-section" }, h("div", { class: "paper-grid" },
      hasSeries ? h("div", null, h("h3", { style: { marginBottom: ".5rem" } }, "Since the start"),
        legend([{ name: "This session", color: "var(--blue)" }, { name: `${MK.bench}, same starting sum`, color: "var(--bench)" }]), eqHost,
        ...tableToggle(() => table([
          { key: "date", label: "Date", fmt: (v) => fmt.day(v) },
          { key: "eq", label: "Session", align: "r", fmt: (v) => fmt.money(v) },
          { key: "bm", label: MK.bench, align: "r", fmt: (v) => fmt.money(v) },
        ], dates.map((dt, i) => ({ date: dt, eq: s.equity?.[i], bm: s.benchmark?.[i] })).reverse(), { caption: "Daily closing value, newest first", scroll: true }))) : null,
      hasIntraday ? h("div", null, h("h3", { style: { marginBottom: ".5rem" } }, "Today, New York time"),
        h("p", { class: "muted small", style: { marginBottom: ".4rem" } }, "Marked to market from delayed quotes; trades only happen at the open."), dayHost,
        ...tableToggle(() => table([
          { key: "t", label: "Time (New York)", fmt: (v) => fmt.etDateTime(v, { hour: "numeric", minute: "2-digit" }) },
          { key: "v", label: "Value", align: "r", fmt: (v) => fmt.money(v) },
        ], intr.times.map((t, i) => ({ t, v: intr.equity[i] })).reverse(), { caption: "Today’s marks, newest first", scroll: true }))) : null)));
  }
  // pending orders
  const pending = d.pending_orders || [];
  parts.push(section("Orders queued for the next open",
    nextOpen ? `These go in as market-on-open orders at ${fmt.etDateTime(nextOpen)}.` : null,
    pending.length ? table(autoCols(pending), pending, { caption: `Pending orders (${pending.length}), largest first`, scroll: pending.length > 15 })
      : h("p", { class: "muted" }, "Nothing queued. New orders are worked out after each close, when the day’s prices are final.")));
  if (hasSeries || (d.positions || []).length) parts.push(positionsSection(d.positions || [], "Holdings now", "Marked at the latest price."));
  parts.push(costSection(d.costs || {}, d.capital, {}, {}, { compact: true }));
  const kv = Object.entries(metrics).filter(([, v]) => v != null && typeof v !== "object");
  if (kv.length) parts.push(section("Measures so far", "Too early to mean much, but here for the record.",
    h("dl", { class: "kv", style: { maxWidth: "420px" } }, ...kv.flatMap(([k, v]) => [h("dt", null, benchify(METRICS[k]?.[0] || humanize(k))), h("dd", null, METRICS[k] ? METRICS[k][1](v) : isNum(v) ? String(+v.toFixed(4)) : String(v))]))));
  parts.push(tradesSection(d.trades || [], "Trades", "Every fill in this session with its costs."));

  el.replaceChildren(h("div", { class: "sheet" }, ...parts));
  if (hasSeries) state.paper.charts.push(lineChart(eqHost, {
    x: dates.map(parseDay), kind: "date", height: 260, endLabels: true, yFormat: (v) => fmt.money(v), tickFormat: fmt.moneyCompact,
    refLines: [{ y: d.capital, label: `Start ${fmt.moneyCompact(d.capital)}` }],
    ariaLabel: `${d.name}: account value since the start against ${MK.bench}.`,
    series: [
      { name: MK.bench, values: s.benchmark || [], color: "var(--bench)", width: 1.5 },
      { name: "Session", values: s.equity || [], color: "var(--blue)", width: 2 },
    ],
  }));
  if (hasIntraday) {
    const prev = isNum(intr.prev_close) ? intr.prev_close : hasSeries ? s.equity[s.equity.length - 2] : null;
    state.paper.charts.push(lineChart(dayHost, {
      x: intr.times.map((t) => Date.parse(t)), kind: "time", height: 260, endLabels: true, yFormat: (v) => fmt.money(v), tickFormat: fmt.moneyCompact,
      refLines: isNum(prev) ? [{ y: prev, label: `Yesterday’s close ${fmt.money(prev)}` }] : [],
      ariaLabel: `${d.name}: account value during today’s session.`,
      series: [{ name: "Now", values: intr.equity, color: "var(--blue)", width: 2 }],
    }));
  }
}

const berlinTime = (s) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(Date.parse(s));
const berlinDay = (s) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long" }).format(Date.parse(s));

const listWords = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
const missingPrices = (u) => `the closing price${u.missing.length > 1 ? "s" : ""} of ${listWords(u.missing.map((t) => HOLDING[t] || t))}`;

/** Orders of past days that the paper account couldn't book because a price never came. */
function notBookedNote(p) {
  const late = (p.unbooked || []).filter((u) => u.orders.length);
  if (!late.length) return null;
  const one = late.length === 1;
  return h("div", { class: "margin-note not-booked" },
    h("p", null, h("b", null, "Not booked on paper. "), "If you already placed ", one ? "these orders" : "the orders of any of these days", ` yourself, don’t place them again${p.state === "trade" ? " today" : ""}.`),
    h("ul", null, ...late.map((u) => h("li", null, `${berlinDay(`${u.day}T12:00:00Z`)}: ${listWords(u.orders.map((o) => `${o.side} ${fmt.money(o.amount)} of ${HOLDING[o.ticker] || o.ticker}`))}. Missing: ${missingPrices(u)}.`))),
    h("p", null, `The paper account doesn’t hold them, so ${p.state === "trade" || p.state === "closed" ? "the list below" : "its next list"} may ask for them again. If the price still arrives, the day is booked at its own close. If not, its orders lapse.`));
}

/** The crypto-plus-fund account: what to do today, in euros, before anything else. */
function todaySection(p) {
  const at = berlinTime(p.trade_at), day = berlinDay(p.trade_at);
  const rows = [...p.targets].sort((a, b) => (a.action === "sell" ? 0 : a.action === "buy" ? 1 : 2) - (b.action === "sell" ? 0 : b.action === "buy" ? 1 : 2));
  const trades = rows.filter((t) => t.action !== "keep");
  const known = p.state === "trade" || p.state === "closed";
  const next = `The next decision comes on ${berlinDay(p.next_signal_at)} at ${berlinTime(p.next_signal_at)}.`;
  const text = {
    waiting: `There is nothing to do yet. The crypto day before ${day} has to end first, so this list fills in on ${berlinDay(p.signal_at)} soon after ${berlinTime(p.signal_at)}.`,
    not_started: `This session was started too late for ${day}. ${next}`,
    no_signal: `The targets for ${day} aren’t in yet, because last night’s crypto prices are still missing or the runner is starting up. This list fills in once they arrive. If it doesn’t by ${at}, nothing trades today.`,
    missed: `No targets were recorded before ${at}, so nothing traded on ${day}. ${next}`,
  }[p.state];
  const target = (t) => `Target ${fmt.pct(t.weight, t.weight > 0 && t.weight < 0.1 ? 1 : 0)} of the account, ${fmt.money(t.target_value)}. You hold ${fmt.money(t.now_value)}.`;
  const idle = (t) => t.action === "keep" && !(t.now_value > 0); // a target too small to open
  const why = (t) => (t.ticker !== "SXR8.DE" && Math.abs(t.target_value - t.now_value) > 0.01 ? ` The gap is under ${fmt.pct(p.band, 0)} of the account, so it’s left alone.` : "");
  const title = known && !trades.length ? `${day}: nothing to buy or sell` : p.state === "closed" ? `${day}: the ${at} close has passed` : known ? `Do this on ${day}, close to ${at}` : `Next trading day: ${day}`;
  const early = p.early_close ? ` Xetra closes at ${at} that day, earlier than usual, because it’s the last trading day of the year.` : "";
  return h("section", { class: "sheet-section today" }, h("h3", null, title),
    notBookedNote(p),
    text ? h("p", { class: "verdict sub", style: { marginTop: ".6rem" } }, text) : null,
    known ? h("ul", { class: "today-do" }, ...rows.filter((t) => t.action !== "keep" || t.now_value > 0 || t.weight > 0).map((t) => h("li", { class: t.action },
      h("span", { class: "act" }, idle(t) ? "Skip" : { buy: "Buy", sell: "Sell", keep: "Keep" }[t.action]),
      h("span", { class: "amt" }, idle(t) ? "" : fmt.money(t.action === "keep" ? t.now_value : t.amount)),
      h("span", { class: "what" }, `${idle(t) ? "" : t.action === "keep" ? "in " : "of "}${HOLDING[t.ticker] || t.ticker}`, h("small", null, target(t), t.action === "keep" ? why(t) : ""))))) : null,
    known ? h("p", { class: "today-foot" }, p.state === "closed"
      ? `${trades.length ? "The paper orders above aren’t booked yet. They are" : "The day is"} booked below after midnight UTC, if the fund and both coins have a closing price for ${day}. ${next}`
      : `Times are Frankfurt time${early ? `.${early}` : `; ${at} is when Xetra closes.`} Amounts use the crypto price of ${fmt.day(p.priced.crypto)} and the fund price of ${fmt.day(p.priced.fund)}, so yours will differ by a little. The paper account books the real closing prices after midnight UTC.`) : null);
}

function renderMixedDetail(d, el, head) {
  const s = d.series || {}, dates = s.dates || [], p = d.plan;
  const last = dates.length - 1;
  const parts = [h("section", { class: "sheet-section" }, head, h("div", { class: "margin-note" }, ...verdictNote(p.verdict))), todaySection(p)];
  const eqHost = h("div");
  const late = (p.unbooked || [])[0];
  const waiting = late ? `${berlinDay(`${late.day}T12:00:00Z`)} isn’t booked yet: ${missingPrices(late)} for that day ${late.missing.length > 1 ? "haven’t" : "hasn’t"} arrived.` : "";
  if (last < 0) {
    parts.push(section("This account against the fund alone", null,
      h("p", { class: "muted" }, waiting ? `Both start with ${fmt.money(d.capital)} at the first Xetra close that has every price. ${waiting}`
        : `Both start with ${fmt.money(d.capital)} at the Xetra close on ${fmt.day(d.first_trade_date)}. Their values appear here after midnight UTC that day.`)));
  } else {
    const line = (name, v) => ({ name, start: d.capital, v, chg: v / d.capital - 1 });
    const mine = s.equity[last], fund = s.benchmark[last], gap = mine - fund;
    parts.push(section("This account against the fund alone",
      `At the close on ${fmt.day(dates[last])}, ${Math.abs(gap) < 0.005 ? "both are worth the same" : `this account is worth ${fmt.money(Math.abs(gap))} ${gap > 0 ? "more" : "less"} than the fund alone`}.`,
      waiting ? h("p", { class: "hint", style: { margin: "0 0 .8rem", maxWidth: "70ch" } }, waiting) : null,
      h("div", { class: "both-values" }, table([
        { key: "name", label: "Account" },
        { key: "start", label: "Started with", align: "r", fmt: (v) => fmt.money(v), hideSm: true },
        { key: "v", label: "Worth now", align: "r", fmt: (v) => h("b", null, fmt.money(v)) },
        { key: "chg", label: "Since start", align: "r", fmt: (v) => fmt.pct(v, 2, { signed: true }) },
      ], [line("Crypto plus the S&P 500 fund", mine), line("S&P 500 fund alone", fund)])),
      dates.length < 60 ? h("p", { class: "hint", style: { marginTop: ".8rem", maxWidth: "70ch" } }, `${dates.length} trading day${dates.length === 1 ? " is" : "s are"} far too few to judge the strategy. Give it a year.`) : null,
      last > 0 ? h("div", { style: { marginTop: "1.25rem" } }, legend([{ name: "This account", color: "var(--blue)" }, { name: "S&P 500 fund alone", color: "var(--bench)" }]), eqHost,
        ...tableToggle(() => table([
          { key: "date", label: "Date", fmt: (v) => fmt.day(v) },
          { key: "eq", label: "This account", align: "r", fmt: (v) => fmt.money(v) },
          { key: "bm", label: "Fund alone", align: "r", fmt: (v) => fmt.money(v) },
        ], dates.map((dt, i) => ({ date: dt, eq: s.equity[i], bm: s.benchmark[i] })).reverse(), { caption: "Daily closing value, newest first", scroll: true }))) : null));
    parts.push(positionsSection(d.positions || [], "Holdings now", `At the closing prices of ${fmt.day(dates[last])}.`));
    parts.push(costSection(d.costs || {}, d.capital, {}, {}, { compact: true }));
    parts.push(tradesSection(d.trades || [], "Trades", "Every fill in this session with its costs."));
  }
  el.replaceChildren(h("div", { class: "sheet" }, ...parts));
  if (last > 0) state.paper.charts.push(lineChart(eqHost, {
    x: dates.map(parseDay), kind: "date", height: 260, endLabels: true, yFormat: (v) => fmt.money(v), tickFormat: fmt.moneyCompact,
    refLines: [{ y: d.capital, label: `Start ${fmt.moneyCompact(d.capital)}` }],
    ariaLabel: `${d.name}: account value since the start against the S&P 500 fund alone.`,
    series: [
      { name: "Fund alone", values: s.benchmark, color: "var(--bench)", width: 1.5 },
      { name: "This account", values: s.equity, color: "var(--blue)", width: 2 },
    ],
  }));
}

function confirmDelete(d) {
  const dlg = $("#confirmDialog");
  $("#confirmTitle").textContent = `Delete “${d.name || d.id}”?`;
  $("#confirmText").textContent = "Its journal, positions and trade history are removed from this PC. Other sessions keep running. This can’t be undone.";
  dlg.returnValue = "";
  dlg.showModal();
  dlg.addEventListener("close", async function onClose() {
    dlg.removeEventListener("close", onClose);
    if (dlg.returnValue !== "confirm") return;
    try {
      await api(`/api/paper/${encodeURIComponent(d.id)}`, { method: "DELETE" });
      toast(`Session “${d.name || d.id}” deleted.`);
      state.paper.selected = null;
      await refreshPaper();
      $("#paperNewBtn").focus();
    } catch (e) {
      toast(`Couldn’t delete the session: ${e.message}`);
    }
  });
}

// ============================================================ research
async function loadResearch() {
  useMarket("us"); // the research view is US-only
  const el = $("#researchBody");
  el.replaceChildren(h("p", { class: "muted" }, "Loading research results…"));
  let r;
  try { r = await api("/api/research"); } catch (e) {
    if (e.status === 404) r = null;
    else { el.replaceChildren(stateBox({ title: "Couldn’t load the research results", tone: "error", body: [e.message] })); return; }
  }
  useMarket("us"); // again after the wait: another view may have switched it meanwhile
  const empty = !r || typeof r !== "object" || Object.keys(r).length === 0;
  if (empty) {
    el.replaceChildren(h("h2", null, "Research"), h("div", { style: { marginTop: "1rem" } }, stateBox({ title: "No research results yet",
      body: ["They’re computed by the research script, which runs the walk-forward tests, overfitting checks and the starting-sum sweep in one go and saves the numbers for this page.",
        "Run `qbot research` once on the PC that hosts the bot (it takes about a minute), then reload this page. REPORT.md in the project folder explains the method."] })));
    return;
  }
  const parts = [h("h2", null, r.title || "Research")];
  if (r.generated || r.generated_at) parts.push(h("p", { class: "muted small" }, `Computed ${r.generated || r.generated_at}.`));
  if (r.summary) {
    const paras = String(r.summary).split(/\n\s*\n/).filter(Boolean);
    parts.push(h("div", { class: "research-summary", style: { marginTop: "1rem" } }, ...paras.map((p) => h("p", { class: "verdict" }, p))));
  }
  for (const t of Array.isArray(r.tables) ? r.tables : []) {
    const cols = (t.columns || []).map((c, i) => ({ key: i, label: c, align: (t.rows || []).every((row) => typeof row[i] === "number" || /^[−-]?[\d.,]+%?$/.test(String(row[i] ?? ""))) ? "r" : null }));
    const rows = (t.rows || []).map((row) => (Array.isArray(row) ? Object.fromEntries(row.map((v, i) => [i, v])) : row));
    parts.push(h("section", { class: "research-block" }, h("h3", null, t.title || "Table"),
      h("div", { class: "sheet", style: { padding: "1rem 1.25rem" } }, table(cols.map((c) => ({ ...c, fmt: (v) => (v == null ? "" : String(v)), cls: c.align ? null : "wrap" })), rows))));
  }
  if (Array.isArray(r.notes) && r.notes.length) {
    parts.push(h("section", { class: "research-block" }, h("h3", null, "Notes"), h("ul", { class: "research-notes" }, ...r.notes.map((n) => h("li", null, typeof n === "string" ? n : JSON.stringify(n))))));
  }
  const known = new Set(["summary", "tables", "notes", "title", "generated", "generated_at"]);
  const rest = Object.entries(r).filter(([k]) => !known.has(k));
  if (rest.length) {
    const scalars = rest.filter(([, v]) => v == null || typeof v !== "object");
    const objects = rest.filter(([, v]) => v != null && typeof v === "object");
    const block = h("section", { class: "research-block research-extra" }, h("h3", null, "Other results"));
    if (scalars.length) block.appendChild(h("dl", { class: "kv", style: { maxWidth: "520px" } }, ...scalars.flatMap(([k, v]) => [h("dt", null, humanize(k)), h("dd", null, isNum(v) ? String(+v.toFixed(4)) : String(v))])));
    for (const [k, v] of objects) block.appendChild(h("details", { style: { marginTop: ".75rem" } }, h("summary", null, humanize(k)), h("pre", null, JSON.stringify(v, null, 2))));
    parts.push(block);
  }
  el.replaceChildren(...parts);
}

// ============================================================ strategy lab
const lab = { info: null, picked: [], shown: null, running: false, charts: [] };
const LAB_GROUPS = [
  ["price", "From prices"],
  ["fundamental", "From company filings"],
  ["composite", "Ready-made combinations"],
];
const labName = (id) => lab.info?.signals?.find((s) => s.id === id)?.name || sleeveName(id);
const specName = (spec) => String(spec).split("+").map(labName).join(" + ");
// The quintile staircase: bottom fifth in SPY graphite, stepping to the strategy blue at the top.
const QUINTILE_INK = [0, 25, 50, 75, 100].map((p) => (p === 0 ? "var(--bench)" : p === 100 ? "var(--blue)" : `color-mix(in srgb, var(--blue) ${p}%, var(--bench))`));
const QUINTILE_NAMES = ["Bottom fifth", "2nd fifth", "3rd fifth", "4th fifth", "Top fifth"];

function initLab() {
  $("#labForm").addEventListener("submit", (e) => { e.preventDefault(); runLab(); });
  $("#labStart").addEventListener("input", updateLabSpec);
}

async function loadLab() {
  const box = $("#labState");
  try {
    lab.info = await api("/api/lab");
  } catch (e) {
    box.replaceChildren(stateBox({ title: "Couldn’t load the lab", tone: "error", body: [e.message, "The lab needs the qbot server. Reload once it’s running."] }));
    return;
  }
  const info = lab.info;
  const fundOk = !!info.fundamentals?.loaded;
  $("#labFund").textContent = fundOk
    ? `Company filings from SEC EDGAR are loaded for ${nf0.format(info.fundamentals.companies)} companies. Each figure counts from the day after it was filed.`
    : "Company filings aren’t downloaded, so only the price signals can run. Run qbot download --fundamentals once on the bot’s PC, restart qbot serve, then reload.";
  const groups = LAB_GROUPS.map(([kind, title]) => {
    const items = (info.signals || []).filter((s) => s.kind === kind);
    if (!items.length) return null;
    return h("fieldset", { class: "field-group" }, h("legend", null, title),
      h("div", { class: "checks" }, ...items.map((s) => {
        const off = kind !== "price" && !fundOk;
        return h("label", { class: "check" + (off ? " off" : "") },
          h("input", { type: "checkbox", "data-id": s.id, disabled: off, checked: lab.picked.includes(s.id), onchange: (e) => pickSignal(s.id, e.target.checked) }),
          h("span", null, h("b", null, s.name), h("small", null, s.description), h("small", { class: "cite" }, s.evidence)));
      })));
  });
  $("#labSignals").replaceChildren(...groups);
  updateLabSpec();
  renderLabTested();
  if (!lab.shown && !lab.running) {
    const first = (info.tested || [])[0];
    if (first) openLab(first.spec, false);
    else box.replaceChildren(stateBox({ title: "Nothing tested yet",
      body: ["Tick a signal on the left and press Test signal. The lab ranks the S&P 500 by it every month, follows the five fifths for the next month, and runs the top fifth through the backtest engine with real costs.",
        "A run takes about 20 seconds. Results are saved, so they stay here for next time."] }));
  }
}

function pickSignal(id, on) {
  lab.picked = lab.picked.filter((x) => x !== id);
  if (on) lab.picked.push(id);
  updateLabSpec();
}

function updateLabSpec() {
  const n = lab.picked.length;
  const out = $("#labSpec");
  if (!n) out.textContent = "Tick at least one signal.";
  else if (n === 1) out.replaceChildren("Testing ", h("b", null, labName(lab.picked[0])), " on its own.");
  else out.replaceChildren("Testing the average rank of ", h("b", null, specName(lab.picked.join("+"))), ".");
  $("#labRun").disabled = lab.running || !n;
  $("#labError").hidden = true;
}

async function runLab() {
  const spec = lab.picked.join("+");
  const err = $("#labError");
  const problems = [];
  if (!spec) problems.push("Tick at least one signal.");
  if (lab.picked.length > 6) problems.push("Combine at most six signals.");
  const start = $("#labStart").value;
  if (!start) problems.push("Pick the first month of the test.");
  if (problems.length) { err.textContent = problems.join(" "); err.hidden = false; return; }
  lab.running = true;
  updateLabSpec();
  const body = $("#labBody");
  body.classList.add("holding");
  const t0 = Date.now();
  const show = (p, stage) => $("#labState").replaceChildren(stateBox({
    title: `Testing ${specName(spec)}`,
    body: [stage ? `Now: ${stage}.` : "Ranking the S&P 500 at every month end since the start date."],
    extra: progressBlock(p, Date.now() - t0, "Lab progress"),
  }));
  show(null, null);
  try {
    const { job_id: id } = await api("/api/lab", { method: "POST", body: { signal: spec, start } });
    let wait = 600, doc;
    for (;;) {
      const job = await api(`/api/jobs/${id}`);
      if (job.status === "done") { doc = job.result; break; }
      if (job.status === "error") throw new ApiError(job.error || "The test stopped without a message.", 500);
      show(job.progress ?? null, job.message || job.stage);
      await sleep(wait);
      wait = Math.min(1500, wait * 1.25);
    }
    $("#labState").replaceChildren();
    renderLab(doc);
    try { lab.info = await api("/api/lab"); } catch { /* the list refreshes on the next visit */ }
    renderLabTested();
  } catch (e) {
    $("#labState").replaceChildren(stateBox({ title: "The test didn’t finish", tone: "error",
      body: [e.message, "If the message names a signal or a date, change it and test again."],
      extra: h("button", { class: "btn ghost", type: "button", onclick: runLab }, "Test again") }));
    $("#labBody").hidden = !lab.shown;
  } finally {
    lab.running = false;
    body.classList.remove("holding");
    updateLabSpec();
  }
}

async function openLab(spec, scroll = true) {
  if (lab.running) return;
  try {
    const doc = await api(`/api/lab/result/${encodeURIComponent(spec)}`);
    $("#labState").replaceChildren();
    renderLab(doc);
    if (scroll) $("#labBody").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  } catch (e) {
    $("#labState").replaceChildren(stateBox({ title: `Couldn’t open ${specName(spec)}`, tone: "error", body: [e.message] }));
  }
}

const tCell = (t) => (isNum(t) ? h("span", { class: Math.abs(t) >= 2 ? "t-strong" : "muted" }, `t = ${fmt.num(t)}`) : "");

function renderLab(doc) {
  useMarket("us"); // the lab studies US stocks
  for (const c of lab.charts) c.destroy?.();
  lab.charts = [];
  lab.shown = doc.spec;
  const k = doc.key_numbers || {};
  const body = $("#labBody");
  const sheet = h("div", { class: "sheet" });

  // 1. verdict and the staircase
  const c = doc.chart || {};
  const xs = (c.dates || []).map(parseDay);
  const chartHost = h("div");
  const paras = String(doc.summary || "").split(/(?<=\.)\s+(?=[A-Z])/);
  const lead = paras.shift() || "";
  const addBtn = h("button", { type: "button", class: "btn ghost", onclick: () => addLabSleeve(doc.spec, doc.name) }, "Use in a backtest");
  sheet.appendChild(h("section", { class: "sheet-section lab-hero" },
    h("div", { class: "lab-title" },
      h("div", null, h("h2", null, doc.name || specName(doc.spec)), h("p", { class: "muted small" }, doc.evidence || "")),
      addBtn),
    h("p", { class: "verdict" }, lead),
    paras.length ? h("p", { class: "verdict sub" }, paras.join(" ")) : null,
    h("div", { class: "lab-chart" },
      legend([...QUINTILE_NAMES.map((n, i) => ({ name: n, color: QUINTILE_INK[i] })).reverse(), { name: "Whole universe (dashed)", color: "var(--ink)" }]),
      chartHost,
      h("p", { class: "chart-caption" }, "Growth of $1 in each fifth of the universe, re-ranked by the signal at every month end. Equal weight, before costs. A signal that works fans out like a staircase, top fifth highest."))));

  // 2. key numbers
  const row = (label, value, t, note) => ({ label, value, t, note });
  const rows = [
    row("Top fifth minus bottom fifth, a year", fmt.pct(k.spread_annual), k.spread_t, "Does a higher score mean higher returns?"),
    row("Top fifth minus the universe, a year", fmt.pct(k.top_vs_universe_annual), k.top_vs_universe_t, "Would holding the top fifth have beaten owning everything?"),
    row("Top fifth’s alpha over the universe, a year", `${fmt.pct(k.alpha_annual)} (beta ${fmt.num(k.beta)})`, k.alpha_t, "Return left over after adjusting for market risk."),
    row("Mean rank correlation with next month (IC)", fmt.num(k.ic_mean, 3), k.ic_t, "Above zero means the ranking predicts the order of next month’s returns."),
    row("Top fifth replaced each month", fmt.pct(k.turnover_monthly, 0), null, "More turnover means more trading costs."),
    row("Stocks with a score", fmt.pct(k.coverage, 0), null, "The rest are missing the data the signal needs."),
    row("Chance it truly beats SPY after costs", fmt.prob(k.psr_vs_spy), null, `${fmt.prob(k.dsr_vs_spy)} once deflated for the ${k.n_trials ?? "?"} signals tested so far.`),
  ];
  sheet.appendChild(section("Is the edge real?", `${k.months ?? "?"} months. A t above 2 (in bold) is the usual bar for an edge that isn’t luck.`,
    table([
      { key: "label", label: "Measure", cls: "wrap" },
      { key: "value", label: "Value", align: "r" },
      { key: "t", label: "Confidence", align: "r", fmt: (t) => tCell(t) },
      { key: "note", label: "What it tells you", cls: "wrap muted", hideSm: true },
    ], rows, { cls: "stat-ledger lab-key" })));

  // 3. the server's tables, minus the one the ledger above already shows
  for (const t of doc.tables || []) {
    if (/is the spread real/i.test(t.title)) continue;
    const cols = (t.columns || []).map((name, i) => ({
      key: i, label: name || "Portfolio",
      align: i > 0 && (t.rows || []).every((r) => r[i] == null || typeof r[i] === "number" || /^[−-]?[\d.,]+%?$/.test(String(r[i]))) ? "r" : null,
      fmt: (v) => (v == null ? "" : typeof v === "number" ? String(+v.toFixed(3)) : String(v)),
      cls: i === 0 ? "wrap" : null,
    }));
    const rows2 = (t.rows || []).map((r) => Object.fromEntries(r.map((v, i) => [i, v])));
    const long = rows2.length > 12;
    sheet.appendChild(section(t.title, null, table(cols, rows2, { scroll: long, caption: long ? t.title : null })));
  }
  sheet.appendChild(h("p", { class: "run-meta lab-meta" },
    h("span", null, `Signal: ${doc.spec}`), h("span", null, `Tested ${fmt.day(String(doc.generated_at || "").slice(0, 10))}`),
    h("span", null, "Saved in reports/lab on the bot’s PC")));

  body.replaceChildren(sheet);
  body.hidden = false;
  if (xs.length > 1) {
    lab.charts.push(lineChart(chartHost, {
      x: xs, kind: "date", log: true, height: 360, endLabels: true,
      yFormat: (v) => `${fmt.num(v)}×`, tickFormat: (v) => `${+v.toFixed(1)}×`,
      refLines: [{ y: 1, label: "$1 at the start" }],
      ariaLabel: `Growth of $1 in each fifth ranked by ${doc.name}, ${fmt.day(c.dates[0])} to ${fmt.day(c.dates[c.dates.length - 1])}. Use arrow keys to read values.`,
      series: [
        { name: "Universe", values: c.universe || [], color: "var(--ink)", width: 1.5, dash: "5 4" },
        ...(c.quintiles || []).map((v, i) => ({ name: QUINTILE_NAMES[i], values: v, color: QUINTILE_INK[i], width: i === 4 ? 2.75 : i === 0 ? 2 : 1.4 })),
      ],
    }));
  }
  renderLabTested();
}

function renderLabTested() {
  useMarket("us");
  const host = $("#labTested");
  const tested = lab.info?.tested || [];
  if (!tested.length) { host.replaceChildren(h("p", { class: "muted small" }, "Nothing yet. Each test you run is added here.")); return; }
  host.replaceChildren(table([
    { key: "name", label: "Signal", cls: "wrap", fmt: (v, r) => h("button", { type: "button", class: "btn link", "aria-current": r.spec === lab.shown ? "true" : null, onclick: () => openLab(r.spec) }, v || specName(r.spec)) },
    { key: "alpha_annual", label: "Alpha / yr", align: "r", fmt: (v, r) => h("span", null, fmt.pct(v), " ", tCell(r.alpha_t)) },
    { key: "spread_annual", label: "Top − bottom / yr", align: "r", hideSm: true, fmt: (v, r) => h("span", null, fmt.pct(v), " ", tCell(r.spread_t)) },
    { key: "default_plus_sharpe", label: "Sharpe if added", align: "r", fmt: (v, r) => (isNum(v) ? `${fmt.num(r.default_sharpe)} → ${fmt.num(v)}` : "n/a") },
    { key: "dsr_vs_spy", label: "Beats SPY, deflated", align: "r", hideSm: true, fmt: (v) => fmt.prob(v) },
    { key: "tested", label: "Tested", align: "r", hideSm: true, fmt: (v) => fmt.day(String(v || "").slice(0, 10)) },
  ], tested.map((r) => ({ ...r, __cls: r.spec === lab.shown ? "current" : null })), { scroll: true, caption: "Signals tested in the lab" }));
}

/** Switch to the Backtest tab with this signal's sleeve turned on, keeping the other settings. */
function addLabSleeve(spec, name) {
  const m = state.meta;
  if (!m.sleeves.some((s) => s.id === spec)) m.sleeves.push({ id: spec, name: name || specName(spec), lab: true, default_on: false, description: "Combined signal from the lab: top 20% by average rank, monthly." });
  const current = readChecks($("#btSleeves"));
  current[spec] = true;
  buildSleeveChecks($("#btSleeves"), m.sleeves, current, "bt-sleeve");
  location.hash = "#backtest";
  toast(`${name || specName(spec)} is on in the Backtest settings. Press Run backtest to see it with the rest of the portfolio.`);
}

// ============================================================ boot
async function boot() {
  initTheme();
  refreshStatus();
  setInterval(refreshStatus, 30000);
  setInterval(tickClock, 1000);
  try {
    state.meta = await api("/api/meta");
  } catch (e) {
    $("#btState").replaceChildren(stateBox({ title: "Can’t load the bot’s settings", tone: "error",
      body: [e.message, "The dashboard needs the qbot server for everything. Reload this page once it’s running."],
      extra: h("button", { type: "button", class: "btn ghost", onclick: () => location.reload() }, "Reload") }));
    $("#btForm").hidden = true; // nothing to configure without the server; show the error first
    $("#view-backtest").classList.remove("split");
    initTabs();
    return;
  }
  state.meta.brokers ||= [];
  state.meta.defaults ||= {};
  initBacktestForm();
  initSweep();
  initPaper();
  initLab();
  initTabs();
}
boot();
