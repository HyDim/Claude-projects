import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import { UserError } from './errors.js';

// Two lists, because Node also tests plain IPv4 addresses against the IPv6 rules.
const inside4 = new net.BlockList(), inside6 = new net.BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]) inside4.addSubnet(ip, bits, 'ipv4');
// Includes the IPv6 spellings of IPv4 addresses.
for (const [ip, bits] of [['::', 96], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['fec0::', 10], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) inside6.addSubnet(ip, bits, 'ipv6');

export const isPrivate = (ip) => (net.isIPv6(ip) ? inside6.check(ip, 'ipv6') : inside4.check(ip, 'ipv4'));
const refuse = () => new UserError('That address is inside a private network, so it was not opened. Upload the file instead.');

/** The check happens on the address that is really connected to, so a name cannot change its answer in between. */
function publicLookup(host, options, done) {
  dns.lookup(host, { ...options, all: true }, (e, list) => {
    if (e) return done(e);
    if (list.some((a) => isPrivate(a.address))) return done(refuse());
    return options.all ? done(null, list) : done(null, list[0].address, list[0].family);
  });
}

/** Open a web address. With `publicOnly`, nothing on this machine or its network can be reached, also not through a redirect. */
export async function openUrl(address, { publicOnly = false, redirects = 5, timeout = 60000 } = {}) {
  let url;
  try { url = new URL(address); } catch { throw new UserError('That web address is not valid.'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new UserError('Only http and https addresses can be opened.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (publicOnly && net.isIP(host) && isPrivate(host)) throw refuse();
  const res = await new Promise((ok, no) => {
    const req = (url.protocol === 'https:' ? https : http).get(url, { ...(publicOnly ? { lookup: publicLookup } : {}), timeout, headers: { Accept: '*/*', 'User-Agent': 'Showtimes/1.0' } }, ok);
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', no);
  }).catch((e) => { throw e instanceof UserError ? e : new UserError('Nothing could be downloaded from that address.'); });
  if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
    res.resume();
    if (!redirects) throw new UserError('That address redirects too many times.');
    return openUrl(new URL(res.headers.location, url), { publicOnly, redirects: redirects - 1, timeout });
  }
  if (res.statusCode !== 200) { res.resume(); throw new UserError(`Nothing could be downloaded from that address (it answered ${res.statusCode}).`); }
  return { stream: res, type: (res.headers['content-type'] ?? '').split(';')[0], url };
}
