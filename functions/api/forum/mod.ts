// The moderator desk: GET open reports and suspended members, POST an action.
import { fail, json, type Env } from '../../_lib/env';
import { currentMember, now } from '../../_lib/members';
import { idOf, isMod, writer } from '../../_lib/forum';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request);
  if (!isMod(me)) return fail(403, 'Moderators only');
  const [reports, banned] = await env.DB.batch([
    env.DB.prepare(`SELECT r.id, r.reason, r.created, r.post, p.body, p.state, p.thread, t.title, a.handle, a.display_name, a.avatar, a.banned, a.role, b.handle AS reporter
      FROM forum_reports r LEFT JOIN forum_posts p ON p.id = r.post LEFT JOIN forum_threads t ON t.id = p.thread LEFT JOIN members a ON a.id = r.about LEFT JOIN members b ON b.id = r.reporter
      WHERE r.resolved IS NULL ORDER BY r.id DESC LIMIT 100`),
    env.DB.prepare('SELECT handle, display_name FROM members WHERE banned = 1 ORDER BY updated DESC LIMIT 100'),
  ]);
  return json({ ok: true, reports: reports.results, banned: banned.results });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  if (!isMod(w.me)) return fail(403, 'Moderators only');
  const { action } = w.body;
  if (action === 'resolve') {
    await env.DB.prepare('UPDATE forum_reports SET resolved = ?2 WHERE id = ?1').bind(idOf(w.body.report), now()).run();
    return json({ ok: true });
  }
  const m = await env.DB.prepare('SELECT id, role FROM members WHERE handle = ?1').bind(String(w.body.handle ?? '')).first<{ id: string; role: string }>();
  if (!m) return fail(404, 'No member with that handle');
  if (action === 'avatar') {
    await env.DB.batch([
      env.DB.prepare("UPDATE members SET avatar = 'preset:belt' WHERE id = ?1").bind(m.id),
      env.DB.prepare('DELETE FROM member_avatars WHERE member = ?1').bind(m.id),
    ]);
    return json({ ok: true });
  }
  if (action === 'ban' || action === 'unban') {
    if (m.role === 'admin' || m.id === w.me.id) return fail(403, 'That account can’t be suspended');
    if (m.role === 'moderator' && w.me.role !== 'admin') return fail(403, 'Only the owner can suspend a moderator');
    const on = action === 'ban', jobs = [env.DB.prepare('UPDATE members SET banned = ?2, updated = ?3 WHERE id = ?1').bind(m.id, on ? 1 : 0, now())];
    if (on) jobs.push(env.DB.prepare('DELETE FROM member_sessions WHERE member = ?1').bind(m.id));
    if (on && w.body.posts === true) {
      jobs.push(env.DB.prepare("UPDATE forum_posts SET state = 'hidden' WHERE author = ?1 AND state = 'ok'").bind(m.id));
      jobs.push(env.DB.prepare('UPDATE forum_threads SET hidden = 1 WHERE author = ?1').bind(m.id));
    }
    await env.DB.batch(jobs);
    return json({ ok: true });
  }
  return fail(422, 'Unknown action');
};
