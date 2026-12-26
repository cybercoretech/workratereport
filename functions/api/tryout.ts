// The Tryout, for the member taking it. GET says where they are; POST { action }:
//   start  { adult: true }                  draw ten questions
//   answer { n, pick }                      answer question n
//   apply  { roles, about, link, hours }    after a pass
//   sign                                    after an offer
//   leave                                   withdraw, or leave the team; deletes everything
import { fail, json, type Env } from '../_lib/env';
import { line, text, writer } from '../_lib/forum';
import { currentMember, now } from '../_lib/members';
import { logged, notice } from '../_lib/staff';
import { ASKED, HOURS, draw, isOpen, isRole, mark, tryoutOf, view } from '../_lib/tryouts';

const CLOSED = 'Tryouts aren’t open yet. Check back soon.';
const moved = () => fail(409, 'This page is out of date. Reload it to see where you are.');

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request), t = me && await tryoutOf(env, me.id);
  if (!t && !(await isOpen(env))) return json({ ok: true, signedIn: Boolean(me), state: 'closed' });
  return json({ ok: true, signedIn: Boolean(me), ...view(t) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  if (w.me.played_by) return fail(403, 'Characters can’t try out');
  const { me, body } = w, t = await tryoutOf(env, me.id);
  const show = async () => json({ ok: true, signedIn: true, ...view(await tryoutOf(env, me.id)) });

  switch (body.action) {
    case 'start': {
      if (body.adult !== true) return fail(422, 'You need to be 18 or older to join the team');
      const quiz = await draw(env);
      if (!quiz) return fail(503, CLOSED);
      const ok = await env.DB.prepare(`INSERT INTO tryouts (member, state, quiz, updated) VALUES (?1, 'quiz', ?2, ?3)
        ON CONFLICT(member) DO UPDATE SET state = 'quiz', quiz = ?2, at = 0, score = 0, tries = tries + 1, again = 0, updated = ?3 WHERE state IN ('failed', 'declined') AND again <= ?3 RETURNING member`)
        .bind(me.id, JSON.stringify(quiz), now()).first();
      return ok ? show() : moved();
    }
    case 'answer': {
      if (t?.state !== 'quiz' || body.n !== t.at + 1) return moved();
      const pick = body.pick;
      if (typeof pick !== 'number' || ![0, 1, 2, 3].includes(pick)) return fail(422, 'Pick one of the answers');
      return (await mark(env, t, pick)) ? show() : moved();
    }
    case 'apply': {
      if (t?.state !== 'passed') return moved();
      const roles = Array.isArray(body.roles) ? [...new Set(body.roles)] : [], about = text(body.about, 1000), link = body.link ? line(body.link, 1, 300) : '';
      const errors = [
        ...(roles.length && roles.every(isRole) ? [] : ['Pick at least one spot on the card']),
        ...(about && about.length >= 10 ? [] : ['Tell us what you’d like to do, in 10 to 1,000 characters']),
        ...(link === '' || (link && /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(link)) ? [] : ['Links start with https://']),
        ...(Object.hasOwn(HOURS, String(body.hours)) ? [] : ['Pick how much time you have']),
      ];
      if (errors.length) return fail(422, errors[0], { errors });
      const ok = await env.DB.prepare("UPDATE tryouts SET state = 'applied', roles = ?2, about = ?3, link = ?4, hours = ?5, updated = ?6 WHERE member = ?1 AND state = 'passed' RETURNING member")
        .bind(me.id, JSON.stringify(roles), about, link, body.hours, now()).first();
      if (!ok) return moved();
      const { results: owners } = await env.DB.prepare("SELECT id FROM members WHERE role = 'admin'").all<{ id: string }>();
      if (owners.length) await env.DB.batch(owners.map((o) => notice(env, o.id, 'tryout', `@${me.handle} wants to join the team and scored ${t.score}/${ASKED}. Their tryout is on the staff desk.`)));
      return show();
    }
    case 'sign': {
      const ok = await env.DB.prepare("UPDATE tryouts SET state = 'signed', updated = ?2 WHERE member = ?1 AND state = 'offered' RETURNING member").bind(me.id, now()).first();
      if (!ok) return moved();
      await env.DB.batch([logged(env, me, 'tryout-sign'), env.DB.prepare("UPDATE member_notices SET seen = ?2 WHERE member = ?1 AND kind = 'tryout' AND seen IS NULL").bind(me.id, now())]);
      return show();
    }
    case 'leave': {
      const gone = await env.DB.prepare("DELETE FROM tryouts WHERE member = ?1 AND state IN ('passed', 'applied', 'offered', 'signed') RETURNING member").bind(me.id).first();
      return gone ? show() : moved();
    }
  }
  return fail(422, 'Unknown action');
};
