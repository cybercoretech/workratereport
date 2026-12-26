// Upload a picture for a post (a JPEG the browser already shrank, as the request
// body). It stays private to its owner until the post is sent.
import { fail, json, type Env } from '../../_lib/env';
import { allow, currentMember, now, randomToken } from '../../_lib/members';
import { pictureProblem } from '../../_lib/jpeg';
import { clearStale, limitsOf } from '../../_lib/pictures';
import { judgePicture, refusedPicture } from '../../_lib/ref';

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  if (request.headers.get('origin') !== new URL(request.url).origin) return fail(403, 'Bad origin');
  const me = await currentMember(env, request);
  if (!me) return fail(401, 'Sign in first');
  if (me.muted_until > now()) return fail(403, 'You can’t add pictures while you’re muted');
  if (request.headers.get('content-type') !== 'image/jpeg') return fail(415, 'Use a JPEG picture');
  if (Number(request.headers.get('content-length') ?? 0) > 700_000) return fail(413, 'That picture is too big');
  const max = await limitsOf(env, me);
  if (!max.pictures) return fail(403, `You can’t add pictures yet. ${max.note}`);
  if (!(await allow(env, `pic:${me.id}`, 20, 86400)) || !(await allow(env, 'pic:all', 300, 86400))) return fail(429, 'Too many new pictures today. Try again tomorrow.');
  const data = new Uint8Array(await request.arrayBuffer()), bad = pictureProblem(data);
  if (bad) return fail(422, bad);
  const call = await judgePicture(env, me, data);
  if (call.do === 'hide') { await refusedPicture(env, me, call); return fail(422, `The Ref can’t allow that picture: ${call.why}`); }
  await clearStale(env);
  const id = randomToken(18), held = call.do === 'flag';
  await env.PICTURES.put(id, data, { httpMetadata: { contentType: 'image/jpeg' } });
  await env.DB.prepare('INSERT INTO forum_pictures (id, member, state, created) VALUES (?1, ?2, ?3, ?4)').bind(id, me.id, held ? 'held' : 'ok', now()).run();
  return json({ ok: true, id, held }, 201);
};
