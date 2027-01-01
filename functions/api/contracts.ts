// Outlaw Territory contracts: who's free, who signed with whom, and your own offers. Nobody is ever sent anybody else's.
//   GET                                             the board
//   POST { action: 'bid', who, weekly, bonus, weeks }   makes or changes an offer
//   POST { action: 'withdraw', who }                takes it back
import C from '../../src/data/otw-contracts.json';
import { bucks } from '../../src/lib/bucks';
import { barred } from '../_lib/bank';
import { board, calendar, talent } from '../_lib/contracts';
import { fail, json, type Env } from '../_lib/env';
import { writer } from '../_lib/forum';
import { currentMember, now } from '../_lib/members';

const whole = (v: unknown, low: number, high: number): v is number => Number.isInteger(v) && (v as number) >= low && (v as number) <= high;

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request);
  return json({ ok: true, signedIn: Boolean(me), owner: me?.role === 'admin', ...(await board(env, me)) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const { me, body } = w, no = barred(me);
  if (no) return fail(403, no);
  const t = talent(body.who), { bonus, weekly, weeks, action } = body;
  if (!t || (action !== 'bid' && action !== 'withdraw')) return fail(422, 'Pick a wrestler');
  const cal = calendar(env);
  if (cal.state !== 'open') return fail(409, 'Offers are closed right now');
  const b = await board(env, me), mine = b.mine!;
  if (action === 'withdraw') await env.DB.prepare('DELETE FROM otw_bids WHERE season = ?1 AND round = ?2 AND member = ?3 AND who = ?4').bind(C.season, cal.round, me.id, t.slug).run();
  else {
    if (!mine.poster) return fail(403, 'Hang your own wrestler’s poster first. They’re the start of your stable.');
    if (!mine.account) return fail(403, 'Open an account at the bank first');
    if (!b.talent.find((x) => x.slug === t.slug)!.free) return fail(409, 'That wrestler is under contract');
    if (!whole(weekly, 1, C.cap)) return fail(422, `Weekly pay has to be a whole number, up to ${bucks(C.cap)}`);
    if (!whole(bonus, 0, 1_000_000)) return fail(422, 'The bonus has to be a whole number, or 0');
    if (!whole(weeks, 1, C.weeks) || !cal.lengths.includes(weeks)) return fail(422, 'Pick how many weeks');
    if (mine.spots < 1) return fail(422, `Your stable is full. ${C.spots} signings is the limit.`);
    if (mine.next + weekly > C.cap) return fail(422, `That puts your payroll over the ${bucks(C.cap)} cap`);
    if (bonus + weekly > mine.balance) return fail(422, 'You need enough in the bank for the bonus and the first week');
    await env.DB.prepare(`INSERT INTO otw_bids (season, round, member, who, bonus, weekly, weeks, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
      ON CONFLICT(season, round, member, who) DO UPDATE SET bonus = ?5, weekly = ?6, weeks = ?7, at = ?8`).bind(C.season, cal.round, me.id, t.slug, bonus, weekly, weeks, now()).run();
  }
  return json({ ok: true, signedIn: true, owner: false, ...(await board(env, me)) });
};
