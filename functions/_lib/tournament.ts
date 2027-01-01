// The OTW Heavyweight Title Tournament: sixteen wrestlers, one loss and you're out. The weekly shows run its matches
// (shows.ts), and the owner can also run one by hand. A result is saved before anybody writes about it, and nothing here can change one.
import C from '../../src/data/otw-contracts.json';
import ROSTER from '../../src/data/otw-roster.json';
import T from '../../src/data/otw-tournament.json';
import BANK from '../../src/data/otw-bank.json';
import { NAMES, weekOf } from './bank';
import { calendar, deals } from './contracts';
import type { Env } from './env';
import { luck, TYPES, wrestle, type Kind, type Nudge } from './match';
import { now, type Member } from './members';
import { mentions, runWriter } from './outlaws';
import { SIDES, STYLES } from './outlaw-writer';
import { logged, notice } from './staff';

const S = T.season, OURS = 8, SIZE = 16, STORY = 900;
export const LEFT = 'a wrestler who left';
const LINES: Record<string, string> = Object.fromEntries(ROSTER.flatMap((g) => g.people.map((p) => [p.slug, p.line])));
/** What a story or a payday needs to know about somebody. */
export interface Person { who: string; member: string | null; name: string; finisher: string; style: string; side: string; look: string }
interface Entrant extends Person { seed: number; skills: string; handle: string | null; display_name: string | null; gone: number }
interface Match { round: number; spot: number; winner: number; loser: number; minutes: number; chance: number; story: string; posted: number | null }

