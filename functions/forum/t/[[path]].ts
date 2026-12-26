// /forum/t/<id>/ serves the static topic page with the topic's own title,
// description and words, so shared links, browser tabs and search engines get
// the real thing. forum.js then draws the full topic over it.
import type { Env } from '../../_lib/env';
import { BY_REF, PAGE, idOf } from '../../_lib/forum';
import { SITE, topicBody, topicHead, type Topic, type TopicPost } from '../../_lib/topic';

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const id = idOf(Array.isArray(params.path) ? params.path[0] : params.path);
  const shell = await env.ASSETS.fetch(new URL('/forum/t/', request.url));
  const t = id ? await env.DB.prepare('SELECT id, title, spoiler FROM forum_threads WHERE id = ?1 AND hidden = 0').bind(id).first<Topic>().catch(() => null) : null;
  if (!t) return new Response(shell.body, { status: 404, headers: { ...Object.fromEntries(shell.headers), 'x-robots-tag': 'noindex' } });
  const { results: posts } = await env.DB.prepare(`SELECT p.id, p.body, p.created, m.handle, COALESCE(NULLIF(m.display_name, ''), m.handle, CASE WHEN ${BY_REF} THEN 'The Ref' END) AS name
    FROM forum_posts p LEFT JOIN members m ON m.id = p.author WHERE p.thread = ?1 AND p.state = 'ok' ORDER BY p.id LIMIT ${PAGE}`).bind(id).all<TopicPost>().catch(() => ({ results: [] as TopicPost[] }));
  const name = `${t.title} · The Workrate Report forum`, url = `${SITE}/forum/t/${id}/`, head = topicHead(t, posts);
  const set = (attr: string, value: string) => ({ element: (e: Element) => { e.setAttribute(attr, value); } });
  return new HTMLRewriter()
    .on('title', { element: (e) => { e.setInnerContent(name); } })
    .on('meta[property="og:title"], meta[name="twitter:title"]', set('content', name))
    .on('meta[name="description"], meta[property="og:description"]', set('content', head.text))
    .on('meta[property="og:url"]', set('content', url))
    .on('link[rel="canonical"]', set('href', url))
    .on('head', { element: (e) => { e.append(`<script type="application/ld+json">${head.data}</script>`, { html: true }); } })
    .on('[data-forum="thread"]', { element: (e) => { e.setInnerContent(topicBody(t, posts), { html: true }); } })
    .transform(new Response(shell.body, { status: 200, headers: shell.headers }));
};
