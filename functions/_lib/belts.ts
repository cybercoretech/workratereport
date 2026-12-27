// The forum's belts: who holds each one, and the change of champions on the
// 1st of the month (UTC). There is no timer: the first visit of the month does it.
import { staffTag } from './names';
import type { Env } from './env';
import { now } from './members';
import { SITE } from './topic';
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

interface Contender { id: string; handle: string; display_name: string; avatar: string; score: number | null; votes: number; ready: number }
/** One belt's race between two dates, best first. `ready` means enough votes to win. A tie goes to the champion, then to whoever joined first. */
async function race(env: Env, belt: Belt, from: number, to: number, champion: string, top: number) {
  const posts = "p.created >= ?1 AND p.created < ?2 AND p.state = 'ok' AND t.hidden = 0 AND m.role = 'member' AND m.banned = 0 AND f.banned = 0";
  const who = 'm.id, m.handle, m.display_name, m.avatar', joins = 'JOIN forum_posts p ON p.id = x.post JOIN forum_threads t ON t.id = p.thread JOIN members m ON m.id = p.author JOIN members f ON f.id = x.member';
  const sql = belt.by === 'thanks'
    ? `SELECT ${who}, NULL AS score, COUNT(*) AS votes, 1 AS ready FROM forum_thanks x ${joins} WHERE ${posts} GROUP BY m.id ORDER BY votes DESC, m.id = ?3 DESC, m.created, m.id LIMIT ${top}`
    : `SELECT ${who}, AVG(x.stars) AS score, COUNT(*) AS votes, COUNT(*) >= ${MIN} AND COUNT(DISTINCT x.member) >= ${PEOPLE} AS ready FROM forum_ratings x ${joins} WHERE ${posts} AND x.at < ?2${belt.rooms ? ` AND t.room IN (${list(belt.rooms)})` : ''}
        GROUP BY m.id ORDER BY ready DESC, score DESC, votes DESC, m.id = ?3 DESC, m.created, m.id LIMIT ${top}`;
  return (await env.DB.prepare(sql).bind(from, to, champion).all<Contender>()).results;
}
const reigning = async (env: Env) => {
  const { results } = await env.DB.prepare('SELECT belt, member FROM belt_reigns WHERE lost IS NULL').all<{ belt: string; member: string }>();
  return (slug: string) => results.find((r) => r.belt === slug)?.member ?? '';
};
const monthStart = (n: number) => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1) / 1000; };
const two = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100);

/** This month's top five for every belt members can win: { <slug>: [contender, …] }. */
export async function contenders(env: Env) {
  const champion = await reigning(env);
  return Object.fromEntries(await Promise.all(FAN.map(async (t) => [t.slug, (await race(env, t, monthStart(0), now() + 1, champion(t.slug), 5))
    .map((c) => ({ who: { handle: c.handle, name: c.display_name || c.handle, avatar: c.avatar }, score: two(c.score), votes: c.votes, ready: !!c.ready, champion: c.id === champion(t.slug) }))] as const)));
}

