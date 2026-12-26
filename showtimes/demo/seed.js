import { addDays, dayKey, zonedToUtc } from '../public/js/time.js';

const SHOWS = [
  ['How long does a|$10 note last?', 'How long|does a $10|note last?'], ['The worst timing possible', 'The worst|timing|possible'], ['Why shops love prices ending in 9', 'Why prices|end in 9'],
  ['One coffee a day, for 30 years', 'One coffee|a day'], ['Day half vs night half', 'Day half|vs night'], ['17 stop-losses, one winner', '17 stops,|1 winner'],
  ['Where old coins go', 'Where old|coins go'], ['The rule of 72 in 20 seconds', 'The rule|of 72'], ['What a central bank actually does', 'What does|a central|bank do?'],
  ['Renting vs buying, the honest maths', 'Rent|or buy?'], ['A bank run in 25 seconds', 'A bank|run'], ['The most counterfeited note', 'The most|faked note'],
];
const caption = (title, tag) => `${title.replace('|', ' ')}.\n\nThe short answer is in the video, and the source is in the last frame. Voice: AI.\n\n#money #moneyfacts #${tag}`;
// Fixed pseudo-random numbers, so the demo looks the same every time.
const wobble = (i) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };

export async function seed(app, state, base) {
  const now = Date.now();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = dayKey(now, tz);
  const art = (i) => `${base}/poster/${encodeURIComponent([i, ...SHOWS[i % SHOWS.length][1].split('|')].join('~'))}`;

  // Six weeks of history
  const history = [];
  for (let d = 42; d >= 1; d -= 2) history.push({ i: history.length, at: zonedToUtc(addDays(today, -d), '18:30', tz) });
  const views = (i, k, at) => { const age = (now - at) / 86400000; return Math.round((900 + 14000 * wobble(i * 3 + k) ** 3) * [1.5, 0.8, 1][k] * (1 - Math.exp(-age / 3))); };
  for (const { i, at } of history) {
    const title = SHOWS[i % SHOWS.length][0].replace('|', ' ');
    const [t, g, y] = [0, 1, 2].map((k) => views(i, k, at));
    state.tiktok.videos.unshift({ id: String(7300000000000000000n + BigInt(i)), title: caption(title, 'learnontiktok'), create_time: Math.floor(at / 1000), cover_image_url: art(i), share_url: `https://www.tiktok.com/@themoneyfair/video/${7300000000000000000n + BigInt(i)}`, view_count: t, like_count: Math.round(t * 0.062), comment_count: Math.round(t * 0.004), share_count: Math.round(t * 0.009) });
    state.instagram.media.unshift({ id: `h${i}`, caption: caption(title, 'reels'), media_product_type: 'REELS', permalink: `https://www.instagram.com/reel/Cdemo${i}/`, thumbnail_url: art(i), timestamp: new Date(at).toISOString(), like_count: Math.round(g * 0.05), comments_count: Math.round(g * 0.003), insights: { views: g, reach: Math.round(g * 0.82), saved: Math.round(g * 0.018), shares: Math.round(g * 0.011), ig_reels_avg_watch_time: 9000 + Math.round(9000 * wobble(i)) } });
    state.youtube.videos.unshift({ id: `demo${String(i).padStart(7, '0')}`, snippet: { title, publishedAt: new Date(at + 1800000).toISOString(), thumbnails: { medium: { url: art(i) } } }, status: { privacyStatus: 'public', uploadStatus: 'processed' }, statistics: { viewCount: String(y), likeCount: String(Math.round(y * 0.034)), commentCount: String(Math.round(y * 0.002)) }, deep: [y, Math.round(y * 0.27), 16 + Math.round(8 * wobble(i)), 58 + Math.round(30 * wobble(i + 9)), Math.round(y * 0.004), Math.round(y * 0.003)] });
  }

  // What is queued in Buffer already
  [[0, 3], [1, 0], [2, 1], [4, 5], [6, 8]].forEach(([day, show]) => {
    const at = zonedToUtc(addDays(today, day), '18:30', tz);
    if (at < now + 10 * 60000) return;
    for (const c of state.buffer.channels) {
      const title = SHOWS[show][0].replace('|', ' ');
      state.buffer.posts.push({ id: `q${day}${c.id}`, status: 'scheduled', text: caption(title, { tiktok: 'learnontiktok', instagram: 'reels', youtube: 'shorts' }[c.service]), dueAt: new Date(at + (c.service === 'youtube' ? 1800000 : 0)).toISOString(), channelId: c.id, channelService: c.service, externalLink: null, error: null, metadata: c.service === 'youtube' ? { __typename: 'YoutubePostMetadata', title, privacy: 'public', madeForKids: false, isAiGenerated: true, notifySubscribers: true } : null, assets: [{ id: `qa${day}`, source: `${base}/sample.mp4`, thumbnail: art(show), video: { durationMs: 27100, width: 180, height: 320, thumbnailOffset: 26850 } }] });
    }
  });

  const found = await app.providers.buffer.connect('buffer-key');
  app.channels.addBuffer(found);
  await app.posts.importBuffer(found[0].account);
  app.connections.setAppKeys('youtube', { clientId: 'demo', clientSecret: 'demo' });
  app.connections.setAppKeys('tiktok', { clientId: 'demo', clientSecret: 'demo' });
  app.channels.addDirect('youtube', await app.providers.youtube.connect('good-code', 'x'));
  app.channels.addDirect('tiktok', await app.providers.tiktok.connect('good-code', 'x'));
  app.channels.addDirect('instagram', await app.providers.instagram.connect('ig-demo'));
  for (const c of app.channels.list()) app.channels.update(c.id, { slots: [{ time: c.service === 'youtube' ? '19:00' : '18:30', days: [0, 1, 2, 3, 4, 5, 6] }] });
  await app.stats.refreshAll();

  // Backfill readings, as if the app had been running for 30 days
  const { db } = app;
  const start = zonedToUtc(addDays(today, -30), '08:00', tz);
  for (const c of app.channels.list()) {
    const k = { tiktok: 0, instagram: 1, youtube: 2 }[c.service];
    const final = c.stats.followers;
    for (let d = 30; d >= 1; d--) db.run('INSERT OR IGNORE INTO channel_readings VALUES (?, ?, ?)', c.id, zonedToUtc(addDays(today, -d), '08:00', tz), Math.round(final * (1 - 0.0045 * d)));
    for (const row of db.all('SELECT * FROM content WHERE channel_id = ?', c.id)) {
      const i = history.findIndex((h) => Math.abs(h.at - row.published_at) < 3600000);
      const total = JSON.parse(row.metrics).views;
      for (let d = 30; d >= 1; d--) {
        const at = zonedToUtc(addDays(today, -d), '22:00', tz);
        if (at < row.published_at || at > now) continue;
        const age = (at - row.published_at) / 86400000, whole = (now - row.published_at) / 86400000;
        db.run('INSERT OR IGNORE INTO readings VALUES (?, ?, ?, ?, ?, ?)', row.id, at, Math.round(total * (1 - Math.exp(-(age + 0.1) / (2 + wobble(i + k)))) / (1 - Math.exp(-(whole + 0.1) / (2 + wobble(i + k))))), null, null, null);
      }
    }
    db.run('UPDATE channels SET stats = ? WHERE id = ?', JSON.stringify({ since: start, followers: final }), c.id);
  }
  db.run('INSERT INTO ideas VALUES (?, ?, ?, ?)', 'idea1', 'Why do coins have ridged edges? Newton, clipping, the Royal Mint. Good hook: "This edge stopped a crime."', now, now);
  db.run('INSERT INTO ideas VALUES (?, ?, ?, ?)', 'idea2', 'Hyperinflation in 25 seconds. Start on the price of one egg and let the zeros push the camera back.', now - 9e6, now - 9e6);
  db.run('INSERT INTO snippets VALUES (?, ?, ?)', 'snip1', 'Disclaimer', 'Past results, not financial advice. Voice: AI.');
  db.run('INSERT INTO snippets VALUES (?, ?, ?)', 'snip2', 'Money hashtags', '#money #moneyfacts #investing #moneytips');
}
