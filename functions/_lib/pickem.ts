// The pick'em: members say who wins each match on a real show before it starts.
// The cards are in src/data/pickem.json (served as /data/pickem.json); picks and results are in the database.
import type { Env } from './env';
import { now, type Member } from './members';

interface Side { id: string; name: string; champ?: boolean; pics?: string[] }
export interface Card { id: string; name: string; promotion: string; date: string; place: string; closes: string; main: string; source: string; matches: { id: string; title: string; sides: Side[] }[] }
interface Result { show: string; winners: string; minutes: number | null; done: number }
export type Picks = Record<string, string>;
export const NONE = 'none';

export const cards = async (env: Env, request: Request) => (await (await env.ASSETS.fetch(new URL('/data/pickem.json', request.url))).json()) as Card[];
export const bell = (c: Card) => Math.floor(Date.parse(c.closes) / 1000);

/* ---------- seasons: four a year ---------- */
export const seasonOf = (date: string) => `${date.slice(0, 4)}-${Math.ceil(Number(date.slice(5, 7)) / 3)}`;
const seasonName = (s: string) => `${['January to March', 'April to June', 'July to September', 'October to December'][Number(s.slice(5)) - 1]} ${s.slice(0, 4)}`;

/** Picks that name a match on the card and somebody in it, or null. */
export function readPicks(card: Card, raw: unknown, none = false): Picks | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const list = Object.entries(raw as Record<string, unknown>);
  const ok = list.every(([k, v]) => card.matches.some((m) => m.id === k && (m.sides.some((s) => s.id === v) || (none && v === NONE))));
  return list.length && ok ? (Object.fromEntries(list) as Picks) : null;
}
/** The main event's minutes: a whole number, null when left empty, undefined when it makes no sense. */
export const readMinutes = (v: unknown) => (v === null || v === '' || v === undefined ? null : Number.isInteger(v) && (v as number) > 0 && (v as number) <= 120 ? (v as number) : undefined);

export const saveEntry = (env: Env, me: Member, show: string, picks: Picks, lock: string, minutes: number | null) =>
  env.DB.prepare(`INSERT INTO pickem_entries (show, member, picks, lock, minutes, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT(show, member) DO UPDATE SET picks = excluded.picks, lock = excluded.lock, minutes = excluded.minutes, at = excluded.at`).bind(show, me.id, JSON.stringify(picks), lock, minutes, now()).run();

/** Saves the winners and scores everybody again from scratch, so fixing a mistake is just saving it again. */
export function saveResult(env: Env, card: Card, winners: Picks, minutes: number | null, done: boolean) {
  const text = JSON.stringify(winners), hits = "FROM json_each(pickem_entries.picks) p JOIN json_each(?2) w ON w.key = p.key AND w.value = p.value";
  return env.DB.batch([
    env.DB.prepare(`INSERT INTO pickem_results (show, season, winners, decided, minutes, done, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
      ON CONFLICT(show) DO UPDATE SET season = excluded.season, winners = excluded.winners, decided = excluded.decided, minutes = excluded.minutes, done = excluded.done, at = excluded.at`)
      .bind(card.id, seasonOf(card.date), text, Object.values(winners).filter((v) => v !== NONE).length, minutes, done ? 1 : 0, now()),
    env.DB.prepare(`UPDATE pickem_entries SET got = (SELECT COUNT(*) ${hits}), points = (SELECT COUNT(*) + COALESCE(SUM(p.key = pickem_entries.lock), 0) ${hits}) WHERE show = ?1`).bind(card.id, text),
  ]);
}

/* ---------- the boards ---------- */
interface Row { member: string; handle: string; display_name: string; avatar: string; place: number; points: number; got: number; minutes: number | null; shows: number; perfect: number; season: string }
const who = (r: Row) => ({ handle: r.handle, name: r.display_name || r.handle, avatar: r.avatar });
const PEOPLE = 'JOIN members m ON m.id = e.member AND m.banned = 0 AND m.played_by IS NULL';
const TOP = 25;

// Points first, then the closest guess at the main event's time. No guess comes last, and equal guesses share the place.
const tonight = async (env: Env, r: Result) => (await env.DB.prepare(`SELECT e.member, m.handle, m.display_name, m.avatar, e.points, e.got, e.minutes,
    RANK() OVER (ORDER BY e.points DESC, CASE WHEN ?2 IS NULL THEN 0 ELSE COALESCE(ABS(e.minutes - ?2), 999) END) AS place
  FROM pickem_entries e ${PEOPLE} WHERE e.show = ?1 AND e.points IS NOT NULL ORDER BY place, m.handle`).bind(r.show, r.minutes).all<Row>()).results;

