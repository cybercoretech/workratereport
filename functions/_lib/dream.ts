// The dream match bracket: closing a round, drawing the next one, and picking a new 16.
// There is no timer: the first visit after a round closes counts the votes and draws the next round.
import type { Env } from './env';
import { now, type Member } from './members';
import { SITE } from './topic';

export interface Bracket { id: number; state: 'draft' | 'open' | 'done'; round: number; closes: number; modern: string; classic: string; finished: number | null }
interface Match { id: number; bracket: number; round: number; slot: number; a: string; b: string; winner: string | null; votes_a: number | null; votes_b: number | null; called: number; why: string }
export interface Entrant { id: string; name: string; sides: string[]; draw: boolean }
export const FINAL = 3;
const DAY = 86400;

/** The end of a Sunday, Pacific standard time, at least three days off. */
export function closing(from = now()) {
  const d = new Date((from + 3 * DAY) * 1000), t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 7, 59, 59) / 1000;
  for (let i = 0; ; i++) if (new Date((t + i * DAY) * 1000).getUTCDay() === 1 && t + i * DAY >= from + 3 * DAY) return t + i * DAY;
}
export function shuffled<T>(list: T[]) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    // Numbers past the last whole multiple are thrown away, so every order is equally likely.
    const n = i + 1, most = Math.floor(2 ** 32 / n) * n;
    let x: number;
    do x = crypto.getRandomValues(new Uint32Array(1))[0]; while (x >= most);
    const j = x % n;
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const entrants = async (env: Env, request: Request) => (await (await env.ASSETS.fetch(new URL('/data/dream.json', request.url))).json()) as Entrant[];
/** Eight for each side, at random. Whoever was in the last bracket sits this one out. */
export function newSixteen(all: Entrant[], skip: string[]) {
  const pick = (side: string, not: string[]) => shuffled(all.filter((w) => w.draw && w.sides.includes(side) && !not.includes(w.id))).slice(0, 8).map((w) => w.id);
  const classic = pick('classic', skip);
  return { modern: pick('modern', [...skip, ...classic]), classic };
}

const add = (env: Env, bracket: number, round: number, pairs: string[][]) => pairs.map(([a, b], slot) =>
  env.DB.prepare('INSERT INTO dream_matches (bracket, round, slot, a, b) VALUES (?1, ?2, ?3, ?4, ?5)').bind(bracket, round, slot, a, b));
/** A random draw that puts modern (a) against classic (b) for as long as both have someone left. Extras face their own side. */
export function drawn(names: string[], modern: string[]) {
  const m = shuffled(names.filter((x) => modern.includes(x))), c = shuffled(names.filter((x) => !modern.includes(x))), n = Math.min(m.length, c.length);
  const extra = [...m.slice(n), ...c.slice(n)];
  return [...m.slice(0, n).map((a, i) => [a, c[i]]), ...extra.flatMap((a, i) => (i % 2 ? [] : [[a, extra[i + 1]]]))];
}
const tell = 'INSERT INTO member_notices (member, kind, text, created) SELECT m.id, \'dream\', ?1, ?2 FROM members m WHERE m.role = \'admin\'';

