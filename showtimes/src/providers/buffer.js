import { openAsBlob } from 'node:fs';
import { call, json, PlatformError } from '../http.js';
import { firstLine, keyFromUrl } from './instagram.js';

const ONE_SHOT = 95 * 1024 * 1024;
const CHUNK = 48 * 1024 * 1024;
const METRICS = {
  views: 'views', reactions: 'likes', comments: 'comments', shares: 'shares', saves: 'saves', reach: 'reach', totalTimeWatched: 'watchMinutes', averageTimeWatched: 'avgWatchSeconds',
};
const POST_FIELDS = `id status text dueAt sentAt externalLink channelId channelService error { message }
  assets { __typename ... on VideoAsset { id mimeType source thumbnail video { durationMs width height thumbnailOffset } } }
  metadata { __typename ... on YoutubePostMetadata { title category { categoryId } madeForKids isAiGenerated notifySubscribers privacy }
    ... on InstagramPostMetadata { firstComment shouldShareToFeed isAiGenerated trialReelGraduationStrategy collaborators audio { __typename } geolocation { __typename } }
    ... on TiktokPostMetadata { isAiGenerated isBrandOrganic isBrandedContent } }`;

function explain(body, status) {
  if (status === 401) return { message: 'Buffer does not accept this API key any more. Paste a new one in Channels.', kind: 'auth' };
  if (status === 403) return { message: 'This Buffer API key is missing a permission. Make a new key with every permission ticked.', kind: 'auth' };
  if (status === 429) return { message: 'Buffer asked us to slow down.', kind: 'transient' };
  const said = body?.error?.message ?? (typeof body?.error === 'string' ? body.error : null);
  return { message: said ? `Buffer: ${said}` : undefined };
}

