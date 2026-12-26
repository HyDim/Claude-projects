/**
 * kind: 'transient' (try again later), 'permanent' (needs a change), 'auth' (needs reconnecting).
 */
export class PlatformError extends Error {
  constructor(message, kind = 'permanent', extra = {}) {
    super(message);
    this.name = 'PlatformError';
    this.kind = kind;
    Object.assign(this, extra);
  }
}

export function kindOfStatus(status) {
  if (status === 401) return 'auth';
  if (status === 408 || status === 425 || status === 429 || status >= 500) return 'transient';
  return 'permanent';
}

/**
 * fetch with a timeout and one error type. `explain(json, status)` may return { message, kind }.
 * `okStatus` lists extra statuses that are not errors.
 */
export async function call(platform, url, { method = 'GET', headers = {}, body, timeout = 45000, okStatus = [], explain } = {}) {
  let res, text;
  try {
    res = await fetch(url, { method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(timeout), ...(body ? { duplex: 'half' } : {}) });
    text = await res.text();
  } catch (e) {
    const why = e.name === 'TimeoutError' ? 'took too long to answer' : 'could not be reached';
    throw new PlatformError(`${platform} ${why}.`, 'transient', { cause: e, unanswered: true });
  }
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res.ok && !okStatus.includes(res.status)) {
    const told = explain?.(json, res.status) ?? {};
    const retryAfter = Number(res.headers.get('retry-after')) * 1000 || undefined;
    throw new PlatformError(told.message ?? `${platform} answered with error ${res.status}.`, told.kind ?? kindOfStatus(res.status), { status: res.status, retryAfter });
  }
  return { status: res.status, headers: res.headers, json };
}

export const form = (fields) => ({
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(Object.entries(fields).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)])).toString(),
});
export const json = (value) => ({ headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(value) });
