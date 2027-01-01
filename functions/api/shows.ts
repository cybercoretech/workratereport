// Outlaw Territory's weekly shows.
//   GET                                       the newest show that's up, the schedule, and your own game plan
//   GET ?week=2&show=1                        another one (0 Monday, 1 Friday, 2 Saturday); ?desk=1 is the one only the owner has seen
//   GET ?titles=1                             who holds each title, and every title match so far
//   POST { action: 'plan', approach, attitude, rival, partner }   your game plan for next week; rival is a slug, '@handle' or ''; partner is '@handle' or ''
//   POST { action: 'write', week, show, spot }           another story for one match (owner)
//   POST { action: 'post', week, show, stories }         puts the show up (owner). The words can change, never the winners.
import { fail, json, type Env } from '../_lib/env';
import { writer } from '../_lib/forum';
import { currentMember } from '../_lib/members';
import { board, desk, post, rewrite, savePlan, titleBoard } from '../_lib/shows';
import { staffOnly } from '../_lib/staff';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const q = new URL(request.url).searchParams, me = await currentMember(env, request);
  if (q.has('desk')) return staffOnly(me, 3) ?? json({ ok: true, ...(await desk(env)) });
  if (q.has('titles')) return json({ ok: true, ...(await titleBoard(env)) });
  const r = await board(env, me, q.has('week') ? { week: Number(q.get('week')), show: Number(q.get('show')) } : null);
  return r ? json({ ok: true, signedIn: Boolean(me), ...r }) : fail(404, 'That show isn’t up yet');
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const { me, body } = w;
  if (body.action === 'plan') {
    const no = await savePlan(env, me, body);
    return no ? fail(no.status, no.error) : json({ ok: true, signedIn: true, ...(await board(env, me, null)) });
  }
  const no = staffOnly(me, 3);
  if (no) return no;
  if (body.action !== 'write' && body.action !== 'post') return fail(422, 'Unknown action');
  const r = body.action === 'write' ? await rewrite(env, request, body.week, body.show, body.spot) : await post(env, request, me, body.week, body.show, body.stories);
  return 'error' in r && r.error ? fail(r.status, r.error) : json({ ok: true, ...r });
};