export function buffer(ctx) {
  const { config, connections } = ctx;
  const api = config.apis;
  const secret = (account) => connections.secret('buffer', account);

  async function gql(key, query, variables = {}) {
    const { json: r } = await call('Buffer', api.buffer, { method: 'POST', ...withAuth(json({ query, variables }), key), explain });
    if (r?.errors?.length) {
      const code = r.errors[0].extensions?.code;
      const kind = { UNAUTHORIZED: 'auth', FORBIDDEN: 'auth', RATE_LIMIT_EXCEEDED: 'transient', UNEXPECTED: 'transient' }[code] ?? 'permanent';
      throw new PlatformError(`Buffer: ${r.errors[0].message}`, kind, { code });
    }
    return r.data;
  }
  const withAuth = (o, key) => ({ ...o, headers: { ...o.headers, Authorization: `Bearer ${key}` } });

  async function upload(account, media) {
    const { key, organizationId } = secret(account);
    const file = await openAsBlob(ctx.files.path(media), { type: media.mime });
    const b64 = (s) => Buffer.from(s).toString('base64');
    const tus = { Authorization: `Bearer ${key}`, 'Tus-Resumable': '1.0.0' };
    const meta = { 'Upload-Length': String(media.size), 'Upload-Metadata': `filename ${b64(`${media.id}.${media.ext}`)},organizationId ${b64(organizationId)}` };
    const chunkType = { 'Content-Type': 'application/offset+octet-stream' };
    let asset;
    if (media.size <= ONE_SHOT) {
      asset = (await call('Buffer', `${api.bufferUploads}/uploads`, { method: 'POST', headers: { ...tus, ...meta, ...chunkType }, body: file, timeout: 20 * 60000, explain })).json;
    } else {
      const opened = await call('Buffer', `${api.bufferUploads}/uploads`, { method: 'POST', headers: { ...tus, ...meta }, explain });
      const url = new URL(opened.headers.get('location'), `${api.bufferUploads}/uploads`).toString();
      for (let at = 0; at < media.size; at += CHUNK) {
        const r = await call('Buffer', url, { method: 'PATCH', headers: { ...tus, ...chunkType, 'Upload-Offset': String(at) }, body: file.slice(at, Math.min(at + CHUNK, media.size)), timeout: 20 * 60000, explain });
        asset = r.json ?? asset;
      }
    }
    if (!asset?.id) throw new PlatformError('Buffer did not confirm the upload.', 'transient');
    return asset.id;
  }

  const missing = (e) => e.code === 'NOT_FOUND';
  const getPost = async (account, id) => {
    try { return (await gql(secret(account).key, `query Post($input: PostInput!) { post(input: $input) { ${POST_FIELDS} } }`, { input: { id } })).post; } catch (e) { if (missing(e)) return null; throw e; }
  };
  const isOut = (post) => ['sent', 'sending'].includes(post.status);

  const metadata = (service, o) => ({
    youtube: () => ({ youtube: { title: o.title, categoryId: o.categoryId, privacy: o.visibility, madeForKids: o.madeForKids, isAiGenerated: o.aiGenerated, notifySubscribers: o.notifySubscribers } }),
    instagram: () => ({
      instagram: {
        type: 'reel', shouldShareToFeed: o.shareToFeed, isAiGenerated: o.aiGenerated,
        ...(o.firstComment.trim() ? { firstComment: o.firstComment.trim() } : {}),
        ...(o.trial ? { trialReelGraduationStrategy: o.trial === 'MANUAL' ? 'manual' : 'automatic' } : {}),
      },
    }),
    tiktok: () => ({ tiktok: { isAiGenerated: o.aiGenerated, isBrandOrganic: o.brandOrganic, isBrandedContent: o.brandedContent } }),
  })[service]();

  function unwrap(payload) {
    if (payload.post) return payload.post;
    if (payload.__typename === 'LimitReachedError') throw new PlatformError(`Buffer's queue for this channel is full. Trying again when a place frees up. (${payload.message})`, 'transient', { queueFull: true });
    const kind = { UnauthorizedError: 'auth', UnexpectedError: 'transient', RestProxyError: 'transient' }[payload.__typename] ?? 'permanent';
    throw new PlatformError(`Buffer: ${payload.message}`, kind);
  }

  async function list(account, filter, { max = 100, metrics = false } = {}) {
    const { key, organizationId } = secret(account);
    const out = [];
    let after = null;
    do {
      const d = await gql(key, `query Posts($input: PostsInput!, $first: Int, $after: String) { posts(input: $input, first: $first, after: $after) {
        edges { node { ${POST_FIELDS} ${metrics ? 'metrics { type value } metricsUpdatedAt' : ''} } } pageInfo { hasNextPage endCursor } } }`,
      { input: { organizationId, filter, sort: [{ field: 'dueAt', direction: 'desc' }] }, first: Math.min(max, 100), after });
      out.push(...(d.posts.edges ?? []).map((e) => e.node));
      after = d.posts.pageInfo?.hasNextPage ? d.posts.pageInfo.endCursor : null;
    } while (after && out.length < max);
    return out;
  }

  return {
    async connect(key) {
      const d = await gql(key, 'query { account { id organizations { id name limits { scheduledPosts } } } }');
      const found = [];
      for (const org of d.account.organizations) {
        const c = await gql(key, 'query Channels($input: ChannelsInput!) { channels(input: $input) { id name displayName service type avatar isDisconnected } }', { input: { organizationId: org.id } });
        const channels = c.channels.filter((ch) => ['youtube', 'instagram', 'tiktok'].includes(ch.service));
        if (!channels.length) continue;
        connections.save('buffer', org.id, { key, organizationId: org.id }, { name: org.name, queueLimit: org.limits.scheduledPosts });
        found.push(...channels.map((ch) => ({ account: org.id, bufferId: ch.id, service: ch.service, type: ch.type, name: ch.displayName || ch.name, handle: ch.name, avatar: ch.avatar })));
      }
      if (!found.length) throw new PlatformError('This Buffer account has no YouTube, Instagram or TikTok channels.', 'permanent');
      return found;
    },

    canHandOver: () => true,
    list,

    async publish({ account, bufferId, service, target, caption, options, media, thumbOffset, progress, save }) {
      const { key } = secret(account);
      if (!progress.assetId) save({ assetId: await upload(account, media) });
      if (progress.createTried && !progress.postId) {
        const existing = await this.find({ account, bufferId, progress });
        if (existing) save({ postId: existing.id });
      }
      if (!progress.postId) {
        save({ createTried: true });
        const later = target.due_at > ctx.now() + 60000;
        const input = {
          channelId: bufferId, text: caption, schedulingType: 'automatic', mode: later ? 'customScheduled' : 'shareNow',
          ...(later ? { dueAt: new Date(target.due_at).toISOString() } : {}),
          assets: [{ video: { id: progress.assetId, ...(service !== 'youtube' && thumbOffset != null ? { metadata: { thumbnailOffset: Math.round(thumbOffset) } } : {}) } }],
          metadata: metadata(service, options),
        };
        try {
          const d = await gql(key, 'mutation Create($input: CreatePostInput!) { createPost(input: $input) { __typename ... on PostActionSuccess { post { id status externalLink } } ... on MutationError { message } } }', { input });
          save({ postId: unwrap(d.createPost).id });
        } catch (e) {
          if (!e.unanswered && !(e.status >= 500)) save({ createTried: false });
          throw e;
        }
      }
      return { state: 'handed_off', remoteId: progress.postId };
    },

    /** The post an attempt without an answer left behind. The uploaded file belongs to that post alone, so it identifies it. */
    async find({ account, bufferId, progress }) {
      const post = progress.postId ? await getPost(account, progress.postId)
        : progress.createTried ? (await list(account, { channelIds: [bufferId], status: ['scheduled', 'sending', 'sent', 'error', 'needs_approval', 'draft'] })).find((p) => p.assets?.some((a) => a.id === progress.assetId))
          : null;
      return post ? { id: post.id, out: isOut(post), url: post.externalLink ?? null } : null;
    },

    async check({ account, target }) {
      const post = await getPost(account, target.remote_id);
      if (!post) return { state: 'failed', error: 'This post was deleted in Buffer.' };
      if (post.status === 'sent') return { state: 'published', remoteUrl: post.externalLink, publishedAt: Date.parse(post.sentAt) || null };
      if (post.status === 'error') return { state: 'failed', error: `Buffer could not post this: ${post.error?.message ?? 'no reason given'}` };
      if (post.status === 'draft' || post.status === 'needs_approval') return { state: 'failed', error: 'This post was turned back into a draft in Buffer.' };
      return { state: 'handed_off' };
    },

    async recall({ account, target }) {
      const post = await getPost(account, target.remote_id);
      if (!post) return;
      if (isOut(post)) throw new PlatformError('Buffer has already sent this post, so it cannot be taken back.', 'permanent', { alreadyOut: true });
      const d = await gql(secret(account).key, 'mutation Delete($input: DeletePostInput!) { deletePost(input: $input) { __typename ... on VoidMutationError { message } } }', { input: { id: target.remote_id } });
      if (d.deletePost.__typename !== 'DeletePostSuccess') throw new PlatformError(`Buffer: ${d.deletePost.message ?? 'the post could not be taken back.'}`, 'permanent');
    },

    async move({ account, target, dueAt }) {
      const d = await gql(secret(account).key, 'mutation Edit($input: EditPostInput!) { editPost(input: $input) { __typename ... on PostActionSuccess { post { id } } ... on MutationError { message } } }', { input: { id: target.remote_id, ...(dueAt ? { mode: 'customScheduled', dueAt: new Date(dueAt).toISOString() } : { mode: 'shareNow' }) } });
      unwrap(d.editPost);
    },

    /** Buffer collects numbers from the networks once a day, so these can be about 24 hours old. */
    async stats({ account, bufferId, since }) {
      const posts = await list(account, { channelIds: [bufferId], status: ['sent'], dueAt: { start: new Date(since).toISOString() } }, { metrics: true, max: 300 });
      return {
        followers: null,
        items: posts.map((p) => ({
          key: keyFromUrl(p.externalLink) ?? `buffer:${p.id}`, provisional: `buffer:${p.id}`, title: p.metadata?.title || firstLine(p.text), url: p.externalLink, thumb: p.assets?.[0]?.thumbnail ?? null,
          publishedAt: Date.parse(p.sentAt ?? p.dueAt),
          metrics: Object.fromEntries((p.metrics ?? []).filter((m) => METRICS[m.type]).map((m) => [METRICS[m.type], m.value])),
        })),
      };
    },
  };
}
