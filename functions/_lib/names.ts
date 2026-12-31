// Stops members from passing themselves off as Darkstar, The Ref or the staff.
import type { Env } from './env';
import type { Member } from './members';

// Letters from other alphabets, digits and signs that look like Latin letters.
const LOOKALIKE: Record<string, string> = Object.fromEntries(Object.entries({
  a: 'аαａ4@', b: 'вβ8', c: 'сϲ', d: 'ԁ', e: 'еєε3', h: 'нһ', i: 'іιl1|!ӏ', j: 'ј', k: 'кκ', m: 'м', n: 'ոη', o: 'оο0ө', p: 'рρ', r: 'гᴦ', s: 'ѕ5$', t: 'тτ7+', u: 'υս', v: 'ѵν', w: 'ԝω', x: 'хχ', y: 'уγ', z: '2',
}).flatMap(([to, from]) => [...from].map((c) => [c, to])));

/** A name reduced to what it looks like: "D4rk-Stár" becomes "darkstar". */
export const shape = (name: string) => [...name.normalize('NFKD').toLowerCase()].map((c) => LOOKALIKE[c] ?? c).join('').replace(/[^\p{L}\p{N}]/gu, '');

const INSIDE = ['darkstar', 'workratereport', 'moderator', 'supermod', 'administrator', 'wrwchampion', 'wrwstaff', 'salmarchetti'].map(shape);
const EXACT = ['ref', 'theref', 'thereferee', 'referee', 'bot', 'admin', 'mod', 'mods', 'staff', 'owner', 'founder', 'official', 'support', 'desk', 'wrw', 'workrate', 'meltzer', 'system'].map(shape);

/** The label the site puts after a staff member's name. It comes from the role, never from what they typed. */
export const staffTag = (role?: string | null, character?: unknown) => (character ? undefined : ({ admin: 'Admin', supermod: 'SuperMod', moderator: 'Mod' } as Record<string, string>)[role ?? '']);

const WORDS = new Set(['admin', 'admins', 'mod', 'mods', 'supermod', 'moderator', 'administrator', 'staff', 'founder'].map(shape));
const BOXED = new Set([...WORDS, ...['owner', 'official', 'bot', 'ref', 'referee', 'support', 'system', 'wrw'].map(shape)]);
/** "Bob [Admin]", "Mod Bob", "BobAdmin": a staff word standing on its own, in any kind of brackets, or stuck to either end. */
function labelled(name: string) {
  const s = shape(name), plain = name.normalize('NFKC');
  if (s.startsWith('admin') || s.endsWith('admin')) return true;
  if ([...plain.matchAll(/[^\p{L}\p{N}\s@$!|+_-]([^\p{Ps}\p{Pe}<>]+)/gu)].some(([, w]) => BOXED.has(shape(w)))) return true;
  return plain.split(/[^\p{L}\p{N}@$!|+]+/u).some((w) => WORDS.has(shape(w)));
}
/** The owner's name without a typed label, so it never shows twice. */
export const unlabelled = (name: string) => name.replace(/\s*[[({<]\s*(admin|supermod|mod|founder|owner)\s*[\])}>]\s*/gi, ' ').trim();

/** True when a member may not use this name. The owner may use any. */
export async function impersonates(env: Env, me: Member, name: string) {
  if (me.role === 'admin') return false;
  const s = shape(name);
  if (!s) return false;
  if (INSIDE.some((w) => s.includes(w)) || EXACT.includes(s) || labelled(name) || /^theref(\d|z|s|i)*$/.test(s)) return true;
  const { results } = await env.DB.prepare("SELECT handle, display_name FROM members WHERE role <> 'member' AND id <> ?1").bind(me.id).all<{ handle: string; display_name: string }>();
  return results.some((m) => [m.handle, m.display_name].some((n) => n && shape(n) === s));
}
