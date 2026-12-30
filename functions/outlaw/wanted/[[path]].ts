// A member's poster, at /outlaw/wanted/<id>/. The page is one static shell that
// loads the poster; this puts the wrestler's name in the title, so a shared link says who it is.
import type { Env } from '../../_lib/env';
import { idOf } from '../../_lib/forum';
import { ROW, type Row } from '../../_lib/outlaws';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/&#60;/g, '&lt;').replace(/&#62;/g, '&gt;').replace(/&#38;/g, '&amp;').replace(/&#34;/g, '&quot;');
export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const path = [params.path ?? []].flat(), id = path.length === 1 ? idOf(path[0]) : 0;
  const [page, o] = await Promise.all([env.ASSETS.fetch(new URL('/outlaw/wanted/', request.url)), id ? env.DB.prepare(`${ROW} AND o.id = ?1 AND o.state = 'up'`).bind(id).first<Row>() : null]);
  const headers = new Headers(page.headers);
  for (const h of ['etag', 'content-length']) headers.delete(h);
  headers.set('cache-control', 'no-cache');
  if (!o) return new Response(page.body, { status: 404, headers });
  const title = esc(`Wanted: ${o.name}`), about = esc(`Blackballed by The Office. “${o.why}”`), url = `https://workratereport.com/outlaw/wanted/${id}/`;
  // Functions, so a "$&" in somebody's name is only text.
  const html = (await page.text())
    .replace(/(<title>)[^<]*/, (_, a) => a + title).replace(/(property="og:title" content=")[^"]*/, (_, a) => a + title)
    .replace(/(name="description" content=")[^"]*/, (_, a) => a + about).replace(/(property="og:description" content=")[^"]*/, (_, a) => a + about)
    .replace(/(rel="canonical" href=")[^"]*/, (_, a) => a + url).replace(/(property="og:url" content=")[^"]*/, (_, a) => a + url);
  return new Response(html, { status: 200, headers });
};
