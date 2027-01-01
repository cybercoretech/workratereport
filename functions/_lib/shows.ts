// Outlaw Territory's weekly shows, three a week for six weeks. The clock decides the matches, writes them up and tells the owner.
// The owner reads a show and posts it with one button. The next show waits until this one is up. Nothing here can change a result.
import C from '../../src/data/otw-contracts.json';
import OTW from '../../src/data/otw.json';
import ROSTER from '../../src/data/otw-roster.json';
import S from '../../src/data/otw-shows.json';
import T from '../../src/data/otw-tournament.json';
import { NAMES } from './bank';
import { calendar, firstBell, talent } from './contracts';
import type { Env } from './env';
import { luck, royal, TYPES, wrestle, type Kind } from './match';
import { allow, now, type Member } from './members';
import { mentions, mineOf } from './outlaws';
import { buzz } from './phone';
import { APPROACH, ATTITUDE, nudge, type Plan } from './plans';
import { logged, notice } from './staff';
import { cupState, draw, LEFT, openSpots, payday, plainStory, post as postCup, readStory, settle, talkUp, writeUp, type Person } from './tournament';
import { idOf, label, LAST_PICK, meant, partners, prize, sameTeam, teamNight, titleBouts, titleRows, type OnTheLine } from './titles';

const WEEK = 604800, N = S.season, SHOWS = S.size.length, SATURDAY = 2;
export const showName = (show: number) => OTW.shows[show].name;
/** When a show is on. Null until the season has a date. */
export const airs = (env: Env, week: number, show: number) => { const bell = firstBell(env); return bell === null ? null : bell + (week - 1) * WEEK + S.airs[show] * 3600; };

/* ---------- game plans ---------- */
interface PlanRow { member: string; approach: string; attitude: string; rival: string; rival_member: string | null }
/** The week a plan set right now is for, or null once the season is over. */
const planWeek = (env: Env) => calendar(env).round;
/** Saves a member's plan, or says what's wrong with it. */
export async function savePlan(env: Env, me: Member, b: Record<string, unknown>): Promise<{ status: number; error: string } | null> {
  const week = planWeek(env), no = (status: number, error: string) => ({ status, error });
  if (!week) return no(409, 'The season is over');
  const mine = await mineOf(env, me.id);
  if (mine?.state !== 'up' || !mine.skills) return no(403, 'Hang your wrestler’s poster first');
  const one = (list: object, v: unknown): v is string => typeof v === 'string' && Object.hasOwn(list, v);
  if (!one(APPROACH, b.approach) || !one(ATTITUDE, b.attitude)) return no(422, 'Pick one of each');
  let slug = '', member: string | null = null;
  if (typeof b.rival !== 'string') return no(422, 'Pick a rival, or nobody');
  const wrestler = async (handle: string) => (await env.DB.prepare("SELECT m.id FROM members m JOIN outlaws o ON o.member = m.id AND o.state = 'up' WHERE m.handle = ?1 AND m.banned = 0 AND m.id <> ?2").bind(handle.slice(1), me.id).first<{ id: string }>())?.id ?? null;
  const partner = b.partner ? typeof b.partner === 'string' && b.partner.startsWith('@') && (await wrestler(b.partner)) : null;
  if (partner === false || (b.partner && !partner)) return no(422, 'Pick a partner with a poster up');
  if (b.rival.startsWith('@')) {
    member = await wrestler(b.rival);
    if (!member) return no(422, 'That wrestler’s poster isn’t up');
  } else if (b.rival) { if (!talent(b.rival)) return no(422, 'Pick a rival from the list'); slug = b.rival; }
  await env.DB.prepare(`INSERT INTO otw_plans (season, week, member, approach, attitude, rival, rival_member, at, partner_member) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
    ON CONFLICT(season, week, member) DO UPDATE SET approach = ?4, attitude = ?5, rival = ?6, rival_member = ?7, partner_member = ?9`).bind(N, week, me.id, b.approach, b.attitude, slug, member, now(), partner).run();
  return null;
}

