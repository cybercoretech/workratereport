// Sorting wrestlers by name: a nickname in front ("Macho Man" Randy Savage) doesn't count.
import type { CollectionEntry } from 'astro:content';
type W = CollectionEntry<'wrestlers'>;
const plain = (w: W) => w.data.name.replace(/^"[^"]*"\s*/, '').replace(/"/g, '');
export const byName = (a: W, b: W) => plain(a).localeCompare(plain(b));
export const letterOf = (w: W) => { const c = plain(w).normalize('NFD')[0].toUpperCase(); return /[A-Z]/.test(c) ? c : '0-9'; };
