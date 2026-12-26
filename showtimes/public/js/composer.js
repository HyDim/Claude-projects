import { h, fill, api, upload, icon, mark, session, tz, time, when, cover, toast, act, dialog, confirm, go, openVideo, frame, draw as toJpeg, length, bytes, date } from './ui.js';
import { SERVICES, YOUTUBE_CATEGORIES, DEFAULT_OPTIONS, problems, captionLength } from './rules.js';
import { dayKey, clockKey, zonedToUtc } from './time.js';

const LOCKED = ['handed_off', 'publishing', 'published'];

export async function composer(main, { arg, query }) {
  const channels = session.state.channels;
  if (!channels.length) { go('#/channels'); return {}; }
  const old = arg ? await api('GET', `/api/posts/${arg}`) : null;
  const wanted = (query.get('channels') ?? '').split(',').filter(Boolean);
  const at = Number(query.get('at')) || null;

  // ---- What is being written
  const post = {
    caption: old?.caption ?? '', media: old?.media ?? null, thumb: old?.thumb ?? {}, cover: old?.cover ?? null,
    targets: channels.map((c) => {
      const t = old?.targets.find((x) => x.channelId === c.id);
      return { channel: c, on: t ? true : old ? false : wanted.length ? wanted.includes(c.id) : c.publishVia !== 'none', locked: t && LOCKED.includes(t.status) ? t : null, caption: t && !LOCKED.includes(t.status) ? t.caption : null, options: { ...DEFAULT_OPTIONS[c.service], ...t?.options }, at: null };
    }),
    mode: 'slot', at,
  };
  if (!old) for (const t of post.targets) Object.assign(t.options, remembered(t.channel.service));
  const due = old?.targets.filter((t) => !LOCKED.includes(t.status) && t.dueAt).map((t) => [t.channelId, t.dueAt]) ?? [];
  if (due.length) {
    post.mode = 'time';
    post.at = Math.min(...due.map(([, d]) => d));
    for (const [id, d] of due) if (d !== post.at) post.targets.find((t) => t.channel.id === id).at = d;
    if (post.at < Date.now()) { post.mode = 'slot'; post.at = null; post.targets.forEach((t) => { t.at = null; }); }
  } else if (at) post.mode = 'time';
  if (at && !old) {
    // Channels picked with a free slot at a slightly different time keep their own time.
    for (const t of post.targets) if (t.on && t.channel.nextSlot && !wanted.length) t.at = null;
  }
  if (post.mode === 'slot' && !post.targets.some((t) => t.on && t.channel.nextSlot)) { post.mode = 'time'; post.at ??= Math.ceil((Date.now() + 3600000) / 3600000) * 3600000; }
  if (query.get('idea')) post.caption = (await api('GET', '/api/ideas')).ideas.find((i) => i.id === query.get('idea'))?.text ?? '';
  if (query.get('media')) post.media = (await api('GET', '/api/media')).media.find((m) => m.id === query.get('media')) ?? null;

  let dirty = false, busy = 0, saved = false, video = null, transfer = null, loading = 0;
  const changed = () => { dirty = true; check(); };
  const active = () => post.targets.filter((t) => t.on && !t.locked);

  // ---- Video and thumbnail
  const stage = h('div', { class: 'stage' });
  const picker = h('div', { class: 'thumb-tools' });
  const fileInput = h('input', { type: 'file', accept: 'video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm', class: 'sr', tabindex: '-1', 'aria-hidden': 'true', onchange: () => { if (fileInput.files[0]) take(fileInput.files[0]); fileInput.value = ''; } });

  async function take(file) {
    if (!/\.(mp4|mov|m4v|webm)$/i.test(file.name)) { toast('Use an MP4, MOV or WebM video.', { bad: true }); return; }
    transfer?.abort();
    const mine = ++loading;
    busy++;
    post.media = null; post.thumb = {}; post.cover = null; video = null;
    const bar = h('progress', { max: 1, value: 0, 'aria-label': 'Upload progress' });
    const label = h('span', null, 'Uploading 0%');
    fill(stage, h('div', { class: 'uploading' }, label, bar, h('button', { onclick: () => transfer.abort() }, 'Cancel')));
    fill(picker, );
    check();
    const url = URL.createObjectURL(file);
    try {
      transfer = upload(file, file.name, (x) => { bar.value = x; label.textContent = x < 1 ? `Uploading ${Math.floor(x * 100)}%` : 'Saving'; });
      let media = await transfer.promise;
      try {
        const v = await openVideo(url);
        const poster = await upload(await frame(v, Math.min(0.5, v.duration / 4)), 'poster.jpg').promise;
        media = await api('PATCH', `/api/media/${media.id}`, { duration: v.duration, width: v.videoWidth, height: v.videoHeight, posterId: poster.id });
      } catch { /* No still for this one; it can still be posted. */ }
      if (mine === loading) { post.media = media; changed(); }
    } catch (e) { if (!e.cancelled) toast(e.message, { bad: true }); } finally {
      URL.revokeObjectURL(url);
      busy--;
      if (mine === loading) { transfer = null; await drawStage(); check(); }
    }
  }

  async function fromLibrary() {
    const { media } = await api('GET', '/api/media');
    const d = dialog('Pick from your library', media.length ? h('ul', { class: 'shelf shelf-pick' }, media.map((m) => h('li', null, h('button', { class: 'cover', 'aria-label': m.name, onclick: () => { loading++; post.media = m; post.thumb = {}; post.cover = null; d.close(); changed(); drawStage(); } }, m.poster ? h('img', { src: m.poster, alt: '' }) : icon('film')), h('b', null, m.name), h('small', null, [length(m.duration), bytes(m.size), date(m.createdAt)].filter(Boolean).join(', '))))) : h('p', { class: 'hint' }, 'The library is empty. Upload a video first.'), { kind: 'wide' });
  }

  async function drawStage() {
    const mine = loading;
    video = null;
    if (!post.media) {
      fill(stage, old && post.cover && post.targets.some((t) => t.locked) ? cover(post.cover) : h('button', { class: 'drop', onclick: () => fileInput.click() }, icon('plus'), h('b', null, 'Add a video'), h('span', null, 'Drop it here or click to choose. MP4, MOV or WebM, any size.')));
      fill(picker, h('div', { class: 'row' }, h('button', { onclick: fromLibrary }, icon('film'), 'From library')));
      return;
    }
    const v = h('video', { src: post.media.url, playsinline: true, preload: 'auto', poster: post.media.poster });
    v.muted = true;
    const play = h('button', { class: 'play', 'aria-label': 'Play', onclick: () => (v.paused ? v.play() : v.pause()) }, icon('play'));
    v.onplay = () => { v.muted = false; fill(play, icon('pause')); play.setAttribute('aria-label', 'Pause'); };
    v.onpause = () => { fill(play, icon('play')); play.setAttribute('aria-label', 'Play'); };
    fill(stage, v, play);
    const scrub = h('input', { type: 'range', min: 0, max: post.media.duration ?? 0, step: 0.04, value: (post.thumb.offsetMs ?? 0) / 1000, 'aria-label': 'Position in the video' });
    const clock = h('output', null, length((post.thumb.offsetMs ?? 0) / 1000) || '0:00');
    scrub.oninput = () => { v.pause(); v.currentTime = Number(scrub.value); clock.textContent = length(Number(scrub.value)) || '0:00'; };
    v.ontimeupdate = () => { if (!v.paused) { scrub.value = v.currentTime; clock.textContent = length(v.currentTime) || '0:00'; } };
    const now = h('div', { class: 'thumb-now' });
    const drawThumb = () => {
      const set = post.thumb.imageId || post.thumb.offsetMs !== undefined;
      fill(now, cover(post.thumb.imageId ? `/files/${post.thumb.imageId}` : post.media.poster), h('div', null, h('b', null, set ? 'Thumbnail' : 'No thumbnail chosen'), h('ul', null, thumbNotes().map((n) => h('li', null, mark(n.service), n.text))), set && h('button', { class: 'link', onclick: () => { post.thumb = {}; changed(); drawThumb(); } }, 'Remove')));
    };
    drawThumbNow = drawThumb;
    const useFrame = h('button', { onclick: (e) => act(e.currentTarget, async () => {
      if (!video) throw new Error('The video is still loading.');
      v.pause();
      const offsetMs = Math.round(v.currentTime * 1000);
      const img = await upload(await frame(v), 'frame.jpg').promise;
      post.thumb = { offsetMs, imageId: img.id, own: false };
      changed(); drawThumb();
    }) }, 'Use this frame');
    const imageInput = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', class: 'sr', tabindex: '-1', 'aria-hidden': 'true', onchange: () => { const f = imageInput.files[0]; imageInput.value = ''; if (f) act(ownImage, async () => {
      const bmp = await createImageBitmap(f).catch(() => { throw new Error('This image could not be read. Use a JPG or PNG.'); });
      const img = await upload(await toJpeg(bmp, bmp.width, bmp.height), 'cover.jpg').promise;
      post.thumb = { ...(post.thumb.offsetMs !== undefined ? { offsetMs: post.thumb.offsetMs } : {}), imageId: img.id, own: true };
      changed(); drawThumb();
    }); } });
    const ownImage = h('button', { onclick: () => imageInput.click() }, 'Upload an image');
    fill(picker, h('div', { class: 'scrub' }, scrub, clock), h('div', { class: 'row' }, useFrame, ownImage, imageInput), now,
      !post.targets.some((t) => t.locked) && h('div', { class: 'row' }, h('button', { class: 'link', onclick: () => fileInput.click() }, 'Replace video'), h('button', { class: 'link', onclick: fromLibrary }, 'From library')));
    drawThumb();
    try {
      await new Promise((ok, no) => { if (v.readyState >= 2) ok(); v.onloadeddata = ok; v.onerror = no; });
      if (mine !== loading) return;
      video = v;
      scrub.max = v.duration;
      if (post.thumb.offsetMs) v.currentTime = post.thumb.offsetMs / 1000;
      // A moment chosen in Buffer comes without a picture. Take it now, so YouTube can have it too.
      if (post.thumb.offsetMs !== undefined && !post.thumb.imageId) {
        const { offsetMs } = post.thumb;
        const img = await upload(await frame(v, offsetMs / 1000), 'frame.jpg').promise.catch(() => null);
        if (img && mine === loading && post.thumb.offsetMs === offsetMs && !post.thumb.imageId) { post.thumb = { offsetMs, imageId: img.id, own: false }; drawThumb(); }
      }
    } catch { if (mine === loading) picker.prepend(h('p', { class: 'note' }, 'This browser cannot play this file, so frames cannot be picked here. It can still be posted.')); }
  }
  let drawThumbNow = () => {};

  /** What each platform will really do with the chosen thumbnail. */
  function thumbNotes() {
    const { imageId, offsetMs, own } = post.thumb;
    const at2 = offsetMs !== undefined ? length(offsetMs / 1000) || '0:00' : null;
    return active().map(({ channel: c }) => {
      const via = c.publishVia;
      let text;
      if (c.service === 'youtube') text = via === 'buffer' ? 'YouTube picks its own through Buffer' : imageId ? (own ? 'Your image' : `Frame at ${at2}`) : 'YouTube picks one';
      else if (own && c.service === 'instagram' && via === 'direct') text = 'Your image';
      else if (own) text = at2 ? `Frame at ${at2}, because it only takes frames${via === 'buffer' && c.service === 'instagram' ? ' through Buffer' : ''}` : `Only takes a frame${via === 'buffer' && c.service === 'instagram' ? ' through Buffer' : ''}, so pick one too`;
      else text = at2 ? `Frame at ${at2}` : 'First frame';
      return { service: c.service, text };
    });
  }

  // ---- Text
  const counter = (service, get) => { const el = h('small', { class: 'count' }); el.update = () => { const n = captionLength(service, get(), channels.find((c) => c.service === service)?.publishVia); el.textContent = `${n.toLocaleString()} / ${SERVICES[service].captionMax.toLocaleString()}`; el.classList.toggle('over', n > SERVICES[service].captionMax); }; return el; };
  const sharedCounts = h('div', { class: 'counts' });
  const sharedText = h('textarea', { rows: 9, value: post.caption, placeholder: 'What is this video about?', oninput: () => { post.caption = sharedText.value; changed(); } });
  let lastText = sharedText;
  sharedText.onfocus = () => { lastText = sharedText; };
  const savedText = h('div', { class: 'row snippets' });
  function drawSnippets() {
    fill(savedText, session.state.snippets.map((s) => h('span', { class: 'snippet' }, h('button', { title: s.text, onclick: () => insert(s.text) }, s.name), h('button', { class: 'quiet', 'aria-label': `Delete ${s.name}`, onclick: async (e) => { const b = e.currentTarget; if (await confirm('Delete this saved text?', s.text, 'Delete')) act(b, async () => { await api('DELETE', `/api/snippets/${s.id}`); session.state.snippets = session.state.snippets.filter((x) => x.id !== s.id); drawSnippets(); }); } }, icon('close')))),
      h('button', { class: 'link', onclick: newSnippet }, 'Save text for later'));
  }
  function insert(text) {
    const el = lastText.isConnected ? lastText : sharedText;
    const [a, b] = [el.selectionStart, el.selectionEnd];
    const gap = a > 0 && !/\s$/.test(el.value.slice(0, a)) ? '\n\n' : '';
    el.setRangeText(gap + text, a, b, 'end');
    el.dispatchEvent(new Event('input'));
    el.focus();
  }
  function newSnippet() {
    const name = h('input', { required: true, maxlength: 80, placeholder: 'Money hashtags' });
    const sel = lastText.value.slice(lastText.selectionStart, lastText.selectionEnd);
    const text = h('textarea', { rows: 4, required: true, value: sel });
    const b = h('button', { class: 'primary' }, 'Save text');
    const d = dialog('Save text for later', h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); act(b, async () => { const r = await api('POST', '/api/snippets', { name: name.value, text: text.value }); session.state.snippets.push({ id: r.id, name: name.value, text: text.value }); d.close(); drawSnippets(); }); } }, h('label', null, 'Name', name), h('label', null, 'Text', text), h('div', { class: 'row end' }, b)));
  }

  // ---- One section per channel
  const sections = h('div', { class: 'channel-sections' });
  const tick = (t, key, label, hint) => h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: t.options[key], onchange: (e) => { t.options[key] = e.target.checked; changed(); } }), h('span', null, label, hint && h('small', null, hint)));
  function options(t) {
    const o = t.options;
    const set = (key) => (e) => { o[key] = e.target.value; changed(); };
    if (t.channel.service === 'youtube') return [
      h('label', null, 'Title', h('input', { value: o.title, maxlength: 100, oninput: set('title'), placeholder: 'Up to 100 characters' })),
      h('div', { class: 'fields' },
        h('label', null, 'Who can see it', h('select', { onchange: set('visibility') }, [['public', 'Everyone'], ['unlisted', 'Anyone with the link'], ['private', 'Only you']].map(([v, l]) => h('option', { value: v, selected: o.visibility === v }, l)))),
        h('label', null, 'Category', h('select', { onchange: set('categoryId') }, YOUTUBE_CATEGORIES.map(([v, l]) => h('option', { value: v, selected: o.categoryId === v }, l))))),
      h('label', null, 'Tags, separated by commas', h('input', { value: o.tags, oninput: set('tags') })),
      tick(t, 'aiGenerated', 'Contains realistic AI-made content'), tick(t, 'madeForKids', 'Made for kids', 'Turns off comments and some features'), tick(t, 'notifySubscribers', 'Notify subscribers'),
    ];
    if (t.channel.service === 'instagram') return [
      h('label', null, 'First comment', h('textarea', { rows: 2, value: o.firstComment, oninput: set('firstComment'), placeholder: 'Posted right after the reel. Optional.' })),
      tick(t, 'shareToFeed', 'Also show in the main feed'), tick(t, 'aiGenerated', 'Label as made with AI'),
      h('label', null, 'Trial reel', h('select', { onchange: set('trial') }, [['', 'No, show it to followers right away'], ['MANUAL', 'Yes, and I decide when followers see it'], ['SS_PERFORMANCE', 'Yes, share with followers if it does well']].map(([v, l]) => h('option', { value: v, selected: o.trial === v }, l)))),
    ];
    return [tick(t, 'aiGenerated', 'Label as made with AI'), tick(t, 'brandOrganic', 'Promotes my own business', 'TikTok adds “Promotional content”'), tick(t, 'brandedContent', 'Paid partnership', 'TikTok adds “Paid partnership”')];
  }
  function drawSections() {
    fill(sections, post.targets.map((t) => {
      const c = t.channel, s = SERVICES[c.service];
      if (t.locked) return h('section', { class: 'cs cs-locked' }, h('header', null, mark(c.service), h('b', null, c.name), h('span', { class: 'hint push' }, t.locked.status === 'published' ? `Posted ${when(t.locked.publishedAt)}` : `Already handed over for ${when(t.locked.dueAt)}. Pull it back to edit.`)));
      const count = counter(c.service, () => t.caption ?? post.caption);
      t.count = count;
      const own = h('textarea', { rows: 6, value: t.caption ?? '', 'aria-label': `${s.name} ${s.captionLabel.toLowerCase()}`, oninput: () => { t.caption = own.value; changed(); }, onfocus: () => { lastText = own; } });
      const ownWrap = h('div', { class: 'own', hidden: t.caption === null }, own);
      const ownTick = h('input', { type: 'checkbox', checked: t.caption !== null, onchange: () => { t.caption = ownTick.checked ? post.caption : null; own.value = t.caption ?? ''; ownWrap.hidden = !ownTick.checked; count.hidden = !ownTick.checked; changed(); } });
      count.hidden = t.caption === null;
      t.issues = h('ul', { class: 'issues' });
      const body = h('div', { class: 'cs-body stack', hidden: !t.on }, options(t), h('div', { class: 'own-row' }, h('label', { class: 'tick' }, ownTick, h('span', null, `Different ${s.captionLabel.toLowerCase()} for ${s.name}`)), count), ownWrap, t.issues);
      return h('section', { class: 'cs' }, h('header', null, h('label', { class: 'switch' }, h('input', { type: 'checkbox', role: 'switch', checked: t.on, onchange: (e) => { t.on = e.target.checked; body.hidden = !t.on; changed(); drawWhen(); drawThumbNow(); } }), mark(c.service), h('b', null, c.name)), h('span', { class: 'hint push' }, c.publishVia === 'none' ? 'Not connected for posting' : c.publishVia === 'buffer' ? 'through Buffer' : '')), body);
    }));
  }

  // ---- When
  const whenBox = h('div', { class: 'when' });
  const whenList = h('ul', { class: 'when-list' });
  function drawWhen() {
    const modes = [['slot', 'Next free slot'], ['time', 'Pick a time'], ['now', 'Now']];
    const seg = h('div', { class: 'segmented', role: 'group', 'aria-label': 'When to post' }, modes.map(([id, label]) => h('button', { 'aria-pressed': String(post.mode === id), onclick: () => { post.mode = id; if (id === 'time') post.at ??= Math.ceil((Date.now() + 3600000) / 3600000) * 3600000; changed(); drawWhen(); } }, label)));
    const fields = (value, set, name) => {
      const day = h('input', { type: 'date', value: dayKey(value, tz()), min: dayKey(Date.now(), tz()), 'aria-label': `${name} day` });
      const clock = h('input', { type: 'time', value: clockKey(value, tz()), 'aria-label': `${name} time` });
      const read = () => { if (day.value && clock.value) { set(zonedToUtc(day.value, clock.value, tz())); changed(); drawWhenList(); } };
      day.onchange = read; clock.onchange = read;
      return h('span', { class: 'row' }, day, clock);
    };
    const drawWhenList = () => fill(whenList, active().map((t) => {
      const c = t.channel;
      if (post.mode === 'now') return h('li', null, mark(c.service), h('span', null, c.name), h('b', null, 'as soon as you press Post now'));
      if (post.mode === 'slot') return h('li', null, mark(c.service), h('span', null, c.name), c.nextSlot ? h('b', null, when(c.nextSlot)) : h('a', { href: '#/channels' }, 'Set posting times first'));
      if (t.at === null) return h('li', null, mark(c.service), h('span', null, c.name), h('b', null, time(post.at)), h('button', { class: 'link', onclick: () => { t.at = post.at; changed(); drawWhenList(); } }, 'Different time'));
      return h('li', null, mark(c.service), h('span', null, c.name), fields(t.at, (v) => { t.at = v; }, c.name), h('button', { class: 'link', onclick: () => { t.at = null; changed(); drawWhenList(); } }, 'Same as the rest'));
    }));
    fill(whenBox, h('h2', null, 'When'), seg, ...(post.mode === 'time' ? [fields(post.at, (v) => { post.at = v; }, 'Posting')] : []), whenList, h('p', { class: 'hint' }, `Times are in ${tz().replaceAll('_', ' ')}.`));
    drawWhenList();
    if (go2) go2.textContent = post.mode === 'now' ? 'Post now' : 'Schedule';
  }

  // ---- Checks and saving
  const summary = h('p', { class: 'hint', 'aria-live': 'polite' });
  const draftButton = h('button', { onclick: (e) => act(e.currentTarget, () => save(true)) }, 'Save draft');
  const go2 = h('button', { class: 'primary', onclick: (e) => act(e.currentTarget, () => save(false)) }, 'Schedule');
  function check() {
    const list = active();
    fill(sharedCounts, list.filter((t) => t.caption === null).map((t) => { const el = counter(t.channel.service, () => post.caption); el.update(); el.prepend(mark(t.channel.service)); return el; }));
    let count = 0;
    for (const t of list) {
      t.count?.update();
      const all = problems({ service: t.channel.service, via: t.channel.publishVia, caption: t.caption ?? post.caption, options: { ...t.options, title: t.options.title?.trim() }, media: post.media });
      if (t.channel.publishVia === 'none') all.push('Connect this channel for posting first.');
      count += all.length;
      // "Add a video" is said once, in the footer.
      t.issues?.replaceChildren(...all.filter((x) => x !== 'Add a video.').map((x) => h('li', null, x)));
    }
    summary.textContent = busy ? 'The video is still uploading.' : !list.length ? 'Pick at least one channel.' : !post.media ? 'Add a video to schedule this.' : count ? 'A few things need fixing before this can go out.' : '';
    go2.disabled = Boolean(busy || !list.length || !post.media || count);
    draftButton.disabled = Boolean(busy || !list.length);
  }
  async function save(draft) {
    const targets = active().map((t) => ({
      channelId: t.channel.id, caption: t.caption, options: t.options,
      when: draft ? 'draft' : post.mode === 'time' ? t.at ?? post.at : post.mode, ...(draft && post.mode === 'time' ? { dueAt: t.at ?? post.at } : {}),
    }));
    const body = { caption: post.caption, mediaId: post.media?.id ?? null, thumb: post.thumb, targets };
    const r = await api(old ? 'PUT' : 'POST', old ? `/api/posts/${old.id}` : '/api/posts', body);
    saved = true;
    if (!draft) for (const t of active()) remember(t.channel.service, t.options);
    if (draft) { toast('Draft saved.'); go('#/ideas'); return; }
    const first = Math.min(...r.targets.filter((t) => t.dueAt && targets.some((x) => x.channelId === t.channelId)).map((t) => t.dueAt));
    toast(post.mode === 'now' ? 'Posting now. The schedule shows how it goes.' : `Scheduled for ${when(first)}.`);
    go(`#/schedule?day=${dayKey(first, tz())}`);
  }

  main.append(
    h('div', { class: 'composer' },
      h('section', { class: 'composer-video', 'aria-label': 'Video' }, stage, picker, fileInput),
      h('div', { class: 'composer-form' },
        h('h1', null, old ? 'Edit post' : 'New post'),
        h('section', null, h('label', { class: 'big-label' }, 'Caption', sharedText), h('div', { class: 'under' }, savedText, sharedCounts)),
        sections, whenBox)),
    h('footer', { class: 'composer-foot' }, summary, h('div', { class: 'row push' }, draftButton, go2)));
  for (const el of [stage]) {
    el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
    el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', (e) => { e.preventDefault(); el.classList.remove('over'); if (e.dataTransfer.files[0] && !post.targets.some((t) => t.locked)) take(e.dataTransfer.files[0]); });
  }
  drawSnippets(); drawSections(); drawWhen(); drawStage(); check();
  const warn = (e) => { if ((dirty || busy) && !saved) e.preventDefault(); };
  addEventListener('beforeunload', warn);
  return {
    leave: async () => saved || !(dirty || busy) || confirm('Leave without saving?', 'Changes to this post are lost. Videos already uploaded stay in the library.', 'Leave'),
    stop: () => { removeEventListener('beforeunload', warn); if (!saved) transfer?.abort(); },
  };
}

// The choices that rarely change are carried over to the next post.
const KEEP = { youtube: ['categoryId', 'visibility', 'madeForKids', 'aiGenerated', 'notifySubscribers'], instagram: ['shareToFeed', 'aiGenerated'], tiktok: ['aiGenerated', 'brandOrganic'] };
function remembered(service) { try { return JSON.parse(localStorage.getItem(`options.${service}`)) ?? {}; } catch { return {}; } }
function remember(service, options) { localStorage.setItem(`options.${service}`, JSON.stringify(Object.fromEntries(KEEP[service].map((k) => [k, options[k]])))); }
