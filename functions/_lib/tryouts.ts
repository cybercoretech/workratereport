// The Tryout: ten questions, a short application, the owner's decision, a contract.
// One row per member in `tryouts`; `state` says how far they are.
import type { Env } from './env';
import { now } from './members';
import ROLES from './roles.json';

export const ASKED = 10, PASS = 7;
export const WEEK = 7 * 86400, MONTH = 30 * 86400;
export const HOURS: Record<string, string> = { little: 'Less than an hour', few: 'An hour or two', more: 'Three hours or more', varies: 'It changes' };

interface Asked { q: string; c: string[]; right: number }
export interface Tryout { member: string; state: string; quiz: string; at: number; score: number; tries: number; again: number; roles: string; about: string; link: string; hours: string; updated: number }

export const tryoutOf = (env: Env, member: string) => env.DB.prepare('SELECT * FROM tryouts WHERE member = ?1').bind(member).first<Tryout>();
export const isRole = (id: unknown): id is string => ROLES.some((r) => r.id === id);
export const roleNames = (json: string) => (JSON.parse(json) as string[]).map((id) => ROLES.find((r) => r.id === id)?.name).filter((n): n is string => Boolean(n));

function shuffle<T>(list: T[]) {
  const a = [...list], r = crypto.getRandomValues(new Uint32Array(a.length));
  for (let i = a.length - 1; i > 0; i--) { const j = r[i] % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** Ten questions in a random order, or null while there aren't enough. */
export async function draw(env: Env): Promise<Asked[] | null> {
  const { results } = await env.DB.prepare(`SELECT question, answer, wrong FROM tryout_questions WHERE active = 1 ORDER BY RANDOM() LIMIT ${ASKED}`).all<{ question: string; answer: string; wrong: string }>();
  if (results.length < ASKED) return null;
  return results.map((x) => { const c = shuffle([x.answer, ...(JSON.parse(x.wrong) as string[])]); return { q: x.question, c, right: c.indexOf(x.answer) }; });
}
export const isOpen = async (env: Env) => ((await env.DB.prepare('SELECT COUNT(*) AS n FROM tryout_questions WHERE active = 1').first<{ n: number }>())?.n ?? 0) >= ASKED;

/** What the member may see of their own tryout. During the quiz: one question, never which answer is right. */
export function view(t: Tryout | null) {
  if (!t) return { state: 'new' };
  if (t.state === 'quiz') { const { q, c } = (JSON.parse(t.quiz) as Asked[])[t.at]; return { state: 'quiz', n: t.at + 1, of: ASKED, pass: PASS, question: q, choices: c }; }
  return {
    state: t.state, score: t.score, of: ASKED, pass: PASS,
    ...(['failed', 'declined'].includes(t.state) && { again: t.again, ready: t.again <= now() }),
    ...(['offered', 'signed'].includes(t.state) && { roles: roleNames(t.roles), since: t.updated }),
  };
}
/** Marks one answer. False when that question was already answered. */
export async function mark(env: Env, t: Tryout, pick: number) {
  const right = (JSON.parse(t.quiz) as Asked[])[t.at].right === pick, score = t.score + Number(right), done = t.at + 1 === ASKED, passed = score >= PASS;
  return Boolean(await env.DB.prepare("UPDATE tryouts SET at = at + 1, score = ?3, state = ?4, quiz = ?5, again = ?6, updated = ?7 WHERE member = ?1 AND state = 'quiz' AND at = ?2 RETURNING at")
    .bind(t.member, t.at, score, done ? (passed ? 'passed' : 'failed') : 'quiz', done ? '' : t.quiz, done && !passed ? now() + WEEK : 0, now()).first());
}
