// Every rating of Darkstar's, for the match lists: { mine: { "<match id>": 5.82 } }. Everybody can read it.
import { json, type Env } from '../../_lib/env';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const { results } = await env.DB.prepare("SELECT r.match_id, r.rating FROM fan_ratings r JOIN members m ON m.id = r.member WHERE m.role = 'admin' ORDER BY r.updated").all<{ match_id: string; rating: number }>();
  return json({ ok: true, mine: Object.fromEntries(results.map((r) => [r.match_id, r.rating])) });
};
