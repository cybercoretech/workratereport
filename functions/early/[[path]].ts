// /early/<era>/: a new era page, for Front Row members until the day in src/data/early.json and for everyone after it.
// Everyone else goes to /eras/<era>/, which says when it opens.
import EARLY from '../../src/data/early.json';
import type { Env } from '../_lib/env';
import { currentMember } from '../_lib/members';
import { frontRow } from '../_lib/membership';

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const era = String([params.path].flat()[0] ?? ''), list: Record<string, string> = env.EARLY ?? EARLY;
  const to = (path: string) => new Response(null, { status: 302, headers: { location: path, 'cache-control': 'private, no-store' } });
  if (!Object.hasOwn(list, era)) return to('/about/');
  if (Date.now() < Date.parse(list[era])) {
    const me = await currentMember(env, request);
    if (!me || !(await frontRow(env, me))) return to(`/eras/${era}/#need-seat`);
  }
  const page = await env.ASSETS.fetch(new URL(`/early/${era}/`, request.url)), headers = new Headers(page.headers);
  headers.set('cache-control', 'private, no-store');
  return new Response(page.body, { status: page.status, headers });
};
