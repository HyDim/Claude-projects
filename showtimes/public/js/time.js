// Time-zone helpers shared by the server and the browser. Everything is stored in UTC milliseconds.

const formatters = new Map();
function partsFormatter(tz) {
  if (!formatters.has(tz)) {
    formatters.set(tz, new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }));
  }
  return formatters.get(tz);
}

export function isTimeZone(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return typeof tz === 'string' && tz.length > 0; } catch { return false; }
}

/** Wall-clock parts of a UTC timestamp in a time zone. weekday: 0 = Sunday. */
export function wallClock(ms, tz) {
  const p = {};
  for (const { type, value } of partsFormatter(tz).formatToParts(new Date(ms))) p[type] = value;
  const [year, month, day, hour, minute, second] = [p.year, p.month, p.day, p.hour, p.minute, p.second].map(Number);
  return { year, month, day, hour, minute, second, weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay() };
}

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' of a timestamp in a time zone. */
export function dayKey(ms, tz) {
  const w = wallClock(ms, tz);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

/** 'HH:MM' of a timestamp in a time zone. */
export function clockKey(ms, tz) {
  const w = wallClock(ms, tz);
  return `${pad(w.hour)}:${pad(w.minute)}`;
}

/** Add whole days to a 'YYYY-MM-DD' key. */
export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function weekdayOf(key) {
  return new Date(`${key}T00:00:00Z`).getUTCDay();
}

/** UTC ms for a wall-clock day and time in a zone. A time skipped by a clock change moves forward. */
export function zonedToUtc(key, clock, tz) {
  const [y, m, d] = key.split('-').map(Number);
  const [hh, mm] = clock.split(':').map(Number);
  const wanted = Date.UTC(y, m - 1, d, hh, mm);
  const offsetAt = (ms) => {
    const w = wallClock(ms, tz);
    return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - Math.floor(ms / 1000) * 1000;
  };
  const before = offsetAt(wanted - 86400000);
  const first = wanted - before;
  if (offsetAt(first) === before) return first;
  const second = wanted - offsetAt(wanted + 86400000);
  if (offsetAt(second) === offsetAt(wanted + 86400000)) return second;
  return first;
}

/**
 * Next posting slot that is still free.
 * slots: [{ days: [0..6], time: 'HH:MM' }], taken: iterable of UTC ms already used on the channel.
 */
export function nextFreeSlot(slots, taken, after, tz) {
  const used = new Set([...taken].map((t) => Math.floor(t / 60000)));
  const today = dayKey(after, tz);
  for (let i = 0; i < 800; i++) {
    const key = addDays(today, i);
    const wd = weekdayOf(key);
    const times = [...new Set(slots.filter((s) => s.days.includes(wd)).map((s) => s.time))].sort();
    for (const time of times) {
      const at = zonedToUtc(key, time, tz);
      if (at > after && !used.has(Math.floor(at / 60000))) return at;
    }
  }
  return null;
}
