// Fan ratings for one match: GET the average/count (and yours), PUT to rate
// (0–5 in quarter steps), DELETE to remove your rating.
// The owner's rating is Darkstar's own: to the hundredth, up to 6 (past 5 is the
// Purple Star), and never part of the fan average.
import { fail, json, type Env } from '../../_lib/env';
import { allow, currentMember, now, type Member } from '../../_lib/members';

async function knownMatch(env: Env, request: Request, id: string) {
  if (!/^[a-z0-9-]{3,100}$/.test(id)) return false;
  const res = await env.ASSETS.fetch(new URL('/data/catalog.json', request.url));
  const c = (await res.json()) as { matches: { id: string }[] };
  return c.matches.some((m) => m.id === id);
}
async function summary(env: Env, id: string, m?: Member | null) {
  const isOwner = m?.role === 'admin', memberId = m?.id;
  const agg = await env.DB.prepare("SELECT COUNT(*) AS n, AVG(r.rating) AS avg FROM fan_ratings r JOIN members m ON m.id = r.member WHERE r.match_id = ?1 AND m.role <> 'admin'").bind(id).first<{ n: number; avg: number | null }>();
  const owner = await env.DB.prepare("SELECT r.rating FROM fan_ratings r JOIN members m ON m.id = r.member WHERE r.match_id = ?1 AND m.role = 'admin' ORDER BY r.updated DESC LIMIT 1").bind(id).first<{ rating: number }>();
  const mine = memberId ? await env.DB.prepare('SELECT rating FROM fan_ratings WHERE match_id = ?1 AND member = ?2').bind(id, memberId).first<{ rating: number }>() : null;
  return { count: agg?.n ?? 0, average: agg?.avg === null || agg?.avg === undefined ? null : Math.round(agg.avg * 100) / 100, mine: mine?.rating ?? null, owner: owner?.rating ?? null, isOwner };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const id = String(params.match);
  const m = await currentMember(env, request);
  return json({ ok: true, ...(await summary(env, id, m)), signedIn: Boolean(m) });
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env, params }) => {
  if (request.headers.get('origin') !== new URL(request.url).origin) return fail(403, 'Bad origin');
  const m = await currentMember(env, request);
  if (!m) return fail(401, 'Sign in to rate matches');
  if (m.played_by) return fail(403, 'Characters can’t vote. Switch back to yourself first.');
  const id = String(params.match);
  if (!(await knownMatch(env, request, id))) return fail(404, 'Unknown match');
  if (!(await allow(env, `rate:${m.id}`, 60, 3600))) return fail(429, 'Too many ratings in an hour. Try again later.');
  let r: number;
  try { r = Number(((await request.json()) as { rating?: unknown }).rating); } catch { return fail(400, 'Bad JSON'); }
  if (m.role === 'admin') {
    if (!Number.isFinite(r) || r < 0 || r > 6 || Math.abs(Math.round(r * 100) - r * 100) > 1e-6) return fail(422, 'Rate from 0 to 6, with at most two decimals');
  } else if (!Number.isFinite(r) || r < 0 || r > 5 || Math.round(r * 4) !== r * 4) return fail(422, 'Rate from 0 to 5 in quarter stars');
  const t = now();
  await env.DB.prepare(`INSERT INTO fan_ratings (member, match_id, rating, created, updated) VALUES (?1, ?2, ?3, ?4, ?4)
    ON CONFLICT(member, match_id) DO UPDATE SET rating = ?3, updated = ?4`).bind(m.id, id, r, t).run();
  return json({ ok: true, ...(await summary(env, id, m)), signedIn: true });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  if (request.headers.get('origin') !== new URL(request.url).origin) return fail(403, 'Bad origin');
  const m = await currentMember(env, request);
  if (!m) return fail(401, 'Sign in first');
  const id = String(params.match);
  await env.DB.prepare('DELETE FROM fan_ratings WHERE member = ?1 AND match_id = ?2').bind(m.id, id).run();
  return json({ ok: true, ...(await summary(env, id, m)), signedIn: true });
};
