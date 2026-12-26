// The dream match bracket. GET: the bracket, plus the next 16 for the owner.
// POST { action }: vote { match, pick } for members; the owner's own: open, shuffle, swap { out, in }, call { match, pick, why }.
import { entrants, latest, newSixteen, openBracket, settle, shown, winners } from '../_lib/dream';
import { fail, json, type Env } from '../_lib/env';
import { allow, currentMember, now } from '../_lib/members';
import { idOf, line, writer } from '../_lib/forum';
import { isMod, logged, staffOnly } from '../_lib/staff';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request);
  await settle(env, request);
  const boss = me?.role === 'admin', owner = boss && isMod(me), next = boss ? await latest(env, true) : null;
  const [bracket, past] = await Promise.all([shown(env, me), winners(env)]);
  return json({
    ok: true, signedIn: Boolean(me), canVote: Boolean(me) && !me!.played_by, owner, locked: boss && !owner, bracket, past,
    ...(owner && next && { draft: { modern: JSON.parse(next.modern), classic: JSON.parse(next.classic), ready: bracket?.state !== 'open' } }),
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const { me, body } = w, match = idOf(body.match), pick = typeof body.pick === 'string' ? body.pick : '';
  if (body.action === 'vote') {
    if (me.played_by) return fail(403, 'WRW characters don’t vote');
    if (!(await allow(env, `dream:${me.id}`, 120, 3600))) return fail(429, 'Slow down a little. Try again later.');
    const ok = await env.DB.prepare(`INSERT INTO dream_votes (match, member, pick, at) SELECT m.id, ?2, ?3, ?4 FROM dream_matches m JOIN dream_brackets b ON b.id = m.bracket
      WHERE m.id = ?1 AND ?3 IN (m.a, m.b) AND m.round = b.round AND b.state = 'open' AND b.closes > ?4
      ON CONFLICT(match, member) DO UPDATE SET pick = excluded.pick, at = excluded.at RETURNING match`).bind(match, me.id, pick, now()).first();
    if (!ok) return fail(422, 'Voting on that match is closed');
    return json({ ok: true, bracket: await shown(env, me) });
  }

  const no = staffOnly(me, 3);
  if (no) return no;
  if (body.action === 'call') {
    const why = body.why ? line(body.why, 2, 200) : '';
    if (why === null) return fail(422, 'Keep the reason under 200 characters');
    const done = await env.DB.prepare(`UPDATE dream_matches SET winner = ?2, called = 1, why = ?3 WHERE id = ?1 AND ?2 IN (a, b) AND winner IS NULL AND votes_a IS NOT NULL AND votes_a = votes_b RETURNING id`).bind(match, pick, why).first();
    if (!done) return fail(422, 'That match isn’t a tie waiting for you');
    await logged(env, me, 'dream', { detail: `Tie called for ${pick}` }).run();
    await settle(env, request);
    return json({ ok: true });
  }
  if (!['open', 'shuffle', 'swap'].includes(String(body.action))) return fail(422, 'Unknown action');
  const [next, live] = await Promise.all([latest(env, true), latest(env)]);
  if (!next || live?.state === 'open') return fail(409, 'A bracket is already running');
  if (body.action === 'open') {
    // Pressing twice draws once: the second draw hits the first one's rows.
    try { await openBracket(env, next); } catch (e) { if ((await latest(env))?.id !== next.id) throw e; }
    await logged(env, me, 'dream', { detail: 'Bracket opened' }).run();
    await settle(env, request); // The Ref announces the draw
    return json({ ok: true });
  }
  const all = await entrants(env, request), now16 = { modern: JSON.parse(next.modern) as string[], classic: JSON.parse(next.classic) as string[] };
  let sides = now16;
  if (body.action === 'shuffle') sides = newSixteen(all, live ? [...JSON.parse(live.modern), ...JSON.parse(live.classic)] : []);
  else {
    const side = now16.modern.includes(String(body.out)) ? 'modern' : now16.classic.includes(String(body.out)) ? 'classic' : null, into = all.find((x) => x.id === body.in);
    if (!side || !into?.sides.includes(side) || [...now16.modern, ...now16.classic].includes(into.id)) return fail(422, 'You can’t make that swap');
    sides = { ...now16, [side]: now16[side].map((id) => (id === body.out ? into.id : id)) };
  }
  await env.DB.prepare("UPDATE dream_brackets SET modern = ?2, classic = ?3 WHERE id = ?1 AND state = 'draft'").bind(next.id, JSON.stringify(sides.modern), JSON.stringify(sides.classic)).run();
  return json({ ok: true, draft: { ...sides, ready: true } });
};
