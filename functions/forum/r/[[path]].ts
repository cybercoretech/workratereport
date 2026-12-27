// /forum/r/<room>/ for rooms added or changed on the site. The first eight have
// built pages; any other room borrows Main Event's page with its own words, so
// links and search engines get the right name before forum.js runs.
import type { Env } from '../../_lib/env';
import BUILT from '../../_lib/rooms.json';
import { roomOf } from '../../_lib/rooms';
import { SITE } from '../../_lib/topic';

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const id = Array.isArray(params.path) ? params.path[0] : params.path, asIs = () => env.ASSETS.fetch(request);
  const room = await roomOf(env, id).catch(() => null), built = BUILT.find((r) => r.id === id);
  if (!room || !['open', 'closed'].includes(room.state)) return asIs();
  if (built && room.state === 'open' && built.name === room.name && built.note === room.note) return asIs();
  const url = new URL(request.url), path = `/forum/r/${room.id}/`;
  if (url.pathname !== path) return Response.redirect(new URL(path + url.search, url).href, 308);
  const page = await env.ASSETS.fetch(new URL(`/forum/r/${built ? room.id : 'main-event'}/`, url));
  const title = `${room.name} forum · The Workrate Report`, about = `${room.note}. A room in The Workrate Report forum.`;
  const set = (attr: string, value: string) => ({ element: (e: Element) => { e.setAttribute(attr, value); } }), words = (value: string) => ({ element: (e: Element) => { e.setInnerContent(value); } });
  const out = new HTMLRewriter()
    .on('title', words(title)).on('meta[property="og:title"], meta[name="twitter:title"]', set('content', title))
    .on('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]', set('content', about))
    .on('meta[property="og:url"]', set('content', SITE + path)).on('link[rel="canonical"]', set('href', SITE + path))
    .on('.crumbs [aria-current]', words(room.name)).on('.f-top h1', words(room.name)).on('.f-top p', words(`${room.note}.`)).on('.f-top a.btn', built ? {} : set('href', `/forum/new/?room=${room.id}`))
    // Its breadcrumb data still names the page it came from.
    .on('script[type="application/ld+json"]', { element: (e) => { e.remove(); } })
    .on('[data-forum="room"]', built ? {} : { element: (e) => { e.setAttribute('data-room', room.id); e.setAttribute('data-empty', `It’s quiet in here. <a href="/forum/new/?room=${room.id}">Start the first topic</a>.`); } });
  if (room.state === 'closed') out.on('head', { element: (e) => { e.append('<meta name="robots" content="noindex">', { html: true }); } });
  return out.transform(new Response(page.body, { status: page.status, headers: page.headers }));
};
