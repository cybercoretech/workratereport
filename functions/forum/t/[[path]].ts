// /forum/t/<id>/ serves the static thread page with the thread's own title,
// so shared links and browser tabs name it. forum.js loads the posts.
import type { Env } from '../../_lib/env';
import { idOf } from '../../_lib/forum';

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const id = idOf(Array.isArray(params.path) ? params.path[0] : params.path);
  const shell = await env.ASSETS.fetch(new URL('/forum/t/', request.url));
  const t = id ? await env.DB.prepare('SELECT title, spoiler FROM forum_threads WHERE id = ?1 AND hidden = 0').bind(id).first<{ title: string; spoiler: number }>().catch(() => null) : null;
  if (!t) return new Response(shell.body, { status: 404, headers: { ...Object.fromEntries(shell.headers), 'x-robots-tag': 'noindex' } });
  const name = `${t.title} · The Workrate Report forum`;
  return new HTMLRewriter()
    .on('title', { element: (e) => { e.setInnerContent(name); } })
    .on('meta[property="og:title"], meta[name="twitter:title"]', { element: (e) => { e.setAttribute('content', name); } })
    .on('meta[property="og:url"]', { element: (e) => { e.setAttribute('content', new URL(`/forum/t/${id}/`, request.url).href); } })
    .on('link[rel="canonical"]', { element: (e) => { e.setAttribute('href', new URL(`/forum/t/${id}/`, request.url).href); } })
    .transform(new Response(shell.body, { status: 200, headers: shell.headers }));
};
