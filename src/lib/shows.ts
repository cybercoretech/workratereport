// Coming up: the dates written by hand, plus the ones the bot verified (docs/coming-up-bot.md).
import auto from '../data/shows-auto.json';
import hand from '../data/happening.json';
export interface Show { id: string; date: string; /** The last day, when it runs longer than one. */ ends?: string; promotion: string; name: string; place: string; main?: string; watch?: string; big?: boolean; faces?: string[]; intro?: string; source: string }

/** Some ticket pages shout. A line with no small letters is written the normal way; anything else is left alone. */
const KEEP = /^(AAA|AEW|CMLL|GCW|HOG|MLW|NJPW|NOAH|NWA|NXT|ROH|TNA|WWE|[IVX]+)$/, SMALL = /^(a|an|and|at|in|of|on|the|vs)$/i;
const calm = (s: string) => (/[a-z]/.test(s) || !/[A-Z]{4}/.test(s) ? s
  : s.split(' ').map((w, i) => (KEEP.test(w) ? w : i && SMALL.test(w) ? w.toLowerCase() : w[0] + w.slice(1).toLowerCase())).join(' '));

/** In date order. A date written by hand replaces the bot's for the same promotion and day. */
export const getShows = (): Show[] => {
  const mine: Show[] = hand.shows, bot: Show[] = auto.shows;
  return [...mine, ...bot.filter((b) => !mine.some((h) => h.promotion === b.promotion && h.date === b.date)).map((b) => ({ ...b, name: calm(b.name), place: calm(b.place) }))].sort((a, b) => a.date.localeCompare(b.date));
};
