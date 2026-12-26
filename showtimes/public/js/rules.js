// What each platform accepts. Shared by the composer (live hints) and the server (enforcement).

export const SERVICES = {
  youtube: { name: 'YouTube', captionLabel: 'Description', captionMax: 5000 },
  instagram: { name: 'Instagram', captionLabel: 'Caption', captionMax: 2200 },
  tiktok: { name: 'TikTok', captionLabel: 'Caption', captionMax: 2200 },
};

export const YOUTUBE_CATEGORIES = [
  ['27', 'Education'], ['24', 'Entertainment'], ['22', 'People & Blogs'], ['25', 'News & Politics'],
  ['26', 'Howto & Style'], ['28', 'Science & Technology'], ['23', 'Comedy'], ['1', 'Film & Animation'],
  ['2', 'Autos & Vehicles'], ['10', 'Music'], ['15', 'Pets & Animals'], ['17', 'Sports'],
  ['19', 'Travel & Events'], ['20', 'Gaming'], ['29', 'Nonprofits & Activism'],
];

export const DEFAULT_OPTIONS = {
  youtube: { title: '', visibility: 'public', categoryId: '27', tags: '', madeForKids: false, aiGenerated: false, notifySubscribers: true },
  instagram: { shareToFeed: true, aiGenerated: false, firstComment: '', trial: '' },
  tiktok: { aiGenerated: false, brandOrganic: false, brandedContent: false },
};

/** Keep only known options, with the right types. */
export function cleanOptions(service, raw = {}) {
  const out = {};
  for (const [key, fallback] of Object.entries(DEFAULT_OPTIONS[service] ?? {})) {
    const v = raw?.[key];
    out[key] = typeof v === typeof fallback ? v : fallback;
  }
  if (service === 'youtube') {
    if (!['public', 'unlisted', 'private'].includes(out.visibility)) out.visibility = 'public';
    if (!YOUTUBE_CATEGORIES.some(([id]) => id === out.categoryId)) out.categoryId = '27';
    out.title = out.title.trim();
  }
  if (service === 'instagram' && !['', 'MANUAL', 'SS_PERFORMANCE'].includes(out.trial)) out.trial = '';
  return out;
}

/** Buffer counts every line break in an Instagram caption as two characters. */
export function captionLength(service, text, via) {
  if (service === 'youtube') return new TextEncoder().encode(text).length;
  return text.length + (service === 'instagram' && via === 'buffer' ? text.split('\n').length - 1 : 0);
}

export function parseTags(text) {
  return [...new Set(String(text).split(/[,\n]/).map((t) => t.trim().replace(/^#/, '')).filter((t) => t.length > 1))];
}

/** Problems that would stop a post going out. Returns plain sentences. */
export function problems({ service, via, caption, options, media }) {
  const out = [];
  const rule = SERVICES[service];
  if (!rule) return ['This platform is not supported.'];
  if (!media) out.push('Add a video.');
  const len = captionLength(service, caption, via);
  if (len > rule.captionMax) out.push(`${rule.captionLabel} is ${len - rule.captionMax} characters too long for ${rule.name}.`);
  if (service === 'youtube') {
    if (!options.title) out.push('YouTube needs a title.');
    if (options.title.length > 100) out.push(`The YouTube title is ${options.title.length - 100} characters too long.`);
    if (/[<>]/.test(options.title + caption)) out.push('YouTube does not allow < or > in the title or description.');
    const tagLength = parseTags(options.tags).reduce((n, t) => n + t.length + (t.includes(' ') ? 2 : 0) + 1, -1);
    if (tagLength > 500) out.push('YouTube allows 500 characters of tags in total.');
  }
  if (service === 'instagram') {
    if ((caption.match(/#[\p{L}\p{N}_]+/gu) ?? []).length > 30) out.push('Instagram allows 30 hashtags at most.');
    if ((caption.match(/(^|[^\w.])@[\w.]+/g) ?? []).length > 20) out.push('Instagram allows 20 mentions at most.');
    if (media?.mime === 'video/webm') out.push('Instagram accepts MP4 and MOV, not WebM.');
    if (media?.duration && media.duration < 3) out.push('Instagram reels must be at least 3 seconds long.');
    if (media?.duration > 900) out.push('Instagram reels can be 15 minutes at most.');
    if (media?.size > 300 * 1024 * 1024) out.push('Instagram accepts videos up to 300 MB.');
  }
  return out;
}
