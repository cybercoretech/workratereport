#!/usr/bin/env node
// Tests the promises behind the HTTPS and SSL badges on the live site. The weekly workflow fails, and GitHub emails the owner, if one stops being true.
import tls from 'node:tls';
import { pathToFileURL } from 'node:url';

const HOST = 'workratereport.com';
const shake = (opts) => new Promise((ok) => {
  const s = tls.connect({ host: HOST, port: 443, servername: HOST, timeout: 10000, ...opts }, () => { const c = s.getPeerCertificate(); ok({ on: s.getProtocol(), valid: s.authorized, names: c.subjectaltname, until: Date.parse(c.valid_to) }); s.end(); });
  s.on('error', (e) => ok({ error: e.code || e.message })); s.on('timeout', () => { ok({ error: 'timeout' }); s.destroy(); });
});
/** Every finding as [what, passed, detail]. */
export function judge({ redirects, best, old, hsts }, now = Date.now()) {
  const days = Math.floor((best.until - now) / 864e5);
  return [
    ['http:// sends people to https://', redirects.every((r) => [301, 308].includes(r.status) && r.to?.startsWith(`https://${HOST}/`)), redirects.map((r) => `${r.status} ${r.to}`).join(', ')],
    ['the certificate is valid and names this site', best.valid === true && (best.names ?? '').includes(`DNS:${HOST}`), best.names ?? best.error],
    ['the certificate has a week or more left', days >= 7, `${days} days`],
    ['TLS 1.3', best.on === 'TLSv1.3', best.on ?? best.error],
    ['TLS 1.0 and 1.1 are refused', old.every((o) => o.error && o.error !== 'timeout'), old.map((o) => o.on ?? o.error).join(', ')],
    ['browsers are told to always use HTTPS', /max-age=\d{7,}/.test(hsts ?? ''), hsts ?? 'missing'],
  ];
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const go = async (u) => { const r = await fetch(u, { redirect: 'manual' }); return { status: r.status, to: r.headers.get('location') }; };
  const weak = (v) => shake({ minVersion: v, maxVersion: v, ciphers: 'DEFAULT@SECLEVEL=0' });
  const [a, b, best, t10, t11, home] = await Promise.all([go(`http://${HOST}/`), go(`http://${HOST}/privacy/`), shake({}), weak('TLSv1'), weak('TLSv1.1'), fetch(`https://${HOST}/`)]);
  const found = judge({ redirects: [a, b], best, old: [t10, t11], hsts: home.headers.get('strict-transport-security') });
  for (const [what, ok, detail] of found) console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}  (${detail})`);
  process.exitCode = found.every(([, ok]) => ok) ? 0 : 1;
}
