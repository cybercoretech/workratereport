// The Women's, Hardcore and Tag Team titles: who wrestles for them, and on which show. What's here only makes the matches; match.ts decides them.
// The women have an eight-woman tournament. The Hardcore Title starts with a battle royal and is defended every Friday after it.
// Four teams go after the Tag Team Titles: two of ours, and two made of members who picked each other.
import OTW from '../../src/data/otw.json';
import S from '../../src/data/otw-shows.json';
import type { Env } from './env';
import { luck, type Kind } from './match';
import type { Worker } from './shows';

const { womens: W, hardcore: H, 'tag-team': TAG } = S.titles, ROUNDS: Record<string, string[]> = { womens: ['quarterfinal', 'semifinal', 'final'], 'tag-team': ['semifinal', 'final'] };
/** The Hardcore Title's kinds of match, kept in title_round. */
const ROYAL = 0, DEFENSE = 1, EMPTY = 2;
export const idOf = (x: { who: string; member: string | null }) => (x.member ? `m:${x.member}` : x.who);
export interface OnTheLine { title: string; title_round: number | null; title_spot: number | null }
/** In a tag match, places 0 and 1 are one team and 2 and 3 are the other. */
export const sameTeam = (type: string, a: number, b: number) => (type === 'tag' ? a >> 1 === b >> 1 : a === b);
export interface TitleBout { title: string; round: number; spot: number; type: Kind; people: Worker[] }
const info = (slug: string) => OTW.titles.find((t) => t.slug === slug)!;
/** What a match is called on the card, or null when no title is involved. */
export const label = (b: OnTheLine) => (!b.title ? null : ROUNDS[b.title] ? `${info(b.title).name}, ${ROUNDS[b.title][b.title_round! - 1]}` : info(b.title).name);
/** What the winner gets on top of the win: the belt, or the pay for keeping it. */
export const prize = (b: OnTheLine & { winner: number }): 'title' | 'defense' | null => (!b.title || (ROUNDS[b.title] && b.title_round !== ROUNDS[b.title].length) ? null : b.title === 'hardcore' && b.title_round === DEFENSE && b.winner === 0 ? 'defense' : 'title');
/** A sentence about what winning meant. */
export const meant = (b: OnTheLine & { winner: number }, name: string) => { const p = prize(b), two = b.title === 'tag-team'; return !b.title ? '' : p === 'title' ? `${name} ${two ? 'are' : 'is'} the new ${info(b.title).champion}.` : p ? `${name} is still the ${info(b.title).champion}.` : `${name} ${two ? 'move' : 'moves'} on to the ${ROUNDS[b.title][b.title_round!]} for the ${info(b.title).name}.`; };

interface Row extends OnTheLine { week: number; show: number; winner: number; side: number; who: string; member: string | null }
/** Everybody who has been in a title match so far. */
export const titleRows = async (env: Env) => (await env.DB.prepare(`SELECT b.week, b.show, b.title, b.title_round, b.title_spot, b.winner, s.side, s.who, s.member FROM otw_bouts b
  JOIN otw_sides s ON s.season = b.season AND s.week = b.week AND s.show = b.show AND s.spot = b.spot WHERE b.season = ?1 AND b.title <> '' ORDER BY b.week, b.show, b.spot, s.side`).bind(S.season).all<Row>()).results;

/** Who each member wants as a partner, from the newest plan they've set by that week. */
export const partners = async (env: Env, week: number) => new Map((await env.DB.prepare(`SELECT p.member, p.partner_member FROM otw_plans p WHERE p.season = ?1 AND p.partner_member IS NOT NULL
  AND p.week = (SELECT MAX(x.week) FROM otw_plans x WHERE x.season = p.season AND x.member = p.member AND x.week <= ?2)`).bind(S.season, week).all<{ member: string; partner_member: string }>()).results.map((r) => [r.member, r.partner_member]));
