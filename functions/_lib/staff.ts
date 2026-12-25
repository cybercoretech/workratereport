// Staff powers: who outranks whom, the second sign-in step (passkey,
// authenticator app or backup code) and the action log.
//
// A role alone does nothing. It counts only in a session that passed the
// second step in the last twelve hours (member_sessions.staff_until).
import { fail, type Env } from './env';
import { b64, b64url, unb64 } from './crypto';
import { allow, now, randomToken, sha256, type Member } from './members';

const LEVEL: Record<string, number> = { member: 0, moderator: 1, supermod: 2, admin: 3 };
export const level = (role: string | null | undefined) => LEVEL[role ?? ''] ?? 0;
/** The longest mute or suspension each role may give, in days. Only the owner can suspend for good. */
export const longest = (role: string) => ({ moderator: 30, supermod: 365, admin: 3650 })[role] ?? 0;
export const UNLOCK = 12 * 3600;
export const FRESH = 15 * 60;

export const hasRole = (m: Member | null): m is Member => level(m?.role) > 0;
/** Staff whose tools are unlocked in this session. */
export const isMod = (m: Member | null): boolean => hasRole(m) && m.staff_until > now();
/** Staff act only on people below them. */
export const outranks = (me: Member | null, role: string | null | undefined) => isMod(me) && level(me!.role) > level(role);

/** Refuses anyone below `min`, and says so when the tools are only locked. */
export function staffOnly(me: Member | null, min = 1) {
  if (!me || level(me.role) < min) return fail(403, min > 2 ? 'Only the owner can do that' : 'Staff only');
  return isMod(me) ? null : fail(403, 'Unlock your staff tools first', { locked: true });
}

export interface Entry { about?: string | null; post?: number; thread?: number; detail?: string }
export const logged = (env: Env, me: Member, action: string, e: Entry = {}) => env.DB.prepare(
  'INSERT INTO staff_log (actor, action, about, post, thread, detail, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)',
).bind(me.id, action, e.about ?? null, e.post ?? null, e.thread ?? null, e.detail ?? '', now());
export const notice = (env: Env, member: string, kind: string, text: string) => env.DB.prepare(
  'INSERT INTO member_notices (member, kind, text, created) VALUES (?1, ?2, ?3, ?4)').bind(member, kind, text, now());

/* ---------- the second step ---------- */
export interface Factor { id: string; member: string; kind: 'passkey' | 'app'; name: string; secret: string; counter: number; transports: string; created: number; last_used: number | null }
export const factorsOf = async (env: Env, me: Member) => (await env.DB.prepare('SELECT * FROM staff_factors WHERE member = ?1 ORDER BY created, rowid').bind(me.id).all<Factor>()).results;

/** The first method needs a fresh Google sign-in, so a borrowed browser can't set one up. Later ones need the tools unlocked. */
export function maySetUp(me: Member, factors: Factor[]) {
  if (isMod(me)) return null;
  if (factors.length) return fail(403, 'Unlock your staff tools first', { locked: true });
  return me.signed_in > now() - FRESH ? null : fail(403, 'Sign in with Google again first', { fresh: false });
}
export async function unlock(env: Env, me: Member, how: string) {
  await env.DB.batch([
    env.DB.prepare('UPDATE member_sessions SET staff_until = ?2 WHERE token_hash = ?1').bind(me.session, now() + UNLOCK),
    logged(env, me, 'login', { detail: how }),
  ]);
}

/** One-use challenges, tied to this session. */
export const keep = (env: Env, me: Member, kind: string, value: string) => env.DB.batch([
  env.DB.prepare('DELETE FROM staff_challenges WHERE expires < ?1').bind(now()),
  env.DB.prepare('INSERT INTO staff_challenges (session, kind, value, expires) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(session, kind) DO UPDATE SET value = ?3, expires = ?4').bind(me.session, kind, value, now() + 600),
]);
export async function take(env: Env, me: Member, kind: string) {
  const row = await env.DB.prepare('DELETE FROM staff_challenges WHERE session = ?1 AND kind = ?2 RETURNING value, expires').bind(me.session, kind).first<{ value: string; expires: number }>();
  return row && row.expires > now() ? row.value : null;
}

/** Six tries in 15 minutes and 30 a day, so six digits can't be guessed. */
export async function mayTry(env: Env, me: Member) {
  return (await allow(env, `staff-try:${me.id}`, 6, 900)) && (await allow(env, `staff-day:${me.id}`, 30, 86400));
}

/* ---------- authenticator app (TOTP, RFC 6238) ---------- */
const enc = new TextEncoder(), B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32(bytes: Uint8Array) {
  let bits = 0, n = 0, out = '';
  for (const b of bytes) { n = (n << 8) | b; bits += 8; while (bits >= 5) { out += B32[(n >>> (bits - 5)) & 31]; bits -= 5; } n &= (1 << bits) - 1; }
  return bits ? out + B32[(n << (5 - bits)) & 31] : out;
}
/** Encrypts a secret so that a copy of the database alone can't make codes. Bound to its member. */
async function vault(env: Env) {
  const base = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET!), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: enc.encode('staff-app') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function seal(env: Env, me: Member, bytes: Uint8Array) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(me.id) }, await vault(env), bytes))}`;
}
async function open(env: Env, me: Member, sealed: string) {
  const [iv, data] = sealed.split('.').map(unb64);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(me.id) }, await vault(env), data));
}
async function digits(secret: Uint8Array, step: number) {
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const msg = new DataView(new ArrayBuffer(8)); msg.setBigUint64(0, BigInt(step));
  const h = new DataView(await crypto.subtle.sign('HMAC', key, msg.buffer)), at = h.getUint8(19) & 15;
  return String((h.getUint32(at) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
/** The time step a code belongs to (half a minute of clock drift allowed each way), or 0. */
export async function stepOf(env: Env, me: Member, sealed: string, code: string) {
  const secret = await open(env, me, sealed), at = Math.floor(now() / 30);
  for (const step of [at, at - 1, at + 1]) if ((await digits(secret, step)) === code) return step;
  return 0;
}

/* ---------- backup codes ---------- */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // no i, l, o, 0 or 1
const hashCode = (me: Member, code: string) => sha256(`${me.id}:${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`);
/** Replaces the member's backup codes. They are shown once and stored hashed. */
export async function newCodes(env: Env, me: Member) {
  const codes = Array.from({ length: 8 }, () => {
    let s = '';
    while (s.length < 16) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 248 && s.length < 16) s += ALPHABET[b % 31];
    return s.match(/.{4}/g)!.join('-');
  });
  const hashes = await Promise.all(codes.map((c) => hashCode(me, c)));
  await env.DB.batch([
    env.DB.prepare('DELETE FROM staff_codes WHERE member = ?1').bind(me.id),
    ...hashes.map((h) => env.DB.prepare('INSERT INTO staff_codes (member, hash) VALUES (?1, ?2)').bind(me.id, h)),
  ]);
  return codes;
}
export const spendCode = async (env: Env, me: Member, code: string) => Boolean(
  await env.DB.prepare('UPDATE staff_codes SET used = ?3 WHERE member = ?1 AND hash = ?2 AND used IS NULL RETURNING used').bind(me.id, await hashCode(me, code), now()).first());

export { b64, b64url, randomToken, unb64 };
