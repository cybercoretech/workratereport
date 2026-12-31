// Shared by every forum route: rooms, input rules, who may do what, and the
// shape of the threads and posts we send out.
import { running } from './five';
import { SEATS, paidUp } from './membership';
import { fail, type Env } from './env';
import { champions } from './belts';
import { ONLINE, rankOf } from './board';
import { staffTag } from './names';
import { allow, currentMember, now, type Member, signedIn } from './members';
import { overLimit } from './pictures';
import { waiting } from './ref';
import { switches } from './switches';
import { isMod, outranks } from './staff';

export { isMod };
export { MATCH_ROOM } from './rooms';
export const PAGE = 25;

/** One line of plain text, or null when it's too short or too long. */
export function line(v: unknown, min: number, max: number) {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length >= min && s.length <= max ? s : null;
}
/** Post text: line breaks kept, control and text-direction characters dropped. */
export function text(v: unknown, max = 5000) {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\n{4,}/g, '\n\n\n').trim();
  return s.length >= 2 && s.length <= max ? s : null;
}
export const idOf = (v: unknown) => (/^\d{1,12}$/.test(String(v)) ? Number(v) : 0);
export const pageOf = (url: string) => Math.min(2000, Math.max(1, Math.floor(Number(new URL(url).searchParams.get('page')) || 1)));

/** Checks for every write: our own site, JSON, signed in. */
export async function writer(env: Env, request: Request): Promise<{ me: Member; body: Record<string, unknown> } | Response> {
  if (request.headers.get('origin') !== new URL(request.url).origin) return fail(403, 'Bad origin');
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return fail(415, 'Send JSON');
  const me = await currentMember(env, request);
  if (!me) return (await signedIn(env, request))?.acting ? fail(409, 'You’re only looking. Switch back to yourself first.') : fail(401, 'Sign in first');
  try {
    const body = await request.json();
    return { me, body: body && typeof body === 'object' ? (body as Record<string, unknown>) : {} };
  } catch { return fail(400, 'Bad JSON'); }
}

/** Slows spam down: lower limits while an account is new, links and pictures by rank. `had` is the text before an edit. */
export async function mayPost(env: Env, me: Member, body: string, { thread = false, had = '' } = {}) {
  if (me.muted_until > now()) return fail(403, `The staff muted you until ${new Date(me.muted_until * 1000).toUTCString().slice(5, 16)}. You can still read.`);
  if (!isMod(me) && !(await switches(env)).posting) return fail(503, 'Posting is paused for a little while. You can still read everything.');
  if (!had && await waiting(env, me)) return fail(409, 'Your first post is still waiting for the staff. Once it’s approved, you can post freely.');
  const over = await overLimit(env, me, body, had);
  if (over) return over;
  if (isMod(me)) return null;
  const fresh = now() - me.created < 86400;
  if (thread && !(await allow(env, `thread:${me.id}`, fresh ? 2 : 6, 3600))) return fail(429, 'You’ve started a lot of topics. Try again in an hour.');
  if (!(await allow(env, `burst:${me.id}`, 5, 60))) return fail(429, 'Slow down a little. Try again in a minute.');
  if (!(await allow(env, `post:${me.id}`, fresh ? 15 : 60, 3600))) return fail(429, 'You’ve posted a lot this hour. Take a breather.');
  return null;
}

/** The Ref's own posts: only the ones his line in the staff log names. */
export const BY_REF = "EXISTS(SELECT 1 FROM staff_log g WHERE g.post = p.id AND g.action IN ('ref-draw', 'ref-belts', 'sal-deals'))";
export const THE_REF = { name: 'The Ref', avatar: 'preset:the-ref', bot: true, job: 'WRW’s referee, a bot' };
export const SAL = { name: 'Sal Marchetti', avatar: 'preset:sal', bot: true, job: 'Outlaw Territory’s agent, a bot' };
/** Topics the bots start have a match_id of their own: draw-, belts- or deals-. */
const byBot = (id: string | null) => (/^(draw|belts)-/.test(id ?? '') ? THE_REF : /^deals-/.test(id ?? '') ? SAL : null);
export const THREAD_SQL = `SELECT t.id, t.room, (SELECT r.name FROM forum_rooms r WHERE r.id = t.room) AS room_name, t.match_id, t.title, t.spoiler, t.pinned, t.locked, t.hidden, t.posts, t.views, t.created, t.last_post,
    m.handle, m.display_name, m.avatar, m.role, m.played_by AS player,
    (SELECT COALESCE(NULLIF(l.display_name, ''), l.handle, 'The Ref') FROM forum_posts p LEFT JOIN members l ON l.id = p.author WHERE p.thread = t.id AND p.state = 'ok' AND (l.id IS NOT NULL OR ${BY_REF}) ORDER BY p.id DESC LIMIT 1) AS last_by
  FROM forum_threads t LEFT JOIN members m ON m.id = t.author`;
interface ThreadRow { id: number; room: string; room_name: string | null; match_id: string | null; title: string; spoiler: number; pinned: number; locked: number; hidden: number; posts: number; views: number; created: number; last_post: number; handle: string | null; display_name: string | null; avatar: string | null; last_by: string | null; role?: string | null; player?: string | null; seen?: number | null }
const person = (r: { handle: string | null; display_name: string | null; avatar: string | null; role?: string | null; player?: string | null; online?: number }) => {
  if (!r.handle) return null;
  const staff = staffTag(r.role, r.player);
  return { handle: r.handle, name: r.display_name || r.handle, avatar: r.avatar, ...(staff && { staff }), ...(r.online && { online: true }) };
};
export const threadOut = (t: ThreadRow) => ({
  id: t.id, room: t.room, room_name: t.room_name, match: byBot(t.match_id) ? null : t.match_id, title: t.title, spoiler: !!t.spoiler, pinned: !!t.pinned, locked: !!t.locked, hidden: !!t.hidden,
  posts: t.posts, views: t.views, created: t.created, last_post: t.last_post, last_by: t.last_by, author: byBot(t.match_id) ?? person(t),
  ...(t.seen === undefined || t.seen === null ? {} : { unread: Math.max(0, t.posts - t.seen) }),
});
export async function threads(env: Env, where: string, args: unknown[], limit: number, offset = 0) {
  const { results } = await env.DB.prepare(`${THREAD_SQL} ${where} LIMIT ${limit} OFFSET ${offset}`).bind(...args).all<ThreadRow>();
  return results.map(threadOut);
}

