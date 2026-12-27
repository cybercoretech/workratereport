// The forum's front page: rooms with their counts, each room's last topic, the
// topics you follow, the board's numbers and who's online.
import { json, type Env } from '../../_lib/env';
import { currentMember } from '../../_lib/members';
import { here, stats } from '../../_lib/board';
import { isMod, threadOut, threads } from '../../_lib/forum';
import { openRooms } from '../../_lib/rooms';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request);
  await here(env, me);
  const [rooms, { results: counts }, latest, lasts, numbers, follows, open] = await Promise.all([
    openRooms(env),
    env.DB.prepare('SELECT room, COUNT(*) AS threads, SUM(posts) AS posts, MAX(last_post) AS last_post FROM forum_threads WHERE hidden = 0 GROUP BY room').all<{ room: string; threads: number; posts: number; last_post: number }>(),
    threads(env, 'WHERE t.hidden = 0 ORDER BY t.last_post DESC', [], 12),
    threads(env, 'WHERE t.id IN (SELECT id FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY room ORDER BY last_post DESC, id DESC) AS n FROM forum_threads WHERE hidden = 0) WHERE n = 1)', [], 200),
    stats(env),
    me ? env.DB.prepare(`SELECT t.*, (SELECT r.name FROM forum_rooms r WHERE r.id = t.room) AS room_name, f.seen, NULL AS handle, NULL AS display_name, NULL AS avatar, NULL AS last_by FROM forum_follows f JOIN forum_threads t ON t.id = f.thread
      WHERE f.member = ?1 AND t.hidden = 0 ORDER BY (t.posts > f.seen) DESC, t.last_post DESC LIMIT 12`).bind(me.id).all<never>() : null,
    isMod(me) ? env.DB.prepare('SELECT COUNT(*) AS n FROM forum_reports WHERE resolved IS NULL').first<{ n: number }>() : null,
  ]);
  return json({
    ok: true, signedIn: Boolean(me), mod: isMod(me), reports: open?.n ?? 0, latest, stats: numbers, following: (follows?.results ?? []).map(threadOut),
    rooms: rooms.map((r) => { const c = counts.find((x) => x.room === r.id); return { ...r, threads: c?.threads ?? 0, posts: c?.posts ?? 0, last_post: c?.last_post ?? null, last: lasts.find((t) => t.room === r.id) ?? null }; }),
  });
};
