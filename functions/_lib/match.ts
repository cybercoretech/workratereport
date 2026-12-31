// Who wins an Outlaw Territory match. Skills, the kind of match and the seeds set the odds, and luck does the rest.
// Nothing here knows who made a wrestler. The numbers are in src/data/otw-tournament.json.
import T from '../../src/data/otw-tournament.json';

export interface Fighter { seed: number; skills: Record<string, number> }
export type Kind = keyof typeof T.types;

/** How likely `a` is to beat `b`, from 0 to 1. The two sides always add up to 1. */
export function chance(a: Fighter, b: Fighter, kind: Kind) {
  const ahead = Object.entries(T.types[kind].weights).reduce((n, [skill, w]) => n + w * (a.skills[skill] - b.skills[skill]), 0) + T.edge * (b.seed - a.seed);
  return 1 / (1 + Math.exp(-ahead / T.luck));
}
/** A fair number from 0 up to 1, from Cloudflare's own source of randomness. */
export const luck = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
/** One match. The closer it is on paper, the longer it tends to go. */
export function wrestle(a: Fighter, b: Fighter, kind: Kind) {
  const p = chance(a, b, kind), first = luck() < p, close = 1 - Math.abs(p - 0.5) * 2;
  return { winner: first ? a.seed : b.seed, loser: first ? b.seed : a.seed, chance: Math.round((first ? p : 1 - p) * 100), minutes: Math.round(6 + close * 8 + luck() * 10) };
}
