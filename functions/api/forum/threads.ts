// GET ?room=&page=, ?q= or ?view=latest|unanswered lists threads. POST starts one.
import { fail, json, type Env } from '../../_lib/env';
import { now } from '../../_lib/members';
import { PAGE, addPost, isMod, line, mayPost, pageOf, text, threads, writer } from '../../_lib/forum';
import { MATCH_ROOM, openRoom, postsBy, roomOf } from '../../_lib/rooms';
import { keepPictures, readyPictures } from '../../_lib/pictures';
import { enforce, heldText, judgePost, off } from '../../_lib/ref';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const q = new URL(request.url).searchParams, page = pageOf(request.url), find = line(q.get('q'), 2, 60);
  if (find) {
    const like = `%${find.replace(/[\\%_]/g, '\\$&')}%`;
    return json({ ok: true, page: 1, pages: 1, threads: await threads(env, `WHERE t.hidden = 0 AND t.title LIKE ?1 ESCAPE '\\' ORDER BY t.last_post DESC`, [like], PAGE) });
  }
  const view = q.get('view');
  if (view === 'latest' || view === 'unanswered') {
    return json({ ok: true, page: 1, pages: 1, threads: await threads(env, `WHERE t.hidden = 0${view === 'unanswered' ? ' AND t.posts = 1 AND t.locked = 0' : ''} ORDER BY t.last_post DESC`, [], PAGE) });
  }
  const room = await roomOf(env, q.get('room'));
  if (!room || !['open', 'closed'].includes(room.state)) return fail(404, 'No such room');
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM forum_threads WHERE room = ?1 AND hidden = 0').bind(room.id).first<{ n: number }>();
  return json({ ok: true, room: { name: room.name, note: room.note, min: room.min, closed: room.state === 'closed' }, page, pages: Math.max(1, Math.ceil((n?.n ?? 0) / PAGE)), threads: await threads(env, 'WHERE t.room = ?1 AND t.hidden = 0 ORDER BY t.pinned DESC, t.last_post DESC', [room.id], PAGE, (page - 1) * PAGE) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const title = line(w.body.title, 4, 120), body = text(w.body.body), room = await openRoom(env, w.body.room);
  if (!room) return fail(422, 'Pick a room');
  if (room.id === MATCH_ROOM) return fail(422, 'Review topics start from the match’s own page');
  if (!title) return fail(422, 'Give it a title of 4 to 120 characters');
  if (!body) return fail(422, 'Write between 2 and 5,000 characters');
  if (room.min && !isMod(w.me)) {
    const n = await postsBy(env, w.me.id);
    if (n < room.min) return fail(403, `You need ${room.min.toLocaleString('en-US')} posts to start a topic in ${room.name}, and you have ${n}. You can reply to any topic there now.`);
  }
  const no = await mayPost(env, w.me, `${title} ${body}`, { thread: true });
  if (no) return no;
  const pics = await readyPictures(env, w.me.id, body);
  if (pics.no) return pics.no;
  const t = now(), spoiler = w.body.spoiler === true, call = await judgePost(env, w.me, body, pics.held, { title, room: room.id, spoiler }), hidden = off(call);
  const row = await env.DB.prepare('INSERT INTO forum_threads (room, title, author, spoiler, created, last_post, hidden) VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6) RETURNING id')
    .bind(room.id, title, w.me.id, spoiler ? 1 : 0, t, hidden ? 1 : 0).first<{ id: number }>();
  const post = await addPost(env, row!.id, w.me, body, hidden);
  await keepPictures(env, post, w.me.id, body);
  await enforce(env, w.me, call, post, row!.id, true);
  return hidden ? json({ ok: true, id: row!.id, held: heldText(call) }, 202) : json({ ok: true, id: row!.id }, 201);
};
