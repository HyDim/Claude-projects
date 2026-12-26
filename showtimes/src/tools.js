import { UserError } from './errors.js';
import { newId } from './db.js';
import { mediaView } from './posts.js';
import { SERVICES, YOUTUBE_CATEGORIES, cleanOptions, problems } from '../public/js/rules.js';
import { wallClock, zonedToUtc } from '../public/js/time.js';

const DAY = 86400000;
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const LOCKED = ['publishing', 'published'];
const pad = (n) => String(n).padStart(2, '0');

// ---- What each tool accepts, as JSON Schema
const str = (description, extra) => ({ type: 'string', description, ...extra });
const yes = (description) => ({ type: 'boolean', description });
const obj = (properties, required = [], extra = {}) => ({ type: 'object', properties, required, additionalProperties: false, ...extra });
const list = (items, description) => ({ type: 'array', items, description });

const WHEN = '"next_slot" for the next free posting time on each channel, a date and time such as "2027-01-12 18:30" (in the app\'s time zone; add an offset like +02:00 to use another), "draft" to save without scheduling, or "now" to publish straight away. "now" goes public and cannot be undone from here.';
const own = { caption: { type: ['string', 'null'], description: 'Text for this platform only. Null goes back to the shared caption.' }, when: str('Different time for this platform. Same values as the main "when".') };
const CONTENT = {
  caption: str('Shared text. Used as the caption on TikTok and Instagram and the description on YouTube.'),
  platforms: list(str('"tiktok", "instagram", "youtube", or a channel id from get_overview'), 'Where to post.'),
  thumbnail: obj({ at_seconds: { type: 'number', minimum: 0, description: 'Use the frame at this moment. Works everywhere.' }, image: str('Own image: a file path or web address of a JPG or PNG. Shown on YouTube and on Instagram when they are connected directly. Set at_seconds too for the platforms that only take a frame.') }, [], { description: 'What people see before pressing play.' }),
  youtube: obj({ title: str('Required to post on YouTube. Up to 100 characters.'), ...own, visibility: { type: 'string', enum: ['public', 'unlisted', 'private'] }, category: { type: 'string', enum: YOUTUBE_CATEGORIES.map(([, n]) => n) }, tags: list({ type: 'string' }, 'Search tags.'), made_for_kids: yes('Default false.'), ai_generated: yes('Contains realistic AI-made content.'), notify_subscribers: yes('Default true.') }),
  instagram: obj({ ...own, first_comment: str('Posted right after the reel.'), share_to_feed: yes('Default true.'), ai_generated: yes('Label as made with AI.'), trial_reel: { type: 'string', enum: ['off', 'manual', 'if_it_performs'], description: 'Show to non-followers first.' } }),
  tiktok: obj({ ...own, ai_generated: yes('Label as made with AI.'), own_business: yes('Promotes your own business.'), paid_partnership: yes('Paid partnership.') }),
};
const POST_ID = { post_id: str('Id of the post.') };
const LIMIT = { type: 'integer', minimum: 1, maximum: 200 };

