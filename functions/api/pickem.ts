// The pick'em. GET ?show=: a card with your own picks, the results and the boards.
// POST { action }: save { show, picks, lock, minutes } for members; the owner's own: result { show, winners, minutes, done }.
import { fail, json, type Env } from '../_lib/env';
import { writer } from '../_lib/forum';
import { allow, currentMember, now } from '../_lib/members';
import { bell, cards, readMinutes, readPicks, saveEntry, saveResult, shown } from '../_lib/pickem';
import { isMod, logged, staffOnly } from '../_lib/staff';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request), boss = me?.role === 'admin', owner = boss && isMod(me);
  return json({ ok: true, signedIn: Boolean(me), canPlay: Boolean(me) && !me!.played_by, owner, locked: boss && !owner, ...(await shown(env, request, me, new URL(request.url).searchParams.get('show'))) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const { me, body } = w, card = (await cards(env, request)).find((c) => c.id === body.show), minutes = readMinutes(body.minutes);
  if (body.action === 'save') {
    if (me.played_by) return fail(403, 'WRW characters don’t play the pick’em');
    if (!card) return fail(422, 'That show isn’t on the list');
    if (bell(card) <= now()) return fail(422, 'The bell has rung, so picks are closed');
    const picks = readPicks(card, body.picks), lock = body.lock || '';
    if (!picks) return fail(422, 'Pick at least one winner from the card');
    if (typeof lock !== 'string' || (lock && !Object.hasOwn(picks, lock))) return fail(422, 'Your lock has to be a match you picked');
    if (minutes === undefined) return fail(422, 'The tiebreaker is a whole number of minutes, 1 to 120');
    if (!(await allow(env, `pickem:${me.id}`, 120, 3600))) return fail(429, 'Slow down a little. Try again later.');
    await saveEntry(env, me, card.id, picks, lock, minutes);
    return json({ ok: true });
  }
  if (body.action !== 'result') return fail(422, 'Unknown action');
  const no = staffOnly(me, 3);
  if (no) return no;
  if (!card) return fail(422, 'That show isn’t on the list');
  if (bell(card) > now()) return fail(422, 'The show hasn’t started yet');
  const winners = readPicks(card, body.winners, true), done = body.done === true;
  if (!winners) return fail(422, 'Pick a winner for at least one match');
  if (minutes === undefined) return fail(422, 'The main event’s time is a whole number of minutes, 1 to 120');
  if (done && card.matches.some((m) => !Object.hasOwn(winners, m.id))) return fail(422, 'A final result needs every match');
  if (done && minutes === null) return fail(422, 'Add how long the main event went, for the tiebreaker');
  await saveResult(env, card, winners, minutes, done);
  await logged(env, me, 'pickem', { detail: `${card.name}: ${done ? 'final results' : `${Object.keys(winners).length} of ${card.matches.length} results`}` }).run();
  return json({ ok: true });
};
