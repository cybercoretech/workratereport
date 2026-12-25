// The forum's belts: who holds each one, and the change of champions on the
// 1st of the month (UTC). There is no timer: the first visit of the month does it.
import type { Env } from './env';
import { now } from './members';
import BOARD from './board.json';

interface Belt { slug: string; name: string; note: string; kind: string; by?: string; rooms?: string[] }
const ALL = BOARD.titles as Belt[];
export const FAN = ALL.filter((t) => t.kind === 'fan');
export const STAFF = ALL.filter((t) => t.kind === 'staff');
const { ratings: MIN, raters: PEOPLE } = BOARD.contest;
// Slugs from our own file, never from a request.
const list = (slugs: string[]) => slugs.map((s) => `'${s}'`).join(', ');
const FAN_LIST = list(FAN.map((t) => t.slug)), DUTY_LIST = list(ALL.filter((t) => t.kind !== 'fan').map((t) => t.slug));
/** The belt that comes with somebody's place on the staff. */
const DUTY = "CASE m.role WHEN 'admin' THEN 'wrw' WHEN 'supermod' THEN 'global' WHEN 'moderator' THEN m.title ELSE '' END";
const FREE = '(m.banned = 0 OR (m.banned_until > 0 AND m.banned_until <= unixepoch()))';

/** Closes reigns that ended (suspended, left, joined the staff) and opens the staff's own. */
export async function keepBelts(env: Env, at = now()) {
  await env.DB.batch([
    env.DB.prepare(`UPDATE belt_reigns SET lost = MAX(won, ?1) WHERE lost IS NULL AND NOT EXISTS (SELECT 1 FROM members m WHERE m.id = belt_reigns.member AND ${FREE}
      AND CASE WHEN belt_reigns.belt IN (${FAN_LIST}) THEN m.role = 'member' ELSE belt_reigns.belt = ${DUTY} END)`).bind(at),
    env.DB.prepare(`INSERT OR IGNORE INTO belt_reigns (belt, member, won) SELECT ${DUTY}, m.id, CASE m.role WHEN 'admin' THEN m.created ELSE ?1 END FROM members m
      WHERE ${DUTY} IN (${DUTY_LIST}) AND ${FREE} AND NOT EXISTS (SELECT 1 FROM belt_reigns r WHERE r.lost IS NULL AND r.belt = ${DUTY}) ORDER BY m.created`).bind(at),
  ]);
}

interface Winner { id: string; score: number | null; votes: number }
/** Last month's winner of one belt. A tie goes to the champion, then to whoever joined first. */
function winner(env: Env, belt: Belt, from: number, to: number, champion: string) {
  const posts = "p.created >= ?1 AND p.created < ?2 AND p.state = 'ok' AND t.hidden = 0 AND m.role = 'member' AND m.banned = 0 AND f.banned = 0";
  const joins = 'JOIN forum_posts p ON p.id = x.post JOIN forum_threads t ON t.id = p.thread JOIN members m ON m.id = p.author JOIN members f ON f.id = x.member';
  const sql = belt.by === 'thanks'
    ? `SELECT m.id, NULL AS score, COUNT(*) AS votes FROM forum_thanks x ${joins} WHERE ${posts} GROUP BY m.id ORDER BY votes DESC, m.id = ?3 DESC, m.created, m.id LIMIT 1`
    : `SELECT m.id, AVG(x.stars) AS score, COUNT(*) AS votes FROM forum_ratings x ${joins} WHERE ${posts} AND x.at < ?2${belt.rooms ? ` AND t.room IN (${list(belt.rooms)})` : ''}
        GROUP BY m.id HAVING COUNT(*) >= ${MIN} AND COUNT(DISTINCT x.member) >= ${PEOPLE} ORDER BY score DESC, votes DESC, m.id = ?3 DESC, m.created, m.id LIMIT 1`;
  return env.DB.prepare(sql).bind(from, to, champion).first<Winner>();
}