const shuffled = <X>(list: X[]) => list.map((x) => [luck(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
export const cupState = async (env: Env) => {
  const [e, m] = await Promise.all([
    // A member who's banned, or whose poster came down, keeps their place but not their name.
    env.DB.prepare(`SELECT e.*, m.handle, m.display_name, e.who = '' AND (m.id IS NULL OR m.banned = 1 OR NOT EXISTS (SELECT 1 FROM outlaws o WHERE o.member = e.member AND o.state = 'up')) AS gone
      FROM otw_entrants e LEFT JOIN members m ON m.id = e.member WHERE e.season = ?1 ORDER BY e.seed`).bind(S).all<Entrant>(),
    env.DB.prepare('SELECT * FROM otw_matches WHERE season = ?1').bind(S).all<Match>(),
  ]);
  return { entrants: e.results, matches: m.results };
};
type State = Awaited<ReturnType<typeof cupState>>;
/** Who's in a match, once both sides are known. Only posted results count. */
function sides({ matches }: State, round: number, spot: number): [number | null, number | null] {
  if (round === 1) return [T.order[spot * 2], T.order[spot * 2 + 1]];
  const from = (s: number) => matches.find((m) => m.round === round - 1 && m.spot === s && m.posted)?.winner ?? null;
  return [from(spot * 2), from(spot * 2 + 1)];
}
/** The matches in a round that can go on a show: both sides known, and not posted yet. */
export const openSpots = (st: State, round: number) => Array.from({ length: SIZE >> round }, (_, spot) => { const [a, b] = sides(st, round, spot); return { spot, a: a!, b: b! }; })
  .filter((m) => m.a && m.b && !st.matches.some((x) => x.round === round && x.spot === m.spot && x.posted));

/* ---------- the draw ---------- */
/** Seeds our eight, then up to eight members' wrestlers at random. The roster fills whatever is left. False once a match has been decided. */
export async function draw(env: Env, me: Member | null) {
  if ((await cupState(env)).matches.length) return false;
  const { results } = await env.DB.prepare(`SELECT o.member, o.name, o.skills, o.finisher, o.style, o.side, o.look FROM outlaws o JOIN members m ON m.id = o.member
    WHERE o.state = 'up' AND o.skills IS NOT NULL AND o.skills <> '' AND m.banned = 0 AND m.played_by IS NULL AND m.role <> 'admin'`).all<{ member: string; name: string; skills: string; finisher: string; style: string; side: string; look: string | null }>();
  const ours = T.roster.map((p) => ({ who: p.slug, member: null, name: NAMES[p.slug], skills: JSON.stringify(p.skills), finisher: p.finisher, style: '', side: '', look: '' }));
  const theirs = shuffled(results).slice(0, SIZE - OURS).map((o) => ({ ...o, who: '', look: o.look ?? '' }));
  const field = [...ours.slice(0, OURS), ...shuffled([...theirs, ...ours.slice(OURS, SIZE - theirs.length)])];
  await env.DB.batch([
    env.DB.prepare('DELETE FROM otw_entrants WHERE season = ?1').bind(S),
    ...field.map((f, i) => env.DB.prepare('INSERT INTO otw_entrants (season, seed, who, member, name, skills, finisher, style, side, look) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)').bind(S, i + 1, f.who, f.member, f.name, f.skills, f.finisher, f.style, f.side, f.look)),
    ...(me ? [logged(env, me, 'otw-draw')] : []),
  ]);
  return true;
}

/* ---------- the story ---------- */
const RULES = `You write up matches for Outlaw Territory Wrestling, a made-up wrestling league set in 1985, for a small-town newspaper.
Write 70 to 110 words about the match below, in one paragraph. Tell it with a straight face: the wrestlers take it seriously, and the funny part is what happens around them.
Rules: The result is final. The winner wins, by the finisher given, and you say so by name near the end. Use every name below exactly as written, and no other wrestler's name. Say what each one did, with one small, odd, specific detail. No blood, no injuries, no real people, companies or places. Use no pronouns for somebody unless they are given. Plain American English a 13-year-old can read. Answer with the paragraph and nothing else.`;
const clean = (s: string) => s.replace(/[\r\n<>|]+/g, ' ');
const about = (e: Person) => clean(e.who ? LINES[e.who] : [STYLES[e.style]?.[1] && `Somebody who ${STYLES[e.style][1]}.`, SIDES[e.side]?.[1]].filter(Boolean).join(' '));
const typeOf = (round: number) => T.rounds[round - 1].type as Kind;
export const plainStory = (minutes: number, w: Person, l: Person, round?: number) => `${w.name} beat ${l.name} in ${minutes} minutes with ${w.finisher}.${!round ? '' : round === T.rounds.length ? ` ${w.name} is the new Outlaw Territory Champion.` : ` ${w.name} moves on, and ${l.name} is out of the tournament.`}`;
const tidy = (said: unknown) => (typeof said === 'string' ? said.replace(/\*+|^#+ /gm, '').replace(/\s*—\s*/g, ', ').replace(/\s+/g, ' ').trim() : '');
const usable = async (env: Env, request: Request, s: string, names: string[]) => (s.length >= 80 && s.length <= STORY && names.every((n) => s.includes(n)) && !(await mentions(env, request, s)) ? s : null);
const TALK = `You write about Outlaw Territory Wrestling, a made-up wrestling league set in 1985, for a small-town newspaper.
Write 70 to 110 words, in one paragraph, about two wrestlers standing face to face in the ring and talking, the week before their title match in a steel cage. Tell it with a straight face: they take it seriously, and the funny part is what happens around them.
Rules: There is no match and no fight tonight, nobody wins and nobody is touched. Give each of them one short line to say. Don't say who will win the cage match. Use both names exactly as written, and no other wrestler's name. One small, odd, specific detail. No real people, companies or places. Use no pronouns for somebody unless they are given. Plain American English a 13-year-old can read. Answer with the paragraph and nothing else.`;
/** The two finalists, face to face. Null for the same reasons as a match. */
export const talkUp = async (env: Env, request: Request, a: Person, b: Person) => usable(env, request, tidy(await runWriter(env, { messages: [{ role: 'system', content: TALK }, { role: 'user', content: [a, b].map((p) => `Name: ${clean(p.name)}\n${clean(p.name)} is: ${about(p)}`).join('\n') }], temperature: 0.8, max_tokens: 320 })), [a.name, b.name]);
/** The AI's write-up, or null when it's down, too short, skips the winner or brings in somebody real. */
export async function writeUp(env: Env, request: Request, m: { where: string; type: Kind; minutes: number; round?: number; more?: string; also?: string[] }, w: Person, l: Person) {
  const type = TYPES[m.type], said = await runWriter(env, {
    messages: [{ role: 'system', content: RULES }, { role: 'user', content: `Match: ${m.where}\nKind of match: ${type.name}. ${type.note}\nWinner: ${clean(w.name)}\nThe winner is: ${about(w)}\nThe winner's finisher: ${clean(w.finisher)}\nLoser: ${clean(l.name)}\nThe loser is: ${about(l)}\nLength: ${m.minutes} minutes${m.more ?? ''}${m.round === T.rounds.length ? '\nThe winner is the first Outlaw Territory Champion and gets the belt, the Territory Crown.' : ''}` }],
    temperature: 0.8, max_tokens: 320,
  });
  return usable(env, request, tidy(said), [w.name, l.name, ...(m.also ?? [])]);
}
const write = (env: Env, request: Request, m: Match, w: Person, l: Person) => writeUp(env, request, { where: `${T.rounds[m.round - 1].name} of the ${T.name}`, type: typeOf(m.round), minutes: m.minutes, round: m.round }, w, l);
/** Writes a decided match up again. The result doesn't move. */
export async function rewrite(env: Env, request: Request, round: number, spot: number) {
  const st = await cupState(env), m = st.matches.find((x) => x.round === round && x.spot === spot);
  if (!m || m.posted) return null;
  const by = (seed: number) => st.entrants.find((e) => e.seed === seed)!, story = await write(env, request, m, by(m.winner), by(m.loser));
  if (story) await env.DB.prepare('UPDATE otw_matches SET story = ?4 WHERE season = ?1 AND round = ?2 AND spot = ?3 AND posted IS NULL').bind(S, round, spot, story).run();
  return { ...m, story: story ?? m.story };
}

/* ---------- a match ---------- */
/** One match for a show: what happened, and the statement that saves it. If the owner already ran it by hand, that result stands. */
export function settle(env: Env, st: State, round: number, spot: number, n?: Nudge) {
  const had = st.matches.find((x) => x.round === round && x.spot === spot);
  if (had) return { ...had, save: null };
  const [x, y] = sides(st, round, spot).map((seed) => st.entrants.find((e) => e.seed === seed)!), r = wrestle({ seed: x.seed, skills: JSON.parse(x.skills) }, { seed: y.seed, skills: JSON.parse(y.skills) }, typeOf(round), n), [w, l] = r.first ? [x, y] : [y, x];
  return { winner: r.winner, minutes: r.minutes, chance: r.chance, save: env.DB.prepare('INSERT INTO otw_matches (season, round, spot, winner, loser, minutes, chance, story, decided) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) RETURNING *')
    .bind(S, round, spot, r.winner, r.loser, r.minutes, r.chance, plainStory(r.minutes, w, l, round), now()) };
}
/** Decides a match and saves it before the story is written. Null if it can't happen yet, or already has. */
export async function run(env: Env, request: Request, me: Member, round: number, spot: number) {
  const st = await cupState(env), [a, b] = sides(st, round, spot);
  if (!st.entrants.length || !a || !b) return null;
  const { save } = settle(env, st, round, spot);
  if (!save) return null;
  try { await save.run(); } catch (e) { if ((await cupState(env)).matches.some((m) => m.round === round && m.spot === spot)) return null; throw e; } // somebody else got there first
  await logged(env, me, 'otw-run', { detail: `${T.rounds[round - 1].name}, match ${spot + 1}` }).run();
  return rewrite(env, request, round, spot);
}
/** Who gets paid when somebody works in a given week: whoever made the wrestler, or whoever has them signed. No account, no deposit. */
export async function payday(env: Env, week: number) {
  const t = now(), signed = week ? (await deals(env, week)).filter((d) => d.first <= week && !d.banned) : [];
  return (kind: string, e: { who: string; member: string | null; gone: number }, ref: string) => { const to = e.member ?? signed.find((d) => d.who === e.who)?.member; return to && !e.gone ? [env.DB.prepare(`INSERT OR IGNORE INTO otw_bank (member, kind, ref, amount, week, at)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE EXISTS (SELECT 1 FROM otw_bank WHERE member = ?1 AND kind = 'open')`).bind(to, kind, ref, BANK.pay.find((p) => p.id === kind)!.amount, weekOf(t), t)] : []; };
}
/** Puts a result up for everybody and pays both sides. */
export async function post(env: Env, me: Member, round: number, spot: number, story: string, week = calendar(env).done) {
  const st = await cupState(env), m = st.matches.find((x) => x.round === round && x.spot === spot);
  if (!m || m.posted) return false;
  const t = now(), paid = await payday(env, week), final = round === T.rounds.length, by = (seed: number) => st.entrants.find((e) => e.seed === seed)!, pay = (kind: string, e: Entrant) => paid(kind, e, `t${S}:${round}:${spot}`);
  const [w, l] = [by(m.winner), by(m.loser)], what = T.rounds[round - 1].name.toLowerCase();
  const tell = (e: Entrant, words: string) => (e.member && !e.gone ? [notice(env, e.member, 'outlaw', words)] : []);
  await env.DB.batch([
    env.DB.prepare('UPDATE otw_matches SET posted = ?4, story = ?5 WHERE season = ?1 AND round = ?2 AND spot = ?3 AND posted IS NULL').bind(S, round, spot, t, story),
    ...pay('win', w), ...pay('loss', l), ...(final ? pay('title', w) : []),
    ...tell(w, final ? `${w.name} beat ${l.gone ? LEFT : l.name} and won the Territory Crown.` : `${w.name} beat ${l.gone ? LEFT : l.name} in the ${what} and moves on. The story is on the tournament page.`),
    ...tell(l, `${l.name} lost to ${w.gone ? LEFT : w.name} in the ${what}. The story is on the tournament page.`),
    logged(env, me, 'otw-post', { detail: `${T.rounds[round - 1].name}, match ${spot + 1}` }),
  ]);
  return true;
}

/* ---------- what we send out ---------- */
/** The bracket. Results that aren't posted yet are only in the owner's copy. */
export async function bracket(env: Env, owner = false) {
  const st = await cupState(env), gone = st.entrants.filter((e) => e.gone && e.name);
  const told = (s: string) => gone.reduce((x, e) => x.split(e.name).join(LEFT), s);
  const final = st.matches.find((m) => m.round === T.rounds.length && m.posted);
  return {
    entrants: st.entrants.map((e) => ({ seed: e.seed, slug: e.who || null, name: e.gone ? 'A wrestler who left' : e.name, look: e.look && !e.gone ? JSON.parse(e.look) : null, by: e.member && !e.gone ? { handle: e.handle, name: e.display_name || e.handle } : null })),
    rounds: T.rounds.map((r, i) => ({ name: r.name, matches: Array.from({ length: SIZE >> (i + 1) }, (_, spot) => {
      const [a, b] = st.entrants.length ? sides(st, i + 1, spot) : [null, null], m = st.matches.find((x) => x.round === i + 1 && x.spot === spot);
      return { spot, a, b, ...(m?.posted ? { winner: m.winner, minutes: m.minutes, story: told(m.story), posted: m.posted } : m && owner ? { winner: m.winner, minutes: m.minutes, story: m.story, chance: m.chance } : {}) };
    }) })),
    champion: final?.winner ?? null,
  };
}
export const readStory = (s: unknown) => (typeof s === 'string' && s.trim().length >= 20 && s.trim().length <= STORY ? s.trim() : null);
