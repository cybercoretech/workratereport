// Serves a picture from a post. Everyone sees it while its post is up; before
// that, or once the post is hidden, only its owner and the staff do.
import type { Env } from '../../_lib/env';
import { currentMember } from '../../_lib/members';
import { isMod } from '../../_lib/staff';

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const id = String(params.token), gone = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const p = /^[\w-]{24}$/.test(id) ? await env.DB.prepare(`SELECT c.member, (c.state = 'ok' AND p.state = 'ok' AND t.hidden = 0) AS up FROM forum_pictures c
    LEFT JOIN forum_posts p ON p.id = c.post LEFT JOIN forum_threads t ON t.id = p.thread WHERE c.id = ?1`).bind(id).first<{ member: string; up: number | null }>() : null;
  if (!p) return gone();
  if (!p.up) {
    const me = await currentMember(env, request);
    if (!me || (me.id !== p.member && !isMod(me))) return gone();
  }
  const file = await env.PICTURES.get(id);
  if (!file) return gone();
  return new Response(file.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': p.up ? 'public, max-age=300' : 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'", 'x-robots-tag': 'noindex' } });
};