/* ---------- The Ref's report ---------- */
// A topic for each month with news (match_id "belts-<month>"). Like his dream match posts, it has no author; the staff log makes it his.
const plain = (name: string) => name.replace(/[[\]()*_`~<>#|\\\n]/g, '').trim() || 'A member';
const report = (env: Env, to: number, news: string[]) => {
  const t = now(), id = `belts-${to}`, title = `Title changes: ${new Date(to * 1000).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' })}`;
  const body = `**The votes are counted, and it’s official.**\n\n${news.join('\n')}\n\nThe race for next month starts now. [See the belts and the contenders](${SITE}/forum/titles/)`;
  return [
    env.DB.prepare("INSERT INTO forum_threads (room, match_id, title, posts, created, last_post) VALUES ('main-event', ?1, ?2, 1, ?3, ?3)").bind(id, title, t),
    env.DB.prepare('INSERT INTO forum_posts (thread, body, created) SELECT id, ?2, ?3 FROM forum_threads WHERE match_id = ?1').bind(id, body, t),
    env.DB.prepare("INSERT INTO staff_log (action, post, thread, created) SELECT 'ref-belts', p.id, t.id, ?2 FROM forum_threads t JOIN forum_posts p ON p.thread = t.id WHERE t.match_id = ?1").bind(id, t),
  ];
};

async function settle(env: Env, from: number, to: number) {
  await keepBelts(env, to);
  const champion = await reigning(env);
  const won = await Promise.all(FAN.map(async (t) => (await race(env, t, from, to, champion(t.slug), 1))[0]));
  const news: string[] = [];
  const jobs = [env.DB.prepare('INSERT INTO belt_months (month, settled) VALUES (?1, ?2)').bind(to, now())];
  FAN.forEach((t, i) => {
    const w = won[i];
    if (!w?.ready) return; // nobody qualified, so the champion keeps it
    const name = `**${plain(w.display_name || w.handle)}**`, how = w.score === null ? `${w.votes} thanks` : `${w.score.toFixed(2)} stars from ${w.votes} ratings`;
    news.push(w.id === champion(t.slug) ? `- ${name} kept the ${t.name}ship, with ${how}.` : `- ${name} is the new ${t.name}, with ${how}.`);
    if (w.id === champion(t.slug)) { jobs.push(env.DB.prepare('UPDATE belt_reigns SET defenses = defenses + 1 WHERE belt = ?1 AND lost IS NULL').bind(t.slug)); return; }
    jobs.push(
      env.DB.prepare('UPDATE belt_reigns SET lost = ?2 WHERE belt = ?1 AND lost IS NULL').bind(t.slug, to),
      env.DB.prepare('INSERT INTO belt_reigns (belt, member, won, score, votes) VALUES (?1, ?2, ?3, ?4, ?5)').bind(t.slug, w.id, to, w.score, w.votes),
      env.DB.prepare('INSERT INTO member_notices (member, kind, text, created) VALUES (?1, ?2, ?3, ?4)').bind(w.id, 'belt', `You’re the new ${t.name}! The belt shows under your name until somebody takes it from you.`, now()),
    );
  });
  if (news.length) jobs.push(...report(env, to, news));
  // Two visitors can get here together: the month's row lets only the first one in.
  try { await env.DB.batch(jobs); } catch (e) { if (!(await settled(env, to))) throw e; }
}
const settled = (env: Env, month: number) => env.DB.prepare('SELECT month FROM belt_months WHERE month = ?1').bind(month).first();

/** The belts each member holds today: { <member id>: [slug, …] }, best belt first. */
export async function champions(env: Env) {
  if (!(await settled(env, monthStart(0)))) await settle(env, monthStart(-1), monthStart(0));
  const { results } = await env.DB.prepare(`SELECT r.belt, r.member FROM belt_reigns r JOIN members m ON m.id = r.member WHERE r.lost IS NULL AND m.role = 'member' AND ${FREE}`).all<{ belt: string; member: string }>();
  const held: Record<string, string[]> = {};
  for (const t of FAN) { const r = results.find((x) => x.belt === t.slug); if (r) (held[r.member] ??= []).push(t.slug); }
  return held;
}

interface Row { belt: string; member: string | null; won: number; lost: number | null; defenses: number; score: number | null; votes: number | null; handle: string | null; display_name: string | null; avatar: string | null; role: string | null; played_by: string | null; joined: number | null }
/** Every reign, oldest first, with its length and which one it was for that champion. */
export const reigns = async (env: Env, member?: string) => (await history(env, member)).map(({ joined, ...r }) => r);
async function history(env: Env, member?: string) {
  const { results } = await env.DB.prepare(`SELECT r.belt, r.member, r.won, r.lost, r.defenses, r.score, r.votes, m.handle, m.display_name, m.avatar, m.role, m.played_by,
      CASE m.visibility WHEN 'public' THEN m.created END AS joined
    FROM belt_reigns r LEFT JOIN members m ON m.id = r.member ${member ? 'WHERE r.member = ?1' : ''} ORDER BY r.won, r.id`).bind(...(member ? [member] : [])).all<Row>();
  const seen: Record<string, number> = {}, t = now();
  return results.map((r) => {
    const key = `${r.belt} ${r.member}`;
    if (r.member) seen[key] = (seen[key] ?? 0) + 1;
    return {
      belt: r.belt, won: r.won, lost: r.lost, days: Math.max(0, Math.round(((r.lost ?? t) - r.won) / 86400)), no: r.member ? seen[key] : null,
      defenses: r.defenses, score: two(r.score), votes: r.votes, joined: r.joined,
      who: r.handle ? { handle: r.handle, name: r.display_name || r.handle, avatar: r.avatar, ...(staffTag(r.role, r.played_by) && { staff: staffTag(r.role, r.played_by) }) } : null,
    };
  });
}

type Reign = Awaited<ReturnType<typeof history>>[number];
/** The record book: the belts members can win, five lines to a record. Staff belts come with the job, so they don't count. */
export async function records(env: Env) {
  const all = (await history(env)).filter((r): r is Reign & { who: NonNullable<Reign['who']> } => !!r.who && FAN.some((t) => t.slug === r.belt));
  const people = [...new Map(all.map((r) => [r.who.handle, r.who])).values()], end = (r: Reign) => r.lost ?? now();
  const of = (handle: string) => all.filter((r) => r.who.handle === handle);
  const best = <T extends { n: number }>(list: T[]) => list.filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 5);
  const each = (n: (mine: typeof all) => number) => best(people.map((who) => ({ who, n: n(of(who.handle)) })));
  const single = (n: (r: Reign) => number) => best(all.map((r) => ({ who: r.who, belt: r.belt, won: r.won, now: !r.lost, n: n(r) })));
  return {
    titles: each((mine) => mine.length), days: each((mine) => mine.reduce((sum, r) => sum + r.days, 0)),
    longest: single((r) => r.days), defenses: single((r) => r.defenses),
    // Most belts at the same time: count them at the start of each reign.
    doubles: each((mine) => Math.max(...mine.map((r) => mine.filter((x) => x.won <= r.won && end(x) > r.won).length))).filter((x) => x.n > 1),
    youngest: all.filter((r) => r.joined !== null).map((r) => ({ who: r.who, belt: r.belt, won: r.won, n: Math.max(0, Math.round((r.won - r.joined!) / 86400)) })).sort((a, b) => a.n - b.n).slice(0, 5),
  };
}
