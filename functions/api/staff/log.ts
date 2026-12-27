// The action log, newest first. The SuperMod sees everything except what the owner did.
import { json, type Env } from '../../_lib/env';
import { currentMember } from '../../_lib/members';
import { pageOf } from '../../_lib/forum';
import { staffOnly } from '../../_lib/staff';

const SIZE = 50;
/** What takes an action back, while nothing newer has already changed the same thing. */
const LATER = (by: string, ...actions: string[]) => `NOT EXISTS (SELECT 1 FROM staff_log x WHERE x.${by} = l.${by} AND x.id > l.id AND x.action IN (${actions.map((a) => `'${a}'`).join(', ')}))`;
const UNDO = `CASE WHEN l.action = 'warn' AND ${LATER('about', 'warn', 'unwarn')} THEN 'unwarn' WHEN l.action = 'mute' AND ${LATER('about', 'mute', 'unmute')} THEN 'unmute' WHEN l.action = 'ban' AND ${LATER('about', 'ban', 'unban')} THEN 'unban'
  WHEN l.action = 'media-off' AND ${LATER('about', 'media', 'media-off')} THEN 'media' WHEN l.action IN ('hide', 'ref-hide') AND ${LATER('post', 'hide', 'ref-hide', 'restore')}
  AND EXISTS (SELECT 1 FROM forum_posts p WHERE p.id = l.post AND p.state = 'hidden') THEN 'restore' END`;
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request), no = staffOnly(me, 2);
  if (no) return no;
  const page = pageOf(request.url);
  const { results } = await env.DB.prepare(`SELECT l.id, l.action, l.post, l.thread, l.detail, l.created, a.handle AS actor, b.handle AS about, ${UNDO} AS undo
    FROM staff_log l LEFT JOIN members a ON a.id = l.actor LEFT JOIN members b ON b.id = l.about
    ${me!.role === 'admin' ? '' : "WHERE a.role IS NULL OR a.role <> 'admin'"} ORDER BY l.id DESC LIMIT ${SIZE + 1} OFFSET ${(page - 1) * SIZE}`).all();
  return json({ ok: true, page, more: results.length > SIZE, entries: results.slice(0, SIZE) });
};
