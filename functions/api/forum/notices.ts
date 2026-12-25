// POST { id }: the member has read a message from the staff.
import { json, type Env } from '../../_lib/env';
import { now } from '../../_lib/members';
import { idOf, writer } from '../../_lib/forum';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  await env.DB.prepare('UPDATE member_notices SET seen = ?3 WHERE id = ?1 AND member = ?2 AND seen IS NULL').bind(idOf(w.body.id), w.me.id, now()).run();
  return json({ ok: true });
};