async function settle(env: Env, from: number, to: number) {
  await keepBelts(env, to);
  const { results } = await env.DB.prepare('SELECT belt, member FROM belt_reigns WHERE lost IS NULL').all<{ belt: string; member: string }>();
  const champion = (slug: string) => results.find((r) => r.belt === slug)?.member ?? '';
  const won = await Promise.all(FAN.map((t) => winner(env, t, from, to, champion(t.slug))));
  const jobs = [env.DB.prepare('INSERT INTO belt_months (month, settled) VALUES (?1, ?2)').bind(to, now())];
  FAN.forEach((t, i) => {
    const w = won[i];
    if (!w) return; // nobody qualified, so the champion keeps it
    if (w.id === champion(t.slug)) { jobs.push(env.DB.prepare('UPDATE belt_reigns SET defenses = defenses + 1 WHERE belt = ?1 AND lost IS NULL').bind(t.slug)); return; }
    jobs.push(
      env.DB.prepare('UPDATE belt_reigns SET lost = ?2 WHERE belt = ?1 AND lost IS NULL').bind(t.slug, to),
      env.DB.prepare('INSERT INTO belt_reigns (belt, member, won, score, votes) VALUES (?1, ?2, ?3, ?4, ?5)').bind(t.slug, w.id, to, w.score, w.votes),
      env.DB.prepare('INSERT INTO member_notices (member, kind, text, created) VALUES (?1, ?2, ?3, ?4)').bind(w.id, 'belt', `You’re the new ${t.name}! The belt shows under your name until somebody takes it from you.`, now()),
    );
  });
  // Two visitors can get here together: the month's row lets only the first one in.
  try { await env.DB.batch(jobs); } catch (e) { if (!(await settled(env, to))) throw e; }
}
const settled = (env: Env, month: number) => env.DB.prepare('SELECT month FROM belt_months WHERE month = ?1').bind(month).first();

/** The belts each member holds today: { <member id>: [slug, …] }, best belt first. */
export async function champions(env: Env) {
  const d = new Date(), month = (n: number) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1) / 1000;
  if (!(await settled(env, month(0)))) await settle(env, month(-1), month(0));
  const { results } = await env.DB.prepare(`SELECT r.belt, r.member FROM belt_reigns r JOIN members m ON m.id = r.member WHERE r.lost IS NULL AND m.role = 'member' AND ${FREE}`).all<{ belt: string; member: string }>();
  const held: Record<string, string[]> = {};
  for (const t of FAN) { const r = results.find((x) => x.belt === t.slug); if (r) (held[r.member] ??= []).push(t.slug); }
  return held;
}

interface Row { belt: string; member: string | null; won: number; lost: number | null; defenses: number; score: number | null; votes: number | null; handle: string | null; display_name: string | null; avatar: string | null }
/** Every reign, oldest first, with its length and which one it was for that champion. */
export async function reigns(env: Env, member?: string) {
  const { results } = await env.DB.prepare(`SELECT r.belt, r.member, r.won, r.lost, r.defenses, r.score, r.votes, m.handle, m.display_name, m.avatar
    FROM belt_reigns r LEFT JOIN members m ON m.id = r.member ${member ? 'WHERE r.member = ?1' : ''} ORDER BY r.won, r.id`).bind(...(member ? [member] : [])).all<Row>();
  const seen: Record<string, number> = {}, t = now();
  return results.map((r) => {
    const key = `${r.belt} ${r.member}`;
    if (r.member) seen[key] = (seen[key] ?? 0) + 1;
    return {
      belt: r.belt, won: r.won, lost: r.lost, days: Math.max(0, Math.round(((r.lost ?? t) - r.won) / 86400)), no: r.member ? seen[key] : null,
      defenses: r.defenses, score: r.score === null ? null : Math.round(r.score * 100) / 100, votes: r.votes,
      who: r.handle ? { handle: r.handle, name: r.display_name || r.handle, avatar: r.avatar } : null,
    };
  });
}