interface PostRow { id: number; plan: string | null; by_ref: number; by_sal: number; body: string; state: string; created: number; edited: number | null; moderated: number; author: string | null; handle: string | null; display_name: string | null; avatar: string | null; role: string | null; player: string | null; online: number; signature: string | null; title: string | null; total: number; thanks: number; mine: number; rating: number | null; ratings: number; my_stars: number; team: number }
/** One page of a thread. Deleted and hidden posts keep their place but lose their text. */
export async function postsOf(env: Env, thread: number, page: number, me: Member | null) {
  const [{ results }, held] = await Promise.all([env.DB.prepare(`WITH page AS (SELECT * FROM forum_posts WHERE thread = ?1 ORDER BY id LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}),
      n AS (SELECT author, COUNT(*) AS total FROM forum_posts WHERE state = 'ok' AND author IN (SELECT author FROM page) GROUP BY author)
    SELECT p.id, p.body, p.state, p.created, p.edited, p.moderated, p.author, m.handle, m.display_name, m.avatar, m.role, m.signature, m.title, COALESCE(n.total, 0) AS total,
      (SELECT COALESCE(NULLIF(o.display_name, ''), o.handle) FROM members o WHERE o.id = m.played_by) AS player, (m.visibility = 'public' AND m.played_by IS NULL AND m.last_seen > ${now() - ONLINE}) AS online, ${BY_REF} AS by_ref, EXISTS(SELECT 1 FROM staff_log g WHERE g.post = p.id AND g.action = 'sal-deals') AS by_sal,
      (SELECT COUNT(*) FROM forum_thanks x WHERE x.post = p.id) AS thanks,
      EXISTS(SELECT 1 FROM forum_thanks x WHERE x.post = p.id AND x.member = ?2) AS mine,
      (SELECT AVG(x.stars) FROM forum_ratings x WHERE x.post = p.id) AS rating, (SELECT COUNT(*) FROM forum_ratings x WHERE x.post = p.id) AS ratings,
      COALESCE((SELECT x.stars FROM forum_ratings x WHERE x.post = p.id AND x.member = ?2), 0) AS my_stars,
      EXISTS(SELECT 1 FROM tryouts x WHERE x.member = p.author AND x.state = 'signed') AS team,
      CASE WHEN EXISTS(SELECT 1 FROM free_seats y WHERE y.member = p.author AND ${running()}) THEN 'front' ELSE (SELECT x.plan FROM memberships x WHERE x.member = p.author AND ${paidUp(env)}) END AS plan
    FROM page p LEFT JOIN members m ON m.id = p.author LEFT JOIN n ON n.author = p.author ORDER BY p.id`)
    .bind(thread, me?.id ?? '').all<PostRow>(), champions(env)]);
  return results.map((p) => {
    const gone = p.state !== 'ok';
    return {
      id: p.id, state: p.state, body: gone && !(p.state === 'hidden' && isMod(me)) ? '' : p.body, created: p.created, edited: p.edited, moderated: !!p.moderated,
      author: p.state === 'deleted' ? null : p.by_sal ? SAL : p.by_ref ? THE_REF : p.handle ? { ...person(p)!, ...(p.player && { player: p.player }) } : null, manage: isMod(me) && (p.author === me!.id || outranks(me, p.role)), thanks: p.thanks, thanked: !!p.mine, rating: p.rating, ratings: p.ratings, my_stars: p.my_stars, own: !!me && p.author === me.id,
      signature: gone ? '' : p.signature ?? '', rank: gone || !p.handle ? null : { ...rankOf(p, p.total, held[p.author!]), ...(p.team && { team: true }), ...(p.plan && { seat: SEATS[p.plan].name }) },
    };
  });
}

/** Marks a page of a thread as read. True when the member follows the thread. */
export async function markSeen(env: Env, thread: number, me: Member | null, seen: number) {
  if (!me) return false;
  return Boolean(await env.DB.prepare('UPDATE forum_follows SET seen = MAX(seen, ?3) WHERE member = ?1 AND thread = ?2 RETURNING seen').bind(me.id, thread, seen).first());
}

/** Adds a post, bumps its thread and keeps the writer following it. */
export async function addPost(env: Env, thread: number, me: Member, body: string, hidden = false) {
  const t = now();
  const res = await env.DB.batch<{ id: number }>([
    env.DB.prepare('INSERT INTO forum_posts (thread, author, body, created, state) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING id').bind(thread, me.id, body, t, hidden ? 'hidden' : 'ok'),
    env.DB.prepare('UPDATE forum_threads SET posts = posts + 1, last_post = CASE WHEN ?3 THEN last_post ELSE ?2 END WHERE id = ?1').bind(thread, t, hidden ? 1 : 0),
    env.DB.prepare(`INSERT INTO forum_follows (member, thread, seen) SELECT ?1, id, posts FROM forum_threads WHERE id = ?2
      ON CONFLICT(member, thread) DO UPDATE SET seen = excluded.seen`).bind(me.id, thread),
  ]);
  return res[0].results[0].id;
}
