// Ranks, title belts, the board's numbers and who's online.
import type { Env } from './env';
import { now, type Member } from './members';
import { STAFF } from './belts';
import BOARD from './board.json';
import { staffTag } from './names';

const beltName = (slug: string) => BOARD.titles.find((t) => t.slug === slug)?.name;
export const ONLINE = 15 * 60;

export interface Rank { name: string; posts: number; stars?: number; belt?: string; also?: string[]; role?: string }
/** What shows under a member's name. Belts come from the role, never from the member's own settings. */
export function rankOf(m: { role: string | null; title: string | null }, posts: number, held: string[] = []): Rank {
  if (m.role === 'admin') return { name: beltName('wrw')!, belt: 'wrw', role: 'Founder', posts };
  if (m.role === 'supermod') return { name: beltName('global')!, belt: 'global', role: 'SuperMod', posts };
  if (m.role === 'moderator') {
    const belt = STAFF.some((t) => t.slug === m.title) ? m.title : null;
    return belt ? { name: beltName(belt)!, belt, role: 'Moderator', posts } : { name: 'Moderator', role: 'Moderator', posts };
  }
  if (held.length) return { name: beltName(held[0])!, belt: held[0], ...(held.length > 1 && { also: held.slice(1).map((s) => beltName(s)!) }), posts };
  const stars = BOARD.ranks.filter((r) => posts >= r.posts).length;
  return { name: BOARD.ranks[stars - 1].name, stars, posts };
}

/** Notes that a member is here, at most once every five minutes. */
export async function here(env: Env, me: Member | null) {
  const t = now();
  if (me && me.last_seen < t - 300) await env.DB.prepare('UPDATE members SET last_seen = ?2 WHERE id = ?1').bind(me.id, t).run();
}

/** Totals for the foot of the index and the main page's numbers. Only members with a public profile are named; the rest are just counted. */
export async function stats(env: Env) {
  const [totals, newest, online, champion, dream] = await Promise.all([
    env.DB.prepare(`SELECT (SELECT COUNT(*) FROM forum_posts WHERE state = 'ok') AS posts, (SELECT COUNT(*) FROM forum_threads WHERE hidden = 0) AS topics,
      (SELECT COUNT(*) FROM members WHERE banned = 0 AND played_by IS NULL) AS members`).first<{ posts: number; topics: number; members: number }>(),
    env.DB.prepare(`SELECT handle, COALESCE(NULLIF(display_name, ''), handle) AS name FROM members WHERE banned = 0 AND played_by IS NULL AND visibility = 'public' ORDER BY created DESC LIMIT 1`).first<{ handle: string; name: string }>(),
    env.DB.prepare(`SELECT handle, COALESCE(NULLIF(display_name, ''), handle) AS name, role, visibility FROM members WHERE banned = 0 AND played_by IS NULL AND last_seen > ?1 ORDER BY last_seen DESC LIMIT 200`)
      .bind(now() - ONLINE).all<{ handle: string; name: string; role: string; visibility: string }>(),
    env.DB.prepare(`SELECT m.handle, COALESCE(NULLIF(m.display_name, ''), m.handle) AS name, r.won FROM belt_reigns r JOIN members m ON m.id = r.member WHERE r.belt = 'wrw' AND r.lost IS NULL AND m.banned = 0`).first<{ handle: string; name: string; won: number }>(),
    env.DB.prepare("SELECT (SELECT COUNT(*) FROM dream_votes v JOIN dream_matches m ON m.id = v.match WHERE m.bracket = b.id) AS votes FROM dream_brackets b WHERE b.state = 'open' ORDER BY b.id DESC LIMIT 1").first<{ votes: number }>(),
  ]);
  return {
    ...totals!, newest, online: online.results.length, votes: dream?.votes ?? null,
    champion: champion && { handle: champion.handle, name: champion.name, staff: staffTag('admin'), days: Math.round((now() - champion.won) / 86400) },
    names: online.results.filter((m) => m.visibility === 'public').map(({ handle, name, role }) => ({ handle, name, role, staff: staffTag(role) })),
  };
}