/** Partners are only looked up on the nights a new team can get in. */
export const teamNight = (week: number, show: number) => TAG.card.some(([w, d, round]) => w === week && d === show && round === 1);
/** The last week a partner can still matter. */
export const LAST_PICK = Math.max(...TAG.card.filter(([, , round]) => round === 1).map(([w]) => w));
interface Night { wants: Map<string, string>; week: number; show: number; room: Map<string, Worker>; rows: Row[]; busy: Set<string>; alive: Set<string>; turn: (w: Worker) => number; lately: (a: Worker, b: Worker) => boolean }
function womens({ week, show, room, rows, busy }: Night): TitleBout | null {
  const on = W.card.find(([w, d]) => w === week && d === show);
  if (!on) return null;
  const [, , round, spot] = on, been = rows.filter((r) => r.title === 'womens'), seen = new Set(been.map(idOf));
  const open = [...room.values()].filter((w) => w.div === 'she' && !busy.has(w.id) && !seen.has(w.id)).sort(() => luck() - 0.5), ours = open.filter((w) => !w.member), theirs = open.filter((w) => w.member);
  /** Whoever won that match. If they've left since, whoever they beat. If it never happened, somebody who hasn't been in yet. */
  const through = (s: number) => { const m = been.filter((r) => r.title_round === round - 1 && r.title_spot === s).sort((a, b) => Number(b.side === b.winner) - Number(a.side === a.winner)); return m.map((r) => room.get(idOf(r))).find(Boolean) ?? ours.shift() ?? theirs.shift(); };
  const members = been.filter((r) => r.member && r.title_round === 1).length, both = spot === 3 && members < 3 && theirs.length > 1; // the last match can take two, so nobody misses out
  const a = round === 1 ? (both ? theirs.shift() : ours.shift()) : through(spot * 2), b = round === 1 ? theirs.shift() ?? ours.shift() : through(spot * 2 + 1);
  return a && b ? { title: 'womens', round, spot, type: W.kinds[round - 1] as Kind, people: [a, b] } : null;
}
function hardcore({ week, show, room, rows, busy, alive, turn, lately }: Night): TitleBout | null {
  if (show !== H.show || week < H.from) return null;
  const been = rows.filter((r) => r.title === 'hardcore'), open = [...room.values()].filter((w) => w.div !== 'she' && !busy.has(w.id) && !alive.has(w.id)), score = new Map(open.map((w) => [w.id, turn(w)])), inLine = (list: Worker[]) => [...list].sort((a, b) => score.get(a.id)! - score.get(b.id)!);
  const made = (round: number, type: string, people: Worker[]) => ({ title: 'hardcore', round, spot: 0, type: type as Kind, people }), kind = H.kinds[week % H.kinds.length];
  if (!been.length) {
    const theirs = inLine(open.filter((w) => w.member)), ours = inLine(open.filter((w) => !w.member)), field = [...theirs.slice(0, H.members), ...ours, ...theirs.slice(H.members)].slice(0, H.size);
    return field.length > 2 ? made(ROYAL, 'royal', field) : null;
  }
  const last = been.filter((r) => r.week === been.at(-1)!.week), holder = room.get(idOf(last.find((r) => r.side === r.winner)!));
  if (!holder) { const two = inLine(open).slice(0, 2); return two.length === 2 ? made(EMPTY, kind, two) : null; }
  if (busy.has(holder.id)) return null;
  // Whoever asked for the champion goes first, unless they just had their shot.
  for (const w of open) score.set(w.id, score.get(w.id)! - (w.rival === holder.id ? 2000 : 0) + (lately(w, holder) ? 3000 : 0));
  const [next] = inLine(open.filter((w) => w.id !== holder.id));
  return next ? made(DEFENSE, kind, [holder, next]) : null;
}
function tagTeam({ week, show, room, rows, busy, wants }: Night): TitleBout | null {
  const on = TAG.card.find(([w, d]) => w === week && d === show);
  if (!on) return null;
  const [, , round, spot] = on, been = rows.filter((r) => r.title === 'tag-team'), seen = new Set(been.map(idOf)), open = [...room.values()].filter((w) => !busy.has(w.id) && !seen.has(w.id)).sort(() => luck() - 0.5);
  const used = new Set<string>(), take = (a: Worker, b: Worker) => { used.add(a.id); used.add(b.id); return [a, b]; }, free = () => open.filter((w) => !used.has(w.id));
  const ours = () => { for (const a of free()) { const b = a.group && free().find((x) => x !== a && x.group === a.group && x.div === a.div); if (b) return take(a, b); } return null; };
  const theirs = () => { for (const a of free()) { const b = a.member && free().find((x) => x.member && x.member === wants.get(a.member!) && wants.get(x.member) === a.member); if (b) return take(a, b); } return null; };
  /** The team that won that match. If either one has left since, the team they beat. */
  const through = (s: number) => { const m = been.filter((r) => r.title_round === round - 1 && r.title_spot === s); return [true, false].map((won) => m.filter((r) => sameTeam('tag', r.side, r.winner) === won).flatMap((r) => room.get(idOf(r)) ?? [])).find((t) => t.length === 2) ?? ours(); };
  const a = round === 1 ? ours() : through(spot * 2), b = round === 1 ? theirs() ?? ours() : through(spot * 2 + 1);
  return a && b ? { title: 'tag-team', round, spot, type: 'tag', people: [...a, ...b] } : null;
}
/** Tonight's title matches. Nobody is in two of them. */
export const titleBouts = (n: Night) => { const busy = new Set(n.busy); return [womens, hardcore, tagTeam].flatMap((make) => { const b = make({ ...n, busy }); b?.people.forEach((p) => busy.add(p.id)); return b ? [b] : []; }); };
