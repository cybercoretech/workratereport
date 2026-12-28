// Sorting wrestlers by name: a nickname in front ("Macho Man" Randy Savage) doesn't count.
import type { CollectionEntry } from 'astro:content';
type W = CollectionEntry<'wrestlers'>;
export const plainName = (n: string) => n.replace(/^"[^"]*"\s*/, '').replace(/"/g, '');
export const letterFor = (n: string) => { const c = plainName(n).normalize('NFD')[0].toUpperCase(); return /[A-Z]/.test(c) ? c : '0-9'; };
const plain = (w: W) => plainName(w.data.name);
export const byName = (a: W, b: W) => plain(a).localeCompare(plain(b));
export const letterOf = (w: W) => letterFor(w.data.name);
