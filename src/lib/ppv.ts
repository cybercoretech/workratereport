// The big shows and their full cards: src/data/ppv.json. A bout is [who, what for, time, 'dark' | 'pre' | ''].
import data from '../data/ppv.json';
import stories from '../data/ppv-notes.json';
import type { Match } from './site';

export type Bout = [who: string, stip: string, time: string, when: string];
export interface Show { id: string; series: string; name: string; date: string; dates?: string[]; no?: number; venue: string; city: string; attendance?: string; nights: Bout[][]; /** One a night, for a tour. */ places?: string[]; crowds?: string[]; about?: string }
/** The longer write-up of one show. `bouts` goes by the match's place on the card, counting every night from 0. */
export interface Story { hook: string; buys: string; call: string; tagline?: string; before: string[]; bouts: Record<string, string>; after: string[]; know: string[] }
export interface Series { id: string; name: string; promotion: string; by: string; years: string; note: string }
export const { series, shows } = data as unknown as { series: Series[]; shows: Show[] };

export const showsOf = (id: string) => shows.filter((s) => s.series === id);
export const storyOf = (s: Show) => (stories as unknown as Record<string, Story>)[s.id];
export const showUrl = (s: Show) => `/ppv/${s.series}/${s.id}/`;
/** "In Your House 16: Canadian Stampede" is just "Canadian Stampede" where the series is already named. */
export const shortName = (s: Show) => s.name.replace(/^In Your House \d+: |: In Your House$/, '');
export const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
/** One day, or first and last for a tour. */
export const when = (s: Show) => s.places ? `${day(s.dates![0]!)} to ${day(s.dates!.at(-1)!)}` : day(s.date);
/** The last match of each night that people at home saw. */
export const mains = (s: Show) => s.nights.map((n) => n.filter((b) => !b[3]).at(-1) ?? n.at(-1)!);
/** "A defeated B" in two parts, so the winner can stand out. */
export const result = (who: string) => { const i = who.indexOf(' defeated '); return i < 0 ? ['', who] : [who.slice(0, i), who.slice(i)]; };

const plain = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
let found: Map<string, { show: Show; bout: Bout }> | undefined;
/** Finds the site's own match pages on the cards: same day, and the same names on both sides. */
function link(all: Match[]) {
  if (found) return found;
  found = new Map();
  const byDay = new Map<string, Match[]>();
  for (const m of all) { const d = m.data.date.toISOString().slice(0, 10); byDay.set(d, [...(byDay.get(d) ?? []), m]); }
  for (const show of shows) for (const m of (show.dates ?? [show.date]).flatMap((d) => byDay.get(d) ?? [])) {
    const names = m.data.title.split(/ vs\.? | and |, | & /).map(plain).filter(Boolean);
    const scored = show.nights.flat().map((bout) => ({ bout, n: names.filter((x) => ` ${plain(bout[0])} `.includes(` ${x} `)).length }));
    const best = scored.sort((a, b) => b.n - a.n)[0];
    if (best && best.n >= 2 && best.n >= names.length * .6) found.set(m.id, { show, bout: best.bout });
  }
  return found;
}
export const showOf = (id: string, all: Match[]) => link(all).get(id)?.show;
export const matchFor = (bout: Bout, all: Match[]) => [...link(all)].find(([, x]) => x.bout === bout)?.[0];
