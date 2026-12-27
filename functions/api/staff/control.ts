// The owner's side of the control page. GET: the numbers and the switches.
// POST { action: 'switch', name, on } flips one. { action: 'phone' } sends a test alert.
import { fail, json, type Env } from '../../_lib/env';
import { writer } from '../../_lib/forum';
import { allow, currentMember, now } from '../../_lib/members';
import { paidUp } from '../../_lib/membership';
import { send } from '../../_lib/phone';
import { logged, staffOnly } from '../../_lib/staff';
import { STARTS, switches } from '../../_lib/switches';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const no = staffOnly(await currentMember(env, request), 3);
  if (no) return no;
  const people = 'SELECT COUNT(*) FROM members WHERE played_by IS NULL AND banned = 0', posts = "SELECT COUNT(*) FROM forum_posts p JOIN forum_threads t ON t.id = p.thread WHERE p.state = 'ok' AND t.hidden = 0";
  const [numbers, on] = await Promise.all([
    env.DB.prepare(`SELECT (${people}) AS members, (${people} AND created > ?1) AS members_day, (SELECT COUNT(*) FROM forum_threads WHERE hidden = 0) AS topics, (${posts}) AS posts, (${posts} AND p.created > ?1) AS posts_day,
      (SELECT COUNT(*) FROM dream_votes) AS votes, (SELECT COUNT(*) FROM tryouts WHERE state = 'applied') AS tryouts, (SELECT COUNT(*) FROM memberships x WHERE ${paidUp(env)}) AS seats`).bind(now() - 86400).first(),
    switches(env),
  ]);
  return json({ ok: true, numbers, switches: on });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const no = staffOnly(w.me, 3);
  if (no) return no;
  const { action, name, on } = w.body;
  if (action === 'phone') return await allow(env, 'phone-test', 10, 3600) ? json({ ok: true, ...(await send(env, 'test alert, it works')) }) : fail(429, 'That’s a lot of tests. Try again in an hour.');
  if (action !== 'switch' || typeof name !== 'string' || !Object.hasOwn(STARTS, name) || typeof on !== 'boolean') return fail(422, 'Unknown switch');
  await env.DB.batch([
    env.DB.prepare('INSERT INTO site_switches (name, is_on, updated) VALUES (?1, ?2, ?3) ON CONFLICT(name) DO UPDATE SET is_on = ?2, updated = ?3').bind(name, on ? 1 : 0, now()),
    logged(env, w.me, 'setting', { detail: `${name} ${on ? 'on' : 'off'}` }),
  ]);
  return json({ ok: true, switches: await switches(env) });
};
