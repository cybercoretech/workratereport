// The owner's side of the Tryout: GET lists who is waiting and who is on the
// team; POST { action, handle } offers a contract, declines, or takes someone off.
import { fail, json, type Env } from '../../_lib/env';
import { writer } from '../../_lib/forum';
import { currentMember, now } from '../../_lib/members';
import { logged, notice, staffOnly } from '../../_lib/staff';
import { HOURS, MONTH, roleNames, type Tryout } from '../../_lib/tryouts';

type Row = Tryout & { handle: string; display_name: string; avatar: string; created: number; posts: number };

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const no = staffOnly(await currentMember(env, request), 3);
  if (no) return no;
  const { results } = await env.DB.prepare(`SELECT t.*, m.handle, m.display_name, m.avatar, m.created, (SELECT COUNT(*) FROM forum_posts p WHERE p.author = m.id AND p.state = 'ok') AS posts
    FROM tryouts t JOIN members m ON m.id = t.member WHERE t.state IN ('applied', 'offered', 'signed') ORDER BY t.updated`).all<Row>();
  const list = results.map(({ state, handle, display_name, avatar, created, posts, score, tries, roles, about, link, hours, updated }) => ({ state, handle, display_name, avatar, created, posts, score, tries, roles: roleNames(roles), about, link, hours: HOURS[hours] ?? '', updated }));
  return json({ ok: true, waiting: list.filter((x) => x.state === 'applied'), team: list.filter((x) => x.state !== 'applied') });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const no = staffOnly(w.me, 3);
  if (no) return no;
  const m = await env.DB.prepare('SELECT id FROM members WHERE handle = ?1').bind(String(w.body.handle ?? '')).first<{ id: string }>();
  if (!m) return fail(404, 'No member with that handle');
  const t = now(), CHANGE: Record<string, { sql: string; args: unknown[]; tell: string }> = {
    offer: { sql: "UPDATE tryouts SET state = 'offered', updated = ?2 WHERE member = ?1 AND state = 'applied' RETURNING member", args: [t], tell: 'Darkstar offered you a contract. Sign it and you’re on the team.' },
    decline: { sql: "UPDATE tryouts SET state = 'declined', roles = '[]', about = '', link = '', hours = '', again = ?3, updated = ?2 WHERE member = ?1 AND state = 'applied' RETURNING member", args: [t, t + MONTH], tell: 'Thanks for trying out. It’s not a match this time, and we deleted what you wrote. You can try again in 30 days.' },
    drop: { sql: "DELETE FROM tryouts WHERE member = ?1 AND state IN ('offered', 'signed') RETURNING member", args: [], tell: 'You’re no longer on the team. Your forum account hasn’t changed.' },
  };
  const action = String(w.body.action), c = Object.hasOwn(CHANGE, action) ? CHANGE[action] : null;
  if (!c) return fail(422, 'Unknown action');
  if (!(await env.DB.prepare(c.sql).bind(m.id, ...c.args).first())) return fail(409, 'That already changed. Reload the page.');
  await env.DB.batch([notice(env, m.id, 'tryout', c.tell), logged(env, w.me, `tryout-${action}`, { about: m.id })]);
  return json({ ok: true });
};