const SCHEMAS = [
  ['get_overview', 'Start here. Channels with their ids, how each one posts, posting times and next free slot, anything that needs attention, saved texts, the time zone and the current time.', obj({}), 'read'],
  ['list_posts', 'Posts in the schedule. Without dates: the next 30 days for scheduled, the last 30 days for published.', obj({ show: { type: 'string', enum: ['scheduled', 'published', 'drafts', 'problems'], description: 'Default scheduled.' }, from: str('First day or time, e.g. "2027-01-12".'), to: str('End, not included.'), limit: LIMIT }), 'read'],
  ['get_post', 'One post with its state on every platform, links once published, and any error.', obj(POST_ID, ['post_id']), 'read'],
  ['create_post', 'Create a post from a video and schedule it, publish it or save it as a draft. Goes to every connected channel unless "platforms" says otherwise. The same video is refused on a channel that already has it, so repeating a call is safe.', obj({ video: str('A video id from list_videos, a full file path on the computer Showtimes runs on, or a web address. MP4, MOV or WebM.'), when: str(WHEN), ...CONTENT, allow_repeat: yes('Post this video even though the channel already has it.') }, ['video', 'when']), 'write'],
  ['update_post', 'Change a post that is not out yet. Send only what changes. Posts already waiting at YouTube or Buffer are taken back, changed and scheduled again for the same time.', obj({ ...POST_ID, video: str('Replacement video, as in create_post.'), when: str(`New time for every platform still waiting. ${WHEN}`), ...CONTENT, platforms: { ...CONTENT.platforms, description: 'The full new set of platforms. Ones left out are dropped if they are not out yet.' } }, ['post_id']), 'write'],
  ['reschedule_post', 'Move a post to another time, publish it now, or turn it back into a draft, without changing its content.', obj({ ...POST_ID, when: str(WHEN), platforms: { ...CONTENT.platforms, description: 'Only these platforms. Default: all that are not out yet.' } }, ['post_id', 'when']), 'write'],
  ['retry_post', 'Try the platforms where a post failed again, now.', obj(POST_ID, ['post_id']), 'write'],
  ['delete_post', 'Delete a post from Showtimes and take it back from YouTube or Buffer if it is waiting there. Videos already published stay online.', obj(POST_ID, ['post_id']), 'delete'],
  ['list_videos', 'Videos in the library, newest first, and whether each one is used in a post.', obj({ limit: LIMIT }), 'read'],
  ['add_video', 'Put a video in the library without making a post. create_post does this by itself.', obj({ video: str('A full file path on the computer Showtimes runs on, or a web address.') }, ['video']), 'write'],
  ['delete_video', 'Delete a video file from the library to free space. Refused while a draft or scheduled post uses it.', obj({ video_id: str('Id from list_videos.') }, ['video_id']), 'delete'],
  ['get_analytics', 'Views, likes, comments, shares, followers and watch time: totals per platform, views gained per day, and each video. Set refresh to read the platforms right now.', obj({ days: { type: 'integer', enum: [7, 28, 90, 365, 0], description: 'Videos published in this many days. 0 means all time. Default 28.' }, platforms: CONTENT.platforms, refresh: yes('Fetch new numbers first. Default false.'), sort: { type: 'string', enum: ['newest', 'views', 'likes', 'comments', 'shares'], description: 'Order of the videos. Default views.' }, limit: { ...LIMIT, description: 'How many videos. Default 25.' } }), 'read'],
  ['get_video_growth', 'How the numbers of one published video changed over time.', obj({ analytics_id: { type: 'integer', description: 'Id of a video in get_analytics.' } }, ['analytics_id']), 'read'],
  ['list_ideas', 'Notes for future videos.', obj({}), 'read'],
  ['save_idea', 'Write down an idea, or change one.', obj({ text: str('The idea.'), idea_id: str('Set to change an existing one.') }, ['text']), 'write'],
  ['delete_idea', 'Delete an idea.', obj({ idea_id: str('Id from list_ideas.') }, ['idea_id']), 'delete'],
  ['save_text', 'Save reusable text such as a hashtag block. get_overview lists what is saved.', obj({ name: str('Short name.'), text: str('The text.') }, ['name', 'text']), 'write'],
  ['update_channel', 'Set the regular posting times of a channel, or pause and resume it.', obj({ channel: str('"tiktok", "instagram", "youtube", or a channel id.'), posting_times: list(obj({ time: str('24-hour time, e.g. "18:30".'), days: list({ type: 'string', enum: DAYS }, 'Default: every day.') }, ['time']), 'The full new list. Replaces the old one.'), paused: yes('True stops new posts from going out until it is resumed.') }, ['channel']), 'write'],
];

const GUIDE = `Showtimes schedules and publishes short videos to TikTok, Instagram and YouTube, and reads their numbers.
Call get_overview first: it gives the channels, posting times, time zone and anything that needs attention.
To post: create_post with a video (file path, web address or library id), a caption, a YouTube title, and when. Prefer when "next_slot" or a time over "now", unless the user asked to publish immediately.
Posting takes a minute or so. Check get_post for the state and the links.
All times in answers carry an offset. Times you send without one are read in the app's time zone.`;

