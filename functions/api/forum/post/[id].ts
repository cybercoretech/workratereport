// One post: PATCH to edit it, DELETE to remove your own, PUT { thanks } to
// thank its writer, PUT { stars } to rate it (0 takes your rating back). Staff can edit, hide and restore posts by anyone below them.
import { fail, json, type Env } from '../../../_lib/env';
import { allow, now } from '../../../_lib/members';
import { logged, notice, outranks, staffOnly } from '../../../_lib/staff';
import { idOf, isMod, mayPost, text, writer } from '../../../_lib/forum';
import { keepPictures, readyPictures } from '../../../_lib/pictures';
import { FIRST, REF, closed, enforce, heldText, hidByRef, judge, withPictures } from '../../../_lib/ref';

interface Row { id: number; thread: number; author: string | null; player: string | null; role: string | null; body: string; state: string; moderated: number; first: number; posts: number; locked: number; hidden: number }
const load = (env: Env, id: number) => env.DB.prepare(`SELECT p.id, p.thread, m.played_by AS player, p.author, p.body, p.state, p.moderated, m.role, t.posts, t.locked, t.hidden,
  (t.match_id IS NULL AND p.id = (SELECT MIN(id) FROM forum_posts WHERE thread = p.thread)) AS first
  FROM forum_posts p JOIN forum_threads t ON t.id = p.thread LEFT JOIN members m ON m.id = p.author WHERE p.id = ?1`).bind(id).first<Row>();