/* ---------- the card ---------- */
export interface Worker extends Person { id: string; skills: Record<string, number>; div: string; group: string; plan: Plan | null; rival: string }
interface SideRow { week: number; show: number; spot: number; side: number; who: string; member: string | null }
const pickOne = (list: object) => { const k = Object.keys(list); return k[Math.floor(luck() * k.length)]; };
const GROUP = new Map(ROSTER.filter((g) => g.stable).flatMap((g) => g.people.map((p) => [p.slug, g.id] as const)));

/** Everybody who can work this week. Our own roster picks a game plan at random. */
async function lockerRoom(env: Env, week: number) {
  const [{ results: members }, { results: plans }] = await Promise.all([
    env.DB.prepare(`SELECT o.member, o.name, o.say, o.skills, o.finisher, o.style, o.side, o.look FROM outlaws o JOIN members m ON m.id = o.member
      WHERE o.state = 'up' AND o.skills <> '' AND m.banned = 0 AND m.played_by IS NULL AND m.role <> 'admin'`).all<{ member: string; name: string; say: string; skills: string; finisher: string; style: string; side: string; look: string }>(),
    env.DB.prepare('SELECT member, approach, attitude, rival, rival_member FROM otw_plans WHERE season = ?1 AND week = ?2').bind(N, week).all<PlanRow>(),
  ]);
  const ours = [...T.roster, ...S.roster].map((p): Worker => ({ id: p.slug, who: p.slug, member: null, name: NAMES[p.slug], skills: p.skills, finisher: p.finisher, style: '', side: '', look: '', div: S.women.includes(p.slug) ? 'she' : 'he', group: GROUP.get(p.slug) ?? '', plan: { approach: pickOne(APPROACH), attitude: pickOne(ATTITUDE) }, rival: '' }));
  const theirs = members.map((o): Worker => { const p = plans.find((x) => x.member === o.member); return { id: `m:${o.member}`, who: '', member: o.member, name: o.name, skills: JSON.parse(o.skills), finisher: o.finisher, style: o.style, side: o.side, look: o.look, div: o.say, group: '', plan: p ? { approach: p.approach, attitude: p.attitude } : null, rival: p ? (p.rival_member ? `m:${p.rival_member}` : p.rival) : '' }; });
  return new Map([...ours, ...theirs].map((w) => [w.id, w]));
}
/** Who has met whom, how often everybody has worked, and who already worked this week. */
function ledger(past: SideRow[], week: number) {
  const met = new Map<string, number>(), times = new Map<string, number>(), worked = new Set<string>();
  for (const x of past) {
    const id = idOf(x); times.set(id, (times.get(id) ?? 0) + 1); if (x.week === week) worked.add(id);
    const foes = past.filter((y) => y.week === x.week && y.show === x.show && y.spot === x.spot && y.side !== x.side);
    if (foes.length === 1) met.set(`${id}|${idOf(foes[0])}`, Math.max(x.week, met.get(`${id}|${idOf(foes[0])}`) ?? 0)); // a battle royal doesn't count as meeting
  }
  return { worked, turn: (w: Worker) => (worked.has(w.id) ? 10 : 0) + (times.get(w.id) ?? 0) + luck(), lately: (a: Worker, b: Worker) => (met.get(`${a.id}|${b.id}`) ?? -9) >= week - 1 };
}
/** Two people for each open match. Rivals first, then whoever hasn't worked this week. On Saturday the members' wrestlers go to the front. */
function pairUp(room: Worker[], { worked, turn: next, lately }: ReturnType<typeof ledger>, show: number, many: number) {
  const free = new Map(room.map((w) => [w.id, w])), cards: [Worker, Worker][] = [], book = (a: Worker, b: Worker) => { free.delete(a.id); free.delete(b.id); cards.push([a, b]); };
  const fits = (a: Worker, b: Worker) => a.div === b.div || a.div === 'they' || b.div === 'they';
  for (const a of [...room].sort(() => luck() - 0.5)) {
    const b = free.get(a.rival);
    if (cards.length < many && free.has(a.id) && b && fits(a, b) && !lately(a, b)) book(a, b);
  }
  // Every member works every week. Saturday can always catch up with four of them, so anybody past that goes first on the nights before.
  const base = new Map(room.map((w) => [w.id, next(w)])), waiting = room.filter((w) => w.member && !worked.has(w.id)).sort((a, b) => base.get(a.id)! - base.get(b.id)!), first = new Set((show === SATURDAY ? waiting : waiting.slice(0, Math.max(0, waiting.length - 4))).map((w) => w.id));
  const owed = (w: Worker) => first.has(w.id), turn = new Map(room.map((w) => [w.id, base.get(w.id)! - (owed(w) ? 1000 : 0)]));
  const again = room.filter((w) => owed(w) && free.has(w.id)).length > many - cards.length ? 4 : 2000; // a rematch right away only when it's that or no match
  for (const a of [...room].sort((x, y) => turn.get(x.id)! - turn.get(y.id)!)) {
    if (cards.length >= many) break;
    if (!free.has(a.id)) continue;
    const cost = (b: Worker) => turn.get(b.id)! + (lately(a, b) ? again : 0) + (a.group && a.group === b.group ? 4 : 0);
    const b = [...free.values()].filter((x) => x.id !== a.id && fits(a, x)).sort((x, y) => cost(x) - cost(y))[0];
    if (b) book(a, b);
  }
  return cards;
}

