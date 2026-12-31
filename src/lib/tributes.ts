// The tribute pages: people we lost, and the photos used for them
// (scripts/fetch-tribute-photos.mjs, Wikimedia Commons free licenses only).
import data from '../data/tributes.json';
import photos from '../data/tribute-photos.json';
import type { Photo } from './facts';

export interface Person {
  slug: string; name: string; real: string | null; born: string | null; died: string; age: number | null;
  known: string; text: string[]; focus?: string; alt?: string; sources: [string, string][];
}
export interface RollEntry { name: string; died: string; age: number | null; note: string }
export const people = (data.people as unknown as Person[]).slice().sort((a, b) => b.died.localeCompare(a.died));
export const roll = data.roll as RollEntry[];
const all = photos as Record<string, Photo>;
export const tributePhoto = (id: string): Photo => {
  if (!all[id]) throw new Error(`No tribute photo "${id}": run scripts/fetch-tribute-photos.mjs`);
  return all[id];
};
export const allTributePhotos = () => Object.entries(all).map(([id, photo]) => ({ id, photo }));
/** Wrestlers who have a full tribute page. */
export const FEATURES: Record<string, string> = { 'bray-wyatt': '/tributes/bray-wyatt/', pac: '/tributes/pac/' };
