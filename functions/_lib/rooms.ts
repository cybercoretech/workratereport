// The forum's rooms. They live in the database, so new ones can be added from
// the site. rooms.json is what the pages are built with: the first eight.
import type { Env } from './env';
import BOARD from './board.json';
import BUILT from './rooms.json';
import type { Member } from './members';
import { isMod, level } from './staff';

export const MATCH_ROOM = 'matches';
/** The Ref opens topics in these, and reviews have theirs, so they stay open. */
export const FIXED = ['main-event', MATCH_ROOM];
export const SECTIONS = [...new Set(BUILT.map((r) => r.group))];
export const ICONS = ['mic', 'bell', 'turnbuckle', 'boots', 'ladder', 'mask', 'stars', 'otw', 'belt', 'chair', 'ropes', 'ref', 'fan', 'announcer', 'manager', 'queen', 'luchador', 'cowboy', 'punk', 'rocker', 'beast', 'ghoul'];
/** The posts it can take to start a topic: one for each rank. */
export const RANKS = BOARD.ranks.map((r) => ({ name: r.name, posts: r.posts }));
/** Main Eventer: from here up, members can suggest a room. */
const SUGGEST = RANKS.find((r) => r.name === 'Main Eventer')!.posts;

export interface Room { id: string; name: string; note: string; group: string; icon: string; min: number; state: string }
interface Row { id: string; name: string; note: string; section: string; icon: string; min_posts: number; state: string; created: number; handle?: string | null; who?: string | null }
export const roomOut = (r: Row): Room => ({ id: r.id, name: r.name, note: r.note, group: r.section, icon: r.icon, min: r.min_posts, state: r.state });
const bySection = (a: Room, b: Room) => SECTIONS.indexOf(a.group) - SECTIONS.indexOf(b.group);

/** The rooms everyone sees, in order. */
export const openRooms = async (env: Env) => (await env.DB.prepare("SELECT * FROM forum_rooms WHERE state = 'open' ORDER BY place, created, id").all<Row>()).results.map(roomOut).sort(bySection);
/** Suggestions waiting for a yes, or closed rooms, with who asked. */
export const roomsIn = async (env: Env, state: 'asked' | 'closed') => (await env.DB.prepare(`SELECT r.*, m.handle, COALESCE(NULLIF(m.display_name, ''), m.handle) AS who FROM forum_rooms r LEFT JOIN members m ON m.id = r.added_by
  WHERE r.state = ?1 ORDER BY r.created, r.id`).bind(state).all<Row>()).results.map((r) => ({ ...roomOut(r), created: r.created, by: r.handle ? { handle: r.handle, name: r.who! } : null }));
export const roomOf = async (env: Env, id: unknown): Promise<Room | null> => {
  const r = typeof id === 'string' ? await env.DB.prepare('SELECT * FROM forum_rooms WHERE id = ?1').bind(id).first<Row>() : null;
  return r && roomOut(r);
};
/** A room topics can be put in right now. */
export const openRoom = async (env: Env, id: unknown) => { const r = await roomOf(env, id); return r?.state === 'open' ? r : null; };

export const postsBy = async (env: Env, id: string) => (await env.DB.prepare("SELECT COUNT(*) AS n FROM forum_posts WHERE author = ?1 AND state = 'ok'").bind(id).first<{ n: number }>())!.n;
/** What a member can do about a new room: open it, suggest it, or neither. */
export async function mayAdd(env: Env, me: Member | null): Promise<'add' | 'ask' | 'locked' | null> {
  if (!me || me.played_by) return null;
  if (level(me.role) >= 2) return isMod(me) ? 'add' : 'locked';
  return level(me.role) || (await postsBy(env, me.id)) >= SUGGEST ? 'ask' : null;
}
