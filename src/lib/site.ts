import { getCollection, type CollectionEntry } from 'astro:content';
import { value } from './ratings';
import ROOMS from '../../functions/_lib/rooms.json';
import OTW from '../data/otw.json';

/** Forum rooms: one list, shared with the server. */
export { ROOMS };

export type Match = CollectionEntry<'matches'>;

/** Each one forwards to the owner (Cloudflare Email Routing). admin@ exists too, but stays off the site. */
export const MAIL = { contact: 'contact@workratereport.com', support: 'support@workratereport.com', copyright: 'copyright@workratereport.com', mods: 'mods@workratereport.com', press: 'press@workratereport.com' } as const;
/** The same page as the Cybercore footer (data/contact.json on the org site). */
export const SUPPORT = 'https://buymeacoffee.com/cybercoretech';

/** The promotions under CURRENT, in menu order (slugs in src/content/promotions). */
export const CURRENT = ['wwe', 'nxt', 'evolve', 'aaa', 'aew', 'tna', 'njpw', 'mlw', 'hog', 'nwa'] as const;

export async function currentPromotions() {
  const all = await getCollection('promotions');
  return CURRENT.map((id) => {
    const p = all.find((x) => x.id === id);
    if (!p) throw new Error(`CURRENT lists "${id}", but src/content/promotions/${id}.md is missing`);
    return p;
  });
}

/** Accent colours for the current promotions (glows and the video wall). */
export const PROMO_COLOR: Record<string, string> = { wwe: '#b3122a', nxt: '#4b4b57', evolve: '#0f7a55', aaa: '#a01870', aew: '#5b5672', mlw: '#1d4fb8', hog: '#5a2aa0', nwa: '#a3400c', tna: '#1f5a8a', cmll: '#1b6b8f', roh: '#8c1c2c', njpw: '#a3202e', noah: '#1c7a4a' };

/** Pages with nothing on them yet. They stay out of every menu, and come back by themselves with the first piece. */
const columns = await getCollection('columns'), noSeries = (s: string) => !columns.some((c) => c.data.series === s);
const EMPTY = new Set([
  !columns.length && '/columns/', noSeries('i-was-there') && '/columns/i-was-there/', noSeries('analysis') && '/columns/analysis/',
  !(await getCollection('paths')).length && '/watch/starter-paths/',
]);
/** Drops the links to empty pages from a menu. */
export const ready = <T extends readonly [string, ...unknown[]]>(links: readonly T[]) => links.filter(([href]) => !EMPTY.has(href));

/** The More tab on the board: the pages that belong to no other tab. */
export const MORE = ready([
  ['/promotions/', 'Promotions'], ['/ratings/', 'How we rate'], ['/me-vs-meltzer/', 'Me vs. Meltzer'], ['/dna/', 'Territory DNA'],
  ['/lists/', 'Lists'], ['/columns/', 'Columns'], ['/watch/', 'Watch'], ['/on-this-day/', 'On this day'],
]);

