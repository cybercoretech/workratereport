// The forum's part of the sitemap: every open topic and its last reply.
import type { Env } from './_lib/env';
import { SITE } from './_lib/topic';
import { openRooms } from './_lib/rooms';
import BUILT from './_lib/rooms.json';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const { results } = await env.DB.prepare('SELECT id, last_post FROM forum_threads WHERE hidden = 0 ORDER BY last_post DESC LIMIT 10000').all<{ id: number; last_post: number }>();
  // The first eight rooms are in the site's own sitemap.
  const added = (await openRooms(env)).filter((r) => !BUILT.some((b) => b.id === r.id));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${added.map((r) => `<url><loc>${SITE}/forum/r/${r.id}/</loc></url>`).join('')}${results.map((t) => `<url><loc>${SITE}/forum/t/${t.id}/</loc><lastmod>${new Date(t.last_post * 1000).toISOString()}</lastmod></url>`).join('')}</urlset>`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=900' } });
};