/* ---------- making a show ---------- */
interface ShowRow { week: number; show: number; made: number; ready: number | null; posted: number | null }
const shows = async (env: Env) => (await env.DB.prepare('SELECT week, show, made, ready, posted FROM otw_shows WHERE season = ?1 ORDER BY week, show').bind(N).all<ShowRow>()).results;

/** Decides every match on one show. It all lands together or not at all, so it can't happen twice. */
async function make(env: Env, week: number, show: number) {
  const cup = await cupState(env);
  if (!cup.entrants.length) return void (await draw(env, null)); // the draw gets a ring of its own
  const [room, rows, wants, { results: past }] = await Promise.all([lockerRoom(env, week), titleRows(env), teamNight(week, show) ? partners(env, week) : new Map<string, string>(),
    env.DB.prepare("SELECT s.week, s.show, s.spot, s.side, s.who, s.member FROM otw_sides s JOIN otw_bouts b ON b.season = s.season AND b.week = s.week AND b.show = s.show AND b.spot = s.spot WHERE s.season = ?1 AND b.type <> 'faceoff'").bind(N).all<SideRow>()]);
  const round = S.cupRound[week - 1], open = round ? openSpots(cup, round) : [], tonight = open.slice(0, S.cups[week - 1][show]);
  const later = open.slice(tonight.length, tonight.length + S.cups[week - 1].slice(show + 1).reduce((n, x) => n + x, 0)), entrant = (seed: number) => cup.entrants.find((e) => e.seed === seed)!;
  const busy = new Set([...tonight, ...later].flatMap((m) => [m.a, m.b]).map((seed) => idOf(entrant(seed))));
  const todo = [env.DB.prepare('INSERT INTO otw_shows (season, week, show, made) VALUES (?1, ?2, ?3, ?4)').bind(N, week, show, now())];
  let spot = 0;
  /** Saves one match. The winner is a place in `people`. */
  const add = (type: Kind | 'faceoff', r: { winner: number; minutes: number; chance: number }, people: (Person & { plan: Plan | null })[], on: { cup?: { round: number; spot: number }; title?: OnTheLine } = {}) => {
    const talk = type === 'faceoff', tag = type === 'tag', w = people[Math.max(0, r.winner)], l = people[tag ? (r.winner ? 0 : 2) : r.winner === 1 ? 0 : 1], line = on.title ?? { title: '', title_round: null, title_spot: null };
    const team = (i: number) => `${people[i].name} and ${people[i + 1].name}`, story = talk ? `${w.name} and ${l.name} stood in the ring for ${r.minutes} minutes, and neither one blinked. They meet in a steel cage for the Territory Crown in week 6.`
      : tag ? `${team(r.winner)} beat ${team(r.winner ? 0 : 2)} in ${r.minutes} minutes. ${w.name} got the win with ${w.finisher}.` : type === 'royal' ? `${w.name} was the last one left in the battle royal after ${r.minutes} minutes. ${l.name} was the last one over the top rope.` : plainStory(r.minutes, w, l, on.cup?.round);
    todo.push(env.DB.prepare('INSERT INTO otw_bouts (season, week, show, spot, type, winner, minutes, chance, rivals, cup_round, cup_spot, title, title_round, title_spot, story) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)')
      .bind(N, week, show, spot, type, r.winner, r.minutes, r.chance, Number(people.some((p) => p.plan?.rival)), on.cup?.round ?? null, on.cup?.spot ?? null, line.title, line.title_round, line.title_spot, `${story} ${meant({ ...line, winner: r.winner }, tag ? team(r.winner) : w.name)}`.trim()));
    people.forEach((p, i) => todo.push(env.DB.prepare('INSERT INTO otw_sides (season, week, show, spot, side, who, member, name, finisher, style, face, look, approach, attitude) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)')
      .bind(N, week, show, spot, i, p.who, p.member, p.name, p.finisher, p.style, p.side, p.look, p.plan?.approach ?? '', p.plan?.attitude ?? '')));
    spot++;
  };
  const planned = (x: { id: string; plan: Plan | null; rival: string } | undefined, foe: string) => (x?.plan ? { ...x.plan, rival: Boolean(x.rival) && x.rival === foe } : null);
  /** Two people in an ordinary match or a title match. */
  const two = (type: Kind, a: Worker, b: Worker, title?: OnTheLine) => {
    const [p, q] = [planned(a, b.id), planned(b, a.id)], r = wrestle({ seed: 0, skills: a.skills }, { seed: 0, skills: b.skills }, type, nudge(p, q));
    add(type, { ...r, winner: r.first ? 0 : 1 }, [{ ...a, plan: p }, { ...b, plan: q }], { title });
  };
  const book = ledger(past, week), out = new Set(cup.matches.filter((m) => m.posted).map((m) => m.loser)), alive = new Set(cup.entrants.filter((e) => !out.has(e.seed)).map(idOf));
  const face = S.faceoff[0] === week && S.faceoff[1] === show ? openSpots(cup, T.rounds.length)[0] : undefined; // the two finalists, a week before the cage
  for (const seed of face ? [face.a, face.b] : []) busy.add(idOf(entrant(seed)));
  const belts = titleBouts({ wants, week, show, room, rows, busy, alive, ...book });
  for (const b of belts) for (const p of b.people) busy.add(p.id);
  const kinds = S.kinds[show], pairs = pairUp([...room.values()].filter((w) => !busy.has(w.id)), book, show, S.size[show] - tonight.length - belts.filter((b) => b.type !== 'tag').length);
  pairs.forEach(([a, b], i) => two(kinds[(week - 1 + i) % kinds.length] as Kind, a, b));
  for (const b of belts) {
    const title = { title: b.title, title_round: b.round, title_spot: b.spot };
    if (b.type === 'tag') { // an extra match, so nobody loses a spot to it. Whoever is first on the winning team gets the pin.
      const people = [b.people.slice(0, 2), b.people.slice(2)].flatMap((t) => (luck() < 0.5 ? t : [t[1], t[0]])), both = (i: number) => ({ seed: 0, skills: Object.fromEntries(Object.keys(people[i].skills).map((k) => [k, (people[i].skills[k] + people[i + 1].skills[k]) / 2])) }), r = wrestle(both(0), both(2), 'tag');
      add('tag', { ...r, winner: r.first ? 0 : 2 }, people.map((p) => ({ ...p, plan: null })), { title }); continue;
    }
    if (b.people.length === 2) { two(b.type, b.people[0], b.people[1], title); continue; }
    const r = royal(b.people.map((p) => p.skills)); // saved from the winner to the first one out
    add(b.type, { ...r, winner: 0 }, r.order.map((i) => ({ ...b.people[i], plan: null })), { title });
  }
  // The tournament goes on last.
  for (const m of tonight) {
    const [x, y] = [entrant(m.a), entrant(m.b)], [p, q] = [planned(room.get(idOf(x)), idOf(y)), planned(room.get(idOf(y)), idOf(x))], r = settle(env, cup, round, m.spot, nudge(p, q));
    if (r.save) todo.push(r.save);
    add(T.rounds[round - 1].type as Kind, { ...r, winner: r.winner === m.a ? 0 : 1 }, [{ ...x, plan: p }, { ...y, plan: q }], { cup: { round, spot: m.spot } });
  }
  if (face) add('faceoff', { winner: -1, minutes: 5 + Math.floor(luck() * 6), chance: 0 }, [face.a, face.b].map((seed) => ({ ...entrant(seed), plan: null })));
  try { await env.DB.batch(todo); } catch (e) { if (!(await shows(env)).some((s) => s.week === week && s.show === show)) throw e; } // somebody else got there first
}