/** Desktop header menus: [link, label, note]. CURRENT also lists its promotions. */
export const MENUS: { id: string; label: string; items: [string, string, string][] }[] = [
  { id: 'matches', label: 'Matches', items: [
    ['/matches/', 'Match Guide', 'Start here'], ['/matches/all/', 'All matches', 'Newest first'],
    ['/matches/modern/', 'Modern era', 'WWE, AEW, NJPW and more'], ['/matches/classic/', 'Classic era', 'NWA, WCW, WWF and ECW'],
    ['/matches/promotion/', 'By promotion', 'Pick a company'], ['/matches/year/', 'By year', 'Pick a year'],
    ['/ppv/', 'PPV and PLE', 'Every big show, full cards'], ['/tapes/', 'The Tape Wall', 'Put one in the VCR'], ['/dream/', 'Dream matches', 'You vote, someone goes home'], ['/pickem/', 'Pick’em', 'Call the winners before the bell'], ['/watch/', 'Watch', 'Official video and where to stream'] ] },
  { id: 'current', label: 'Current', items: [['/now/', 'What’s happening', 'News, dates and results'], ['/now/#soon', 'Coming up', 'Every show, with its date'], ['/current/', 'All current promotions', 'Everyone on one page'], ['/titles/', 'Title history', 'Every champion, every belt']] },
  { id: 'rankings', label: 'Rankings', items: [
    ['/matches/top-rated/', 'Top rated matches', 'Best first'], ['/me-vs-meltzer/', 'Me vs. Meltzer', 'Where the ratings differ'],
    ['/ratings/', 'How we rate', 'What the stars mean'] ] },
  { id: 'wrestlers', label: 'Wrestlers', items: [
    ['/wrestlers/all/', 'A to Z', 'Every profile'], ['/wrestlers/modern/', 'Modern roster', 'Today’s stars'],
    ['/wrestlers/legends/', 'Legends', 'The ones who built it'], ['/wrestlers/factions/', 'Factions', 'Horsemen, nWo and more'], ['/tributes/', 'In memory', 'Those we lost'] ] },
  { id: 'vault', label: 'Vault', items: [
    ['/vault/', 'Classic Vault', 'Start here'],
    ['/vault/jcp-nwa/', 'JCP / NWA', 'Crockett country'], ['/vault/wcw/', 'WCW', 'Clash to Nitro'], ['/vault/wwf/', 'WWF', 'Golden era to Attitude'],
    ['/vault/ecw/', 'ECW', 'The land of extreme'], ['/vault/territories/', 'Territories', 'Memphis, Mid-South and more'],
    ['/vault/events/', 'Events', 'The big cards'], ['/vault/feuds/', 'Feuds', 'The great rivalries'] ] },
  { id: 'forum', label: 'Forum', items: [
    ['/forum/', 'All rooms', 'The forum index'], ['/forum/titles/', 'WRW titles', 'Our belts and who holds them'], ...ROOMS.map((r): [string, string, string] => [`/forum/r/${r.id}/`, r.name, r.note])] },
  { id: 'more', label: 'More', items: ready<[string, string, string]>([
    ['/outlaw/', 'Outlaw Territory', 'Our own league, coming later'], ['/outlaw/roster/', 'Outlaw Territory roster', 'Wanted posters for the whole cast'], ['/outlaw/wall/', 'The wall', 'Outlaws made by our members'], ['/outlaw/shows/', 'The weekly shows', 'Results and game plans'], ['/outlaw/contracts/', 'Contracts', 'Sign wrestlers and build a stable'], ['/outlaw/bank/', 'Last Chance Savings & Loan', 'Save up to sign wrestlers'],
    ['/dna/', 'Territory DNA', 'Then meets now'], ['/on-this-day/', 'On this day', 'Matches from today’s date'],
    ['/promotions/', 'All promotions', 'Past and present'], ['/lists/', 'Lists', 'Ranked and themed'], ['/columns/', 'Columns', 'Longer reads'],
    ['/about/', 'About', 'Who writes this'], ['/join/', 'Join the team', 'Try out with The Ref'], ['/help/', 'Help', 'Ask The Manager'], ['/membership/', 'Membership', 'A seat closer to the ring'], ['/support/', 'Support the site', 'Help keep it running'] ]) },
];

