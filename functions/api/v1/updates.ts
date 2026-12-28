// The public feed of what's new, read by the Discord bot. The site builds it: src/pages/data/updates.json.ts.
import { fail, json, type Env } from '../../_lib/env';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const res = await env.ASSETS.fetch(new URL('/data/updates.json', request.url));
  if (!res.ok) return fail(503, 'The updates aren’t available right now.');
  return json(await res.json(), 200, { 'cache-control': 'public, max-age=300, s-maxage=300', 'access-control-allow-origin': '*' });
};
