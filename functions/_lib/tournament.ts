// The OTW Heavyweight Title Tournament: sixteen wrestlers, one loss and you're out. The owner makes the draw, runs each match
// and posts it. A result is saved before anybody writes about it, and nothing here can change one.
import C from '../../src/data/otw-contracts.json';
import ROSTER from '../../src/data/otw-roster.json';
import T from '../../src/data/otw-tournament.json';
import BANK from '../../src/data/otw-bank.json';
import { NAMES, weekOf } from './bank';
import { calendar, deals } from './contracts';
import type { Env } from './env';
import { luck, wrestle, type Kind } from './match';
import { now, type Member } from './members';
import { mentions, runWriter } from './outlaws';
import { SIDES, STYLES } from './outlaw-writer';
import { logged, notice } from './staff';

const S = T.season, OURS = 8, SIZE = 16, STORY = 900, LEFT = 'a wrestler who left';
const LINES: Record<string, string> = Object.fromEntries(ROSTER.flatMap((g) => g.people.map((p) => [p.slug, p.line])));
interface Entrant { seed: number; who: string; member: string | null; name: string; skills: string; finisher: string; style: string; side: string; look: string; handle: string | null; display_name: string | null; gone: number }
interface Match { round: number; spot: number; winner: number; loser: number; minutes: number; chance: number; story: string; posted: number | null }