/* ---------- reading one back ---------- */
interface Bout extends OnTheLine { spot: number; type: Kind | 'faceoff'; winner: number; minutes: number; chance: number; rivals: number; cup_round: number | null; cup_spot: number | null; story: string }
interface Side extends SideRow { name: string; finisher: string; style: string; face: string; look: string; approach: string; attitude: string; handle: string | null; display_name: string | null; gone: number }
/** A member who's banned, or whose poster came down, keeps the match but not the name. */
const GONE = `s.who = '' AND (m.id IS NULL OR m.banned = 1 OR NOT EXISTS (SELECT 1 FROM outlaws o WHERE o.member = s.member AND o.state = 'up')) AS gone`;
async function load(env: Env, week: number, show: number) {
  const [b, s] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM otw_bouts WHERE season = ?1 AND week = ?2 AND show = ?3 ORDER BY spot').bind(N, week, show),
    env.DB.prepare(`SELECT s.*, m.handle, m.display_name, ${GONE}
      FROM otw_sides s LEFT JOIN members m ON m.id = s.member WHERE s.season = ?1 AND s.week = ?2 AND s.show = ?3 ORDER BY s.spot, s.side`).bind(N, week, show),
  ]);
  const sides = s.results as unknown as Side[];
  return (b.results as unknown as Bout[]).map((x) => ({ ...x, sides: sides.filter((y) => y.spot === x.spot) }));
}
type Loaded = Awaited<ReturnType<typeof load>>[number];
const person = (s: Side): Person => ({ who: s.who, member: s.member, name: s.name, finisher: s.finisher, style: s.style, side: s.face, look: s.look });
const seen = (s: Side) => ({ slug: s.who || null, name: s.gone ? 'A wrestler who left' : s.name, look: s.look && !s.gone ? JSON.parse(s.look) : null, by: s.member && !s.gone ? { handle: s.handle, name: s.display_name || s.handle } : null });
/** What we send out. The odds are only in the owner's copy. */
const out = (b: Loaded, owner: boolean) => ({
  kind: b.type, type: b.type === 'faceoff' ? 'Face to face' : TYPES[b.type].name, winner: b.winner < 0 ? null : b.winner, minutes: b.minutes, rivals: Boolean(b.rivals), cup: b.cup_round ? T.rounds[b.cup_round - 1].name : null, title: label(b), prize: prize(b), ...(owner && b.winner >= 0 && { chance: b.chance }),
  story: b.sides.filter((s) => s.gone && s.name).reduce((x, s) => x.split(s.name).join(LEFT), b.story),
  sides: b.sides.map((s) => ({ ...seen(s), approach: APPROACH[s.approach]?.name ?? null, attitude: ATTITUDE[s.attitude]?.name ?? null })),
});

