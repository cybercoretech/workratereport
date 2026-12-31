// What a wrestler is made of: the look, the size, the finisher and the skills.
// Everybody gets the same points. Nothing here knows who is asking, so nothing can be bought.
import LOOKS from '../../src/data/otw-look.json';
import OTW from '../../src/data/otw.json';
import { line } from './forum';

export const POINTS = 25, LOWEST = 1, HIGHEST = 10;
export const SKILLS: Record<string, [string, string]> = { power: ['Power', 'Lifting, slamming, breaking things'], speed: ['Speed', 'Off the ropes and off the top'], tech: ['Technique', 'Holds, counters and the clever way out'], tough: ['Toughness', 'Getting up again'], talk: ['Talking', 'The crowd, the microphone, the other one’s nerves'] };
/** Where each style starts. */
export const STARTS: Record<string, Record<string, number>> = {
  brawler: { power: 6, speed: 4, tech: 3, tough: 8, talk: 4 }, flyer: { power: 3, speed: 9, tech: 5, tough: 4, talk: 4 }, tech: { power: 4, speed: 5, tech: 9, tough: 4, talk: 3 },
  power: { power: 9, speed: 2, tech: 3, tough: 8, talk: 3 }, showman: { power: 4, speed: 5, tech: 4, tough: 3, talk: 9 }, wild: { power: 5, speed: 6, tech: 3, tough: 7, talk: 4 },
};
export const MOVES: Record<string, string> = { slam: 'Big slam', hold: 'Submission hold', top: 'Off the top rope', shot: 'One big shot', driver: 'Headfirst driver', pin: 'Sneaky pin' };
export const TERRITORIES: Record<string, string> = Object.fromEntries(OTW.titles.filter((t) => t.territory).map((t) => [t.slug, t.name.replace(/ Title$/, '')]));
export const SHORT = 58, TALL = 88, LIGHT = 100, HEAVY = 500, ENTRANCE = 100;

export interface Sheet { look: Record<string, string>; height: number; weight: number; finisher: string; move: string; entrance: string; territory: string; skills: Record<string, number> }
/** Every choice in a look, and the ids it can be. */
const CHOICES: Record<string, string[]> = {
  ...Object.fromEntries(Object.entries(LOOKS.parts).map(([k, list]) => [k, list.map(([id]) => id)])),
  ...Object.fromEntries(Object.entries(LOOKS.tints).map(([k, set]) => [k, LOOKS.colors[set as keyof typeof LOOKS.colors].map(([id]) => id)])),
};
const whole = (v: unknown, low: number, high: number): v is number => Number.isInteger(v) && (v as number) >= low && (v as number) <= high;
/** The object, when it has exactly these keys and each value passes. */
function exactly<T>(v: unknown, keys: string[], ok: (key: string, value: unknown) => boolean): Record<string, T> | null {
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).length !== keys.length) return null;
  const o = v as Record<string, unknown>;
  return keys.every((k) => Object.hasOwn(o, k) && ok(k, o[k])) ? Object.fromEntries(keys.map((k) => [k, o[k] as T])) : null;
}
/** The wrestler's sheet, or what's wrong with it. */
export function readSheet(b: Record<string, unknown>, say: string): Sheet | string {
  const look = exactly<string>(b.look, Object.keys(CHOICES), (k, v) => CHOICES[k].includes(v as string));
  if (!look) return 'Something’s off with the look. Pick each part again.';
  if (say === 'she' && look.gear === 'none') return 'Pick some gear for her to wrestle in';
  if (!whole(b.height, SHORT, TALL) || !whole(b.weight, LIGHT, HEAVY)) return `Pick a height, and a weight from ${LIGHT} to ${HEAVY} pounds`;
  const finisher = line(b.finisher, 2, 32), entrance = b.entrance === '' || b.entrance === undefined ? '' : line(b.entrance, 2, ENTRANCE);
  if (!finisher) return 'Name your finisher, 2 to 32 letters';
  if (typeof b.move !== 'string' || !Object.hasOwn(MOVES, b.move)) return 'Say what kind of move your finisher is';
  if (entrance === null) return `Keep the entrance under ${ENTRANCE} letters`;
  if (typeof b.territory !== 'string' || !Object.hasOwn(TERRITORIES, b.territory)) return 'Pick a home territory';
  const skills = exactly<number>(b.skills, Object.keys(SKILLS), (_, v) => whole(v, LOWEST, HIGHEST));
  if (!skills || Object.values(skills).reduce((a, n) => a + n, 0) !== POINTS) return `Use all ${POINTS} skill points, no more and no less`;
  return { look, height: b.height, weight: b.weight, finisher, move: b.move, entrance, territory: b.territory, skills };
}
export const tall = (inches: number) => `${Math.floor(inches / 12)} feet${inches % 12 ? ` ${inches % 12}` : ''}`;
/** What's in the database, or null for a poster made before there was a sheet. */
export const parsed = <T>(s: unknown): T | null => (typeof s === 'string' && s ? JSON.parse(s) as T : null);
