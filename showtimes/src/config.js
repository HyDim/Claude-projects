import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const LIVE = {
  googleToken: 'https://oauth2.googleapis.com/token',
  googleAuth: 'https://accounts.google.com/o/oauth2/v2/auth',
  youtube: 'https://www.googleapis.com/youtube/v3',
  youtubeUpload: 'https://www.googleapis.com/upload/youtube/v3',
  youtubeAnalytics: 'https://youtubeanalytics.googleapis.com/v2',
  instagram: 'https://graph.instagram.com',
  instagramVersion: 'v27.0',
  tiktok: 'https://open.tiktokapis.com/v2',
  tiktokAuth: 'https://www.tiktok.com/v2/auth/authorize/',
  buffer: 'https://api.buffer.com',
  bufferUploads: 'https://uploads.buffer.com',
};

/** Point every platform at one local stand-in (tests and the demo). */
export function fakeApis(base) {
  return {
    googleToken: `${base}/google/token`,
    googleAuth: `${base}/google/auth`,
    youtube: `${base}/youtube/v3`,
    youtubeUpload: `${base}/upload/youtube/v3`,
    youtubeAnalytics: `${base}/youtubeanalytics/v2`,
    instagram: `${base}/instagram`,
    instagramVersion: 'v27.0',
    tiktok: `${base}/tiktok/v2`,
    tiktokAuth: `${base}/tiktok/auth/`,
    buffer: `${base}/buffer`,
    bufferUploads: `${base}/buffer-uploads`,
  };
}

const loopback = (host) => ['127.0.0.1', 'localhost', '::1'].includes(host);

export function loadConfig(env = process.env) {
  const host = env.HOST || '127.0.0.1';
  const port = Number(env.PORT || 4400);
  const password = env.APP_PASSWORD || '';
  if (!loopback(host) && password.length < 10) {
    throw new Error('Set APP_PASSWORD to at least 10 characters before opening Showtimes to the network (HOST is not 127.0.0.1).');
  }
  const publicUrl = (env.PUBLIC_URL || '').replace(/\/+$/, '');
  if (publicUrl && !/^https?:\/\/[^/]+$/.test(publicUrl)) {
    throw new Error('PUBLIC_URL should be just the address, for example https://posts.example.com');
  }
  return {
    host, port, password, publicUrl,
    // Used for sign-in redirects. Falls back to this computer.
    baseUrl: publicUrl && password ? publicUrl : `http://127.0.0.1:${port}`,
    dataDir: path.resolve(env.DATA_DIR || path.join(ROOT, 'data')),
    secret: env.APP_SECRET || '',
    apis: LIVE,
    demo: false,
  };
}
