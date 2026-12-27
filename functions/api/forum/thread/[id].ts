// One thread: GET a page of posts, POST a reply, PUT to follow or unfollow,
// PATCH for moderators (pin, lock, hide, move, spoiler, title).
import { fail, json, type Env } from '../../../_lib/env';
import { currentMember } from '../../../_lib/members';
import { here } from '../../../_lib/board';
import { logged, outranks, staffOnly } from '../../../_lib/staff';
import { PAGE, addPost, idOf, isMod, line, markSeen, mayPost, pageOf, postsOf, text, threads, writer } from '../../../_lib/forum';
import { MATCH_ROOM, openRoom } from '../../../_lib/rooms';
import { keepPictures, readyPictures } from '../../../_lib/pictures';
import { enforce, heldText, judgePost, off } from '../../../_lib/ref';

const load = async (env: Env, id: number) => (await threads(env, 'WHERE t.id = ?1', [id], 1))[0];

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const id = idOf(params.id), me = await currentMember(env, request), t = await load(env, id);
  if (!t || (t.hidden && !isMod(me))) return fail(404, 'That topic doesn’t exist or was removed');
  const pages = Math.max(1, Math.ceil(t.posts / PAGE)), page = Math.min(pageOf(request.url), pages);
  await here(env, me);
  await env.DB.prepare('UPDATE forum_threads SET views = views + 1 WHERE id = ?1').bind(id).run();
  const following = await markSeen(env, id, me, Math.min(t.posts, page * PAGE));
  return json({ ok: true, thread: t, page, pages, posts: await postsOf(env, id, page, me), signedIn: Boolean(me), mod: isMod(me), following });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env, params }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const id = idOf(params.id), t = await load(env, id);
  if (!t || t.hidden) return fail(404, 'That topic doesn’t exist or was removed');
  if (t.locked && !isMod(w.me)) return fail(403, 'This topic is locked');
  const body = text(w.body.body);
  if (!body) return fail(422, 'Write between 2 and 5,000 characters');
  const no = await mayPost(env, w.me, body);
  if (no) return no;
  const pics = await readyPictures(env, w.me.id, body);
  if (pics.no) return pics.no;
  const call = await judgePost(env, w.me, body, pics.held), hidden = off(call), post = await addPost(env, id, w.me, body, hidden);
  await keepPictures(env, post, w.me.id, body);
  await enforce(env, w.me, call, post, id);
  return json({ ok: true, post, page: Math.ceil((t.posts + 1) / PAGE), ...(hidden && { held: heldText(call) }) }, hidden ? 202 : 201);
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env, params }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const id = idOf(params.id), on = w.body.follow === true;
  if (on) await env.DB.prepare('INSERT OR IGNORE INTO forum_follows (member, thread, seen) SELECT ?1, id, posts FROM forum_threads WHERE id = ?2 AND hidden = 0').bind(w.me.id, id).run();
  else await env.DB.prepare('DELETE FROM forum_follows WHERE member = ?1 AND thread = ?2').bind(w.me.id, id).run();
  return json({ ok: true, following: on });
};

export const onRequestPatch: PagesFunction<Env> = async ({ request, env, params }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const no = staffOnly(w.me);
  if (no) return no;
  const id = idOf(params.id), t = await load(env, id);
  if (!t) return fail(404, 'No such topic');
  const by = await env.DB.prepare('SELECT m.id, m.role FROM forum_threads t JOIN members m ON m.id = t.author WHERE t.id = ?1').bind(id).first<{ id: string; role: string }>();
  if (by && by.id !== w.me.id && !outranks(w.me, by.role)) return fail(403, 'You can only change topics by people below you on the staff');
  const set: Record<string, unknown> = {};
  for (const k of ['pinned', 'locked', 'hidden', 'spoiler'] as const) if (typeof w.body[k] === 'boolean') set[k] = w.body[k] ? 1 : 0;
  if (w.body.room !== undefined) {
    if (!(await openRoom(env, w.body.room)) || t.match || w.body.room === MATCH_ROOM) return fail(422, 'It can’t move there');
    set.room = w.body.room;
  }
  if (w.body.title !== undefined) {
    const title = line(w.body.title, 4, 120);
    if (!title) return fail(422, 'Give it a title of 4 to 120 characters');
    set.title = title;
  }
  const keys = Object.keys(set);
  if (!keys.length) return fail(422, 'Nothing to change');
  const words: Record<string, [string, string]> = { pinned: ['unpinned', 'pinned'], locked: ['unlocked', 'locked'], hidden: ['restored', 'removed'], spoiler: ['spoilers cleared', 'spoilers marked'] };
  const detail = keys.map((k) => (k === 'room' ? `moved from ${t.room} to ${set.room}` : k === 'title' ? `renamed from “${t.title}”` : words[k][Number(set[k])])).join(', ');
  await env.DB.batch([
    env.DB.prepare(`UPDATE forum_threads SET ${keys.map((k, i) => `${k} = ?${i + 1}`).join(', ')} WHERE id = ?${keys.length + 1}`).bind(...keys.map((k) => set[k]), id),
    logged(env, w.me, 'topic', { about: by?.id, thread: id, detail }),
  ]);
  return json({ ok: true, thread: await load(env, id) });
};
