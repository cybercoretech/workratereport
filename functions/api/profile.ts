// The editor for a member's own page: GET what's on it and what they can use, PUT to save it.
import { fail, json, type Env } from '../_lib/env';
import { allow, currentMember, now, type Member } from '../_lib/members';
import { FACES, PIN, TOO_MANY, latest, pinnable, saved, shelf, standing } from '../_lib/profile';

/** While the owner plays a character, currentMember takes its role away. Its page still goes by the real one. */
const whole = async (env: Env, m: Member) => (m.played_by ? { ...m, role: (await env.DB.prepare('SELECT role FROM members WHERE id = ?1').bind(m.id).first<{ role: string }>())!.role } : m);

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request);
  if (!me) return fail(401, 'Sign in first');
  const [s, page, posts] = await Promise.all([whole(env, me).then((m) => standing(env, m)), saved(env, me.id), latest(env, me.id, 40)]);
  // A pinned post older than the last forty still has to be in the list.
  if (page.pinned && !posts.some((p) => p.id === page.pinned)) { const p = await pinnable(env, me.id, page.pinned); if (p) posts.push(p); }
  return json({ ok: true, page, banners: s.banners, can: s.can, needs: { pin: PIN, faces: FACES }, count: s.count, posts });
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  if (request.headers.get('origin') !== new URL(request.url).origin) return fail(403, 'Bad origin');
  const me = await currentMember(env, request);
  if (!me) return fail(401, 'Sign in first');
  if (!(await allow(env, `page:${me.id}`, 60, 3600))) return fail(429, 'Too many changes. Try again later.');
  let b: Record<string, unknown>;
  try { b = await request.json(); } catch { return fail(400, 'Bad JSON'); }
  const [s, on] = await Promise.all([whole(env, me).then((m) => standing(env, m)), shelf(env, request)]), errors: string[] = [];
  if (!s.banners.some((x) => x.id === b.banner && x.open)) errors.push('Pick a banner you’ve unlocked');
  const list = (k: 'top' | 'faces', what: string) => {
    const v = b[k];
    if (Array.isArray(v) && v.length <= TOO_MANY[k] && new Set(v).size === v.length && v.every((x) => typeof x === 'string' && on[k].has(x))) return v as string[];
    errors.push(what); return [];
  };
  const top = list('top', 'Top five: up to five matches from the site, once each'), faces = list('faces', 'Mount Rushmore: up to four wrestlers from the site, once each');
  if (faces.length && !s.can.faces) errors.push(`Mount Rushmore opens at ${FACES} posts`);
  const pinned = b.pinned ?? null;
  if (pinned !== null) {
    if (!s.can.pin) errors.push(`Pinning a post opens at ${PIN} posts`);
    else if (!Number.isInteger(pinned) || !(await pinnable(env, me.id, pinned as number))) errors.push('Pin one of your own posts that’s still up');
  }
  if (errors.length) return fail(422, 'Please fix these first', { errors });
  await env.DB.prepare(`INSERT INTO member_pages (member, banner, top, faces, pinned, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT(member) DO UPDATE SET banner = excluded.banner, top = excluded.top, faces = excluded.faces, pinned = excluded.pinned, updated = excluded.updated`)
    .bind(me.id, b.banner, JSON.stringify(top), JSON.stringify(faces), pinned, now()).run();
  return json({ ok: true });
};
