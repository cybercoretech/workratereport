// The contracts clock. workers/clock rings it every fifteen minutes. It does what's due and nothing twice, so ringing it early or often is harmless.
import C from '../../src/data/otw-contracts.json';
import { bucks } from '../../src/lib/bucks';
import { balances, NAMES } from './bank';
import { bringUpToDate, calendar, deals } from './contracts';
import type { Env } from './env';
import { houseDeals, nameOf } from './houses';
import { now } from './members';
import { showTime } from './shows';

/** Members told in one ring. The rest hear it on the next. */
const MANY = 200;

export async function tick(env: Env, request: Request) {
  const cal = calendar(env);
  if (cal.state === 'none') return;
  // The offers and the shows are never worked out in the same ring: each is a lot of trips to the database.
  if (!(await bringUpToDate(env, cal))) await showTime(env, request);
  if (cal.state !== 'open') return;
  // Everybody with an account and a poster up who hasn't heard since these offers opened.
  const { results } = await env.DB.prepare(`SELECT m.id FROM members m JOIN otw_bank b ON b.member = m.id AND b.kind = 'open' JOIN outlaws o ON o.member = m.id AND o.state = 'up'
    WHERE m.banned = 0 AND NOT EXISTS (SELECT 1 FROM member_notices n WHERE n.member = m.id AND n.kind = 'sal-open' AND n.created >= ?1) LIMIT ?2`).bind(cal.opens, MANY).all<{ id: string }>();
  if (!results.length) return;
  const running = await deals(env, cal.done), have = await balances(env, results.map((r) => r.id));
  await env.DB.batch(results.map(({ id }) => {
    const mine = running.filter((d) => d.member === id), ending = mine.filter((d) => d.last < cal.round).map((d) => NAMES[d.who]), owed = mine.filter((d) => d.last >= cal.round).reduce((n, d) => n + d.weekly, 0), has = have.get(id)!;
    const text = [`Offers for week ${cal.round} are open until Monday’s bell.`,
      ending.length && `Your deal with ${ending.join(' and ')} runs out, so make a new offer if you want to keep them.`,
      owed > has && `You owe ${bucks(owed)} in payroll on Monday and you have ${bucks(has)}. If you can’t cover it, somebody walks.`].filter(Boolean).join(' ');
    return env.DB.prepare(`INSERT INTO member_notices (member, kind, text, created) SELECT ?1, 'sal-open', ?2, ?3 WHERE NOT EXISTS (SELECT 1 FROM member_notices WHERE member = ?1 AND kind = 'sal-open' AND created >= ?4)`).bind(id, text, now(), cal.opens);
  }));
}

/** Who signed in the last round that was opened. Everybody can see this, so it says nothing about money. */
export async function latest(env: Env) {
  const r = await env.DB.prepare('SELECT round, settled FROM otw_rounds WHERE season = ?1 ORDER BY round DESC LIMIT 1').bind(C.season).first<{ round: number; settled: number }>();
  if (!r) return { round: null, settled: null, signings: [] };
  const { results } = await env.DB.prepare(`SELECT c.who, c.last, COALESCE(NULLIF(m.display_name, ''), m.handle) AS name FROM otw_contracts c JOIN members m ON m.id = c.member AND m.banned = 0 WHERE c.season = ?1 AND c.first = ?2 ORDER BY c.id`).bind(C.season, r.round).all<{ who: string; last: number; name: string }>();
  const houses = (await houseDeals(env, r.round)).filter((d) => d.first === r.round).map((d) => ({ who: d.who, last: d.last, name: nameOf(d.house) }));
  return { ...r, signings: [...results, ...houses].map((s) => ({ name: NAMES[s.who], by: s.name, last: s.last })) };
}
