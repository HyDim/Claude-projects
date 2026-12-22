// What each network accepts, checked before anything is sent.
export const LABEL = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' };
export const TEXT_MAX = { youtube: 5000, tiktok: 2200, instagram: 2200 };
export const TITLE_MAX = 100;

// #learnontiktok only makes sense on TikTok
export const textFor = (service, text) => service === 'tiktok' ? text : text.replace(/#learnontiktok\b/gi, service === 'youtube' ? '#shorts' : '#reels');

export function problems({ service, title, text }) {
  const out = [], n = LABEL[service];
  if (service === 'youtube') {
    if (!title.trim()) out.push('YouTube needs a title.');
    if (title.length > TITLE_MAX) out.push(`The YouTube title is ${title.length - TITLE_MAX} characters too long.`);
    if (/[<>]/.test(title + text)) out.push('YouTube does not allow < or > in the title or text.');
  }
  if (text.length > TEXT_MAX[service]) out.push(`The ${n} text is ${text.length - TEXT_MAX[service]} characters too long.`);
  if (service === 'instagram' && (text.match(/#[\p{L}\p{N}_]+/gu) || []).length > 30) out.push('Instagram allows at most 30 hashtags.');
  return out;
}

// the request that makes one post in Buffer
export function postInput(channel, asset, o) {
  const service = channel.service, v = asset.video || {}, cover = service === 'youtube' ? {} : { metadata: { thumbnailOffset: Math.round(o.coverMs || 0) } };
  const short = !v.width || (v.height >= v.width && (v.durationMs || 0) <= 180_000);
  const metadata = {
    youtube: { title: o.title.trim(), categoryId: o.category || '27', privacy: o.privacy || 'public', madeForKids: false, type: short ? 'short' : 'regularVideo', isAiGenerated: !!o.ai },
    tiktok: { isAiGenerated: !!o.ai },
    instagram: { type: 'reel', shouldShareToFeed: true, isAiGenerated: !!o.ai },
  }[service];
  return {
    channelId: channel.id, text: o.text, assets: [{ video: { id: asset.id, ...cover } }], metadata: { [service]: metadata },
    schedulingType: channel.reminder ? 'notification' : 'automatic',
    ...(o.when === 'schedule' ? { mode: 'customScheduled', dueAt: o.dueAt } : o.when === 'draft' ? { mode: 'addToQueue', saveToDraft: true } : { mode: 'shareNow' }),
  };
}