/* ---------- The Ref tells the forum ---------- */
// One topic a bracket (match_id "draw-<id>"), with a post for each draw. The Ref isn't a member, so his posts
// have no author; the "ref-draw" line in staff_log is what makes one his (see BY_REF in forum.ts).
const ROUNDS = ['round one', 'the quarterfinals', 'the semifinals', 'the final'];
const pacific = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t * 1000).toLocaleDateString('en-US', { timeZone: 'Etc/GMT+8', ...o });
const card = (list: string[][], name: (id: string) => string) => list.map(([a, b]) => `- ${name(a)} vs. ${name(b)}`).join('\n');
function drawText(round: number, list: string[][], closes: number, name: (id: string) => string) {
  const vote = `Voting closes Sunday, ${pacific(closes, { month: 'long', day: 'numeric' })}, at 11:59 PM Pacific. [Cast your vote](${SITE}/dream/)`;
  if (round === FINAL) return `**It’s down to two. This is the final.**\n\n${card(list, name)}\n\n${vote}`;
  return `**The draw for ${ROUNDS[round]}**\n\n${card(list, name)}\n\n${vote}`;
}
function resultText(round: Match[], name: (id: string) => string) {
  return round.map((m) => {
    const lost = m.winner === m.a ? m.b : m.a, all = m.votes_a! + m.votes_b!;
    return `- **${name(m.winner!)}** beat ${name(lost)} ${m.called ? 'on Darkstar’s call' : `with ${Math.round((Math.max(m.votes_a!, m.votes_b!) / all) * 100)}% of the vote`}`;
  }).join('\n');
}
/** Belongs in the same batch as the draw it's about, so both happen or neither does. */
const say = (env: Env, b: Bracket, body: string, t: number) => [
  env.DB.prepare('INSERT INTO forum_posts (thread, body, created) SELECT id, ?2, ?3 FROM forum_threads WHERE match_id = ?1').bind(`draw-${b.id}`, body, t),
  env.DB.prepare("INSERT INTO staff_log (action, post, thread, created) SELECT 'ref-draw', MAX(p.id), t.id, ?2 FROM forum_threads t JOIN forum_posts p ON p.thread = t.id WHERE t.match_id = ?1 GROUP BY t.id").bind(`draw-${b.id}`, t),
  env.DB.prepare('UPDATE forum_threads SET posts = posts + 1, last_post = ?2 WHERE match_id = ?1').bind(`draw-${b.id}`, t),
];
const namer = (all: Entrant[]) => (id: string) => all.find((w) => w.id === id)?.name ?? id;
const announced = (env: Env, b: Bracket) => env.DB.prepare('SELECT 1 FROM forum_threads WHERE match_id = ?1').bind(`draw-${b.id}`).first();
/** Starts the bracket's topic with the draw that's on now. */
async function announce(env: Env, request: Request, b: Bracket) {
  const list = (await matches(env, b)).filter((m) => m.round === b.round).map((m) => [m.a, m.b]), t = now();
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO forum_threads (room, match_id, title, created, last_post) VALUES ('main-event', ?1, ?2, ?3, ?3)").bind(`draw-${b.id}`, `Dream matches: Modern vs. Classic, ${pacific(t, { month: 'long', year: 'numeric' })}`, t),
      ...say(env, b, drawText(b.round, list, b.closes, namer(await entrants(env, request))), t),
    ]);
  } catch (e) { if (!(await announced(env, b))) throw e; } // somebody else's visit got there first
}

/** Opens a bracket: draws round one and starts the clock. */
export const openBracket = (env: Env, b: Bracket) => env.DB.batch([
  ...add(env, b.id, 0, drawn([...JSON.parse(b.modern), ...JSON.parse(b.classic)], JSON.parse(b.modern))),
  env.DB.prepare("UPDATE dream_brackets SET state = 'open', round = 0, closes = ?2 WHERE id = ?1").bind(b.id, closing()),
]);

const matches = async (env: Env, b: Bracket) => (await env.DB.prepare('SELECT * FROM dream_matches WHERE bracket = ?1 ORDER BY round, slot').bind(b.id).all<Match>()).results;
export const latest = (env: Env, draft = false) => env.DB.prepare(`SELECT * FROM dream_brackets WHERE state ${draft ? '=' : '<>'} 'draft' ORDER BY id DESC LIMIT 1`).first<Bracket>();

