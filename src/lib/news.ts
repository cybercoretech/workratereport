// The news file, and who to picture beside each story.
import { getCollection } from 'astro:content';
import data from '../data/happening.json';
import { pictureFor } from './facts';
import { PROMO_COLOR } from './site';

export interface News { id: string; date: string; promotion: string; who?: string; faces?: string[]; headline: string; teaser?: string; text: string; story: string[]; links: string[][]; sources: { name: string; url: string }[] }
export const news = (data as { news: News[] }).news;
const shorts = new Map((await getCollection('promotions')).map((p) => [p.id, p.data.short]));
export const short = (id: string) => shorts.get(id) ?? id.toUpperCase();
/** A spoiler's picture would give it away, so those show the promotion instead. */
export const faces = (n: News) => (n.teaser ? [] : (n.faces ?? [n.who]).flatMap((id) => (id && pictureFor(id)) || []));
export const colorOf = (n: News) => PROMO_COLOR[n.promotion] ?? 'color-mix(in srgb, var(--night), white 32%)';
export const month = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
