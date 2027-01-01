// Outlaw Territory contracts. Members make sealed offers from Saturday to Monday's bell, and plain rules decide who signs.
// The prices, the salary cap and the season's first bell are in src/data/otw-contracts.json. Round 3 is the offers for week 3.
import C from '../../src/data/otw-contracts.json';
import ROSTER from '../../src/data/otw-roster.json';
import { report } from './agent';
import { balances, NAMES, passbook, weekOf } from './bank';
import type { Env } from './env';
import { houseBooks, houseDeals, lock, nameOf, sideOf } from './houses';
import { now, type Member } from './members';
import { notice } from './staff';

const WEEK = 604800, S = C.season;
interface Bid { member: string; who: string; bonus: number; weekly: number; weeks: number; at: number }
interface Deal { id: number; member: string; who: string; weekly: number; first: number; last: number; handle: string; display_name: string; banned: number }
type Talent = { slug: string; asks: number; wants: string };
export const talent = (slug: unknown) => (C.talent as Talent[]).find((t) => t.slug === slug) ?? null;
const GROUPS = ROSTER.filter((g) => g.stable).map((g) => new Set(g.people.map((p) => p.slug)));
const groupOf = (slug: string) => GROUPS.find((g) => g.has(slug));

/* ---------- the calendar ---------- */
/** The season's first bell, in seconds, or null while it has no date. */
export const firstBell = (env: Env) => { const starts = (env.SEASON ?? C).starts as string | null; return starts ? Math.floor(Date.parse(starts) / 1000) : null; };
/** Which round is next, when it opens and closes, and how many are behind us. No date yet: round is null. */
export function calendar(env: Env) {
  const first = firstBell(env), t = now();
  if (first === null) return { state: 'none' as const, round: null, done: 0, opens: null, closes: null, lengths: [] };
  const done = Math.min(C.weeks, Math.max(0, Math.floor((t - first) / WEEK) + 1));
  if (done >= C.weeks) return { state: 'over' as const, round: null, done, opens: null, closes: null, lengths: [] };
  const round = done + 1, closes = first + done * WEEK, opens = closes - C.opensHoursBefore * 3600, left = C.weeks - done, fit = C.lengths.filter((n) => n <= left);
  return { state: t >= opens ? ('open' as const) : ('waiting' as const), round, done, opens, closes, lengths: fit.length ? fit : [1] };
}

/* ---------- how a wrestler sees an offer ---------- */
/** What an offer looks like per week to this wrestler, who is already in the stable, and on whose side the member's own wrestler is. */
export function worth(t: Talent, b: Pick<Bid, 'bonus' | 'weekly' | 'weeks'>, stable: string[], side: string) {
  if (t.wants === 'clean' && side === 'heel') return 0;
  const cash = b.weekly + (b.bonus * (t.wants === 'money' ? 2 : 1)) / b.weeks, group = groupOf(t.slug);
  if (t.wants === 'security') return cash * (1 + 0.05 * b.weeks);
  if (t.wants === 'friends') return cash * (1 + 0.15 * stable.filter((s) => group?.has(s)).length);
  if (t.wants === 'spotlight') return cash * Math.max(0, 1 - 0.15 * stable.length);
  return cash;
}

/* ---------- opening the offers ---------- */
export const deals = async (env: Env, from: number) => (await env.DB.prepare(`SELECT c.id, c.member, c.who, c.weekly, c.first, c.last, m.handle, m.display_name, m.banned FROM otw_contracts c JOIN members m ON m.id = c.member
  WHERE c.season = ?1 AND c.last >= ?2 AND c.walked IS NULL`).bind(S, from).all<Deal>()).results;