/* ---------- the stories ---------- */
const tell = (env: Env, request: Request, show: number, b: Loaded, turn?: number) => {
  if (b.sides.some((s, i) => s.gone && (b.type !== 'royal' || i < 2))) return null;
  if (b.type === 'faceoff') return talkUp(env, request, person(b.sides[0]), person(b.sides[1]), turn);
  const tag = b.type === 'tag', w = b.sides[b.winner], l = b.sides[tag ? (b.winner ? 0 : 2) : b.winner ? 0 : 1], w2 = tag ? b.sides[b.winner + 1].name : '', l2 = tag ? b.sides[b.winner ? 1 : 3].name : '', how = (s: Side, who: string) => (s.approach ? `\n${who} game plan: ${APPROACH[s.approach].name}, ${ATTITUDE[s.attitude].name}` : '');
  return writeUp(env, request, { where: b.cup_round ? `${T.rounds[b.cup_round - 1].name} of the ${T.name}, on ${showName(show)}` : b.title ? `${label(b)}, on ${showName(show)}` : showName(show), type: b.type, minutes: b.minutes, turn, also: tag ? [w2, l2] : [], round: b.cup_round ?? undefined, more: `${how(w, 'The winner\'s')}${how(l, 'The loser\'s')}${b.rivals ? '\nThese two have a grudge.' : ''}${b.title ? `\n${meant(b, tag ? `${w.name} and ${w2}` : w.name)}` : ''}${tag ? `\nThis is two against two. ${w.name}'s partner is ${w2}. ${l.name}'s partner is ${l2}. Use all four names.` : ''}${b.type === 'royal' ? `\n${b.sides.length} wrestlers were in it. The winner threw the loser over the top rope to end it. Call the rest “the others”.` : ''}` }, person(w), person(l));
};
const keep = (env: Env, week: number, show: number, spot: number, story: string) => env.DB.prepare(`UPDATE otw_bouts SET story = ?5 WHERE season = ?1 AND week = ?2 AND show = ?3 AND spot = ?4
  AND EXISTS (SELECT 1 FROM otw_shows WHERE season = ?1 AND week = ?2 AND show = ?3 AND posted IS NULL)`).bind(N, week, show, spot, story);
