// Get Blackballed: a member's own Outlaw Territory wrestler. One each.
import ROSTER from '../../src/data/otw-roster.json';
import type { Env } from './env';
import { line, text } from './forum';
import { now, type Member } from './members';
import { impersonates, shape } from './names';
import { ask, BIO, FACES, PROMO, readDraft, SAYS, SIDES, STYLES, type Answers } from './outlaw-writer';

export const DRAFTS = 3;
/** Drafts for the whole site in a day. One costs about 60 of Cloudflare's 10,000 free units, and The Ref needs the rest. */
export const SITE_DRAFTS = 60;
const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast', WAIT = 25_000;

export interface Outlaw extends Answers { id: number; member: string; face: string; bio: string; promo: string; state: 'draft' | 'waiting' | 'up' | 'down'; note: string; created: number; updated: number; hung: number | null }
export type Form = Answers & { face: string };
export const mineOf = (env: Env, member: string) => env.DB.prepare('SELECT * FROM outlaws WHERE member = ?1').bind(member).first<Outlaw>();

/** The answers on the form, or what's wrong with them. */
export function readForm(b: Record<string, unknown>): Form | string {
  const name = line(b.name, 2, 26), home = line(b.home, 2, 32), why = line(b.why, 5, 140), one = (list: object, v: unknown) => typeof v === 'string' && Object.hasOwn(list, v);
  if (!name) return 'Give your wrestler a ring name, 2 to 26 letters';
  if (!home) return 'Say where they’re from, 2 to 32 letters';
  if (!SAYS.includes(String(b.say)) || !one(STYLES, b.style) || !one(SIDES, b.side) || !one(FACES, b.face)) return 'Pick one of each';
  if (!why) return 'Tell us what you did, in 5 to 140 letters';
  return { name, home, why, say: String(b.say), style: String(b.style), side: String(b.side), face: String(b.face) };
}
export const readStory = (b: Record<string, unknown>) => {
  const bio = text(b.bio, BIO), promo = text(b.promo, PROMO);
  return !bio || bio.length < 20 ? `Your bio needs 20 to ${BIO} letters` : !promo || promo.length < 20 ? `Your promo needs 20 to ${PROMO} letters` : { bio, promo };
};

/* ---------- names ---------- */
const plain = (n: string) => n.replace(/["“][^"”]*["”]\s*/g, '').trim();
async function realNames(env: Env, request: Request) {
  const { wrestlers = [] } = await (await env.ASSETS.fetch(new URL('/data/catalog.json', request.url))).json() as { wrestlers?: { name: string }[] };
  return wrestlers.map((w) => plain(w.name));
}
/** Why this can't be the ring name, or null. */
export async function badName(env: Env, request: Request, me: Member, name: string) {
  if (await impersonates(env, me, name)) return 'That name passes for somebody on the staff. Pick another one.';
  const s = shape(name), real = await realNames(env, request), ours = ROSTER.flatMap((g) => g.people.flatMap((p) => [p.name, p.name.replace(/“[^”]+” /, '')]));
  // One-word names have to match exactly, so "Stinger Malloy" is fine.
  const taken = [...real, ...ours].find((n) => shape(n) === s || (/\s/.test(n) && shape(n).length > 8 && s.includes(shape(n))));
  return taken ? `${taken} is already taken. Make up somebody new.` : null;
}
/** A real wrestler's full name in the story, or null. Names that are also plain words, like Big Show, don't count. */
export async function mentions(env: Env, request: Request, story: string) {
  return (await realNames(env, request)).find((n) => /\s/.test(n) && !/^(The|Big) /.test(n) && story.includes(n)) ?? null;
}

/* ---------- the writer ---------- */
export async function write(env: Env, a: Answers) {
  if (!env.AI) return null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const answer = await Promise.race([
      env.AI.run(MODEL, ask(a)),
      new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('too slow')), WAIT); }),
    ]);
    return readDraft((answer as { response?: unknown }).response);
  } catch (e) { console.error('The outlaw writer failed.', (e as Error).message); return null; } finally { if (timer) clearTimeout(timer); }
}
const day = () => { const t = now(); return t - (t % 86400); };
export const draftsLeft = async (env: Env, member: string) => Math.max(0, DRAFTS - ((await env.DB.prepare('SELECT count FROM rate_limits WHERE bucket = ?1 AND window = ?2').bind(`outlaw:${member}`, day()).first<{ count: number }>())?.count ?? 0));
/** Gives a draft back when the AI didn't deliver. */
export const giveBack = (env: Env, member: string) => env.DB.prepare('UPDATE rate_limits SET count = count - 1 WHERE bucket = ?1 AND count > 0').bind(`outlaw:${member}`).run();

/* ---------- saving ---------- */
export const save = (env: Env, me: Member, f: Form, story: { bio: string; promo: string }, state: Outlaw['state'], note = '') => env.DB.prepare(
  `INSERT INTO outlaws (member, name, home, say, style, side, face, why, bio, promo, state, note, created, updated, hung) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?13, ?14)
   ON CONFLICT(member) DO UPDATE SET name = ?2, home = ?3, say = ?4, style = ?5, side = ?6, face = ?7, why = ?8, bio = ?9, promo = ?10, state = ?11, note = ?12, updated = ?13, hung = COALESCE(hung, ?14) RETURNING id`)
  .bind(me.id, f.name, f.home, f.say, f.style, f.side, f.face, f.why, story.bio, story.promo, state, note, now(), state === 'up' ? now() : null).first<{ id: number }>();
/** Whether the last thing the staff did was take this member's outlaw down. It outlives the outlaw itself. */
export const wasTakenDown = async (env: Env, member: string) => (await env.DB.prepare("SELECT action FROM staff_log WHERE about = ?1 AND action IN ('outlaw-up', 'outlaw-down') ORDER BY id DESC LIMIT 1").bind(member).first<{ action: string }>())?.action === 'outlaw-down';

/* ---------- what we send out ---------- */
export type Row = Outlaw & { handle: string; display_name: string; role: string; five?: number };
export const ROW = 'SELECT o.*, m.handle, m.display_name, m.role, EXISTS(SELECT 1 FROM free_seats f WHERE f.member = o.member AND f.given IS NOT NULL) AS five FROM outlaws o JOIN members m ON m.id = o.member WHERE m.banned = 0';
export const out = (o: Row) => ({
  id: o.id, name: o.name, home: o.home, style: STYLES[o.style][0], side: SIDES[o.side][0], face: o.face, why: o.why, bio: o.bio, promo: o.promo, hung: o.hung, by: { handle: o.handle, name: o.display_name || o.handle }, ...(o.five && { five: true }),
});
