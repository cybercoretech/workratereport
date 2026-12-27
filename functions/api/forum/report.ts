// Report a post, or a member's profile or avatar, to the moderators.
import { fail, json, type Env } from '../../_lib/env';
import { allow, now } from '../../_lib/members';
import { idOf, line, writer } from '../../_lib/forum';
import { buzz } from '../../_lib/phone';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const reason = line(w.body.reason, 3, 300);
  if (!reason) return fail(422, 'Tell us what’s wrong in a few words');
  const target = w.body.post !== undefined
    ? await env.DB.prepare('SELECT id AS post, author AS about FROM forum_posts WHERE id = ?1').bind(idOf(w.body.post)).first<{ post: number; about: string | null }>()
    : await env.DB.prepare('SELECT NULL AS post, id AS about FROM members WHERE handle = ?1').bind(String(w.body.handle ?? '')).first<{ post: null; about: string }>();
  if (!target) return fail(404, 'We couldn’t find that');
  if (!(await allow(env, `report:${w.me.id}`, 15, 3600))) return fail(429, 'That’s a lot of reports. Email us instead.');
  const twice = await env.DB.prepare('SELECT 1 FROM forum_reports WHERE reporter = ?1 AND post IS ?2 AND about IS ?3 AND resolved IS NULL').bind(w.me.id, target.post, target.about).first();
  if (!twice) {
    await env.DB.prepare('INSERT INTO forum_reports (post, about, reporter, reason, created) VALUES (?1, ?2, ?3, ?4, ?5)').bind(target.post, target.about, w.me.id, reason, now()).run();
    await buzz(env, 'a member sent a report');
  }
  return json({ ok: true });
};
