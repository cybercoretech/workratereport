// Title histories: facts read from Wikipedia's tables by scripts/fetch_title_history.py,
// the list of titles in src/data/title-picks.json and pictures of the real belts
// (src/data/title-belts.json says who owns each one and where it came from).
import { getCollection } from 'astro:content';
import picks from '../data/title-picks.json';
import history from '../data/title-history.json';
import belts from '../data/title-belts.json';
import photos from '../data/title-photos.json';
import { checked } from './champions';
import { pictureFor, type Photo } from './facts';

export interface TitlePick { id: string; promotion: string; name: string; page: string; kind: string; plate: string; current?: string; retired?: boolean; note?: string }
export interface Reign { no: number | null; champion: string; date: string; reign?: number | null; event?: string | null; place?: string | null; days?: number | null }
export interface Piece { text: string; id?: string }

export const titles = picks as TitlePick[];
const all = history as Record<string, { page: string; reigns: Reign[] }>;
export const VACANT = 'Vacant';
/** A picture of the real belt. `license` is only set when the picture is free to use. */
export interface Belt { owner: string; file: string; source: string; image?: string; license?: string; license_url?: string | null; credit?: string }
export const beltOf = (id: string) => (belts as Record<string, Belt>)[id] as Belt | undefined;
export const beltSrc = (id: string) => (beltOf(id) ? `/titles/${id}.webp` : null);
export const allBelts = titles.flatMap((t) => { const belt = beltOf(t.id); return belt ? [{ t, belt }] : []; });
export const wikiUrl = (t: TitlePick) => `https://en.wikipedia.org/wiki/${encodeURIComponent(all[t.id].page.replaceAll(' ', '_'))}`;
export const titleFor = (promotion: string, current: string) => titles.find((t) => t.promotion === promotion && t.current === current);
export const titlesIn = (promotion: string) => titles.filter((t) => t.promotion === promotion);

export type TitlePhoto = Photo & { title: string; alt: string };
export const titlePhotos = Object.values(photos) as TitlePhoto[];
export const photosOf = (id: string) => titlePhotos.filter((p) => p.title === id);

const full = (d: string) => d.length === 10;
const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** Every reign in order. A missing length is counted from the dates when both are known. */
export function reignsOf(id: string) {
  const retired = titles.find((t) => t.id === id)?.retired;
  const rows = all[id].reigns;
  return rows.map((r, i) => {
    const next = rows[i + 1];
    const now = !next && !retired && r.champion !== VACANT;
    const days = now ? (full(r.date) ? between(r.date, checked) : null) : r.days ?? (next && full(r.date) && full(next.date) ? between(r.date, next.date) : null);
    return { ...r, now, days, vacant: r.champion === VACANT };
  });
}
export type FullReign = ReturnType<typeof reignsOf>[number];

