// What's new on the site, for the Discord bot. functions/api/v1/updates.ts serves it at /api/v1/updates.
// Names, links and the "Coming up" rule come from the same places the pages use.
import { getCollection } from 'astro:content';
import CHAMPIONS from '../../data/champions.json';
import HAPPENING from '../../data/happening.json';
import RUMORS from '../../data/rumors.json';
import { getShows } from '../../lib/shows';
import { titleFor } from '../../lib/titles';

const at = (path: string) => `https://workratereport.com${path}`;
export async function GET() {
  const names = new Map((await getCollection('wrestlers')).map((w) => [w.id, w.data.name]));
  const nameOf = (id: string) => { const n = names.get(id); if (!n) throw new Error(`Updates: no wrestler page for "${id}"`); return n; };
  const titles: { title: string; promotion: string; holders: string[]; also?: string[] }[] = CHAMPIONS.titles;
  const body = {
    ok: true,
    application: 'The Workrate Report',
    updatedAt: new Date().toISOString(),
    news: HAPPENING.news.map((n) => ({ ...n, url: at(`/now/${n.id}/`) })),
    results: HAPPENING.results.map((r) => ({ ...r, url: at('/now/#done') })),
    shows: getShows().map((s) => ({ ...s, url: at('/now/#soon') })),
    championships: titles.map((t) => {
      const page = titleFor(t.promotion, t.title);
      return { ...t, champions: [...t.holders.map(nameOf), ...(t.also ?? [])], url: at(page ? `/titles/${page.id}/` : '/titles/') };
    }),
    rumors: RUMORS.rumors.map((r) => ({ ...r, status: 'UNCONFIRMED', url: at('/now/#rumors') })),
  };
  return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json; charset=utf-8' } });
}