/** Counts a round that has closed and draws the next. Ties wait for the owner. */
export async function settle(env: Env, request: Request) {
  const b = await latest(env), t = now();
  if (b?.state !== 'open') return;
  if (!(await announced(env, b))) await announce(env, request, b);
  if (b.closes > t) return;
  const count = (side: string) => `(SELECT COUNT(*) FROM dream_votes v JOIN members m ON m.id = v.member WHERE v.match = dream_matches.id AND v.pick = dream_matches.${side} AND m.banned = 0)`;
  const here = 'bracket = ?1 AND round = ?2';
  await env.DB.batch([
    // The first visit after the round closed is the only one that finds votes still uncounted, so the owner hears about a tie once.
    env.DB.prepare(`INSERT INTO member_notices (member, kind, text, created) SELECT m.id, 'dream', ?3, ?4 FROM members m WHERE m.role = 'admin'
      AND EXISTS (SELECT 1 FROM dream_matches WHERE ${here} AND votes_a IS NULL AND ${count('a')} = ${count('b')})`)
      .bind(b.id, b.round, 'The dream match round closed with a tie. Make the call on the Dream matches page, and the next round gets drawn.', t),
    env.DB.prepare(`UPDATE dream_matches SET votes_a = ${count('a')}, votes_b = ${count('b')} WHERE ${here} AND votes_a IS NULL`).bind(b.id, b.round),
    env.DB.prepare(`UPDATE dream_matches SET winner = CASE WHEN votes_a > votes_b THEN a ELSE b END WHERE ${here} AND winner IS NULL AND votes_a <> votes_b`).bind(b.id, b.round),
  ]);
  const round = (await matches(env, b)).filter((m) => m.round === b.round);
  if (round.some((m) => !m.winner)) return;
  const won = round.map((m) => m.winner!);
  const all = await entrants(env, request), name = namer(all), results = resultText(round, name);
  let jobs;
  if (b.round === FINAL) {
    const next = newSixteen(all, [...JSON.parse(b.modern), ...JSON.parse(b.classic)]);
    jobs = [
      env.DB.prepare('INSERT INTO dream_brackets (id, modern, classic) VALUES (?1, ?2, ?3)').bind(b.id + 1, JSON.stringify(next.modern), JSON.stringify(next.classic)),
      env.DB.prepare("UPDATE dream_brackets SET state = 'done', finished = ?2 WHERE id = ?1").bind(b.id, t),
      env.DB.prepare(tell).bind('The dream match final is over, and a new 16 is ready. Look it over on the Dream matches page and open it when you’re happy.', t),
      ...say(env, b, `**That’s the bell. ${name(won[0])} wins the bracket!**\n\n${results}\n\nA new 16 is on the way.`, t),
    ];
  } else {
    const draw = drawn(won, JSON.parse(b.modern)), closes = closing();
    jobs = [...add(env, b.id, b.round + 1, draw), env.DB.prepare('UPDATE dream_brackets SET round = ?2, closes = ?3 WHERE id = ?1').bind(b.id, b.round + 1, closes),
      ...say(env, b, `**That’s the bell. Here are the winners from ${ROUNDS[b.round]}:**\n\n${results}\n\n${drawText(b.round + 1, draw, closes, name)}`, t)];
  }
  // Two visitors can get here together: the unique rows let only the first draw in.
  try { await env.DB.batch(jobs); } catch (e) { const x = await env.DB.prepare('SELECT state, round FROM dream_brackets WHERE id = ?1').bind(b.id).first<Bracket>(); if (x?.state === 'open' && x.round === b.round) throw e; }
}

/** What the page draws. Scores of an open round go only to members who voted in that match. */
export async function shown(env: Env, me: Member | null) {
  const b = await latest(env);
  if (!b) return null;
  const [all, { results: votes }, { results: topics }] = await Promise.all([matches(env, b),
    env.DB.prepare(`SELECT v.match, SUM(v.pick = x.a) AS a, SUM(v.pick = x.b) AS b, MAX(CASE WHEN v.member = ?2 THEN v.pick END) AS mine
      FROM dream_votes v JOIN dream_matches x ON x.id = v.match JOIN members m ON m.id = v.member WHERE x.bracket = ?1 AND m.banned = 0 GROUP BY v.match`).bind(b.id, me?.id ?? '').all<{ match: number; a: number; b: number; mine: string | null }>(),
    env.DB.prepare("SELECT t.id, t.match_id FROM forum_threads t JOIN dream_matches x ON t.match_id = 'dream-' || x.id WHERE x.bracket = ?1 AND t.hidden = 0").bind(b.id).all<{ id: number; match_id: string }>()]);
  const rounds: unknown[][] = [];
  for (const m of all) {
    const v = votes.find((x) => x.match === m.id), over = m.votes_a !== null;
    (rounds[m.round] ??= []).push({
      id: m.id, a: m.a, b: m.b, winner: m.winner, called: !!m.called, why: m.why, mine: v?.mine ?? null,
      ...(over ? { votes_a: m.votes_a, votes_b: m.votes_b } : v?.mine ? { votes_a: v.a, votes_b: v.b } : {}),
      thread: topics.find((t) => t.match_id === `dream-${m.id}`)?.id ?? null,
    });
  }
  return { id: b.id, state: b.state, round: b.round, closes: b.closes, waiting: b.state === 'open' && b.closes <= now(), rounds };
}
export const winners = async (env: Env) => (await env.DB.prepare(`SELECT b.id, b.finished, m.winner, CASE m.winner WHEN m.a THEN m.b ELSE m.a END AS beat FROM dream_brackets b
  JOIN dream_matches m ON m.bracket = b.id AND m.round = ${FINAL} WHERE b.state = 'done' ORDER BY b.id DESC LIMIT 24`).all<{ id: number; finished: number; winner: string; beat: string }>()).results;

/** The two names in a match, for its forum topic. */
export async function topicTitle(env: Env, request: Request, id: string) {
  const m = await env.DB.prepare('SELECT a, b FROM dream_matches WHERE id = ?1').bind(Number(id)).first<{ a: string; b: string }>();
  if (!m) return null;
  const all = await entrants(env, request), name = (x: string) => all.find((w) => w.id === x)?.name ?? x;
  return `Dream match: ${name(m.a)} vs. ${name(m.b)}`;
}