// Every finished show in a season added up. Perfect cards break a tie.
const SEASONS = `SELECT r.season, e.member, m.handle, m.display_name, m.avatar, SUM(e.points) AS points, COUNT(*) AS shows, SUM(r.decided > 0 AND e.got = r.decided) AS perfect,
    RANK() OVER (PARTITION BY r.season ORDER BY SUM(e.points) DESC, SUM(r.decided > 0 AND e.got = r.decided) DESC) AS place
  FROM pickem_results r JOIN pickem_entries e ON e.show = r.show ${PEOPLE} WHERE r.done = 1 AND e.points IS NOT NULL GROUP BY r.season, e.member`;
const seasonBoard = async (env: Env, season: string) => (await env.DB.prepare(`SELECT * FROM (${SEASONS}) WHERE season = ?1 ORDER BY place, handle`).bind(season).all<Row>()).results;
const wall = async (env: Env) => (await env.DB.prepare(`SELECT * FROM (${SEASONS}) WHERE place = 1 AND points > 0 AND season < ?1 ORDER BY season DESC, handle LIMIT 40`)
  .bind(seasonOf(new Date().toISOString())).all<Row>()).results.map((r) => ({ season: seasonName(r.season), who: who(r), points: r.points }));

/** How many people have to pick a match before anyone sees how it split. With fewer, you could work out who picked whom. */
const CROWD = 5;
/** How the fans picked, in percent. Before the bell it's only for people who have played, and only for the matches they picked, so nobody can peek first. */
async function crowd(env: Env, card: Card, mine: Picks | null, closed: boolean) {
  if (!closed && !mine) return null;
  const from = `FROM pickem_entries e ${PEOPLE}`;
  const [all, tally] = await env.DB.batch<{ n: number; k: string; v: string }>([
    env.DB.prepare(`SELECT COUNT(*) AS n ${from} WHERE e.show = ?1`).bind(card.id),
    env.DB.prepare(`SELECT p.key AS k, p.value AS v, COUNT(*) AS n ${from} JOIN json_each(e.picks) p WHERE e.show = ?1 GROUP BY p.key, p.value`).bind(card.id),
  ]);
  const split: Record<string, Record<string, number>> = {};
  for (const m of card.matches) {
    const got = m.sides.map((x) => tally.results.find((t) => t.k === m.id && t.v === x.id)?.n ?? 0), sum = got.reduce((a, b) => a + b, 0);
    if (sum >= CROWD && (closed || Object.hasOwn(mine!, m.id))) split[m.id] = Object.fromEntries(m.sides.map((x, i) => [x.id, Math.round((got[i] / sum) * 100)]));
  }
  return { players: all.results[0].n, need: CROWD, split };
}

/** Everything the page draws. Nobody's picks are ever sent to anybody else. */
export async function shown(env: Env, request: Request, me: Member | null, want: string | null) {
  const all = (await cards(env, request)).sort((a, b) => bell(a) - bell(b)), t = now();
  const { results } = await env.DB.prepare('SELECT show, winners, minutes, done FROM pickem_results').all<Result>();
  const state = (c: Card) => (results.some((r) => r.show === c.id && r.done) ? 'done' : bell(c) <= t ? 'live' : 'open');
  const card = all.find((c) => c.id === want) ?? all.find((c) => state(c) !== 'done') ?? all.at(-1);
  const champions = await wall(env);
  if (!card) return { show: null, shows: [], season: null, champions };
  const result = results.find((r) => r.show === card.id), season = seasonOf(card.date);
  const [mine, board, race] = await Promise.all([
    me && env.DB.prepare('SELECT picks, lock, minutes, got, points FROM pickem_entries WHERE show = ?1 AND member = ?2').bind(card.id, me.id).first<{ picks: string; lock: string; minutes: number | null; got: number | null; points: number | null }>(),
    result ? tonight(env, result) : [], seasonBoard(env, season),
  ]);
  const picks = mine ? (JSON.parse(mine.picks) as Picks) : null;
  const line = (r: Row) => ({ who: who(r), place: r.place, points: r.points, you: r.member === me?.id });
  // The top of the board, plus your own line when you're further down.
  const top = <T extends { you: boolean }>(list: T[]) => list.filter((x, i) => i < TOP || x.you);
  return {
    show: {
      ...card, closes: bell(card), state: state(card),
      result: result ? { winners: JSON.parse(result.winners) as Picks, minutes: result.minutes } : null,
      mine: mine ? { ...mine, picks: picks!, place: board.find((r) => r.member === me!.id)?.place ?? null } : null,
      crowd: await crowd(env, card, picks, bell(card) <= t),
      board: top(board.map((r) => ({ ...line(r), got: r.got }))),
    },
    shows: all.map((c) => ({ id: c.id, name: c.name, date: c.date, state: state(c) })),
    season: { name: seasonName(season), board: top(race.map((r) => ({ ...line(r), shows: r.shows, perfect: r.perfect }))) },
    champions,
  };
}
