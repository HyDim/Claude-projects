import { h, fill, api, icon, mark, dialog, confirm, channel, cover, when, STATUS, act, toast, go, tz } from './ui.js';
import { dayKey, clockKey, zonedToUtc } from './time.js';
import { titleOf } from './schedule.js';

const HOLDER = (t) => (t.via === 'buffer' ? 'Buffer' : 'YouTube');

export async function openPost(id, reload) {
  let p;
  try { p = await api('GET', `/api/posts/${id}`); } catch (e) { toast(e.message, { bad: true }); reload?.(); return; }
  const body = h('div', { class: 'post-body' });
  const d = dialog(titleOf(p), body, { kind: 'side', onclose: () => reload?.() });
  const again = async () => { p = await api('GET', `/api/posts/${id}`); draw(); };

  function draw() {
    const editable = p.targets.some((t) => ['draft', 'scheduled', 'failed'].includes(t.status));
    const text = p.caption || p.targets.find((t) => t.caption)?.caption;
    fill(body, 
      h('div', { class: 'post-head' }, cover(p.cover), h('p', { class: 'post-text' }, text || 'No caption yet')),
      h('ul', { class: 'target-list' }, p.targets.map(row)),
      h('footer', { class: 'row' },
        editable && h('button', { class: 'primary', onclick: () => { d.close(); go(`#/edit/${p.id}`); } }, 'Edit'),
        p.media && h('button', { onclick: (e) => act(e.currentTarget, async () => { const c = await api('POST', `/api/posts/${p.id}/duplicate`, {}); d.close(); go(`#/edit/${c.id}`); }) }, icon('copy'), 'Duplicate'),
        h('button', { class: 'quiet-danger push', onclick: (e) => act(e.currentTarget, remove) }, icon('trash'), 'Delete')));
  }

  async function remove() {
    const out = p.targets.filter((t) => t.status === 'handed_off');
    const live = p.targets.some((t) => t.status === 'published');
    const text = [out.length && `It is also taken back from ${[...new Set(out.map(HOLDER))].join(' and ')}, so it will not go out.`, live && 'Anything already posted stays online. Delete that on the platform itself.'].filter(Boolean).join(' ') || 'This cannot be undone.';
    if (!await confirm('Delete this post?', text, 'Delete post')) return;
    await api('DELETE', `/api/posts/${p.id}`);
    d.close();
    toast('Post deleted.');
  }

  function row(t) {
    const c = channel(t.channelId);
    const future = t.dueAt > Date.now() + 60000;
    const run = (path, body2, done) => (e) => act(e.currentTarget, async () => { await api('POST', `/api/targets/${t.id}/${path}`, body2 ?? {}); toast(done); await again(); });
    const actions = {
      scheduled: () => [h('button', { onclick: run('now', null, 'Posting now.') }, 'Post now'), h('button', { onclick: () => pickTime(t, again) }, 'Change time')],
      handed_off: () => (future ? [
        h('button', { onclick: run('now', null, 'Posting now.') }, 'Post now'), h('button', { onclick: () => pickTime(t, again) }, 'Change time'),
        h('button', { onclick: async (e) => { const b = e.currentTarget; if (await confirm('Pull this back to edit?', `It is removed from ${HOLDER(t)} and becomes a draft. It will not go out until you schedule it again.`, 'Pull back', { danger: false })) act(b, async () => { const r = await api('POST', `/api/targets/${t.id}/pull-back`, {}); d.close(); go(`#/edit/${r.postId}`); }); } }, 'Pull back to edit'),
      ] : []),
      failed: () => [h('button', { onclick: run('retry', null, 'Trying again now.') }, 'Post now')],
      published: () => (t.url ? [h('a', { class: 'button', href: t.url, target: '_blank', rel: 'noreferrer' }, icon('out'), 'View')] : []),
    }[t.status]?.() ?? [];
    const label = t.status === 'handed_off' ? (future ? `Waiting at ${HOLDER(t)}` : 'Checking that it went out') : STATUS[t.status][0];
    return h('li', { class: `target target-${t.status}` },
      h('div', { class: 'target-top' }, mark(c.service), h('b', null, c.name), h('span', { class: 'state' }, STATUS[t.status][1] && icon(STATUS[t.status][1]), label), (t.publishedAt ?? t.dueAt) && h('time', null, when(t.publishedAt ?? t.dueAt))),
      t.error && h('p', { class: 'problem' }, t.error, t.status === 'scheduled' && t.nextAt > Date.now() ? ` Next try ${when(t.nextAt)}.` : ''),
      t.warning && h('p', { class: 'note' }, t.warning),
      actions.length > 0 && h('div', { class: 'row' }, actions));
  }
  draw();
}

function pickTime(t, done) {
  const day = h('input', { type: 'date', value: dayKey(t.dueAt, tz()), min: dayKey(Date.now(), tz()), required: true });
  const clock = h('input', { type: 'time', value: clockKey(t.dueAt, tz()), required: true });
  const button = h('button', { class: 'primary' }, 'Change time');
  const d = dialog('Change time', h('form', { class: 'stack', onsubmit: (e) => {
    e.preventDefault();
    act(button, async () => { const dueAt = zonedToUtc(day.value, clock.value, tz()); await api('POST', `/api/targets/${t.id}/move`, { dueAt }); d.close(); toast(`Moved to ${when(dueAt)}.`); await done(); });
  } }, h('div', { class: 'row' }, h('label', null, 'Day', day), h('label', null, 'Time', clock)), h('p', { class: 'hint' }, `${tz().replace('_', ' ')} time`), h('div', { class: 'row end' }, button)));
}
