// GET ?room=&page=, ?q= or ?view=latest|unanswered lists threads. POST starts one.
import { fail, json, type Env } from '../../_lib/env';
import { now } from '../../_lib/members';
import { MATCH_ROOM, PAGE, addPost, isRoom, line, mayPost, pageOf, text, threads, writer } from '../../_lib/forum';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const q = new URL(request.url).searchParams, page = pageOf(request.url), room = q.get('room'), find = line(q.get('q'), 2, 60);
  if (find) {
    const like = `%${find.replace(/[\\%_]/g, '\\$&')}%`;
    return json({ ok: true, page: 1, pages: 1, threads: await threads(env, `WHERE t.hidden = 0 AND t.title LIKE ?1 ESCAPE '\\' ORDER BY t.last_post DESC`, [like], PAGE) });
  }
  const view = q.get('view');
  if (view === 'latest' || view === 'unanswered') {
    return json({ ok: true, page: 1, pages: 1, threads: await threads(env, `WHERE t.hidden = 0${view === 'unanswered' ? ' AND t.posts = 1 AND t.locked = 0' : ''} ORDER BY t.last_post DESC`, [], PAGE) });
  }
  if (!isRoom(room)) return fail(404, 'No such room');
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM forum_threads WHERE room = ?1 AND hidden = 0').bind(room).first<{ n: number }>();
  return json({ ok: true, page, pages: Math.max(1, Math.ceil((n?.n ?? 0) / PAGE)), threads: await threads(env, 'WHERE t.room = ?1 AND t.hidden = 0 ORDER BY t.pinned DESC, t.last_post DESC', [room], PAGE, (page - 1) * PAGE) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const title = line(w.body.title, 4, 120), body = text(w.body.body);
  if (!isRoom(w.body.room)) return fail(422, 'Pick a room');
  if (w.body.room === MATCH_ROOM) return fail(422, 'Review topics start from the match’s own page');
  if (!title) return fail(422, 'Give it a title of 4 to 120 characters');
  if (!body) return fail(422, 'Write between 2 and 5,000 characters');
  const no = await mayPost(env, w.me, `${title} ${body}`, true);
  if (no) return no;
  const t = now();
  const row = await env.DB.prepare('INSERT INTO forum_threads (room, title, author, spoiler, created, last_post) VALUES (?1, ?2, ?3, ?4, ?5, ?5) RETURNING id')
    .bind(w.body.room, title, w.me.id, w.body.spoiler === true ? 1 : 0, t).first<{ id: number }>();
  await addPost(env, row!.id, w.me, body);
  return json({ ok: true, id: row!.id }, 201);
};
