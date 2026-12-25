// The action log, newest first. The SuperMod sees everything except what the owner did.
import { json, type Env } from '../../_lib/env';
import { currentMember } from '../../_lib/members';
import { pageOf } from '../../_lib/forum';
import { staffOnly } from '../../_lib/staff';

const SIZE = 50;
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request), no = staffOnly(me, 2);
  if (no) return no;
  const page = pageOf(request.url);
  const { results } = await env.DB.prepare(`SELECT l.id, l.action, l.post, l.thread, l.detail, l.created, a.handle AS actor, b.handle AS about
    FROM staff_log l LEFT JOIN members a ON a.id = l.actor LEFT JOIN members b ON b.id = l.about
    ${me!.role === 'admin' ? '' : "WHERE a.role IS NULL OR a.role <> 'admin'"} ORDER BY l.id DESC LIMIT ${SIZE + 1} OFFSET ${(page - 1) * SIZE}`).all();
  return json({ ok: true, page, more: results.length > SIZE, entries: results.slice(0, SIZE) });
};
