// Last Chance Savings & Loan: Outlaw Territory's own made-up money. Nobody can buy it, cash it in or send it to somebody.
// The amounts are in src/data/otw-bank.json. What a member earned on the site is paid in when they look at their passbook.
import BANK from '../../src/data/otw-bank.json';
import ROSTER from '../../src/data/otw-roster.json';
import type { Env } from './env';
import { now, type Member } from './members';

type Pay = { id: string; amount: number; week?: number; line?: string };
const PAY = Object.fromEntries((BANK.pay as Pay[]).map((p) => [p.id, p]));
/** Weeks start on Monday, UTC. */
export const weekOf = (t: number) => Math.floor((t - 4 * 86400) / 604800);
const LINES = 60;

/** Everybody on our roster, by slug. */
export const NAMES: Record<string, string> = Object.fromEntries(ROSTER.flatMap((g) => g.people.map((p) => [p.slug, p.name])));
/** Contract money is filed under season:week:slug. */
const said = (kind: string, ref: string) => {
  const [, week, slug] = ref.split(':');
  return kind === 'open' ? 'Opened the account' : kind === 'bonus' ? `Signing bonus for ${NAMES[slug]}` : kind === 'salary' ? `Week ${week} pay for ${NAMES[slug]}` : PAY[kind]?.line ?? '';
};

/** Why this person can't have an account, or null. */
export const barred = (me: Member) => (me.role === 'admin' ? 'You run the league, so you don’t get an account' : me.played_by ? 'Characters can’t have an account' : null);

export const openAccount = (env: Env, me: Member) => env.DB.prepare("INSERT OR IGNORE INTO otw_bank (member, kind, ref, amount, week, at) VALUES (?1, 'open', '', ?2, ?3, ?4)").bind(me.id, BANK.open, weekOf(now()), now()).run();

/** What pays for whatever they've done since the account opened and hasn't been paid for yet. Running it again changes nothing. */
function earned(env: Env, me: Pick<Member, 'id'>, opened: number) {
  const t = now(), week = weekOf(t);
  // One statement counts what's left of the week and pays it, so two pages opening at once can't pay more.
  const weekly = (kind: string, from: string) => env.DB.prepare(`INSERT OR IGNORE INTO otw_bank (member, kind, ref, amount, week, at)
    SELECT ?1, '${kind}', x.ref, ?3, ?4, ?5 FROM (${from}) x WHERE NOT EXISTS (SELECT 1 FROM otw_bank b WHERE b.member = ?1 AND b.kind = '${kind}' AND b.ref = x.ref)
    ORDER BY x.at LIMIT MAX(0, ?6 - (SELECT COUNT(*) FROM otw_bank WHERE member = ?1 AND kind = '${kind}' AND week = ?4))`).bind(me.id, opened, PAY[kind].amount, week, t, PAY[kind].week!);
  return [
    env.DB.prepare(`INSERT OR IGNORE INTO otw_bank (member, kind, ref, amount, week, at) SELECT ?1, 'poster', '', ?2, ?3, ?4 FROM outlaws WHERE member = ?1 AND state = 'up'`).bind(me.id, PAY.poster.amount, week, t),
    // One deposit for each week they set a game plan.
    env.DB.prepare(`INSERT OR IGNORE INTO otw_bank (member, kind, ref, amount, week, at) SELECT ?1, 'plan', season || ':' || week, ?2, ?3, ?4 FROM otw_plans WHERE member = ?1 AND at >= ?5`).bind(me.id, PAY.plan.amount, week, t, opened),
    weekly('rating', 'SELECT match_id AS ref, created AS at FROM fan_ratings WHERE member = ?1 AND created >= ?2'),
    weekly('thanks', `SELECT p.id AS ref, p.created AS at FROM forum_posts p WHERE p.author = ?1 AND p.state = 'ok' AND p.created >= ?2
      AND EXISTS (SELECT 1 FROM forum_thanks k JOIN members m ON m.id = k.member WHERE k.post = p.id AND k.member <> ?1 AND m.banned = 0 AND m.played_by IS NULL)`),
    // A corrected result corrects the deposit.
    env.DB.prepare(`INSERT INTO otw_bank (member, kind, ref, amount, week, at)
      SELECT ?1, 'pickem', e.show, e.got * ?3, ?4, ?5 FROM pickem_entries e JOIN pickem_results r ON r.show = e.show AND r.done = 1
      WHERE e.member = ?1 AND e.at >= ?2 AND (e.got > 0 OR EXISTS (SELECT 1 FROM otw_bank b WHERE b.member = ?1 AND b.kind = 'pickem' AND b.ref = e.show))
      ON CONFLICT(member, kind, ref) DO UPDATE SET amount = excluded.amount`).bind(me.id, opened, PAY.pickem.amount, week, t),
  ];
}
/** What each of these members has right now, everything they've earned included. Three trips to the database however many there are. */
export async function balances(env: Env, ids: string[]) {
  const who = JSON.stringify(ids), { results: open } = await env.DB.prepare("SELECT member, at FROM otw_bank WHERE kind = 'open' AND member IN (SELECT value FROM json_each(?1))").bind(who).all<{ member: string; at: number }>();
  if (open.length) await env.DB.batch(open.flatMap((o) => earned(env, { id: o.member }, o.at)));
  const { results } = await env.DB.prepare('SELECT member, SUM(amount) AS n FROM otw_bank WHERE member IN (SELECT value FROM json_each(?1)) GROUP BY member').bind(who).all<{ member: string; n: number }>();
  return new Map(ids.map((id) => [id, results.find((r) => r.member === id)?.n ?? 0]));
}

/** The member's passbook: what's in it, the newest lines with the balance after each, and what still pays this week. */
export async function passbook(env: Env, me: Pick<Member, 'id'>) {
  const first = await env.DB.prepare("SELECT at FROM otw_bank WHERE member = ?1 AND kind = 'open'").bind(me.id).first<{ at: number }>();
  if (!first) return { open: false, balance: 0, book: [], left: {} };
  await env.DB.batch(earned(env, me, first.at));
  const [book, paid] = await env.DB.batch<{ kind: string; ref: string; amount: number; at: number; balance: number; n: number }>([
    env.DB.prepare('SELECT kind, ref, amount, at, SUM(amount) OVER (ORDER BY id) AS balance FROM otw_bank WHERE member = ?1 ORDER BY id DESC LIMIT ?2').bind(me.id, LINES),
    env.DB.prepare('SELECT kind, COUNT(*) AS n FROM otw_bank WHERE member = ?1 AND week = ?2 GROUP BY kind').bind(me.id, weekOf(now())),
  ]);
  return {
    open: true, balance: book.results[0].balance,
    book: book.results.map(({ kind, ref, amount, at, balance }) => ({ kind, amount, at, balance, what: said(kind, ref) })),
    left: Object.fromEntries((BANK.pay as Pay[]).filter((p) => p.week).map((p) => [p.id, Math.max(0, p.week! - (paid.results.find((x) => x.kind === p.id)?.n ?? 0))])),
  };
}
