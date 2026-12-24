// Serves uploaded avatars. The address changes with every upload.
import type { Env } from '../../_lib/env';
export const onRequestGet: PagesFunction<Env> = async ({ env, params }) => {
  const token = String(params.token);
  const row = /^[\w-]{24}$/.test(token) ? await env.DB.prepare('SELECT data FROM member_avatars WHERE token = ?1').bind(token).first<{ data: ArrayBuffer | number[] }>() : null;
  if (!row) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  return new Response(new Uint8Array(row.data as ArrayBuffer), {
    headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'", 'x-robots-tag': 'noindex' },
  });
};