async function writeShow(env: Env, request: Request, s: ShowRow) {
  const bouts = await load(env, s.week, s.show), stories = await Promise.all(bouts.map((b) => tell(env, request, s.show, b, ((s.week - 1) * SHOWS + s.show) * 7 + b.spot))); // seven apart, so a show never uses the same odd detail twice
  await env.DB.batch([...stories.flatMap((x, i) => (x ? [keep(env, s.week, s.show, bouts[i].spot, x)] : [])),
    env.DB.prepare('UPDATE otw_shows SET ready = ?4 WHERE season = ?1 AND week = ?2 AND show = ?3').bind(N, s.week, s.show, now())]);
  await buzz(env, `${showName(s.show)} is ready to post`, true);
}
/** One step each time the clock rings: decide the next show, or write it up, or remind the owner once a day. */
export async function showTime(env: Env, request: Request) {
  const all = await shows(env), last = all.at(-1);
  if (last && !last.posted) {
    if (!last.ready) return writeShow(env, request, last);
    if (now() - last.ready > 72000 && (await allow(env, 'show-waiting', 1, 86400))) await buzz(env, `${showName(last.show)} is still waiting for you`, true);
    return;
  }
  const n = all.length, week = Math.floor(n / SHOWS) + 1, show = n % SHOWS, due = week > C.weeks ? null : airs(env, week, show);
  if (due !== null && now() >= due) await make(env, week, show);
}

