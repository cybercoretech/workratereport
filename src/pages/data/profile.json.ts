// The matches and faces members can put on their own page. The page, its editor and functions/_lib/profile.ts all read it.
import { getCollection } from 'astro:content';
import { pictureFor } from '../../lib/facts';
export async function GET() {
  const [matches, wrestlers] = await Promise.all([getCollection('matches'), getCollection('wrestlers')]);
  const pic = (id: string) => pictureFor(id)?.src;
  const body = {
    matches: Object.fromEntries(matches.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf()).map((m) => {
      const pics = m.data.wrestlers.map((w) => pic(w.id)).filter(Boolean);
      return [m.id, { title: m.data.title, event: m.data.event, year: m.data.date.getUTCFullYear(), pics: pics.length > 2 ? [pics[0], pics.at(-1)] : pics }];
    })),
    faces: Object.fromEntries(wrestlers.filter((w) => pic(w.id)).sort((a, b) => a.data.name.localeCompare(b.data.name)).map((w) => [w.id, w.data.name])),
  };
  return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json; charset=utf-8' } });
}
