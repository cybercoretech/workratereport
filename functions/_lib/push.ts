// Web Push: sealed messages (RFC 8291) signed with the site's own key (RFC 8292).
// No outside account. The browser's own push service carries them and can't read them.
import { b64url } from './crypto';
import type { Env } from './env';

export interface Device { endpoint: string; p256dh: string; auth: string }
const enc = new TextEncoder(), EC = { name: 'ECDSA', namedCurve: 'P-256' };
export const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

/** The push services browsers use. Anything else is refused, so nobody can point the site at an address of their own. */
const SERVICES = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
export function device(v: unknown): Device | null {
  const s = v as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null, { p256dh, auth } = s?.keys ?? {};
  if (typeof s?.endpoint !== 'string' || s.endpoint.length > 1000 || typeof p256dh !== 'string' || typeof auth !== 'string') return null;
  try {
    const to = new URL(s.endpoint), k = bytes(p256dh);
    if (to.protocol !== 'https:' || to.port || !SERVICES.test(to.hostname) || k.length !== 65 || k[0] !== 4 || bytes(auth).length !== 16) return null;
    return { endpoint: to.href, p256dh, auth };
  } catch { return null; }
}

/** The site's key pair, made the first time somebody needs it. */
export async function keys(env: Env): Promise<{ public: string; private: string }> {
  const have = () => env.DB.prepare('SELECT public, private FROM alert_keys WHERE id = 1').first<{ public: string; private: string }>();
  const old = await have();
  if (old) return old;
  const pair = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']) as CryptoKeyPair;
  await env.DB.prepare('INSERT OR IGNORE INTO alert_keys (id, public, private) VALUES (1, ?1, ?2)')
    .bind(b64url(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer), JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey))).run();
  return (await have())!;
}

async function hkdf(salt: Uint8Array, from: Uint8Array, info: Uint8Array, length: number) {
  const key = await crypto.subtle.importKey('raw', from, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}
async function sealFor(d: Device, message: string) {
  const theirs = bytes(d.p256dh), curve = { name: 'ECDH', namedCurve: 'P-256' }, salt = crypto.getRandomValues(new Uint8Array(16));
  const pair = await crypto.subtle.generateKey(curve, true, ['deriveBits']) as CryptoKeyPair, ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, curve, false, []) } as unknown as SubtleCryptoDeriveKeyAlgorithm, pair.privateKey, 256));
  const ikm = await hkdf(bytes(d.auth), secret, join(enc.encode('WebPush: info\0'), theirs, ours), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(enc.encode(message), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, sealed);
}
async function signed(env: Env, endpoint: string) {
  const k = await keys(env), part = (v: object) => b64url(enc.encode(JSON.stringify(v)));
  const text = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://workratereport.com' })}`;
  const key = await crypto.subtle.importKey('jwk', JSON.parse(k.private), EC, false, ['sign']);
  return `vapid t=${text}.${b64url(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(text)))}, k=${k.public}`;
}

/** Sends to one device and returns the push service's answer, or 0 when it couldn't be reached. Forgets a device that is gone. */
export async function push(env: Env, d: Device, message: object) {
  try {
    const { status } = await fetch(d.endpoint, {
      method: 'POST', body: await sealFor(d, JSON.stringify(message)), signal: AbortSignal.timeout(4000),
      headers: { Authorization: await signed(env, d.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
    });
    if (status === 404 || status === 410) await env.DB.prepare('DELETE FROM alert_devices WHERE endpoint = ?1').bind(d.endpoint).run();
    return status;
  } catch { return 0; }
}