export function toolbox(ctx) {
  const { db, posts, channels, stats, files, video } = ctx;

  // ---- Reading what came in
  const stamp = (ms) => {
    if (!ms) return null;
    const w = wallClock(ms, ctx.timeZone());
    const off = Math.round((Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - Math.floor(ms / 1000) * 1000) / 60000);
    return `${w.year}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}${off < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
  };
  function moment(text) {
    const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(text.trim());
    const at = m && (m[3] ? Date.parse(`${m[1]}T${m[2] ?? '00:00'}:00${m[3]}`) : isDay(m[1]) && isClock(m[2] ?? '00:00') ? zonedToUtc(m[1], m[2] ?? '00:00', ctx.timeZone()) : NaN);
    if (!Number.isFinite(at)) throw new UserError(`"${text}" is not a time I can read. Use "2027-01-12 18:30".`);
    return { at, clock: m[2] !== undefined };
  }
  function whenOf(text) {
    if (['draft', 'now'].includes(text)) return text;
    if (text === 'next_slot') return 'slot';
    const { at, clock } = moment(text);
    if (!clock) throw new UserError(`Add a time to "${text}", for example "${text} 18:30".`);
    return at;
  }
  function pick(names) {
    const all = channels.list();
    if (!names) return all.filter((c) => c.publish_via !== 'none');
    const found = names.map((n) => {
      const hits = all.filter((c) => c.id === n || c.service === n.toLowerCase());
      if (!hits.length) throw new UserError(`There is no channel "${n}". Connected: ${all.map((c) => `${c.service} (${c.id})`).join(', ') || 'none'}.`);
      if (hits.length > 1) throw new UserError(`There is more than one ${SERVICES[n.toLowerCase()].name} channel. Use an id: ${hits.map((c) => `${c.id} (${c.name})`).join(', ')}.`);
      return hits[0];
    });
    return [...new Map(found.map((c) => [c.id, c])).values()];
  }
  const NAMES = {
    youtube: { title: 'title', visibility: 'visibility', category: 'categoryId', tags: 'tags', made_for_kids: 'madeForKids', ai_generated: 'aiGenerated', notify_subscribers: 'notifySubscribers' },
    instagram: { first_comment: 'firstComment', share_to_feed: 'shareToFeed', ai_generated: 'aiGenerated', trial_reel: 'trial' },
    tiktok: { ai_generated: 'aiGenerated', own_business: 'brandOrganic', paid_partnership: 'brandedContent' },
  };
  const TRIAL = { off: '', manual: 'MANUAL', if_it_performs: 'SS_PERFORMANCE' };
  function optionsOf(service, given = {}, before = {}) {
    const out = { ...before };
    for (const [from, to] of Object.entries(NAMES[service])) {
      if (given[from] === undefined) continue;
      out[to] = from === 'category' ? YOUTUBE_CATEGORIES.find(([, n]) => n === given[from])[0] : from === 'tags' ? given[from].join(', ') : from === 'trial_reel' ? TRIAL[given[from]] : given[from];
    }
    return cleanOptions(service, out);
  }
  async function thumbOf(t, media) {
    if (!t) return {};
    if (t.at_seconds === undefined && !t.image) throw new UserError('Give the thumbnail at_seconds, an image, or both.');
    if (t.at_seconds !== undefined && media?.duration && t.at_seconds > media.duration) throw new UserError(`The video is only ${media.duration.toFixed(1)} seconds long.`);
    const out = t.at_seconds !== undefined ? { offsetMs: Math.round(t.at_seconds * 1000) } : {};
    const image = t.image ? await video.cover(t.image) : await video.frame(media, t.at_seconds);
    return image ? { ...out, imageId: image.id, own: Boolean(t.image) } : out;
  }

  // ---- Shaping what goes out
  const holder = (t) => (t.status === 'handed_off' ? (t.via === 'buffer' ? 'Buffer' : SERVICES[channels.get(t.channelId).service].name) : undefined);
  const lean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  function show(p) {
    return lean({
      post_id: p.id, caption: p.caption,
      video: p.media ? lean({ video_id: p.media.id, name: p.media.name, seconds: p.media.duration && Math.round(p.media.duration * 10) / 10 }) : undefined,
      thumbnail: p.thumb.offsetMs !== undefined || p.thumb.imageId ? lean({ at_seconds: p.thumb.offsetMs !== undefined ? p.thumb.offsetMs / 1000 : undefined, own_image: p.thumb.own || undefined }) : undefined,
      platforms: p.targets.map((t) => {
        const c = channels.get(t.channelId);
        return lean({
          platform: c.service, channel_id: c.id, status: t.status === 'handed_off' ? 'scheduled' : t.status, held_by: holder(t),
          time: t.status === 'published' ? undefined : stamp(t.dueAt), published: stamp(t.publishedAt), url: t.url, caption: t.caption, title: t.options.title,
          error: t.error, warning: t.warning, paused: (c.paused && t.status === 'scheduled') || undefined,
        });
      }),
    });
  }
  const answer = (id, extra) => ({ ...show(posts.getView(id)), ...extra });
  const poke = () => ctx.scheduler.tick();

  /** A post on its way to a platform cannot be changed. That usually takes seconds, so wait for it. */
  async function settled(id) {
    const moving = () => posts.getView(id).targets.some((t) => t.status === 'publishing');
    for (let i = 0; i < 100 && moving(); i++) await Promise.race([ctx.scheduler.idle(), new Promise((ok) => { setTimeout(ok, 300); })]);
    if (moving()) throw new UserError('This post is being sent right now. Try again in a minute.');
    return posts.getView(id);
  }

  /** Existing post back into the shape posts.save() takes, with changes on top. */
  function payload(view, { change = {}, when = {}, only } = {}) {
    const targets = view.targets.filter((t) => !LOCKED.includes(t.status) && t.status !== 'handed_off' && (!only || only.has(t.channelId))).map((t) => {
      const c = channels.get(t.channelId);
      const g = change[c.service];
      return { channelId: t.channelId, caption: g?.caption !== undefined ? g.caption : t.caption, options: optionsOf(c.service, g, t.options), when: when[t.channelId] ?? 'same' };
    });
    return { caption: view.caption, mediaId: view.media?.id ?? null, thumb: view.thumb, targets };
  }

  const run = {
    get_overview: () => ({
      now: stamp(ctx.now()), time_zone: ctx.timeZone(),
      channels: channels.list().map((c) => lean({
        platform: c.service, channel_id: c.id, name: c.name, posts_through: c.publish_via, numbers_from: c.stats_via === 'direct' ? 'the platform, live' : c.stats_via === 'buffer' ? 'Buffer, updated daily' : 'not connected',
        thumbnail: c.service === 'tiktok' || (c.service === 'instagram' && c.publish_via === 'buffer') ? 'a frame of the video' : c.publish_via === 'buffer' ? 'cannot be set through Buffer' : 'a frame or your own image',
        paused: c.paused || undefined, posting_times: c.slots.map((s) => ({ time: s.time, days: s.days.length === 7 ? 'every day' : s.days.map((d) => DAYS[d]) })), next_free_slot: c.slots.length ? stamp(posts.nextSlot(c)) : undefined,
        scheduled_posts: posts.taken(c.id).length, followers: c.stats?.followers, error: c.stats_error,
      })),
      needs_attention: posts.attention().slice(0, 20).map(show),
      drafts: posts.drafts().length, saved_texts: db.all('SELECT name, text FROM snippets ORDER BY name'),
      ...(channels.list().length ? {} : { next_step: `No channel is connected yet. The owner does that at ${ctx.config.baseUrl}/#/channels.` }),
    }),

    list_posts({ show: view = 'scheduled', from, to, limit = 50 }) {
      if (view === 'drafts' || view === 'problems') { const rows = view === 'drafts' ? posts.drafts() : posts.attention(); return { posts: rows.slice(0, limit).map(show), total: rows.length }; }
      const now = ctx.now();
      const start = from ? moment(from).at : view === 'published' ? now - 30 * DAY : now - DAY;
      const end = to ? moment(to).at : view === 'published' ? now + 60000 : Math.max(now, start) + 30 * DAY;
      if (start >= end) throw new UserError('"from" must be before "to".');
      const has = (t) => (view === 'published' ? t.status === 'published' : ['scheduled', 'handed_off', 'publishing'].includes(t.status));
      const at = (p) => Math.min(...p.targets.filter(has).map((t) => t.publishedAt ?? t.dueAt));
      const rows = posts.between(start, end).filter((p) => p.targets.some(has)).sort((a, b) => (view === 'published' ? at(b) - at(a) : at(a) - at(b)));
      return { from: stamp(start), to: stamp(end), posts: rows.slice(0, limit).map(show), total: rows.length };
    },
    get_post: ({ post_id }) => answer(post_id),

    async create_post(a) {
      const where = pick(a.platforms);
      if (!where.length) throw new UserError('No channel is connected for posting yet.');
      for (const s of Object.keys(NAMES)) if (a[s] && !where.some((c) => c.service === s)) throw new UserError(`There are settings for ${SERVICES[s].name}, but the post does not go there.`);
      const targets = where.map((c) => ({ channelId: c.id, caption: a[c.service]?.caption ?? null, options: optionsOf(c.service, a[c.service]), when: whenOf(a[c.service]?.when ?? a.when) }));
      // Find mistakes before copying a large file.
      const early = targets.flatMap((t) => (t.when === 'draft' ? [] : problems({ service: channels.get(t.channelId).service, via: channels.get(t.channelId).publish_via, caption: t.caption ?? a.caption ?? '', options: t.options, media: {} })));
      if (early.length) throw new UserError(early.join('\n'));
      const media = await video.take(a.video);
      const thumb = await thumbOf(a.thumbnail, media);
      if (!a.allow_repeat) {
        const twin = db.get(`SELECT t.post_id, t.status, c.service FROM targets t JOIN posts p ON p.id = t.post_id JOIN channels c ON c.id = t.channel_id
          WHERE (p.media_id = ? OR p.media_hash = ?) AND t.channel_id IN (${where.map(() => '?').join(', ')}) LIMIT 1`, media.id, media.hash, ...where.map((c) => c.id));
        if (twin) throw new UserError(`This video already has a ${twin.status === 'handed_off' ? 'scheduled' : twin.status} post on ${SERVICES[twin.service].name}: ${twin.post_id}. Nothing was created. Use update_post or reschedule_post to change that one, or allow_repeat to post it again.`);
      }
      const id = posts.save(null, { caption: a.caption ?? '', mediaId: media.id, thumb, targets });
      poke();
      return answer(id);
    },

    async update_post(a) {
      const id = a.post_id;
      let view = await settled(id);
      const open = view.targets.filter((t) => !LOCKED.includes(t.status));
      const where = a.platforms ? new Set(pick(a.platforms).map((c) => c.id)) : null;
      const fresh = where ? [...where].filter((c) => !view.targets.some((t) => t.channelId === c)) : [];
      if (!open.length && !fresh.length) throw new UserError('This post is already out everywhere, so it cannot be changed here.');
      for (const s of Object.keys(NAMES)) if (a[s] && ![...open.map((t) => t.channelId), ...fresh].some((c) => channels.get(c).service === s)) throw new UserError(`This post has nothing left to change on ${SERVICES[s].name}.`);
      if (fresh.length && a.when === undefined && fresh.some((c) => a[channels.get(c).service]?.when === undefined)) throw new UserError('Say when to post on the platforms you are adding.');
      const media = a.video ? await video.take(a.video) : null;
      const current = media ?? files.get(view.media?.id);
      if (a.thumbnail && !current) throw new UserError('This post came from Buffer and its video is not in the library yet. Use reschedule_post with "draft" first, then set the thumbnail.');
      const thumb = a.thumbnail ? await thumbOf(a.thumbnail, current) : media ? {} : null;

      const service = (t) => channels.get(t.channelId).service;
      const asked = (t) => a[service(t)]?.when ?? a.when;
      const shares = (t) => t.caption === null || t.caption === view.caption;
      const touched = (t) => (where && !where.has(t.channelId)) || a[service(t)] || media || thumb || (a.caption !== undefined && shares(t)) || asked(t) !== undefined;
      const kept = a.caption === undefined ? [] : view.targets.filter((t) => (!shares(t) && a[service(t)]?.caption === undefined) || LOCKED.includes(t.status)).map((t) => `${SERVICES[service(t)].name}: ${LOCKED.includes(t.status) ? 'already out' : 'has its own caption'}, so its text did not change.`);
      const times = Object.fromEntries(open.filter((t) => asked(t) !== undefined).map((t) => [t.channelId, whenOf(asked(t))]));
      const held = open.filter((t) => t.status === 'handed_off' && touched(t));
      kept.push(...held.filter((t) => t.imported && t.warning).map((t) => `${SERVICES[service(t)].name}: ${t.warning}`));
      for (const t of open) {
        if (where && !where.has(t.channelId)) continue;
        const g = a[service(t)];
        const text = g?.caption ?? (g?.caption === null || shares(t) ? a.caption ?? view.caption : t.caption);
        const list = touched(t) && times[t.channelId] !== 'draft' && t.status !== 'draft' ? problems({ service: service(t), via: channels.get(t.channelId).publish_via, caption: text, options: optionsOf(service(t), g, t.options), media: current ?? {} }) : [];
        if (list.length) throw new UserError(list.join('\n'));
      }
      const back = {};
      try {
        for (const t of held) { await posts.pullBack(t.id); back[t.channelId] = t.dueAt; }
        view = posts.getView(id);
        const p = payload({ ...view, caption: a.caption ?? view.caption, media: media ? { id: media.id } : view.media, thumb: thumb ?? view.thumb }, { change: a, when: { ...back, ...times }, only: where });
        for (const c of fresh) { const s = channels.get(c).service; p.targets.push({ channelId: c, caption: a[s]?.caption ?? null, options: optionsOf(s, a[s]), when: whenOf(a[s]?.when ?? a.when) }); }
        posts.save(id, p);
      } catch (e) {
        // Put back what was already taken from YouTube or Buffer, unchanged.
        if (Object.keys(back).length) try { posts.save(id, payload(posts.getView(id), { when: back })); } catch { throw new UserError(`${e.message}\nThe post is now a draft. Schedule it again with reschedule_post.`); } finally { poke(); }
        throw e;
      }
      poke();
      return answer(id, kept.length ? { notes: kept } : {});
    },

    async reschedule_post({ post_id: id, when, platforms }) {
      const to = whenOf(when);
      const where = platforms && new Set(pick(platforms).map((c) => c.id));
      const list = (await settled(id)).targets.filter((t) => !LOCKED.includes(t.status) && (!where || where.has(t.channelId)));
      if (!list.length) throw new UserError('There is nothing left to move. This post is already out there.');
      const failed = [];
      for (const t of list) {
        try {
          const c = channels.get(t.channelId);
          const due = to === 'slot' ? posts.nextSlot(c, t.id) : to;
          if (due === null) throw new UserError('This channel has no posting times. Set them with update_channel or give a time.');
          if (to === 'now') { if (t.status === 'failed') posts.retry(t.id); else await posts.postNow(t.id); }
          else if (to === 'draft' && t.status === 'handed_off') await posts.pullBack(t.id);
          else if (to !== 'draft' && ['scheduled', 'handed_off'].includes(t.status)) await posts.move(t.id, due);
          else posts.save(id, payload(posts.getView(id), { when: { [t.channelId]: due } }));
        } catch (e) {
          if (!(e instanceof UserError) && !e.kind) throw e;
          failed.push(`${SERVICES[channels.get(t.channelId).service].name}: ${e.message}`);
        }
      }
      poke();
      if (failed.length === list.length) throw new UserError(failed.join('\n'));
      return answer(id, failed.length ? { not_changed: failed } : {});
    },
    retry_post({ post_id: id }) {
      const list = posts.getView(id).targets.filter((t) => t.status === 'failed');
      if (!list.length) throw new UserError('Nothing in this post has failed.');
      for (const t of list) posts.retry(t.id);
      poke();
      return answer(id);
    },
    async delete_post({ post_id: id }) { await settled(id); await posts.remove(id); return { deleted: id }; },

    list_videos({ limit = 50 }) {
      const rows = db.all("SELECT * FROM media WHERE kind = 'video' ORDER BY created_at DESC");
      return { videos: rows.slice(0, limit).map((m) => videoView(m)), total: rows.length };
    },
    add_video: async ({ video: source }) => videoView(await video.take(source)),
    delete_video({ video_id: id }) { if (files.get(id)?.kind !== 'video') throw new UserError('This video is not in the library.'); files.remove(id); return { deleted: id }; },

    async get_analytics({ days = 28, platforms, refresh, sort = 'views', limit = 25 }) {
      if (refresh) await stats.refreshAll();
      const r = stats.report(days, platforms ? pick(platforms).map((c) => c.id) : []);
      const by = Object.fromEntries(r.channels.map((c) => [c.id, channels.get(c.id)]));
      const sum = (rows, k) => { const v = rows.map((x) => x.metrics[k]).filter((n) => n !== undefined); return v.length ? v.reduce((x, y) => x + y, 0) : undefined; };
      const totals = (rows) => lean({ videos: rows.length, views: sum(rows, 'views'), likes: sum(rows, 'likes'), comments: sum(rows, 'comments'), shares: sum(rows, 'shares') });
      const rows = [...r.videos].sort((a, b) => (sort === 'newest' ? b.publishedAt - a.publishedAt : (b.metrics[sort] ?? -1) - (a.metrics[sort] ?? -1)));
      return {
        period: days ? `videos published in the last ${days} days` : 'all videos', totals: totals(r.videos),
        platforms: r.channels.map((c) => lean({ platform: by[c.id].service, channel_id: c.id, ...totals(r.videos.filter((v) => v.channelId === c.id)), followers: c.followers, followers_gained: c.followersGained, source: c.live ? 'live' : 'Buffer, updated daily', read_at: stamp(c.statsAt), error: c.error })),
        views_gained_per_day: r.daily.map((d) => ({ day: d.day, ...Object.fromEntries(Object.entries(d.views).filter(([, v]) => v !== null).map(([c, v]) => [key(by, c), v])) })).filter((d) => Object.keys(d).length > 1),
        videos: rows.slice(0, limit).map((v) => lean({ analytics_id: v.id, platform: by[v.channelId].service, title: v.title, url: v.url, published: stamp(v.publishedAt), ...metricNames(v.metrics) })), videos_total: rows.length,
      };
    },
    get_video_growth({ analytics_id: id }) {
      const readings = stats.history(id);
      if (!readings.length) throw new UserError('There are no numbers for this video.');
      return { readings: readings.map((r) => lean({ ...r, at: stamp(r.at) })) };
    },

    list_ideas: () => ({ ideas: db.all('SELECT * FROM ideas ORDER BY updated_at DESC').map((i) => ({ idea_id: i.id, text: i.text, updated: stamp(i.updated_at) })) }),
    save_idea({ text, idea_id }) {
      const t = filled(text, 10000);
      if (idea_id) { if (!db.run('UPDATE ideas SET text = ?, updated_at = ? WHERE id = ?', t, ctx.now(), idea_id).changes) throw new UserError('This idea no longer exists.'); return { idea_id }; }
      const id = newId();
      db.run('INSERT INTO ideas (id, text, created_at, updated_at) VALUES (?, ?, ?, ?)', id, t, ctx.now(), ctx.now());
      return { idea_id: id };
    },
    delete_idea({ idea_id }) { if (!db.run('DELETE FROM ideas WHERE id = ?', idea_id).changes) throw new UserError('This idea no longer exists.'); return { deleted: idea_id }; },
    save_text({ name, text }) { db.run('INSERT INTO snippets (id, name, text) VALUES (?, ?, ?)', newId(), filled(name, 80), filled(text, 5000)); return { saved: name }; },

    update_channel({ channel, posting_times, paused }) {
      const [c] = pick([channel]);
      if (posting_times === undefined && paused === undefined) throw new UserError('Send posting_times, paused, or both.');
      channels.update(c.id, { ...(paused !== undefined ? { paused } : {}), ...(posting_times ? { slots: posting_times.map((s) => ({ time: s.time, days: (s.days ?? DAYS).map((d) => DAYS.indexOf(d)) })) } : {}) });
      poke();
      return run.get_overview().channels.find((x) => x.channel_id === c.id);
    },
  };
  const key = (by, id) => (Object.values(by).filter((c) => c.service === by[id].service).length > 1 ? id : by[id].service);
  const metricNames = (m) => ({ views: m.views, likes: m.likes, comments: m.comments, shares: m.shares, saves: m.saves, reach: m.reach, watch_minutes: m.watchMinutes, avg_watch_seconds: m.avgWatchSeconds, avg_watched_percent: m.avgWatchedPercent, followers_gained: m.followersGained });
  const filled = (v, max) => { const t = v.trim(); if (!t) throw new UserError('The text is empty.'); return t.slice(0, max); };
  function videoView(m) {
    const v = mediaView(m);
    return lean({ video_id: v.id, name: v.name, seconds: v.duration && Math.round(v.duration * 10) / 10, size_mb: Math.round(v.size / 104857.6) / 10, width: v.width, height: v.height, added: stamp(v.createdAt), posts: files.users(v.id).length });
  }

  const byName = new Map(SCHEMAS.map(([name, , schema]) => [name, schema]));
  return {
    guide: GUIDE,
    list: SCHEMAS.map(([name, description, inputSchema, kind]) => ({ name, description, inputSchema, annotations: { readOnlyHint: kind === 'read', destructiveHint: kind === 'delete', openWorldHint: true } })),
    has: (name) => byName.has(name),
    async call(name, args) {
      const wrong = check(byName.get(name), args, '');
      if (wrong.length) throw new UserError(wrong.join('\n'));
      return run[name](args);
    },
  };
}

