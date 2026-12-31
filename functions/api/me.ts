// The signed-in member's own profile: GET to read, PATCH to update.
import { fail, json, type Env } from '../_lib/env';
import { line } from '../_lib/forum';
import { impersonates, unlabelled } from '../_lib/names';
import { hasRole, isMod } from '../_lib/staff';
import { AVATARS, FIRST_AVATAR, FRONT_AVATARS, allow, currentMember, now, publicMember, signedIn } from '../_lib/members';
import { tidyAvatar } from '../_lib/five';
import { frontRow } from '../_lib/membership';
import { freeWeek } from '../_lib/week';
import { limitsOf } from '../_lib/pictures';
import { enforceProfile, judge } from '../_lib/ref';

const RESERVED = new Set(['admin', 'administrator', 'mod', 'moderator', 'staff', 'workrate', 'workratereport', 'desk', 'support', 'official', 'meltzer']);
const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : undefined);

/** The owner's switch: who they are now and who they can be. Nobody else is told it exists. */
async function switchOf(env: Env, request: Request) {
  const real = await signedIn(env, request);
  if (real?.role !== 'admin') return {};
  const { results } = await env.DB.prepare("SELECT id, handle, COALESCE(NULLIF(display_name, ''), handle) AS name, avatar FROM members WHERE played_by = ?1 AND banned = 0 ORDER BY created").bind(real.id).all<{ id: string; handle: string; name: string; avatar: string }>();
  const at = real.acting.startsWith('view:') ? real.acting.slice(5) : results.find((c) => c.id === real.acting)?.handle ?? 'self';
  return { switch: { now: at, self: { name: real.display_name || real.handle, avatar: real.avatar }, characters: results.map(({ id, ...c }) => c), unlocked: isMod(real) } };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const m = await currentMember(env, request), sw = await switchOf(env, request);
  if (!m) return json({ ok: true, member: null, google: Boolean(env.GOOGLE_CLIENT_ID), ...sw });
  const front = await frontRow(env, m);
  if (!front && await tidyAvatar(env, m)) m.avatar = FIRST_AVATAR;
  const { results: notices } = await env.DB.prepare('SELECT id, kind, text, created FROM member_notices WHERE member = ?1 AND seen IS NULL ORDER BY id LIMIT 10').bind(m.id).all();
  return json({ ok: true, member: { ...publicMember(m), visibility: m.visibility, notices, media: await limitsOf(env, m), front, week: freeWeek(env), muted_until: m.muted_until > now() ? m.muted_until : 0, ...(hasRole(m) && { unlocked: isMod(m) }) }, ...sw });
};

export const onRequestPatch: PagesFunction<Env> = async ({ request, env }) => {
  if (request.headers.get('origin') !== new URL(request.url).origin) return fail(403, 'Bad origin');
  const m = await currentMember(env, request);
  if (!m) return fail(401, 'Sign in first');
  if (!(await allow(env, `profile:${m.id}`, 30, 3600))) return fail(429, 'Too many profile changes. Try again later.');
  let b: Record<string, unknown>;
  try { b = await request.json(); } catch { return fail(400, 'Bad JSON'); }
  const errors: string[] = [];
  const set: Record<string, unknown> = {};
  if (b.handle !== undefined) {
    const h = String(b.handle).trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]{2,23}$/.test(h)) errors.push('Handle: 3–24 letters, numbers, - or _, starting with a letter or number');
    else if (h !== m.handle && (RESERVED.has(h) || await impersonates(env, m, h))) errors.push('That handle is reserved');
    else if (h !== m.handle && (await env.DB.prepare('SELECT 1 FROM members WHERE handle = ?1').bind(h).first())) errors.push('That handle is taken');
    else set.handle = h;
  }
  const text: [string, number][] = [['display_name', 40], ['bio', 500], ['favorite_era', 40], ['favorite_promotion', 60], ['favorite_wrestler', 60]];
  for (const [k, n] of text) if (b[k] !== undefined) set[k] = clip(b[k], n) ?? '';
  if (typeof set.display_name === 'string' && m.role === 'admin') set.display_name = unlabelled(set.display_name);
  if (typeof set.display_name === 'string' && set.display_name !== m.display_name && await impersonates(env, m, set.display_name)) errors.push('That name is reserved for the staff. The site adds staff labels by itself');
  if (b.signature !== undefined) {
    const sig = line(b.signature, 0, 160);
    if (sig === null) errors.push('Signature: 160 characters at most'); else set.signature = sig;
  }
  if (b.avatar !== undefined) {
    const a = String(b.avatar).replace(/^preset:/, '');
    // Sending your uploaded picture back unchanged is fine; new ones go through /api/avatar.
    if (AVATARS.includes(a) || (a === 'belt' && m.role === 'admin')) set.avatar = `preset:${a}`;
    else if (b.avatar !== m.avatar) {
      if (!FRONT_AVATARS.includes(a)) errors.push('Pick one of the avatars');
      else if (await frontRow(env, m)) set.avatar = `preset:${a}`;
      else errors.push('That avatar comes with a Front Row seat');
    }
  }
  if (b.watching_since !== undefined) {
    const y = b.watching_since === null || b.watching_since === '' ? null : Number(b.watching_since);
    if (y !== null && (!Number.isInteger(y) || y < 1940 || y > new Date().getUTCFullYear())) errors.push('Watching since: a year between 1940 and now');
    else set.watching_since = y;
  }
  if (b.visibility !== undefined) {
    if (['public', 'members', 'private'].includes(String(b.visibility))) set.visibility = b.visibility; else errors.push('Visibility must be public, members or private');
  }
  if (errors.length) return fail(422, 'Please fix these first', { errors });
  // The Ref reads only the words that changed.
  const words = ['handle', 'display_name', 'bio', 'favorite_era', 'favorite_promotion', 'favorite_wrestler', 'signature'].filter((k) => set[k] && set[k] !== (m as unknown as Record<string, unknown>)[k]).map((k) => set[k]).join('\n');
  const refused = await enforceProfile(env, m, await judge(env, m, words));
  if (refused) return fail(422, 'Please fix these first', { errors: [refused] });
  const keys = Object.keys(set);
  if (keys.length) {
    await env.DB.prepare(`UPDATE members SET ${keys.map((k, i) => `${k} = ?${i + 1}`).join(', ')}, updated = ?${keys.length + 1} WHERE id = ?${keys.length + 2}`)
      .bind(...keys.map((k) => set[k]), now(), m.id).run();
  }
  if (typeof set.avatar === 'string') await env.DB.prepare('DELETE FROM member_avatars WHERE member = ?1').bind(m.id).run();
  const fresh = await env.DB.prepare('SELECT * FROM members WHERE id = ?1').bind(m.id).first();
  return json({ ok: true, member: { ...publicMember(fresh as never), visibility: (fresh as { visibility: string }).visibility } });
};