/** The people in a champion's name: a team is counted by its members, whatever it was called. */
const SPLIT = /(\s*[(),/]\s*|\s+(?:and|&)\s+)/;
const people = (champion: string) => (champion.match(/\(([^)]*)\)\s*$/)?.[1] ?? champion).split(SPLIT).filter((_, i) => i % 2 === 0).map((s) => s.replace(/^and /, '').trim()).filter(Boolean);
const who = (r: Reign) => people(r.champion).map((n) => profile(n, r.date) ?? n.replace(/"/g, '').toLowerCase()).sort().join('|');
/** Reigns the promotion itself does not count have no number (unless the list numbers none). */
const counted = <T extends Reign>(list: T[]) => { const real = list.filter((r) => r.champion !== VACANT); return real.some((r) => r.no != null) ? real.filter((r) => r.no != null) : real; };

export function recordsOf(id: string) {
  const reigns = reignsOf(id).filter((r) => !r.vacant);
  const counts = new Map<string, { champion: string; n: number }>();
  for (const r of counted(reigns)) {
    const c = counts.get(who(r));
    counts.set(who(r), { champion: r.champion, n: (c?.n ?? 0) + 1 });
  }
  const top = Math.max(...[...counts.values()].map((c) => c.n));
  const timed = reigns.filter((r) => r.days !== null);
  const longest = timed.length > reigns.length / 2 ? timed.reduce((a, b) => (b.days! > a.days! ? b : a)) : null;
  return { total: [...counts.values()].reduce((a, c) => a + c.n, 0), champions: counts.size, first: reigns[0], longest, top, most: [...counts.values()].filter((c) => c.n === top) };
}

/** The champion today, or null when the title is vacant or retired. */
export const holderOf = (t: TitlePick) => { const last = reignsOf(t.id).at(-1)!; return last.now ? last : null; };

// Names our profiles go by in the record books. Only names used by one person
// go here; [name, profile, last year] limits a name that a relative used later.
const ALIAS: [string, string, number?][] = [
  ['A.J. Styles', 'aj-styles'], ['Adam Page', 'hangman-adam-page'], ['Alexander Hammerstone', 'alex-hammerstone'], ['Alundra Blayze', 'madusa'], ['Big Van Vader', 'vader'], ['Bradshaw', 'jbl'], ['John Bradshaw Layfield', 'jbl'],
  ['Britt Baker', 'britt-baker'], ['Broken Matt', 'matt-hardy'], ['Brother Nero', 'jeff-hardy'], ['Cactus Jack', 'mick-foley'], ['Mankind', 'mick-foley'], ['Dude Love', 'mick-foley'], ['Charlotte', 'charlotte-flair'], ['Christian Cage', 'christian'],
  ['Curt Hennig', 'curt-hennig'], ['Mr. Perfect', 'curt-hennig'], ['Daniel Bryan', 'bryan-danielson'], ['Dean Ambrose', 'jon-moxley'], ['Diesel', 'kevin-nash'], ['Drew Galloway', 'drew-mcintyre'], ['Hollywood Hogan', 'hulk-hogan'], ['Hollywood Hulk Hogan', 'hulk-hogan'], ['Hunter Hearst Helmsley', 'triple-h'],
  ['Io Shirai', 'iyo-sky'], ['Jake Roberts', 'jake-roberts'], ['Jerry Lawler', 'jerry-lawler'], ['Jushin Liger', 'jushin-thunder-liger'], ['Jyushin Thunder Liger', 'jushin-thunder-liger'], ['Kevin Steen', 'kevin-owens'], ['Kofi', 'kofi-kingston'],
  ['Luke Gallows', 'doc-gallows'], ['Magnum T. A.', 'magnum-ta'], ['Magnum TA', 'magnum-ta'], ['Masha', 'masha-slamovich'], ['Maxwell Jacob Friedman', 'mjf'], ['Michael Hayes', 'michael-hayes'], ['Michael P.S. Hayes', 'michael-hayes'], ['Fénix', 'rey-fenix'], ['Penta El Zero M', 'penta'], ['Penta El Zero Miedo', 'penta'], ['Pentagon Jr.', 'penta'], ['Pentagón Jr.', 'penta'], ['Prince Devitt', 'finn-balor'], ['Punishment Martinez', 'damian-priest'], ['Randy Savage', 'randy-savage'], ['Razor Ramon', 'scott-hall'],
  ['Rey Misterio Jr.', 'rey-mysterio'], ['Rey Mysterio Jr.', 'rey-mysterio'], ['Rick Rude', 'rick-rude'], ['Ravishing Rick Rude', 'rick-rude'], ['Road Warrior Animal', 'road-warrior-animal'], ['Road Warrior Hawk', 'road-warrior-hawk'], ['Animal', 'road-warrior-animal'], ['Hawk', 'road-warrior-hawk'], ['Rocky Maivia', 'the-rock'],
  ['Roddy Piper', 'roddy-piper'], ['Ron Garvin', 'ronnie-garvin'], ['Ronnie Garvin', 'ronnie-garvin'], ['Sasha Banks', 'mercedes-mone'], ['Sensational Sherri', 'sherri-martel'], ['Shane Strickland', 'swerve-strickland'], ['Shotzi', 'shotzi'], ['Shotzi Blackheart', 'shotzi'], ['Sid Justice', 'sid'], ['Sid Vicious', 'sid'], ['Sycho Sid', 'sid'],
  ['Silas Mason', 'silas-mason'], ['Steve Austin', 'steve-austin'], ['Stone Cold Steve Austin', 'steve-austin'], ['Steve Williams', 'steve-williams'], ['Dr. Death Steve Williams', 'steve-williams'], ['Tazmaniac', 'taz'], ['The Tazmaniac', 'taz'], ['Tazz', 'taz'], ['Ted DiBiase', 'ted-dibiase', 1999],
  ['The Giant', 'big-show'], ['The Great Muta', 'keiji-mutoh'], ['Keiji Muto', 'keiji-mutoh'], ['Keiji Mutoh', 'keiji-mutoh'], ['The Ultimate Warrior', 'ultimate-warrior'], ['Ultimate Warrior', 'ultimate-warrior'], ['Tyler Black', 'seth-rollins'], ['Walter', 'gunther'], ['Xavier Woods', 'austin-creed'],
];
// More than one person has worked under this name, so it is never linked.
const SHARED = new Set(['La Parka']);
const index = new Map<string, { id: string; until: number }>();
for (const w of await getCollection('wrestlers')) if (!SHARED.has(w.data.name)) index.set(w.data.name.replace(/"/g, '').toLowerCase(), { id: w.id, until: 9999 });
for (const [name, id, until] of ALIAS) index.set(name.toLowerCase(), { id, until: until ?? 9999 });
const profile = (name: string, date: string) => { const hit = index.get(name.replace(/"/g, '').toLowerCase()); return hit && Number(date.slice(0, 4)) <= hit.until ? hit.id : undefined; };

/** A champion's name in pieces, with a profile link on every exact match. */
export function pieces(champion: string, date: string): Piece[] {
  const whole = profile(champion, date);
  if (whole) return [{ text: champion, id: whole }];
  return champion.split(SPLIT).filter(Boolean).flatMap((s) => {
    const m = s.match(/^(and )(.+)$/);
    return (m ? [m[1], m[2]] : [s]).map((text) => ({ text, id: profile(text, date) }));
  });
}

/** Photos of the people in a champion's name, for those with a profile. */
export const facesOf = (champion: string, date: string) => pieces(champion, date).flatMap((p) => (p.id && pictureFor(p.id)) || []);

/** Every title a wrestler has held here, most reigns first. */
export function titlesWonBy(id: string) {
  return titles.map((t) => {
    const won = counted(reignsOf(t.id)).filter((r) => pieces(r.champion, r.date).some((p) => p.id === id));
    return { t, n: won.length, first: won[0]?.date.slice(0, 4), last: won.at(-1)?.date.slice(0, 4), now: won.some((r) => r.now) };
  }).filter((x) => x.n > 0).sort((a, b) => Number(b.now) - Number(a.now) || b.n - a.n || b.last!.localeCompare(a.last!));
}
