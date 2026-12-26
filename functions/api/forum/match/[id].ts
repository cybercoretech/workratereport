// "Discuss this match": every review has a thread. It is stored the first time
// somebody posts, so an untouched match costs nothing.
import { fail, json, type Env } from '../../../_lib/env';
import { currentMember, now } from '../../../_lib/members';
import { MATCH_ROOM, PAGE, addPost, isMod, markSeen, mayPost, pageOf, postsOf, text, threads, writer } from '../../../_lib/forum';
import { topicTitle } from '../../../_lib/dream';
import { keepPictures, readyPictures } from '../../../_lib/pictures';
import { enforce, heldText, judgePost } from '../../../_lib/ref';

async function title(env: Env, request: Request, id: string) {
  if (!/^[a-z0-9-]{3,100}$/.test(id)) return null;
  if (/^dream-\d{1,9}$/.test(id)) return topicTitle(env, request, id.slice(6));
  const c = (await (await env.ASSETS.fetch(new URL('/data/catalog.json', request.url))).json()) as { matches: { id: string; data: { title: string; event: string } }[] };
  const m = c.matches.find((x) => x.id === id);
  return m ? `${m.data.title} (${m.data.event})`.slice(0, 160) : null;
}
const load = async (env: Env, id: string) => (await threads(env, 'WHERE t.match_id = ?1', [id], 1))[0];

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const id = String(params.id), [me, t] = await Promise.all([currentMember(env, request), load(env, id)]);
  const base = { ok: true, signedIn: Boolean(me), mod: isMod(me) };
  if (t?.hidden && !isMod(me)) return json({ ...base, closed: true, thread: null, posts: [] });
  if (!t) return (await title(env, request, id)) ? json({ ...base, thread: null, posts: [], page: 1, pages: 1 }) : fail(404, 'Unknown match');
  const pages = Math.max(1, Math.ceil(t.posts / PAGE)), page = Math.min(pageOf(request.url), pages);
  const following = await markSeen(env, t.id, me, Math.min(t.posts, page * PAGE));
  return json({ ...base, thread: t, page, pages, following, posts: await postsOf(env, t.id, page, me) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env, params }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const id = String(params.id), name = await title(env, request, id);
  if (!name) return fail(404, 'Unknown match');
  const body = text(w.body.body);
  if (!body) return fail(422, 'Write between 2 and 5,000 characters');
  const before = await load(env, id);
  if (before && (before.hidden || (before.locked && !isMod(w.me)))) return fail(403, 'This discussion is closed');
  const no = await mayPost(env, w.me, body);
  if (no) return no;
  const pics = await readyPictures(env, w.me.id, body);
  if (pics.no) return pics.no;
  const call = await judgePost(env, w.me, body, pics.held), hidden = call.do === 'hide', at = now();
  await env.DB.prepare('INSERT OR IGNORE INTO forum_threads (room, match_id, title, created, last_post) VALUES (?1, ?2, ?3, ?4, ?4)').bind(MATCH_ROOM, id, name, at).run();
  const t = await load(env, id);
  const post = await addPost(env, t.id, w.me, body, hidden);
  await keepPictures(env, post, w.me.id, body);
  await enforce(env, w.me, call, post, t.id);
  return json({ ok: true, post, thread: t.id, page: Math.ceil((t.posts + 1) / PAGE), ...(hidden && { held: heldText(call) }) }, hidden ? 202 : 201);
};