/** Every section: drives the drawer, the jump list and the footer (BLUEPRINT §2). */
export const SECTIONS = [
  { href: '/matches/', label: 'Matches', sub: [
    ['/matches/all/', 'All matches'], ['/matches/top-rated/', 'Top rated'], ['/tapes/', 'The Tape Wall'], ['/dream/', 'Dream matches'], ['/pickem/', 'Pick’em'],
    ['/matches/modern/', 'Modern era'], ['/matches/classic/', 'Classic era'],
    ['/matches/promotion/', 'By promotion'], ['/matches/year/', 'By year'] ] },
  { href: '/ppv/', label: 'PPV and PLE', sub: [
    ['/ppv/in-your-house/', 'In Your House'], ['/ppv/wrestlemania/', 'WrestleMania'], ['/ppv/royal-rumble/', 'Royal Rumble'], ['/ppv/summerslam/', 'SummerSlam'], ['/ppv/survivor-series/', 'Survivor Series'],
    ['/ppv/starrcade/', 'Starrcade'], ['/ppv/halloween-havoc/', 'Halloween Havoc'], ['/ppv/ecw-shows/', 'ECW'], ['/ppv/tokyo-dome/', 'Wrestle Kingdom'], ['/ppv/bound-for-glory/', 'Bound for Glory'], ['/ppv/forbidden-door/', 'Forbidden Door']] },
  { href: '/current/', label: 'Current', sub: [
    ['/now/', 'What’s happening'], ['/now/#soon', 'Coming up'],
    ['/promotions/wwe/', 'WWE'], ['/promotions/nxt/', 'NXT'], ['/promotions/evolve/', 'Evolve'], ['/promotions/aaa/', 'AAA'], ['/promotions/aew/', 'AEW'], ['/promotions/tna/', 'TNA'], ['/promotions/njpw/', 'NJPW'],
    ['/promotions/mlw/', 'MLW'], ['/promotions/hog/', 'House of Glory'], ['/promotions/nwa/', 'NWA'] ] },
  { href: '/forum/', label: 'Forum', sub: [...ROOMS.map((r) => [`/forum/r/${r.id}/`, r.name] as const), ['/forum/titles/', 'WRW titles and ranks'], ['/forum/rules/', 'House rules']] },
  { href: '/outlaw/', label: 'Outlaw Territory', sub: [['/outlaw/roster/', 'The roster'], ['/outlaw/wall/', 'The wall'], ['/outlaw/shows/', 'The shows'], ['/outlaw/tournament/', 'The tournament'], ['/outlaw/contracts/', 'Contracts'], ['/outlaw/bank/', 'The bank'], ...OTW.titles.map((t) => [`/outlaw/${t.slug}/`, t.name] as const)] },
  { href: '/matches/top-rated/', label: 'Rankings', sub: [
    ['/me-vs-meltzer/', 'Me vs. Meltzer'], ['/ratings/', 'How we rate'] ] },
  { href: '/wrestlers/', label: 'Wrestlers', sub: [
    ['/wrestlers/all/', 'A–Z'], ['/wrestlers/modern/', 'Modern roster'],
    ['/wrestlers/legends/', 'Legends'], ['/wrestlers/factions/', 'Factions'], ['/tributes/', 'In memory'] ] },
  { href: '/vault/', label: 'Classic Vault', sub: [
    ['/vault/jcp-nwa/', 'JCP / NWA'], ['/vault/wcw/', 'WCW'], ['/vault/wwf/', 'WWF'], ['/vault/ecw/', 'ECW'],
    ['/vault/territories/', 'Territories'], ['/vault/events/', 'Events'], ['/vault/feuds/', 'Feuds'] ] },
  { href: '/promotions/', label: 'Promotions', sub: [] },
  { href: '/titles/', label: 'Title history', sub: [] },
  { href: '/dna/', label: 'Territory DNA', sub: [] },
  { href: '/me-vs-meltzer/', label: 'Me vs. Meltzer', sub: [] },
  { href: '/on-this-day/', label: 'On this day', sub: [] },
  { href: '/watch/', label: 'Watch', sub: ready([['/watch/starter-paths/', 'Starter paths'], ['/watch/then-and-now/', 'Then & Now'], ['/watch/services/', 'Where to watch']]) },
  { href: '/lists/', label: 'Lists', sub: [] },
  ...(EMPTY.has('/columns/') ? [] : [{ href: '/columns/', label: 'Columns', sub: ready([['/columns/i-was-there/', 'I Was There'], ['/columns/analysis/', 'Analysis']]) }]),
] as const;

export const byDateDesc = (a: Match, b: Match) => b.data.date.valueOf() - a.data.date.valueOf();
export const byRatingDesc = (a: Match, b: Match) =>
  value(b.data.my_rating) - value(a.data.my_rating) ||
  value(b.data.meltzer_rating) - value(a.data.meltzer_rating) ||
  byDateDesc(a, b);

// Best of a year: my rating, then how many critics picked it, then Meltzer.
export const byBest = (a: Match, b: Match) =>
  value(b.data.my_rating) - value(a.data.my_rating) ||
  b.data.picked_by.length - a.data.picked_by.length ||
  byRatingDesc(a, b);

export async function matches() {
  return (await getCollection('matches')).sort(byDateDesc);
}

export const year = (m: Match) => m.data.date.getUTCFullYear();

export const fmtDate = (d: Date) =>
  d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

/** Pick featured first, then fill by a sort; never repeats. */
export function pick(list: Match[], n: number, sort = byDateDesc) {
  const featured = list.filter((m) => m.data.featured);
  const rest = list.filter((m) => !m.data.featured).sort(sort);
  return [...featured.sort(sort), ...rest].slice(0, n);
}