/* ---------- the owner's desk ---------- */
const waiting = async (env: Env, week: unknown, show: unknown) => (await shows(env)).find((s) => s.week === week && s.show === show && !s.posted) ?? null;
/** Another story for one match. The result doesn't move. */
export async function rewrite(env: Env, request: Request, week: unknown, show: unknown, spot: unknown) {
  const s = await waiting(env, week, show);
  if (!s) return { status: 409, error: 'That show is already posted' };
  const b = (await load(env, s.week, s.show)).find((x) => x.spot === spot);
  if (!b) return { status: 422, error: 'Pick a match' };
  const story = await tell(env, request, s.show, b);
  if (story) await keep(env, s.week, s.show, b.spot, story).run();
  return { status: 200, story: story ?? b.story };
}
/** Puts a whole show up and pays everybody who worked it. */
export async function post(env: Env, request: Request, me: Member, week: unknown, show: unknown, stories: unknown) {
  const s = await waiting(env, week, show);
  if (!s) return { status: 409, error: 'That show is already posted' };
  if (!s.ready) return { status: 409, error: 'The stories are still being written. Try again in fifteen minutes.' };
  const bouts = await load(env, s.week, s.show), words = Array.isArray(stories) && stories.length === bouts.length ? stories.map(readStory) : null;
  if (!words) return { status: 422, error: 'Every match needs a story' };
  const short = words.findIndex((w) => !w);
  if (short >= 0) return { status: 422, error: `The story for match ${short + 1} needs 20 to 900 letters` };
  const real = await mentions(env, request, words.join('\n'));
  if (real) return { status: 422, error: `${real} is a real wrestler. Everybody in Outlaw Territory is made up.` };
  // The tournament has its own results and its own pay. Posting one twice does nothing, so this is safe to try again.
  for (const [i, b] of bouts.entries()) if (b.cup_round) await postCup(env, me, b.cup_round, b.cup_spot!, words[i]!, s.week);
  const pay = await payday(env, s.week), title = `${showName(s.show)}, week ${s.week}`, named = (x: Side) => (x.gone ? LEFT : x.name);
  await env.DB.batch([
    ...bouts.map((b, i) => keep(env, s.week, s.show, b.spot, words[i]!)),
    env.DB.prepare('UPDATE otw_shows SET posted = ?4 WHERE season = ?1 AND week = ?2 AND show = ?3 AND posted IS NULL').bind(N, s.week, s.show, now()),
    ...bouts.filter((b) => !b.cup_round && b.type !== 'faceoff').flatMap((b) => b.sides.flatMap((x, i) => {
      const won = sameTeam(b.type, b.winner, i), others = b.sides.filter((_, k) => !sameTeam(b.type, k, i)).map(named).join(' and '), mate = b.type === 'tag' ? ` and ${named(b.sides[i ^ 1])}` : '', more = won && prize(b);
      // With more than two in it, one member can have signed several of them, so each place has its own line at the bank.
      const ref = `s${N}:${s.week}:${s.show}:${b.spot}${b.sides.length > 2 ? `:${i}` : ''}`, how = b.type === 'royal' ? `${won ? 'won' : 'lost'} the battle royal` : `${won ? 'beat' : 'lost to'} ${others}`;
      return [...pay(won ? 'win' : 'loss', x, ref), ...(more ? pay(more, x, ref) : []), ...(x.member && !x.gone ? [notice(env, x.member, 'outlaw', `${x.name}${mate} ${how} on ${title}. ${won && b.title ? `${meant(b, x.name + mate)} ` : ''}The story is on the shows page.`)] : [])];
    })),
    logged(env, me, 'otw-show', { detail: title }),
  ]);
  return { status: 200 };
}
/** The show only the owner has seen, or null. */
export async function desk(env: Env) {
  const all = await shows(env), s = all.find((x) => !x.posted);
  return { next: upNext(env, all), show: s ? { week: s.week, show: s.show, ready: Boolean(s.ready), bouts: (await load(env, s.week, s.show)).map((b) => out(b, true)) } : null };
}