export const onRequestPatch: PagesFunction<Env> = async ({ request, env, params }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const p = await load(env, idOf(params.id));
  if (!p) return fail(404, 'No such post');
  if (w.body.state !== undefined) {
    const no = staffOnly(w.me);
    if (no) return no;
    if (p.author !== w.me.id && !outranks(w.me, p.role)) return fail(403, 'You can only do that to people below you on the staff');
    if (!['ok', 'hidden'].includes(String(w.body.state)) || p.state === 'deleted') return fail(422, 'That can’t be done');
    // Putting back what The Ref hid brings its topic back too, and tells the writer.
    const how = w.body.state === 'ok' && p.author ? await hidByRef(env, p.id) : null, first = how === 'ref-hold';
    const back = how && p.author ? [
      ...(p.first ? [env.DB.prepare('UPDATE forum_threads SET hidden = 0 WHERE id = ?1').bind(p.thread)] : []),
      closed(env, p.id, p.author),
      ...(first ? [
        env.DB.prepare('UPDATE forum_threads SET last_post = ?2 WHERE id = ?1').bind(p.thread, now()),
        env.DB.prepare("UPDATE forum_pictures SET state = 'ok' WHERE post = ?1").bind(p.id),
        notice(env, p.author, 'first', 'The staff approved your first post, and everybody can see it. From now on your posts go up right away.'),
      ] : [notice(env, p.author, 'ref-back', 'The staff looked at a post The Ref had hidden and put it back. Sorry about that.')]),
    ] : [];
    await env.DB.batch([
      ...back,
      env.DB.prepare('UPDATE forum_posts SET state = ?2 WHERE id = ?1').bind(p.id, w.body.state),
      logged(env, w.me, w.body.state === 'ok' ? 'restore' : 'hide', { about: p.author, post: p.id, thread: p.thread }),
    ]);
    return json({ ok: true });
  }
  const mine = p.author === w.me.id;
  if (!mine && !outranks(w.me, p.role)) return staffOnly(w.me) ?? fail(403, 'You can only edit posts by people below you on the staff');
  if (mine && p.moderated && !isMod(w.me)) return fail(403, 'The staff changed this post, so it can’t be edited. You can still delete it.');
  if (p.state !== 'ok' || p.hidden || (p.locked && !isMod(w.me))) return fail(403, 'This post can’t be edited');
  const body = text(w.body.body);
  if (!body) return fail(422, 'Write between 2 and 5,000 characters');
  const no = await mayPost(env, w.me, body, { had: p.body });
  if (no) return no;
  const pics = await readyPictures(env, p.author, body, p.id);
  if (pics.no) return pics.no;
  const call = withPictures(await judge(env, w.me, body), pics.held && !isMod(w.me)), hidden = call.do === 'hide';
  await env.DB.batch([
    env.DB.prepare('UPDATE forum_posts SET body = ?2, edited = ?3, moderated = MAX(moderated, ?4) WHERE id = ?1').bind(p.id, body, now(), mine ? 0 : 1),
    ...(mine ? [] : [logged(env, w.me, 'edit', { about: p.author, post: p.id, thread: p.thread, detail: p.body })]),
  ]);
  await keepPictures(env, p.id, p.author, body);
  await enforce(env, w.me, call, p.id, p.thread, Boolean(p.first) && p.posts === 1);
  if (hidden) return json({ ok: true, held: heldText(call) }, 202);
  return json({ ok: true, body, moderated: !mine || Boolean(p.moderated) });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const p = await load(env, idOf(params.id));
  if (!p || p.state === 'deleted') return fail(404, 'No such post');
  if (p.author !== w.me.id) return fail(403, 'You can only delete your own posts');
  // The words are really erased. A thread nobody answered goes with its first post.
  const jobs = [env.DB.prepare("UPDATE forum_posts SET state = 'deleted', body = '' WHERE id = ?1").bind(p.id), env.DB.prepare("UPDATE staff_log SET detail = '' WHERE post = ?1").bind(p.id),
    env.DB.prepare(`UPDATE forum_reports SET resolved = ?2 WHERE post = ?1 AND resolved IS NULL AND reporter IS NULL AND reason LIKE '${REF}${FIRST}%'`).bind(p.id, now())];
  const whole = Boolean(p.first) && p.posts === 1;
  if (whole) jobs.push(env.DB.prepare('UPDATE forum_threads SET hidden = 1 WHERE id = ?1').bind(p.thread));
  await env.DB.batch(jobs);
  await keepPictures(env, p.id, null, '');
  return json({ ok: true, whole });
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env, params }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const p = await load(env, idOf(params.id));
  if (!p || p.state !== 'ok' || p.hidden) return fail(404, 'No such post');
  if (w.me.played_by) return fail(403, 'Characters can’t vote. Switch back to yourself first.');
  if (p.player === w.me.id) return fail(422, 'That’s your own character');
  if ('stars' in w.body) {
    const { stars } = w.body, t = now();
    if (p.author === w.me.id) return fail(422, 'You can’t rate your own post');
    if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 0 || stars > 5) return fail(422, 'Rate it 1 to 5 stars');
    if (!isMod(w.me) && w.me.created > t - 86400) return fail(403, 'You can rate posts once your account is a day old');
    if (!(await allow(env, `stars:${w.me.id}`, 120, 3600))) return fail(429, 'That’s a lot of ratings. Try again later.');
    await (stars ? env.DB.prepare('INSERT INTO forum_ratings (post, member, stars, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(post, member) DO UPDATE SET stars = ?3, at = ?4').bind(p.id, w.me.id, stars, t)
      : env.DB.prepare('DELETE FROM forum_ratings WHERE post = ?1 AND member = ?2').bind(p.id, w.me.id)).run();
    const r = await env.DB.prepare('SELECT AVG(stars) AS rating, COUNT(*) AS ratings FROM forum_ratings WHERE post = ?1').bind(p.id).first<{ rating: number | null; ratings: number }>();
    return json({ ok: true, ...r, my_stars: stars });
  }
  if (p.author === w.me.id) return fail(422, 'You can’t thank yourself');
  if (!(await allow(env, `thanks:${w.me.id}`, 120, 3600))) return fail(429, 'That’s a lot of thanks. Try again later.');
  const on = w.body.thanks === true;
  await env.DB.prepare(on ? 'INSERT OR IGNORE INTO forum_thanks (post, member) VALUES (?1, ?2)' : 'DELETE FROM forum_thanks WHERE post = ?1 AND member = ?2').bind(p.id, w.me.id).run();
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM forum_thanks WHERE post = ?1').bind(p.id).first<{ n: number }>();
  return json({ ok: true, thanks: n?.n ?? 0, thanked: on });
};
