// A member's own page: what they put on it, and what their rank, seat or belt opens.
// Everything is worked out again on each visit, so a banner that came with a seat or a belt goes when it does.
import BANNERS from './banners.json';
import { champions } from './belts';
import { rankOf } from './board';
import type { Env } from './env';
import type { Member } from './members';
import { freeSeat } from './five';
import { frontRow, holds, seatOf, shownSeat } from './membership';
import { postsBy } from './rooms';
import { level } from './staff';
import { clip, plain } from './topic';

export interface Banner { id: string; name: string; art: string; posts?: number; needs?: string }
const ALL = BANNERS as Banner[], PLAIN = ALL[0];
/** Posts it takes to pin a post, to put up four faces, and for the gold frame. */
export const PIN = 50, FACES = 150, FRAME = 400, TOP = 5, HEADS = 4;
export const TOO_MANY = { top: TOP, faces: HEADS };

/** What a member has earned. `m` must be their own row, with their real role. */
export async function standing(env: Env, m: Member) {
  const [count, front, held, seat, free] = await Promise.all([postsBy(env, m.id), frontRow(env, m), champions(env), seatOf(env, m), freeSeat(env, m.id)]);
  const rank = rankOf(m, count, held[m.id]), earned = level(m.role) ? Infinity : count;
  const opens = (b: Banner) => (b.needs === 'front' ? front : b.needs === 'belt' ? Boolean(rank.belt) : earned >= b.posts!);
  return { count, rank, seat, free, banners: ALL.map((b) => ({ ...b, open: opens(b) })), can: { pin: earned >= PIN, faces: earned >= FACES }, frame: earned >= FRAME };
}
type Standing = Awaited<ReturnType<typeof standing>>;

interface Saved { banner: string; top: string; faces: string; pinned: number | null }
export const saved = async (env: Env, id: string) => {
  const r = await env.DB.prepare('SELECT banner, top, faces, pinned FROM member_pages WHERE member = ?1').bind(id).first<Saved>();
  return { banner: r?.banner || PLAIN.id, top: JSON.parse(r?.top ?? '[]') as string[], faces: JSON.parse(r?.faces ?? '[]') as string[], pinned: r?.pinned ?? null };
};

interface PostRow { id: number; thread: number; title: string; room: string; body: string; spoiler: number; created: number; at: number }
/** Posts anyone can read: up, in a topic that's up, in a room that's open. */
const POSTS = `SELECT p.id, p.thread, t.title, r.name AS room, p.body, t.spoiler, p.created,
    ((SELECT COUNT(*) FROM forum_posts x WHERE x.thread = p.thread AND x.id <= p.id) - 1) / 25 + 1 AS at
  FROM forum_posts p JOIN forum_threads t ON t.id = p.thread JOIN forum_rooms r ON r.id = t.room
  WHERE p.author = ?1 AND p.state = 'ok' AND t.hidden = 0 AND r.state = 'open'`;
const out = ({ body, spoiler, ...p }: PostRow) => ({ ...p, text: spoiler ? 'This topic has spoilers, so the post stays covered here.' : clip(plain(body), 240) });
export const pinnable = async (env: Env, id: string, post: number) => { const p = await env.DB.prepare(`${POSTS} AND p.id = ?2`).bind(id, post).first<PostRow>(); return p && out(p); };
export const latest = async (env: Env, id: string, n: number) => (await env.DB.prepare(`${POSTS} ORDER BY p.id DESC LIMIT ${n}`).bind(id).all<PostRow>()).results.map(out);
const recent = async (env: Env, id: string) => (await env.DB.prepare(`${POSTS} AND p.id IN (SELECT MAX(y.id) FROM forum_posts y WHERE y.author = ?1 AND y.state = 'ok' GROUP BY y.thread) ORDER BY p.id DESC LIMIT 5`).bind(id).all<PostRow>())
  .results.map(({ body, spoiler, ...p }) => p);

const rated = async (env: Env, id: string) => (await env.DB.prepare('SELECT COUNT(*) AS n FROM fan_ratings WHERE member = ?1').bind(id).first<{ n: number }>())!.n;

/** Everything on a member's page besides their profile. */
export async function pageOf(env: Env, m: Member) {
  const [s, mine] = await Promise.all([standing(env, m), saved(env, m.id)]);
  const [pinned, last, n, stars] = await Promise.all([
    s.can.pin && mine.pinned ? pinnable(env, m.id, mine.pinned) : null, recent(env, m.id), rated(env, m.id),
    mine.top.length ? env.DB.prepare(`SELECT match_id, rating FROM fan_ratings WHERE member = ?1 AND match_id IN (${mine.top.map((_, i) => `?${i + 2}`)})`).bind(m.id, ...mine.top).all<{ match_id: string; rating: number }>().then((r) => r.results) : [],
  ]);
  return {
    page: { banner: bannerOf(s, mine.banner), top: mine.top.map((id) => ({ id, rating: stars.find((x) => x.match_id === id)?.rating ?? null })), faces: s.can.faces ? mine.faces : [], pinned, frame: s.frame },
    rank: s.rank, rated: n, recent: last, can: s.can, seat: stub(s),
  };
}
const bannerOf = (s: Standing, id: string) => { const { name, art, id: b } = s.banners.find((x) => x.id === id && x.open) ?? PLAIN; return { id: b, name, art }; };
const stub = ({ seat, free }: Standing) => { const x = holds(seat) && shownSeat(seat); return free && !(x && x.plan === 'front') ? { plan: 'front', name: free.name, seat: null, founder: false, since: free.since, five: true } : x ? { plan: x.plan, name: x.name, seat: x.seat, founder: x.founder, since: x.since } : null; };

/** The other corner of the tale of the tape: whoever is looking. Only they get this. */
export const corner = async (env: Env, v: Member) => ({
  handle: v.handle, name: v.display_name || v.handle, avatar: v.avatar, watching_since: v.watching_since, favorite_era: v.favorite_era, favorite_promotion: v.favorite_promotion, favorite_wrestler: v.favorite_wrestler,
  posts: await postsBy(env, v.id), rated: await rated(env, v.id),
});

/** The matches and faces to pick from: /data/profile.json, made when the site is built. */
export async function shelf(env: Env, request: Request) {
  const d = (await (await env.ASSETS.fetch(new URL('/data/profile.json', request.url))).json()) as { matches: Record<string, unknown>; faces: Record<string, unknown> };
  return { top: new Set(Object.keys(d.matches)), faces: new Set(Object.keys(d.faces)) };
}
