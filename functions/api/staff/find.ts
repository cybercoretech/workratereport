// The staff's search: ?topics=<words, number or link> finds topics, removed ones
// too. ?members=<name> finds members; empty lists the newest.
import { fail, json, type Env } from '../../_lib/env';
import { threads } from '../../_lib/forum';
import { currentMember } from '../../_lib/members';
import { staffOnly } from '../../_lib/staff';

const like = (s: string) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const no = staffOnly(await currentMember(env, request));
  if (no) return no;
  const q = new URL(request.url).searchParams, topics = q.get('topics')?.trim().slice(0, 200), members = q.get('members')?.trim().replace(/^@/, '').slice(0, 60);
  if (topics !== undefined) {
    const id = Number(topics.match(/^(\d{1,12})$/)?.[1] ?? topics.match(/\/forum\/t\/(\d{1,12})/)?.[1] ?? 0);
    return json({ ok: true, topics: id ? await threads(env, 'WHERE t.id = ?1', [id], 1) : await threads(env, `WHERE t.title LIKE ?1 ESCAPE '\\' ORDER BY t.last_post DESC`, [like(topics)], 20) });
  }
  if (members === undefined) return fail(422, 'Search for topics or members');
  const { results } = await env.DB.prepare(`SELECT handle, COALESCE(NULLIF(display_name, ''), handle) AS name, avatar, role, created, last_seen, banned, muted_until, (SELECT COUNT(*) FROM forum_posts p WHERE p.author = m.id AND p.state = 'ok') AS posts
    FROM members m WHERE played_by IS NULL AND (handle LIKE ?1 ESCAPE '\\' OR display_name LIKE ?1 ESCAPE '\\') ORDER BY created DESC LIMIT 20`).bind(like(members)).all();
  return json({ ok: true, members: results });
};
