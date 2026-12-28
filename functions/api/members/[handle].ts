// A member's public profile, respecting their visibility setting.
import { fail, json, type Env } from '../../_lib/env';
import { reigns } from '../../_lib/belts';
import { corner, pageOf } from '../../_lib/profile';
import { currentMember, now, publicMember, type Member } from '../../_lib/members';

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const handle = String(params.handle).toLowerCase();
  const m = await env.DB.prepare('SELECT * FROM members WHERE handle = ?1 AND (banned = 0 OR (banned_until > 0 AND banned_until <= ?2))').bind(handle, now()).first<Member>();
  if (!m) return fail(404, 'No member with that handle');
  if (m.played_by) m.player = (await env.DB.prepare("SELECT COALESCE(NULLIF(display_name, ''), handle) AS name FROM members WHERE id = ?1").bind(m.played_by).first<{ name: string }>())?.name;
  const viewer = await currentMember(env, request);
  const self = viewer?.id === m.id;
  if (!self && (m.visibility === 'private' || (m.visibility === 'members' && !viewer))) {
    return json({ ok: true, member: { handle: m.handle, display_name: m.display_name || m.handle, avatar: m.avatar, hidden: true } });
  }
  const [{ results }, won, page, other] = await Promise.all([
    env.DB.prepare('SELECT match_id, rating, updated FROM fan_ratings WHERE member = ?1 ORDER BY updated DESC LIMIT 50').bind(m.id).all(),
    reigns(env, m.id), pageOf(env, m), viewer && !self ? corner(env, viewer) : null,
  ]);
  const { can, ...rest } = page;
  return json({ ok: true, member: publicMember(m), ratings: results, reigns: won.map(({ who, ...r }) => r), ...rest, viewer: other, self, ...(self && { can }) });
};
