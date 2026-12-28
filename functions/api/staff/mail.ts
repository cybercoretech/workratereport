// The staff's mail, from the contact form. Moderators get the forum's; the owner gets all of it.
// GET ?done=1 shows finished mail. POST { action, id, text }:
//   reply        answers a member on their own page, and finishes it
//   pass         hands forum mail to the owner
//   done, open   finishes it, or puts it back
//   delete       the owner only
import { fail, json, type Env } from '../../_lib/env';
import { idOf, text, writer } from '../../_lib/forum';
import { currentMember, now, type Member } from '../../_lib/members';
import { level, logged, notice, staffOnly } from '../../_lib/staff';
import topics from '../../_lib/topics.json';

interface Row { id: number; topic: keyof typeof topics; member: string | null; handle: string | null; name: string; email: string; text: string; created: number; state: string; reply: string; closed: number | null }
const boss = (me: Member) => level(me.role) > 2;
const SEEN = (me: Member) => (boss(me) ? '1' : "m.topic = 'mods'");

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request), no = staffOnly(me);
  if (no) return no;
  const done = new URL(request.url).searchParams.has('done');
  const { results } = await env.DB.prepare(`SELECT m.*, w.handle FROM site_mail m LEFT JOIN members w ON w.id = m.member WHERE ${SEEN(me!)} AND m.state = ?1 ORDER BY m.id ${done ? 'DESC' : ''} LIMIT 50`).bind(done ? 'done' : 'new').all<Row>();
  return json({ ok: true, mail: results.map((m) => ({
    id: m.id, topic: m.topic, label: topics[m.topic]?.label ?? m.topic, name: m.name, handle: m.handle, text: m.text, created: m.created, state: m.state, reply: m.reply, closed: m.closed,
    // Moderators never see an address.
    ...(boss(me!) && { email: m.email }),
  })) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const { me, body } = w, no = staffOnly(me);
  if (no) return no;
  const m = await env.DB.prepare(`SELECT m.* FROM site_mail m WHERE m.id = ?1 AND ${SEEN(me)}`).bind(idOf(body.id)).first<Row>();
  if (!m) return fail(404, 'We couldn’t find that message');
  const close = (reply: string) => env.DB.prepare("UPDATE site_mail SET state = 'done', reply = ?2, closed_by = ?3, closed = ?4 WHERE id = ?1").bind(m.id, reply, me.id, now());
  const log = (action: string) => logged(env, me, action, { about: m.member, detail: topics[m.topic]?.label ?? m.topic });
  switch (body.action) {
    case 'reply': {
      const words = text(body.text, 2000);
      if (!words) return fail(422, 'Write an answer first');
      if (!m.member) return fail(422, 'They weren’t signed in, so this needs an email. Pass it to Darkstar.');
      await env.DB.batch([close(words), notice(env, m.member, 'mail', words), log('mail-reply')]);
      return json({ ok: true });
    }
    case 'done': await env.DB.batch([close(m.reply), log('mail-done')]); return json({ ok: true });
    case 'open': await env.DB.prepare("UPDATE site_mail SET state = 'new', closed = NULL, closed_by = NULL WHERE id = ?1").bind(m.id).run(); return json({ ok: true });
    case 'pass': await env.DB.batch([env.DB.prepare("UPDATE site_mail SET topic = 'contact' WHERE id = ?1").bind(m.id), log('mail-pass')]); return json({ ok: true });
    case 'delete':
      if (!boss(me)) return fail(403, 'Only the owner can do that');
      await env.DB.batch([env.DB.prepare('DELETE FROM site_mail WHERE id = ?1').bind(m.id), log('mail-delete')]);
      return json({ ok: true });
  }
  return fail(422, 'Unknown action');
};
