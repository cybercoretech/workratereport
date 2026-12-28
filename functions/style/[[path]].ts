// The style page (src/pages/style/index.astro) is for the owner. Everyone else,
// staff included, gets the site's normal "not found" page, and so does the owner
// if the member list can't be read. It holds no secrets; it just isn't for visitors.
import type { Env } from '../_lib/env';
import { signedIn } from '../_lib/members';

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  const me = await signedIn(env, request).catch(() => null);
  if (me?.role !== 'admin' || request.method !== 'GET') return env.ASSETS.fetch(new URL('/style-not-found', request.url));
  const page = await env.ASSETS.fetch(new URL('/style/', request.url)), headers = new Headers(page.headers);
  headers.set('cache-control', 'private, no-store');
  headers.set('x-robots-tag', 'noindex, nofollow');
  return new Response(page.body, { status: page.status, headers });
};
