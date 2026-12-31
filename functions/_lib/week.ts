// Opening week: Front Row's extras are free for everybody who's signed in. No card, and it ends by itself.
// The dates are in src/data/opening-week.json. The page's countdown has its own copy in public/js/opening.js.
import WEEK from '../../src/data/opening-week.json';
import type { Env } from './env';

/** When the week ends, in seconds, or null when it isn't on. */
export function freeWeek(env: Env) {
  const { opens, closes } = env.WEEK ?? WEEK, t = Date.now();
  return t >= Date.parse(opens) && t < Date.parse(closes) ? Date.parse(closes) / 1000 : null;
}
