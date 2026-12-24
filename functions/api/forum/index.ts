// The forum's front page: rooms with their counts, the latest threads, and
// the threads you follow.
import { json, type Env } from '../../_lib/env';
import { currentMember } from '../../_lib/members';
import { ROOMS, isMod, threadOut, threads } from '../../_lib/forum';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request);
  const [{ results: counts }, latest, follows, open] = await Promise.all([
    env.DB.prepare('SELECT room, COUNT(*) AS threads, SUM(posts) AS posts, MAX(last_post) AS last_post FROM forum_threads WHERE hidden = 0 GROUP BY room').all<{ room: string; threads: number; posts: number; last_post: number }>(),
    threads(env, 'WHERE t.hidden = 0 ORDER BY t.last_post DESC', [], 12),
    me ? env.DB.prepare(`SELECT t.*, f.seen, NULL AS handle, NULL AS display_name, NULL AS avatar, NULL AS last_by FROM forum_follows f JOIN forum_threads t ON t.id = f.thread
      WHERE f.member = ?1 AND t.hidden = 0 ORDER BY (t.posts > f.seen) DESC, t.last_post DESC LIMIT 12`).bind(me.id).all<never>() : null,
    isMod(me) ? env.DB.prepare('SELECT COUNT(*) AS n FROM forum_reports WHERE resolved IS NULL').first<{ n: number }>() : null,
  ]);
  return json({
    ok: true, signedIn: Boolean(me), mod: isMod(me), reports: open?.n ?? 0, latest, following: (follows?.results ?? []).map(threadOut),
    rooms: ROOMS.map((r) => { const c = counts.find((x) => x.room === r.id); return { ...r, threads: c?.threads ?? 0, posts: c?.posts ?? 0, last_post: c?.last_post ?? null }; }),
  });
};
