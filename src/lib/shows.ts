// Coming up: the dates written by hand, plus the ones the bot verified (docs/coming-up-bot.md).
import auto from '../data/shows-auto.json';
import hand from '../data/happening.json';
export interface Show { id: string; date: string; /** The last day, when it runs longer than one. */ ends?: string; promotion: string; name: string; place: string; main?: string; watch?: string; big?: boolean; faces?: string[]; intro?: string; source: string }

/** In date order. A date written by hand replaces the bot's for the same promotion and day. */
export const getShows = (): Show[] => {
  const mine: Show[] = hand.shows, bot: Show[] = auto.shows;
  return [...mine, ...bot.filter((b) => !mine.some((h) => h.promotion === b.promotion && h.date === b.date))].sort((a, b) => a.date.localeCompare(b.date));
};
