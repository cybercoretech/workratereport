// Names and links for the Ctrl K jump list (public/js/menu.js).
// g = kind, n = name, a = other name to match, u = link, top = shown before typing.
import { getCollection } from 'astro:content';
import { shows, showUrl } from '../../lib/ppv';
import { CURRENT, SECTIONS, matches, year } from '../../lib/site';

interface Entry { g: string; n: string; a?: string; u: string; top?: true }

export async function GET() {
  const promotions = (await getCollection('promotions')).sort((a, b) => a.data.order - b.data.order);
  const wrestlers = (await getCollection('wrestlers')).sort((a, b) => a.data.name.localeCompare(b.data.name));
  const isCurrent = (id: string) => (CURRENT as readonly string[]).includes(id);
  const pages = new Map<string, Entry>();
  for (const s of SECTIONS) {
    if (!pages.has(s.href)) pages.set(s.href, { g: 'Page', n: s.label, u: s.href, top: true });
    if (s.href === '/current/') continue; // its sub-pages are the promotions below
    for (const [u, label] of s.sub) if (!pages.has(u)) pages.set(u, { g: s.label, n: label, u });
  }
  const items: Entry[] = [
    ...pages.values(),
    ...promotions.map((p): Entry => ({ g: isCurrent(p.id) ? 'Current' : 'Promotion', n: p.data.name, a: p.data.short, u: `/promotions/${p.id}/` })),
    ...wrestlers.map((w): Entry => ({ g: 'Wrestler', n: w.data.name, u: `/wrestlers/${w.id}/` })),
    ...shows.map((s): Entry => ({ g: 'Show', n: s.name, a: `${s.date.slice(0, 4)} ${s.city}`, u: showUrl(s) })),
    ...(await matches()).map((m): Entry => ({ g: 'Match', n: m.data.title, a: `${m.data.event} ${year(m)}`, u: `/matches/${m.id}/` })),
  ];
  return new Response(JSON.stringify(items), { headers: { 'content-type': 'application/json; charset=utf-8' } });
}
