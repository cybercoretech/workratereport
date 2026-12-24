// One post: PATCH to edit your own, DELETE to remove it (moderators can hide
// or restore any post), PUT { thanks } to thank its writer.
import { fail, json, type Env } from '../../../_lib/env';
import { allow, now } from '../../../_lib/members';
import { idOf, isMod, mayPost, text, writer } from '../../../_lib/forum';

interface Row { id: number; thread: number; author: string | null; state: string; first: number; posts: number; locked: number; hidden: number }
const load = (env: Env, id: number) => env.DB.prepare(`SELECT p.id, p.thread, p.author, p.state, t.posts, t.locked, t.hidden,
  (t.match_id IS NULL AND p.id = (SELECT MIN(id) FROM forum_posts WHERE thread = p.thread)) AS first
  FROM forum_posts p JOIN forum_threads t ON t.id = p.thread WHERE p.id = ?1`).bind(id).first<Row>();

export const onRequestPatch: PagesFunction<Env> = async ({ request, env, params }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const p = await load(env, idOf(params.id));
  if (!p) return fail(404, 'No such post');
  if (w.body.state !== undefined) {
    if (!isMod(w.me)) return fail(403, 'Moderators only');
    if (!['ok', 'hidden'].includes(String(w.body.state)) || p.state === 'deleted') return fail(422, 'That can’t be done');
    await env.DB.prepare('UPDATE forum_posts SET state = ?2 WHERE id = ?1').bind(p.id, w.body.state).run();
    return json({ ok: true });
  }
  if (p.author !== w.me.id) return fail(403, 'You can only edit your own posts');
  if (p.state !== 'ok' || p.hidden || (p.locked && !isMod(w.me))) return fail(403, 'This post can’t be edited');
  const body = text(w.body.body);
  if (!body) return fail(422, 'Write between 2 and 5,000 characters');
  const no = await mayPost(env, w.me, body);
  if (no) return no;
  await env.DB.prepare('UPDATE forum_posts SET body = ?2, edited = ?3 WHERE id = ?1').bind(p.id, body, now()).run();
  return json({ ok: true, body });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const p = await load(env, idOf(params.id));
  if (!p || p.state === 'deleted') return fail(404, 'No such post');
  if (p.author !== w.me.id) return fail(403, 'You can only delete your own posts');
  // The words are really erased. A thread nobody answered goes with its first post.
  const jobs = [env.DB.prepare("UPDATE forum_posts SET state = 'deleted', body = '' WHERE id = ?1").bind(p.id)];
  const whole = Boolean(p.first) && p.posts === 1;
  if (whole) jobs.push(env.DB.prepare('UPDATE forum_threads SET hidden = 1 WHERE id = ?1').bind(p.thread));
  await env.DB.batch(jobs);
  return json({ ok: true, whole });
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env, params }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const p = await load(env, idOf(params.id));
  if (!p || p.state !== 'ok' || p.hidden) return fail(404, 'No such post');
  if (p.author === w.me.id) return fail(422, 'You can’t thank yourself');
  if (!(await allow(env, `thanks:${w.me.id}`, 120, 3600))) return fail(429, 'That’s a lot of thanks. Try again later.');
  const on = w.body.thanks === true;
  await env.DB.prepare(on ? 'INSERT OR IGNORE INTO forum_thanks (post, member) VALUES (?1, ?2)' : 'DELETE FROM forum_thanks WHERE post = ?1 AND member = ?2').bind(p.id, w.me.id).run();
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM forum_thanks WHERE post = ?1').bind(p.id).first<{ n: number }>();
  return json({ ok: true, thanks: n?.n ?? 0, thanked: on });
};