const shuffled = <X>(list: X[]) => list.map((x) => [luck(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
const load = async (env: Env) => {
  const [e, m] = await Promise.all([
    // A member who's banned, or whose poster came down, keeps their place but not their name.
    env.DB.prepare(`SELECT e.*, m.handle, m.display_name, e.who = '' AND (m.id IS NULL OR m.banned = 1 OR NOT EXISTS (SELECT 1 FROM outlaws o WHERE o.member = e.member AND o.state = 'up')) AS gone
      FROM otw_entrants e LEFT JOIN members m ON m.id = e.member WHERE e.season = ?1 ORDER BY e.seed`).bind(S).all<Entrant>(),
    env.DB.prepare('SELECT * FROM otw_matches WHERE season = ?1').bind(S).all<Match>(),
  ]);
  return { entrants: e.results, matches: m.results };
};
type State = Awaited<ReturnType<typeof load>>;
/** Who's in a match, once both sides are known. Only posted results count. */
function sides({ matches }: State, round: number, spot: number): [number | null, number | null] {
  if (round === 1) return [T.order[spot * 2], T.order[spot * 2 + 1]];
  const from = (s: number) => matches.find((m) => m.round === round - 1 && m.spot === s && m.posted)?.winner ?? null;
  return [from(spot * 2), from(spot * 2 + 1)];
}

/* ---------- the draw ---------- */
/** Seeds our eight, then up to eight members' wrestlers at random. The roster fills whatever is left. False once a match has been decided. */
export async function draw(env: Env, me: Member) {
  if ((await load(env)).matches.length) return false;
  const { results } = await env.DB.prepare(`SELECT o.member, o.name, o.skills, o.finisher, o.style, o.side, o.look FROM outlaws o JOIN members m ON m.id = o.member
    WHERE o.state = 'up' AND o.skills IS NOT NULL AND o.skills <> '' AND m.banned = 0 AND m.played_by IS NULL AND m.role <> 'admin'`).all<{ member: string; name: string; skills: string; finisher: string; style: string; side: string; look: string | null }>();
  const ours = T.roster.map((p) => ({ who: p.slug, member: null, name: NAMES[p.slug], skills: JSON.stringify(p.skills), finisher: p.finisher, style: '', side: '', look: '' }));
  const theirs = shuffled(results).slice(0, SIZE - OURS).map((o) => ({ ...o, who: '', look: o.look ?? '' }));
  const field = [...ours.slice(0, OURS), ...shuffled([...theirs, ...ours.slice(OURS, SIZE - theirs.length)])];
  await env.DB.batch([
    env.DB.prepare('DELETE FROM otw_entrants WHERE season = ?1').bind(S),
    ...field.map((f, i) => env.DB.prepare('INSERT INTO otw_entrants (season, seed, who, member, name, skills, finisher, style, side, look) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)').bind(S, i + 1, f.who, f.member, f.name, f.skills, f.finisher, f.style, f.side, f.look)),
    logged(env, me, 'otw-draw'),
  ]);
  return true;
}

/* ---------- the story ---------- */
const RULES = `You write up matches for Outlaw Territory Wrestling, a made-up wrestling league set in 1985, for a small-town newspaper.
Write 70 to 110 words about the match below, in one paragraph. Tell it with a straight face: the wrestlers take it seriously, and the funny part is what happens around them.
Rules: The result is final. The winner wins, by the finisher given, and you say so by name near the end. Use both names exactly as written. Do not use any other wrestler's name. Say what each one did, with one small, odd, specific detail. No blood, no injuries, no real people, companies or places. Use no pronouns for somebody unless they are given. Plain American English a 13-year-old can read. Answer with the paragraph and nothing else.`;
const clean = (s: string) => s.replace(/[\r\n<>|]+/g, ' ');
const about = (e: Entrant) => clean(e.who ? LINES[e.who] : [STYLES[e.style]?.[1] && `Somebody who ${STYLES[e.style][1]}.`, SIDES[e.side]?.[1]].filter(Boolean).join(' '));
const typeOf = (round: number) => T.rounds[round - 1].type as Kind;
const plainStory = (m: Match, w: Entrant, l: Entrant) => `${w.name} beat ${l.name} in ${m.minutes} minutes with ${w.finisher}. ${m.round === T.rounds.length ? `${w.name} is the new Outlaw Territory Champion.` : `${w.name} moves on, and ${l.name} is out of the tournament.`}`;
/** The AI's write-up, or null when it's down, too short, skips the winner or brings in somebody real. */
async function write(env: Env, request: Request, m: Match, w: Entrant, l: Entrant) {
  const type = T.types[typeOf(m.round)], said = await runWriter(env, {
    messages: [{ role: 'system', content: RULES }, { role: 'user', content: `Match: ${T.rounds[m.round - 1].name} of the ${T.name}\nKind of match: ${type.name}. ${type.note}\nWinner: ${clean(w.name)}\nThe winner is: ${about(w)}\nThe winner's finisher: ${clean(w.finisher)}\nLoser: ${clean(l.name)}\nThe loser is: ${about(l)}\nLength: ${m.minutes} minutes${m.round === T.rounds.length ? '\nThe winner is the first Outlaw Territory Champion and gets the belt, the Territory Crown.' : ''}` }],
    temperature: 0.8, max_tokens: 320,
  });
  const s = typeof said === 'string' ? said.replace(/\*+|^#+ /gm, '').replace(/\s*—\s*/g, ', ').replace(/\s+/g, ' ').trim() : '';
  return s.length >= 80 && s.length <= STORY && s.includes(w.name) && s.includes(l.name) && !(await mentions(env, request, s)) ? s : null;
}
/** Writes a decided match up again. The result doesn't move. */
export async function rewrite(env: Env, request: Request, round: number, spot: number) {
  const st = await load(env), m = st.matches.find((x) => x.round === round && x.spot === spot);
  if (!m || m.posted) return null;
  const by = (seed: number) => st.entrants.find((e) => e.seed === seed)!, story = await write(env, request, m, by(m.winner), by(m.loser));
  if (story) await env.DB.prepare('UPDATE otw_matches SET story = ?4 WHERE season = ?1 AND round = ?2 AND spot = ?3 AND posted IS NULL').bind(S, round, spot, story).run();
  return { ...m, story: story ?? m.story };
}

/* ---------- a match ---------- */
/** Decides a match and saves it before the story is written. Null if it can't happen yet, or already has. */
export async function run(env: Env, request: Request, me: Member, round: number, spot: number) {
  const st = await load(env), [a, b] = sides(st, round, spot);
  if (!st.entrants.length || !a || !b) return null;
  const [x, y] = [a, b].map((seed) => st.entrants.find((e) => e.seed === seed)!), r = wrestle({ seed: a, skills: JSON.parse(x.skills) }, { seed: b, skills: JSON.parse(y.skills) }, typeOf(round));
  const w = r.winner === a ? x : y, l = w === x ? y : x, story = plainStory({ ...r, round, spot, story: '', posted: null }, w, l);
  const saved = await env.DB.prepare(`INSERT OR IGNORE INTO otw_matches (season, round, spot, winner, loser, minutes, chance, story, decided) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) RETURNING *`)
    .bind(S, round, spot, r.winner, r.loser, r.minutes, r.chance, story, now()).first<Match>();
  if (!saved) return null;
  await logged(env, me, 'otw-run', { detail: `${T.rounds[round - 1].name}, match ${spot + 1}` }).run();
  return rewrite(env, request, round, spot);
}
/** Puts a result up for everybody and pays both sides. */
export async function post(env: Env, me: Member, round: number, spot: number, story: string) {
  const st = await load(env), m = st.matches.find((x) => x.round === round && x.spot === spot);
  if (!m || m.posted) return false;
  const t = now(), week = calendar(env).done, signed = week ? (await deals(env, week)).filter((d) => d.first <= week && !d.banned) : [], final = round === T.rounds.length;
  const by = (seed: number) => st.entrants.find((e) => e.seed === seed)!, amount = (kind: string) => BANK.pay.find((p) => p.id === kind)!.amount;
  // Whoever made the wrestler gets paid, or whoever has them signed. No account, no deposit.
  const pay = (kind: string, e: Entrant) => { const to = e.member ?? signed.find((d) => d.who === e.who)?.member; return to && !e.gone ? [env.DB.prepare(`INSERT OR IGNORE INTO otw_bank (member, kind, ref, amount, week, at)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE EXISTS (SELECT 1 FROM otw_bank WHERE member = ?1 AND kind = 'open')`).bind(to, kind, `t${S}:${round}:${spot}`, amount(kind), weekOf(t), t)] : []; };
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
  const st = await load(env), gone = st.entrants.filter((e) => e.gone && e.name);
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
