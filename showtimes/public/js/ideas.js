import { h, fill, api, icon, mark, channel, cover, act, toast, confirm, go, ago } from './ui.js';
import { titleOf } from './schedule.js';

export async function ideas(main) {
  const [a, b] = await Promise.all([api('GET', '/api/ideas'), api('GET', '/api/posts?view=drafts')]);
  const box = h('textarea', { rows: 3, placeholder: 'A hook, a number worth checking, a title…', 'aria-label': 'New idea' });
  const save = h('button', { class: 'primary' }, 'Save idea');
  const list = h('ul', { class: 'ideas' });
  const again = async () => { const r = await api('GET', '/api/ideas'); draw(r.ideas); };
  function draw(items) {
    fill(list, items.map((i) => {
      const text = h('textarea', { class: 'idea-text', rows: Math.min(10, Math.ceil(i.text.length / 48) + i.text.split('\n').length), 'aria-label': 'Idea', value: i.text, onchange: () => api('PUT', `/api/ideas/${i.id}`, { text: text.value }).then(() => toast('Idea saved.'), (e) => { toast(e.message, { bad: true }); text.value = i.text; }) });
      return h('li', null, text, h('div', { class: 'row' }, h('small', null, ago(i.updated_at)),
        h('button', { class: 'push', onclick: () => go(`#/new?idea=${i.id}`) }, 'Make a post'),
        h('button', { class: 'quiet', 'aria-label': 'Delete idea', onclick: async (e) => { const btn = e.currentTarget; if (await confirm('Delete this idea?', 'This cannot be undone.', 'Delete idea')) act(btn, async () => { await api('DELETE', `/api/ideas/${i.id}`); await again(); }); } }, icon('trash'))));
    }));
    if (!items.length) list.append(h('li', { class: 'hint' }, 'No ideas yet. Write one above, and turn it into a post when the video is ready.'));
  }
  draw(a.ideas);
  main.append(h('div', { class: 'two' },
    h('section', null, h('h1', null, 'Ideas'), h('form', { class: 'stack idea-new', onsubmit: (e) => { e.preventDefault(); act(save, async () => { await api('POST', '/api/ideas', { text: box.value }); box.value = ''; await again(); }); } }, box, h('div', { class: 'row end' }, save)), list),
    h('section', null, h('h1', null, 'Drafts'), b.posts.length ? h('ul', { class: 'drafts' }, b.posts.map((p) => h('li', null, h('a', { href: `#/edit/${p.id}` }, cover(p.cover), h('span', null, h('b', null, titleOf(p)), h('small', null, `Changed ${ago(p.updatedAt)}`), h('span', { class: 'marks' }, p.targets.map((t) => mark(channel(t.channelId).service)))))))) : h('p', { class: 'hint' }, 'Posts you save without scheduling wait here.'))));
  return {};
}
