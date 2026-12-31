// The owner's side of the Opening Five. GET lists the stories.
// POST { action: 'give' | 'take', handle } gives a free seat, or takes it back.
import { fail, json, type Env } from '../../_lib/env';
import { endOf, isOver, SEATS } from '../../_lib/five';
import { writer } from '../../_lib/forum';
import { currentMember, now } from '../../_lib/members';
import { out, ROW, type Row } from '../../_lib/outlaws';
import { logged, notice, staffOnly } from '../../_lib/staff';

const given = async (env: Env) => (await env.DB.prepare('SELECT COUNT(*) AS n FROM free_seats WHERE given IS NOT NULL').first<{ n: number }>())!.n;

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const no = staffOnly(await currentMember(env, request), 3);
  if (no) return no;
  const [{ results }, n] = await Promise.all([
    env.DB.prepare(`SELECT o.*, m.handle, m.display_name, m.role, f.given, f.until, f.entered FROM free_seats f JOIN outlaws o ON o.member = f.member JOIN members m ON m.id = f.member
      WHERE m.banned = 0 AND (o.state = 'up' OR f.given IS NOT NULL) ORDER BY f.given IS NULL, f.entered LIMIT 500`).all<Row & { given: number | null; until: number | null }>(), given(env)]);
  return json({ ok: true, judging: isOver(), left: Math.max(0, SEATS - n), entries: results.map((o) => ({ ...out(o), given: o.given, until: o.until })) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const no = staffOnly(w.me, 3);
  if (no) return no;
  const { action } = w.body, handle = String(w.body.handle ?? '');
  const f = await env.DB.prepare('SELECT f.member, f.given FROM free_seats f JOIN members m ON m.id = f.member WHERE m.handle = ?1').bind(handle).first<{ member: string; given: number | null }>();
  if (action === 'take') {
    if (!f?.given) return fail(404, 'They don’t have a free seat');
    await env.DB.batch([env.DB.prepare('UPDATE free_seats SET given = NULL, until = NULL WHERE member = ?1').bind(f.member), logged(env, w.me, 'five-take', { about: f.member }), notice(env, f.member, 'outlaw', 'Your free Front Row seat has ended early. Questions? Write to support@workratereport.com.')]);
    return json({ ok: true });
  }
  if (action !== 'give') return fail(422, 'Unknown action');
  if (f?.given) return fail(409, 'They already have one');
  const o = f && await env.DB.prepare(`${ROW} AND o.member = ?1 AND o.state = 'up'`).bind(f.member).first<Row>();
  if (!o) return fail(404, 'They aren’t in the contest, or their poster isn’t up');
  if (!isOver()) return fail(409, 'You can pick winners once the contest closes');
  const until = endOf();
  // The count is checked in the same step, so two quick presses can't give out a sixth.
  const done = await env.DB.prepare('UPDATE free_seats SET given = ?2, until = ?3 WHERE member = ?1 AND given IS NULL AND (SELECT COUNT(*) FROM free_seats WHERE given IS NOT NULL) < ?4 RETURNING member').bind(f!.member, now(), until, SEATS).first();
  if (!done) return fail(409, `All ${SEATS} seats are given out`);
  const day = new Date(until * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles' });
  await env.DB.batch([logged(env, w.me, 'five-give', { about: f!.member, detail: o.name }), notice(env, f!.member, 'outlaw', `Darkstar picked ${o.name} for the Opening Five. You have a free Front Row seat until ${day}. There’s no card, and it never renews.`)]);
  return json({ ok: true });
};
