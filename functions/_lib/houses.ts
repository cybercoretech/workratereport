// The house stables: our four managers, run by plain code, so members have somebody to bid against while the crowd is small.
// Their offers are locked in when bidding opens, and nothing here ever reads a member's offer.
import C from '../../src/data/otw-contracts.json';
import BANK from '../../src/data/otw-bank.json';
import ROSTER from '../../src/data/otw-roster.json';
import { NAMES } from './bank';
import type { Env } from './env';
import { luck } from './match';
import { now } from './members';

const S = C.season, H = C.houses;
/** What a member starts with. A house gets the same and never earns more. */
const MONEY = BANK.open + BANK.pay.find((p) => p.id === 'poster')!.amount;
export interface Offer { who: string; bonus: number; weekly: number; weeks: number }
interface Saved extends Offer { house: string; round: number; won: number | null; walked: number | null }
export interface HouseDeal { house: string; who: string; weekly: number; first: number; last: number }

export const nameOf = (house: string) => `${NAMES[house]}’s house stable`;
export const sideOf = (house: string) => H.managers.find((m) => m.slug === house)?.side ?? '';
const shuffled = <X>(list: X[]) => list.map((x) => [luck(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

const won = async (env: Env) => (await env.DB.prepare('SELECT * FROM otw_house_offers WHERE season = ?1 AND won = 1').bind(S).all<Saved>()).results;
const ends = (o: Saved) => (o.walked ?? o.round + o.weeks) - 1;
const running = (all: Saved[], from: number): HouseDeal[] => all.filter((o) => !o.walked && ends(o) >= from).map((o) => ({ house: o.house, who: o.who, weekly: o.weekly, first: o.round, last: ends(o) }));
/** Who works for a house in week `from` or later. */
export const houseDeals = async (env: Env, from: number) => running(await won(env), from);
/** What a house has left after paying everybody through week `through`. */
const left = (all: Saved[], house: string, through: number) => MONEY - all.filter((o) => o.house === house).reduce((n, o) => n + o.bonus + o.weekly * Math.max(0, Math.min(ends(o), through) - o.round + 1), 0);

/** The houses' side of one week's opening: who they have, what they can spend, and what they offered. */
export async function houseBooks(env: Env, round: number) {
  const [all, { results: bids }] = await Promise.all([won(env), env.DB.prepare('SELECT * FROM otw_house_offers WHERE season = ?1 AND round = ?2').bind(S, round).all<Saved>()]);
  return { deals: running(all, round), bids, money: (house: string) => left(all, house, round - 1) };
}

type Looks = (who: string, offer: Offer, stable: string[], side: string) => number;
/** What one manager offers this week: their own people and somebody new, never more than they could pay for. */
function pick(house: string, mine: HouseDeal[], money: number, free: string[], lengths: number[], looks: Looks) {
  const own = ROSTER.find((g) => g.people.some((p) => p.slug === house))!.people.map((p) => p.slug), made: Offer[] = [];
  const ours = shuffled(free.filter((s) => own.includes(s))), others = shuffled(free.filter((s) => !own.includes(s))), turns = luck() < 0.5 ? [ours, others] : [others, ours];
  const order = free.flatMap((_, i) => turns.flatMap((list) => list.slice(i, i + 1)));
  let payroll = mine.reduce((n, d) => n + d.weekly, 0);
  for (const who of order) {
    if (mine.length + made.length >= H.signings) break;
    const asks = C.talent.find((t) => t.slug === who)!.asks, weekly = Math.ceil((asks * (1 + luck() * H.over)) / 10) * 10, bonus = Math.floor(luck() * 3) * 50;
    const weeks = shuffled(lengths).find((n) => bonus + weekly * n <= money);
    if (!weeks || payroll + weekly > C.cap) continue;
    const offer = { who, bonus, weekly, weeks };
    if (looks(who, offer, [...mine, ...made].map((d) => d.who), sideOf(house)) < asks) continue;
    made.push(offer); payroll += weekly; money -= bonus + weekly * weeks;
  }
  return made;
}

/** Locks in the houses' offers for this week, once. One house steps back for every few members who have a poster up and an account. */
export async function lock(env: Env, round: number, lengths: number[], looks: Looks) {
  if (env.SEASON && !env.SEASON.houses) return;
  const locked = () => env.DB.prepare('SELECT 1 FROM otw_house_rounds WHERE season = ?1 AND round = ?2').bind(S, round).first();
  if (await locked()) return;
  const [all, signed, count] = await Promise.all([
    won(env), env.DB.prepare('SELECT c.who FROM otw_contracts c JOIN members m ON m.id = c.member AND m.banned = 0 WHERE c.season = ?1 AND c.last >= ?2 AND c.walked IS NULL').bind(S, round).all<{ who: string }>(),
    env.DB.prepare("SELECT COUNT(*) AS n FROM members m JOIN otw_bank b ON b.member = m.id AND b.kind = 'open' JOIN outlaws o ON o.member = m.id AND o.state = 'up' WHERE m.banned = 0").first<{ n: number }>(),
  ]);
  const ready = count!.n, have = running(all, round), taken = new Set([...signed.results, ...have].map((d) => d.who));
  const free = C.talent.map((t) => t.slug).filter((s) => s !== C.face && !taken.has(s));
  const offers = H.managers.slice(0, Math.max(0, H.managers.length - Math.floor(ready / H.membersEach))).flatMap(({ slug }) => pick(slug, have.filter((d) => d.house === slug), left(all, slug, C.weeks), free, lengths, looks).map((o) => ({ ...o, house: slug })));
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO otw_house_rounds (season, round, locked, ready) VALUES (?1, ?2, ?3, ?4)').bind(S, round, now(), ready),
      ...offers.map((o) => env.DB.prepare('INSERT INTO otw_house_offers (season, round, house, who, bonus, weekly, weeks) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(S, round, o.house, o.who, o.bonus, o.weekly, o.weeks)),
    ]);
  } catch (e) { if (!(await locked())) throw e; } // somebody else got there first
}
