// The Opening Five: a contest for the five best blackballed stories, and the free
// Front Row seats that come with it. Dates and numbers are in src/data/opening-five.json.
import FIVE from '../../src/data/opening-five.json';
import type { Env } from './env';
import { FIRST_AVATAR, FRONT_AVATARS, now, type Member } from './members';

const OPENS = Date.parse(FIVE.opens) / 1000, CLOSES = Date.parse(FIVE.closes) / 1000;
export const SEATS = FIVE.seats, MONTHS = FIVE.months;
export const isOpen = () => now() >= OPENS && now() < CLOSES;
export const isOver = () => now() >= CLOSES;

export interface Free { member: string; entered: number; given: number | null; until: number | null }
export const rowOf = (env: Env, member: string) => env.DB.prepare('SELECT * FROM free_seats WHERE member = ?1').bind(member).first<Free>();
/** A free seat that's running now, or null. */
export async function freeSeat(env: Env, member: string) {
  const f = await rowOf(env, member);
  return f?.given && f.until! > now() ? { name: 'Front Row', since: f.given, until: f.until! } : null;
}
/** The same test in SQL, for a free_seats row called y. */
export const running = () => `y.given IS NOT NULL AND y.until > ${now()}`;

/** Ticked or not, while it's open. Afterwards nothing here changes. */
export async function enter(env: Env, me: Member, ticked: boolean) {
  if (!isOpen() || me.role !== 'member') return;
  if (ticked) await env.DB.prepare('INSERT INTO free_seats (member, entered) VALUES (?1, ?2) ON CONFLICT(member) DO NOTHING').bind(me.id, now()).run();
  else await leave(env, me.id);
}
export const leave = (env: Env, member: string) => env.DB.prepare('DELETE FROM free_seats WHERE member = ?1 AND given IS NULL').bind(member).run();
/** When a seat given now ends. */
export const endOf = () => { const d = new Date(now() * 1000); d.setUTCMonth(d.getUTCMonth() + MONTHS); return Math.floor(d.getTime() / 1000); };

/** For a member without Front Row's extras: the free seat or opening week ran out, so a Front Row avatar goes back to the emblem. True when it did. */
export async function tidyAvatar(env: Env, m: Member) {
  if (!FRONT_AVATARS.some((a) => m.avatar === `preset:${a}`)) return false;
  return Boolean(await env.DB.prepare(`UPDATE members SET avatar = '${FIRST_AVATAR}', updated = ?2 WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM memberships WHERE member = ?1 AND plan = 'front' AND status IN ('active', 'trialing', 'past_due')) RETURNING id`).bind(m.id, now()).first());
}
