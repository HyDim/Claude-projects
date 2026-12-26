import { h, fill, api, icon, mark, session, channel, cover, full, short, ago, date, when, act, dialog, keyDate } from './ui.js';
import { SERVICES } from './rules.js';
import { lineChart, legend, dayLabel } from './chart.js';

const PERIODS = [[7, '7 days'], [28, '28 days'], [90, '90 days'], [0, 'All time']];
const saved = { days: 28, off: new Set(), sort: 'publishedAt', table: false, more: false };
const SUMS = [['views', 'Views'], ['likes', 'Likes'], ['comments', 'Comments'], ['shares', 'Shares']];

export async function analytics(main) {
  const list = session.state.channels.filter((c) => c.statsVia !== 'none');
  if (!list.length) { main.append(h('div', { class: 'empty' }, h('h1', null, 'No numbers yet'), h('p', null, 'Connect a channel and its videos show up here.'), h('a', { class: 'button primary', href: '#/channels' }, 'Open Channels'))); return {}; }
  const chosen = () => list.filter((c) => !saved.off.has(c.id)).map((c) => c.id);
  const params = () => `days=${saved.days}&channels=${chosen().join(',') || 'none'}`;
  const body = h('div', { class: 'report' });
  const fresh = h('span', { class: 'hint' });
  const csv = h('a', { class: 'button', download: true }, 'Export CSV');
  const button = h('button', { class: 'primary', onclick: () => act(button, async () => { body.classList.add('stale'); try { show(await api('POST', `/api/analytics/refresh?${params()}`, {})); } finally { body.classList.remove('stale'); } }) }, icon('refresh'), 'Refresh now');
  const load = async () => { body.classList.add('stale'); try { show(await api('GET', `/api/analytics?${params()}`)); } finally { body.classList.remove('stale'); } };

  const periods = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Period' }, PERIODS.map(([d, l]) => h('button', { 'aria-pressed': String(saved.days === d), onclick: (e) => { saved.days = d; periods.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.target))); act(null, load); } }, l)));
  main.append(h('div', { class: 'bar' }, h('h1', null, 'Analytics'), h('div', { class: 'row push' }, fresh, button)),
    h('div', { class: 'bar bar-filters' }, periods, h('div', { class: 'row filters', role: 'group', 'aria-label': 'Channels' }, list.map((c) => h('button', { class: 'chip', 'aria-pressed': String(!saved.off.has(c.id)), onclick: (e) => { saved.off[saved.off.has(c.id) ? 'delete' : 'add'](c.id); e.currentTarget.setAttribute('aria-pressed', String(!saved.off.has(c.id))); act(null, load); } }, mark(c.service), c.name))), h('div', { class: 'row push' }, csv)),
    body);

  function show(r) {
    csv.href = `/api/analytics.csv?${params()}`;
    const oldest = Math.min(...r.channels.map((c) => c.statsAt ?? 0));
    fresh.textContent = r.channels.length && oldest ? `Read ${ago(oldest)}` : '';
    if (!r.channels.length) { fill(body, h('p', { class: 'hint' }, 'Pick at least one channel above.')); return; }
    const sum = (key, videos = r.videos) => { const v = videos.map((x) => x.metrics[key]).filter((n) => n !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
    const period = r.days ? `published in the last ${r.days} days` : 'ever published';
    const old = r.channels.filter((c) => !c.live);
    const bad = r.channels.filter((c) => c.error);

    fill(body, [
      bad.length > 0 && h('ul', { class: 'needs needs-list' }, bad.map((c) => h('li', null, mark(channel(c.id).service), h('span', null, `${c.error} Showing the last numbers that were read.`)))),
      h('section', { class: 'figures' }, h('h2', null, `${r.videos.length} ${r.videos.length === 1 ? 'video' : 'videos'} ${period}`),
        h('dl', null, SUMS.map(([k, l]) => h('div', null, h('dt', null, l), h('dd', null, short(sum(k))))))),
      h('table', { class: 'by-channel' }, h('caption', { class: 'sr' }, 'Totals by channel'), h('thead', null, h('tr', null, ['Channel', 'Followers', 'Views', 'Likes', 'Comments', 'Shares'].map((x, i) => h('th', { scope: 'col', class: i ? 'n' : '' }, x)))),
        h('tbody', null, r.channels.map((c) => { const ch = channel(c.id), vids = r.videos.filter((v) => v.channelId === c.id); return h('tr', null, h('th', { scope: 'row' }, mark(ch.service), SERVICES[ch.service].name), h('td', { class: 'n' }, full(c.followers), c.followersGained ? h('small', null, ` ${c.followersGained > 0 ? '+' : ''}${full(c.followersGained)}`) : null), SUMS.map(([k]) => h('td', { class: 'n' }, full(sum(k, vids))))); }))),
      old.length > 0 && h('p', { class: 'note' }, `${old.map((c) => SERVICES[channel(c.id).service].name).join(' and ')} ${old.length === 1 ? 'comes' : 'come'} from Buffer, which updates once a day. Connect ${old.length === 1 ? 'it' : 'them'} directly in Channels for live numbers.`),
      growth(r), videos(r),
    ].filter(Boolean));
  }

  function growth(r) {
    const series = r.channels.map((c) => ({ name: SERVICES[channel(c.id).service].name, service: channel(c.id).service, values: r.daily.map((d) => d.views[c.id]) }));
    const known = r.daily.filter((d) => Object.values(d.views).some((v) => v !== null)).length;
    const since = Math.min(...r.channels.map((c) => c.trackedSince ?? Infinity));
    const box = h('section', { class: 'panel' });
    const draw = () => fill(box, 
      h('header', null, h('h2', null, 'Views gained each day'), known > 1 && legend(series), known > 1 && h('button', { class: 'link push', onclick: () => { saved.table = !saved.table; draw(); } }, saved.table ? 'Show as chart' : 'Show as table')),
      known < 2 ? h('p', { class: 'hint' }, 'This fills in from tomorrow. Showtimes compares readings over time, so it needs at least two days.')
        : saved.table ? h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Day'), series.map((s) => h('th', { scope: 'col', class: 'n' }, s.name)))), h('tbody', null, [...r.daily].reverse().map((d) => h('tr', null, h('th', { scope: 'row' }, dayLabel(d.day)), r.channels.map((c) => h('td', { class: 'n' }, full(d.views[c.id]))))))))
          : lineChart({ name: 'Views gained each day', series, labels: r.daily.map((d) => dayLabel(d.day)), tips: r.daily.map((d) => keyDate(d.day, { weekday: 'short', day: 'numeric', month: 'short' })) }),
      known > 1 && Number.isFinite(since) && h('p', { class: 'hint' }, `All videos, old and new. Counting since ${date(since)}.`));
    draw();
    return box;
  }

  function videos(r) {
    const has = (k) => r.videos.some((v) => v.metrics[k] !== undefined);
    const cols = [['views', 'Views', full], ['likes', 'Likes', full], ['comments', 'Comments', full], ['shares', 'Shares', full], ['saves', 'Saves', full], ['avgWatchSeconds', 'Avg. watch', (v) => (v === undefined ? '–' : `${Math.round(v)} s`)]].filter(([k]) => has(k));
    const top = Math.max(1, ...r.videos.map((v) => v.metrics.views ?? 0));
    const box = h('section', { class: 'panel' });
    const draw = () => {
      const value = (v) => (saved.sort === 'publishedAt' ? v.publishedAt : v.metrics[saved.sort]) ?? -1;
      const rows = [...r.videos].sort((a, b) => value(b) - value(a));
      const head = (k, l) => h('th', { scope: 'col', class: k === 'publishedAt' ? '' : 'n', 'aria-sort': saved.sort === k ? 'descending' : null }, h('button', { onclick: () => { saved.sort = k; draw(); } }, l));
      fill(box, h('header', null, h('h2', null, 'Videos')), !rows.length ? h('p', { class: 'hint' }, 'No videos in this period.') : h('div', { class: 'scroll' }, h('table', { class: 'videos' },
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Video'), head('publishedAt', 'Posted'), cols.map(([k, l]) => head(k, l)))),
        h('tbody', null, rows.slice(0, saved.more ? 1000 : 25).map((v) => h('tr', null,
          h('td', null, h('button', { class: 'video-cell', onclick: () => detail(v) }, cover(v.thumb), mark(channel(v.channelId).service), h('span', null, v.title || 'Untitled'))),
          h('td', null, date(v.publishedAt)),
          cols.map(([k, , f]) => h('td', { class: `n${k === 'views' ? ' with-bar' : ''}` }, f(v.metrics[k]), k === 'views' && h('i', { class: `bar-fill bar-${channel(v.channelId).service}`, style: { '--w': `${((v.metrics.views ?? 0) / top) * 100}%` } }))))))),
      ), rows.length > 25 && h('button', { class: 'link', onclick: () => { saved.more = !saved.more; draw(); } }, saved.more ? 'Show fewer' : `Show all ${rows.length}`));
    };
    draw();
    return box;
  }

  async function detail(v) {
    const c = channel(v.channelId);
    const box = h('div', { class: 'stack' }, h('p', { class: 'hint' }, 'Reading…'));
    dialog(v.title || 'Untitled', box, { kind: 'wide' });
    const { readings } = await api('GET', `/api/analytics/video/${v.id}`).catch(() => ({ readings: [] }));
    const m = v.metrics;
    const facts = [['Views', full(m.views)], ['Likes', full(m.likes)], ['Comments', full(m.comments)], ['Shares', full(m.shares)], ['Saves', full(m.saves)], ['People reached', full(m.reach)], ['Avg. watch', m.avgWatchSeconds !== undefined && `${m.avgWatchSeconds.toFixed(1)} s`], ['Watched to', m.avgWatchedPercent !== undefined && `${Math.round(m.avgWatchedPercent)}% on average`], ['Watch time', m.watchMinutes !== undefined && `${full(m.watchMinutes / 60)} h`], ['Followers gained', full(m.followersGained)], ['Likes per 100 views', m.views ? ((100 * (m.likes ?? 0)) / m.views).toFixed(1) : false]].filter(([, x]) => x && x !== '–');
    const points = readings.filter((x) => x.views !== null);
    fill(box, h('p', { class: 'row' }, mark(c.service), `Posted ${when(v.publishedAt)}`, v.url && h('a', { class: 'button push', href: v.url, target: '_blank', rel: 'noreferrer' }, icon('out'), 'View')),
      h('dl', { class: 'facts' }, facts.map(([k, x]) => h('div', null, h('dt', null, k), h('dd', null, x)))),
      points.length > 1 ? h('section', null, h('h3', null, 'Total views over time'), lineChart({ name: 'Total views over time', height: 200, series: [{ name: 'views', service: c.service, values: points.map((p) => p.views) }], labels: points.map((p) => date(p.at)), tips: points.map((p) => when(p.at)) })) : h('p', { class: 'hint' }, 'A growth line appears here after a few readings.'));
  }

  await load();
  return { refresh: async () => { if (!body.contains(document.activeElement) && !body.matches(':hover')) await load(); } };
}