const isDay = (d) => { const t = new Date(`${d}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d; };
const isClock = (c) => /^([01]\d|2[0-3]):[0-5]\d$/.test(c);

/** Enough of JSON Schema for the shapes above, with messages a model can act on. */
export function check(schema, value, at) {
  const name = at || 'The input';
  const types = [schema.type].flat();
  const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value === 'number' && Number.isInteger(value) && types.includes('integer') ? 'integer' : typeof value;
  if (!types.includes(actual)) return [`${name} must be ${types.join(' or ')}.`];
  if (schema.enum && !schema.enum.includes(value)) return [`${name} must be one of: ${schema.enum.join(', ')}.`];
  if (schema.minimum !== undefined && value < schema.minimum) return [`${name} must be at least ${schema.minimum}.`];
  if (schema.maximum !== undefined && value > schema.maximum) return [`${name} must be at most ${schema.maximum}.`];
  if (actual === 'array') return value.flatMap((v, i) => check(schema.items, v, `${at}[${i}]`));
  if (actual !== 'object') return [];
  const path = (k) => (at ? `${at}.${k}` : k);
  return [
    ...schema.required.filter((k) => value[k] === undefined).map((k) => `${path(k)} is missing.`),
    ...Object.entries(value).filter(([, v]) => v !== undefined).flatMap(([k, v]) => (Object.hasOwn(schema.properties, k) ? check(schema.properties[k], v, path(k)) : [`There is no "${path(k)}". Known: ${Object.keys(schema.properties).join(', ') || 'nothing'}.`])),
  ];
}