/* ---------- what everybody sees ---------- */
const upNext = (env: Env, all: ShowRow[]) => { const n = all.filter((s) => s.posted).length, week = Math.floor(n / SHOWS) + 1, show = n % SHOWS; return week > C.weeks ? null : { week, show, at: airs(env, week, show) }; };
/** Who holds each title, and every title match that's been posted. The Territory Crown comes from the tournament's final. */
export async function titleBoard(env: Env) {
  const { results } = await env.DB.prepare(`SELECT b.type, b.winner, b.title, b.title_round, b.title_spot, s.*, m.handle, m.display_name, ${GONE} FROM otw_bouts b JOIN otw_shows w ON w.season = b.season AND w.week = b.week AND w.show = b.show AND w.posted IS NOT NULL
    JOIN otw_sides s ON s.season = b.season AND s.week = b.week AND s.show = b.show AND s.spot = b.spot LEFT JOIN members m ON m.id = s.member
    WHERE b.season = ?1 AND (b.title <> '' OR b.cup_round = ?2) ORDER BY b.week, b.show, b.spot, s.side`).bind(N, T.rounds.length).all<Side & OnTheLine & { type: string; winner: number }>();
  const all = results.filter((x) => x.side === x.winner).map((w) => { const bout = results.filter((x) => x.week === w.week && x.show === w.show && x.spot === w.spot), mate = bout.find((x) => x !== w && sameTeam(w.type, x.side, w.side)), others = bout.filter((x) => x !== w && x !== mate), lost = w.type === 'royal' ? [] : others; return { title: w.title || T.title, week: w.week, show: w.show, prize: w.title ? prize(w) : 'title', winner: seen(w), partner: mate ? seen(mate) : null, loser: lost[0] ? seen(lost[0]) : null, loser2: lost[1] ? seen(lost[1]) : null, field: others.length + 1, gone: w.gone || mate?.gone }; });
  const champs = [...new Set(all.map((m) => m.title))].flatMap((title) => {
    const won = all.filter((m) => m.title === title && m.prize), last = won.at(-1);
    return last && !last.gone ? [{ title, ...last.winner, partner: last.partner, week: last.week, show: last.show, defenses: won.length - 1 - won.map((m) => m.prize).lastIndexOf('title') }] : [];
  });
  return { champs, matches: all.map(({ gone: _, ...m }) => m) };
}
/** The posted shows, one of them in full, and the member's own plan. Null when they ask for one that isn't up. */
export async function board(env: Env, me: Member | null, ask: { week: number; show: number } | null) {
  const all = await shows(env), up = all.filter((s) => s.posted), s = ask ? up.find((x) => x.week === ask.week && x.show === ask.show) : up.at(-1);
  if (ask && !s) return null;
  const week = planWeek(env), cal = calendar(env);
  const mine = me && await (async () => {
    const [own, p, { results: foes }, wants] = await Promise.all([
      mineOf(env, me.id), env.DB.prepare(`SELECT p.approach, p.attitude, p.rival, m.handle FROM otw_plans p LEFT JOIN members m ON m.id = p.rival_member WHERE p.season = ?1 AND p.week = ?2 AND p.member = ?3`).bind(N, week ?? 0, me.id).first<{ approach: string; attitude: string; rival: string; handle: string | null }>(),
      env.DB.prepare("SELECT m.id, m.handle, o.name FROM outlaws o JOIN members m ON m.id = o.member WHERE o.state = 'up' AND m.banned = 0 AND m.id <> ?1 ORDER BY o.name LIMIT 300").bind(me.id).all<{ handle: string; name: string; id: string }>(),
      week && week <= LAST_PICK ? partners(env, week) : null,
    ]);
    const poster = own?.state === 'up' && Boolean(own.skills);
    return { poster, name: poster ? own!.name : null, week, locks: cal.closes, plan: p ? { approach: p.approach, attitude: p.attitude, rival: p.handle ? `@${p.handle}` : p.rival } : null, foes: poster ? foes.map(({ id: _, ...f }) => f) : [],
      // Once the last team is in, there's nobody left to pick.
      teams: Boolean(wants), partner: foes.filter((f) => f.id === wants?.get(me.id)).map((f) => `@${f.handle}`)[0] ?? '', pickedBy: poster ? foes.filter((f) => wants?.get(f.id) === me.id).map(({ handle, name }) => ({ handle, name })) : [] };
  })();
  return { next: upNext(env, all), shows: up.map(({ week, show }) => ({ week, show })), show: s ? { week: s.week, show: s.show, bouts: (await load(env, s.week, s.show)).map((b) => out(b, false)) } : null, mine };
}