/** Works out one week: payroll first, then the offers. Everything lands together or not at all, so it can't happen twice. */
async function settleRound(env: Env, round: number) {
  const t = now(), todo: D1PreparedStatement[] = [env.DB.prepare('INSERT INTO otw_rounds (season, round, settled) VALUES (?1, ?2, ?3)').bind(S, round, t)];
  const [signed, { results: sealed }, house] = await Promise.all([deals(env, round), env.DB.prepare(`SELECT b.*, COALESCE(o.side, '') AS side, COALESCE(NULLIF(m.display_name, ''), m.handle) AS name FROM otw_bids b JOIN members m ON m.id = b.member AND m.banned = 0 LEFT JOIN outlaws o ON o.member = b.member WHERE b.season = ?1 AND b.round = ?2`).bind(S, round).all<Bid & { side: string; name: string }>(), houseBooks(env, round)]);
  // A house plays by the same rules as a member. It goes by 'house:<slug>' in here, and it loses every tie.
  const isHouse = (id: string) => id.startsWith('house:');
  const running = [...signed, ...house.deals.map((d) => ({ ...d, id: 0, member: `house:${d.house}`, banned: 0 }))];
  const bids = [...sealed, ...house.bids.map((b) => ({ ...b, member: `house:${b.house}`, at: Number.MAX_SAFE_INTEGER, side: sideOf(b.house), name: nameOf(b.house) }))];
  const members = [...new Set([...running, ...bids].map((x) => x.member))], bank = await balances(env, members.filter((id) => !isHouse(id))), signings: { who: string; by: string; last: number }[] = [];
  const stable = new Map<string, { who: string; weekly: number }[]>(members.map((id) => [id, []])), told = new Map<string, string[]>();
  for (const id of members.filter(isHouse)) bank.set(id, house.money(id.slice(6)));
  const tell = (id: string, text: string) => !isHouse(id) && told.set(id, [...(told.get(id) ?? []), text]);
  const pay = (id: string, kind: string, who: string, amount: number) => {
    if (!amount) return;
    bank.set(id, bank.get(id)! - amount);
    if (!isHouse(id)) todo.push(env.DB.prepare('INSERT INTO otw_bank (member, kind, ref, amount, week, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(id, kind, `${S}:${round}:${who}`, -amount, weekOf(t), t));
  };
  for (const d of running.sort((a, b) => a.id - b.id)) {
    if (d.banned || bank.get(d.member)! < d.weekly) {
      todo.push(isHouse(d.member) ? env.DB.prepare('UPDATE otw_house_offers SET walked = ?4 WHERE season = ?1 AND house = ?2 AND who = ?3 AND won = 1 AND walked IS NULL AND round + weeks > ?4').bind(S, d.member.slice(6), d.who, round)
        : env.DB.prepare('UPDATE otw_contracts SET walked = ?2 WHERE id = ?1').bind(d.id, round));
      if (!d.banned) tell(d.member, `You couldn’t make payroll, so ${NAMES[d.who]} walked.`);
    } else { pay(d.member, 'salary', d.who, d.weekly); stable.get(d.member)!.push(d); }
  }
  const taken = new Set([...stable.values()].flat().map((d) => d.who));
  // The priciest wrestlers read their offers first.
  for (const w of (C.talent as Talent[]).filter((x) => !taken.has(x.slug)).sort((a, b) => b.asks - a.asks || (a.slug < b.slug ? -1 : 1))) {
    const offers = bids.filter((b) => b.who === w.slug).map((b) => ({ b, looks: worth(w, b, stable.get(b.member)!.map((d) => d.who), b.side) })).sort((x, y) => y.looks - x.looks || x.b.at - y.b.at || (x.b.member < y.b.member ? -1 : 1));
    let gone = false;
    for (const { b, looks } of offers) {
      const mine = stable.get(b.member)!, name = NAMES[w.slug];
      const why = w.wants === 'clean' && b.side === 'heel' ? `${name} won’t sign with a rule breaker.` : gone ? `${name} took a better offer.` : looks < w.asks ? `Your offer was worth less to ${name} than the asking price.`
        : mine.length >= C.spots ? 'Your stable was full.' : mine.reduce((n, d) => n + d.weekly, 0) + b.weekly > C.cap ? 'It would have put you over the salary cap.' : bank.get(b.member)! < b.bonus + b.weekly ? 'You couldn’t cover the bonus and the first week.' : '';
      if (!why) {
        gone = true; mine.push({ who: w.slug, weekly: b.weekly }); pay(b.member, 'bonus', w.slug, b.bonus); pay(b.member, 'salary', w.slug, b.weekly);
        if (!isHouse(b.member)) todo.push(env.DB.prepare('INSERT INTO otw_contracts (season, member, who, weekly, first, last, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(S, b.member, w.slug, b.weekly, round, round + b.weeks - 1, t));
        signings.push({ who: w.slug, by: b.name, last: round + b.weeks - 1 }); tell(b.member, `${name} signed with you through week ${round + b.weeks - 1}.`);
      } else tell(b.member, why.includes(name) ? why : `${name} didn’t sign. ${why}`);
      todo.push(isHouse(b.member) ? env.DB.prepare('UPDATE otw_house_offers SET won = ?5 WHERE season = ?1 AND round = ?2 AND house = ?3 AND who = ?4').bind(S, round, b.member.slice(6), w.slug, why ? 0 : 1)
        : env.DB.prepare('UPDATE otw_bids SET won = ?5, why = ?6 WHERE season = ?1 AND round = ?2 AND member = ?3 AND who = ?4').bind(S, round, b.member, w.slug, why ? 0 : 1, why));
    }
  }
  for (const [id, lines] of told) todo.push(notice(env, id, 'sal', lines.join(' ')));
  if (signings.length) todo.push(...report(env, S, round, signings));
  await env.DB.batch(todo);
}
/** Opens every round whose bell has rung, in order. Whoever looks first sets it off. True if there was one to open. */
async function catchUp(env: Env, done: number) {
  const behind = async () => (await env.DB.prepare('SELECT MAX(round) AS n FROM otw_rounds WHERE season = ?1').bind(S).first<{ n: number | null }>())?.n ?? 0;
  const from = (await behind()) + 1;
  for (let n = from; n <= done; n++) {
    try { await settleRound(env, n); } catch (e) { if ((await behind()) < n) throw e; } // somebody else got there first
  }
  return from <= done;
}
/** Everything that's due: the rounds whose bell has rung, then the house stables' offers if bidding is open. */
export async function bringUpToDate(env: Env, cal: ReturnType<typeof calendar>) {
  const opened = await catchUp(env, cal.done);
  if (cal.state === 'open') await lock(env, cal.round, cal.lengths, (who, offer, stable, side) => worth(talent(who)!, offer, stable, side));
  return opened;
}

/* ---------- what the page shows ---------- */
export async function board(env: Env, me: Member | null) {
  const all = calendar(env), { done, ...cal } = all;
  await bringUpToDate(env, all);
  const [list, theirs] = await Promise.all([deals(env, Math.max(1, done)), houseDeals(env, Math.max(1, done))]), next = cal.round ?? C.weeks + 1;
  const mine = me && await (async () => {
    const [book, own, bids] = await Promise.all([
      passbook(env, me), env.DB.prepare("SELECT 1 FROM outlaws WHERE member = ?1 AND state = 'up'").bind(me.id).first(),
      env.DB.prepare('SELECT round, who, bonus, weekly, weeks, won, why FROM otw_bids WHERE season = ?1 AND member = ?2 AND round >= ?3 ORDER BY at').bind(S, me.id, done).all<{ round: number; who: string; bonus: number; weekly: number; weeks: number; won: number | null; why: string }>(),
    ]);
    const stable = list.filter((d) => d.member === me.id).map(({ who, weekly, last }) => ({ who, weekly, last })), stays = stable.filter((d) => d.last >= next);
    return {
      account: book.open, poster: Boolean(own), balance: book.balance, stable, payroll: stable.reduce((n, d) => n + d.weekly, 0), next: stays.reduce((n, d) => n + d.weekly, 0), spots: C.spots - stays.length,
      bids: bids.results.filter((b) => b.round === cal.round).map(({ who, bonus, weekly, weeks }) => ({ who, bonus, weekly, weeks })),
      results: bids.results.filter((b) => b.round === done && b.won !== null).map(({ who, won, why }) => ({ who, won: Boolean(won), why })),
    };
  })();
  return {
    ...cal, mine,
    // What somebody pays stays between them and the wrestler.
    talent: C.talent.map(({ slug }) => { const h = theirs.find((x) => x.who === slug); if (h) return { slug, free: h.last < next, signed: { house: h.house, name: NAMES[h.house], last: h.last } }; const d = list.find((x) => x.who === slug && !x.banned); return { slug, free: !d || d.last < next, signed: d ? { handle: d.handle, name: d.display_name || d.handle, last: d.last } : null }; }),
  };
}
