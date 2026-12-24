// Upload your own avatar (a cropped JPEG as the request body).
import { fail, json, type Env } from '../_lib/env';
import { allow, currentMember, now, randomToken } from '../_lib/members';
import { avatarProblem } from '../_lib/jpeg';

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  if (request.headers.get('origin') !== new URL(request.url).origin) return fail(403, 'Bad origin');
  const me = await currentMember(env, request);
  if (!me) return fail(401, 'Sign in first');
  if (request.headers.get('content-type') !== 'image/jpeg') return fail(415, 'Use a JPEG picture');
  if (Number(request.headers.get('content-length') ?? 0) > 100_000) return fail(413, 'That picture is too big');
  if (!(await allow(env, `avatar:${me.id}`, 10, 3600))) return fail(429, 'Too many new pictures. Try again in an hour.');
  const data = new Uint8Array(await request.arrayBuffer()), bad = avatarProblem(data);
  if (bad) return fail(422, bad);
  const token = randomToken(18), avatar = `upload:${token}`;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO member_avatars (member, token, data, created) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(member) DO UPDATE SET token = ?2, data = ?3, created = ?4').bind(me.id, token, data, now()),
    env.DB.prepare('UPDATE members SET avatar = ?2, updated = ?3 WHERE id = ?1').bind(me.id, avatar, now()),
  ]);
  return json({ ok: true, avatar });
};
