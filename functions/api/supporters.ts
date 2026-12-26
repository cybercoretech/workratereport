// The Supporters page: paid-up members who turned their name on.
import { json, type Env } from '../_lib/env';
import { FOUNDERS, SEATS, paidUp } from '../_lib/membership';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const { results } = await env.DB.prepare(`SELECT COALESCE(NULLIF(m.display_name, ''), m.handle) AS name, CASE WHEN m.visibility = 'public' THEN m.handle END AS handle, m.avatar, x.plan, x.seat
    FROM memberships x JOIN members m ON m.id = x.member WHERE x.shown = 1 AND m.banned = 0 AND ${paidUp(env)} ORDER BY x.seat LIMIT 1000`).all<{ name: string; handle: string | null; avatar: string; plan: string; seat: number }>();
  return json({ ok: true, supporters: results.map(({ seat, ...s }) => ({ ...s, seat: SEATS[s.plan].name, founder: seat <= FOUNDERS })) });
};
