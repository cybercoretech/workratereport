// The owner's switch: post as a WRW character, or see the site as somebody else.
// POST { as }: self | visitor | member | moderator | a character's handle.
import { fail, json, type Env } from '../../_lib/env';
import { VIEWS, signedIn, type Member } from '../../_lib/members';
import { logged, staffOnly } from '../../_lib/staff';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (request.headers.get('origin') !== new URL(request.url).origin) return fail(403, 'Bad origin');
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return fail(415, 'Send JSON');
  const me = await signedIn(env, request);
  if (me?.role !== 'admin') return fail(403, 'Only the owner can do that');
  let as: unknown;
  try { as = ((await request.json()) as { as?: unknown } | null)?.as; } catch { return fail(400, 'Bad JSON'); }
  // The way back always works, even once the staff tools lock again.
  const no = as === 'self' ? null : staffOnly(me, 3);
  if (no) return no;
  let acting = '', detail = me.display_name || me.handle, about: string | null = null;
  if (VIEWS.includes(String(as))) { acting = `view:${as}`; detail = `a ${as}`; } else if (as !== 'self') {
    const c = await env.DB.prepare('SELECT id, handle, display_name FROM members WHERE handle = ?1 AND played_by = ?2 AND banned = 0').bind(String(as ?? ''), me.id).first<Member>();
    if (!c) return fail(422, 'You can’t switch to that');
    acting = about = c.id; detail = c.display_name || c.handle;
  }
  await env.DB.batch([
    env.DB.prepare('UPDATE member_sessions SET acting = ?2 WHERE token_hash = ?1').bind(me.session, acting),
    logged(env, me, 'switch', { about, detail }),
  ]);
  return json({ ok: true, now: as });
};
