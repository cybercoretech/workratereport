// The owner's page for the team: GET lists it, POST sets a role and belt, or
// resets somebody's lost second step.
import { fail, json, type Env } from '../../_lib/env';
import { currentMember, now } from '../../_lib/members';
import { writer } from '../../_lib/forum';
import { logged, notice, staffOnly } from '../../_lib/staff';
import { STAFF as BELTS, keepBelts } from '../../_lib/belts';
import BOARD from '../../_lib/board.json';


export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const no = staffOnly(await currentMember(env, request), 3);
  if (no) return no;
  const { results } = await env.DB.prepare(`SELECT handle, display_name, avatar, role, title, last_seen, (SELECT COUNT(*) FROM staff_factors f WHERE f.member = m.id) AS methods
    FROM members m WHERE role IN ('moderator', 'supermod', 'admin') ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'supermod' THEN 1 ELSE 2 END, handle`).all();
  return json({ ok: true, team: results, belts: BELTS.map(({ slug, name }) => ({ slug, name })) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const no = staffOnly(w.me, 3);
  if (no) return no;
  const { action, role } = w.body;
  const m = await env.DB.prepare('SELECT id, role FROM members WHERE handle = ?1').bind(String(w.body.handle ?? '').trim().replace(/^@/, '')).first<{ id: string; role: string }>();
  if (!m) return fail(404, 'No member with that handle');
  if (m.role === 'admin') return fail(403, 'The owner’s account can’t be changed here');
  const drop = [env.DB.prepare('DELETE FROM staff_factors WHERE member = ?1').bind(m.id), env.DB.prepare('DELETE FROM staff_codes WHERE member = ?1').bind(m.id)];

  if (action === 'reset') {
    if (m.role === 'member') return fail(422, 'They aren’t on the staff');
    await env.DB.batch([...drop, env.DB.prepare('DELETE FROM member_sessions WHERE member = ?1').bind(m.id), logged(env, w.me, '2fa-reset', { about: m.id })]);
    return json({ ok: true });
  }
  if (action !== 'set') return fail(422, 'Unknown action');
  if (!['member', 'moderator', 'supermod'].includes(String(role))) return fail(422, 'Pick a role');
  const title = role === 'supermod' ? 'global' : role === 'moderator' ? String(w.body.title ?? '') : '';
  if (role === 'moderator' && title && !BELTS.some((b) => b.slug === title)) return fail(422, 'Pick one of the staff belts');
  if (title) {
    const holder = await env.DB.prepare("SELECT handle FROM members WHERE title = ?1 AND role IN ('moderator', 'supermod') AND id <> ?2").bind(title, m.id).first<{ handle: string }>();
    if (holder) return fail(409, `@${holder.handle} already holds that belt`);
  }
  const name = { member: 'Member', moderator: 'Moderator', supermod: 'SuperMod' }[role as 'member'], belt = BOARD.titles.find((t) => t.slug === title)?.name;
  await env.DB.batch([
    env.DB.prepare('UPDATE members SET role = ?2, title = ?3, updated = ?4 WHERE id = ?1').bind(m.id, role, title, now()),
    env.DB.prepare('UPDATE member_sessions SET staff_until = 0 WHERE member = ?1').bind(m.id),
    ...(role === 'member' ? drop : []),
    ...(role !== 'member' && role !== m.role ? [notice(env, m.id, 'role', `You’re on the staff now: ${name}${belt ? ` and ${belt}` : ''}. Choose Staff login in the forum menu to set up your second sign-in step.`)] : []),
    logged(env, w.me, 'role', { about: m.id, detail: belt ? `${name}, ${belt}` : name }),
  ]);
  await keepBelts(env); // writes the change into the belts' histories
  return json({ ok: true });
};
