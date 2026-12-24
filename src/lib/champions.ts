// Current champions and where each wrestler works now. Both files are edited by
// hand from the promotions' own sites; "checked" is the day they were read.
import champs from '../data/champions.json';
import now from '../data/now.json';
export interface Title { title: string; promotion: string; holders: string[]; also?: string[]; team?: string; source?: string; note?: string }
export interface Now { at: string | null; text: string }
const all = champs.titles as Title[];
export const checked = champs.checked;
export const titlesHeldBy = (slug: string) => all.filter((t) => t.holders.includes(slug));
export const titlesOf = (promotion: string) => all.filter((t) => t.promotion === promotion);
export const nowFor = (slug: string): Now | null => (now.people as Record<string, Now>)[slug] ?? null;
