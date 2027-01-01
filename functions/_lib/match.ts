// Who wins an Outlaw Territory match. Skills, the kind of match and the seeds set the odds, and luck does the rest.
// Nothing here knows who made a wrestler. The numbers are in src/data/otw-tournament.json and otw-shows.json.
import S from '../../src/data/otw-shows.json';
import T from '../../src/data/otw-tournament.json';

export interface Fighter { seed: number; skills: Record<string, number> }
export type Kind = keyof typeof T.types | keyof typeof S.types;
export const TYPES = { ...T.types, ...S.types } as Record<Kind, { name: string; note: string; minutes?: number; weights: Record<string, number> }>;
/** What the two game plans do: points for `a` (or against), then how much of the gap counts. */
export interface Nudge { add: number; scale: number }
const NONE: Nudge = { add: 0, scale: 1 };

/** How likely `a` is to beat `b`, from 0 to 1. The two sides always add up to 1. */
export function chance(a: Fighter, b: Fighter, kind: Kind, n: Nudge = NONE) {
  const ahead = Object.entries(TYPES[kind].weights).reduce((n, [skill, w]) => n + w * (a.skills[skill] - b.skills[skill]), 0) + T.edge * (b.seed - a.seed);
  return 1 / (1 + Math.exp(-((ahead + n.add) * n.scale) / T.luck));
}
/** A fair number from 0 up to 1, from Cloudflare's own source of randomness. */
export const luck = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
/** A battle royal: everybody's place from the winner to the first one out, and the winner's chance going in. */
export function royal(field: Record<string, number>[]) {
  const might = field.map((skills) => Math.exp(Object.entries(TYPES.royal.weights).reduce((n, [skill, w]) => n + w * skills[skill], 0) / T.luck)), sum = (list: number[]) => list.reduce((n, i) => n + might[i], 0);
  const left = field.map((_, i) => i), order: number[] = [], all = sum(left);
  while (left.length) { let at = luck() * sum(left); const k = left.findIndex((i) => (at -= might[i]) < 0); order.push(...left.splice(k < 0 ? left.length - 1 : k, 1)); }
  return { order, chance: Math.max(1, Math.round((might[order[0]] / all) * 100)), minutes: Math.round(18 + luck() * 14) };
}
/** One match. The closer it is on paper, the longer it tends to go. */
export function wrestle(a: Fighter, b: Fighter, kind: Kind, n: Nudge = NONE) {
  const p = chance(a, b, kind, n), first = luck() < p, close = 1 - Math.abs(p - 0.5) * 2;
  return { first, winner: first ? a.seed : b.seed, loser: first ? b.seed : a.seed, chance: Math.round((first ? p : 1 - p) * 100), minutes: TYPES[kind].minutes ?? Math.round(6 + close * 8 + luck() * 10) };
}
