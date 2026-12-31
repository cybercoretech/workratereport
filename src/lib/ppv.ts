// The big shows and their full cards: src/data/ppv.json. A bout is [who, what for, time, 'dark' | 'pre' | ''].
import data from '../data/ppv.json';
import type { Match } from './site';

export type Bout = [who: string, stip: string, time: string, when: string];
export interface Show { id: string; series: string; name: string; date: string; dates?: string[]; no?: number; venue: string; city: string; attendance?: string; nights: Bout[][] }
export interface Series { id: string; name: string; promotion: string; by: string; years: string; note: string }
export const { series, shows } = data as unknown as { series: Series[]; shows: Show[] };

export const showsOf = (id: string) => shows.filter((s) => s.series === id);
export const showUrl = (s: Show) => `/ppv/${s.series}/${s.id}/`;
/** "In Your House 16: Canadian Stampede" is just "Canadian Stampede" where the series is already named. */
export const shortName = (s: Show) => s.name.replace(/^In Your House \d+: |: In Your House$/, '');
export const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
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
