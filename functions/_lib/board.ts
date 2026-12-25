// Ranks, title belts, the board's numbers and who's online.
import type { Env } from './env';
import { now, type Member } from './members';
import BOARD from './board.json';

const beltName = (slug: string) => BOARD.titles.find((t) => t.slug === slug)?.name;
export const ONLINE = 15 * 60;

export interface Rank { name: string; posts: number; stars?: number; belt?: string; role?: string }
/** What shows under a member's name. Belts come from the role, never from the member's own settings. */
export function rankOf(m: { role: string | null; title: string | null }, posts: number, favorite: boolean): Rank {
  if (m.role === 'admin') return { name: beltName('wrw')!, belt: 'wrw', role: 'Founder', posts };
  if (m.role === 'supermod') return { name: beltName('global')!, belt: 'global', role: 'SuperMod', posts };
  if (m.role === 'moderator') {
    const belt = m.title && !['wrw', 'global', 'fan-favorite'].includes(m.title) && beltName(m.title) ? m.title : null;
    return belt ? { name: beltName(belt)!, belt, role: 'Moderator', posts } : { name: 'Moderator', role: 'Moderator', posts };
  }
  if (favorite) return { name: beltName('fan-favorite')!, belt: 'fan-favorite', posts };
  const stars = BOARD.ranks.filter((r) => posts >= r.posts).length;
  return { name: BOARD.ranks[stars - 1].name, stars, posts };
}

/** The fan whose posts from last month (UTC) were thanked most. Ties go to whoever joined first. */
export async function fanFavorite(env: Env) {
  const d = new Date(), month = (n: number) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1) / 1000;
  const row = await env.DB.prepare(`SELECT m.id FROM forum_posts p JOIN forum_thanks x ON x.post = p.id JOIN members m ON m.id = p.author
    WHERE p.created >= ?1 AND p.created < ?2 AND p.state = 'ok' AND m.role = 'member' AND m.banned = 0
    GROUP BY m.id ORDER BY COUNT(*) DESC, m.created, m.id LIMIT 1`).bind(month(-1), month(0)).first<{ id: string }>();
  return row?.id ?? null;
}

/** Notes that a member is here, at most once every five minutes. */
export async function here(env: Env, me: Member | null) {
  const t = now();
  if (me && me.last_seen < t - 300) await env.DB.prepare('UPDATE members SET last_seen = ?2 WHERE id = ?1').bind(me.id, t).run();
}

/** Totals for the foot of the index. Only members with a public profile are named; the rest are just counted. */
export async function stats(env: Env) {
  const [totals, newest, online] = await Promise.all([
    env.DB.prepare(`SELECT (SELECT COUNT(*) FROM forum_posts WHERE state = 'ok') AS posts, (SELECT COUNT(*) FROM forum_threads WHERE hidden = 0) AS topics,
      (SELECT COUNT(*) FROM members WHERE banned = 0) AS members`).first<{ posts: number; topics: number; members: number }>(),
    env.DB.prepare(`SELECT handle, COALESCE(NULLIF(display_name, ''), handle) AS name FROM members WHERE banned = 0 AND visibility = 'public' ORDER BY created DESC LIMIT 1`).first<{ handle: string; name: string }>(),
    env.DB.prepare(`SELECT handle, COALESCE(NULLIF(display_name, ''), handle) AS name, role, visibility FROM members WHERE banned = 0 AND last_seen > ?1 ORDER BY last_seen DESC LIMIT 200`)
      .bind(now() - ONLINE).all<{ handle: string; name: string; role: string; visibility: string }>(),
  ]);
  return {
    ...totals!, newest, online: online.results.length,
    names: online.results.filter((m) => m.visibility === 'public').map(({ handle, name, role }) => ({ handle, name, role })),
  };
}
