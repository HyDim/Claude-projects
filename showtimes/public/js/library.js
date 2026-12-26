import { h, fill, api, bytes, length, date, act, confirm, go, icon } from './ui.js';

export async function library(main) {
  const { media } = await api('GET', '/api/media');
  const total = media.reduce((n, m) => n + m.size, 0);
  main.append(h('div', { class: 'bar' }, h('h1', null, 'Library'), media.length > 0 && h('p', { class: 'hint' }, `${media.length} ${media.length === 1 ? 'video' : 'videos'}, ${bytes(total)} on disk`)));
  if (!media.length) {
    main.append(h('div', { class: 'empty' }, h('h2', null, 'No videos yet'), h('p', null, 'Every video you add to a post is kept here, so you can use it again.'), h('a', { class: 'button primary', href: '#/new' }, 'New post')));
    return {};
  }
  main.append(h('ul', { class: 'shelf' }, media.map((m) => h('li', null,
    h('a', { class: 'cover', href: m.url, target: '_blank', 'aria-label': `Play ${m.name}` }, m.poster ? h('img', { src: m.poster, alt: '', loading: 'lazy' }) : icon('film')),
    h('b', { title: m.name }, m.name), h('small', null, [length(m.duration), bytes(m.size), date(m.createdAt)].filter(Boolean).join(', ')),
    h('div', { class: 'row' }, h('button', { onclick: () => go(`#/new?media=${m.id}`) }, 'Use'),
      h('button', { class: 'quiet', disabled: m.inUse, title: m.inUse ? 'A draft or scheduled post still uses it' : null, 'aria-label': `Delete ${m.name}`, onclick: async (e) => { const b = e.currentTarget; if (await confirm('Delete this video?', 'The file is removed from Showtimes. Posts that are already online stay online.', 'Delete video')) act(b, async () => { await api('DELETE', `/api/media/${m.id}`); b.closest('li').remove(); }); } }, icon('trash')))))));
  return {};
}
