// The public team list: the owner, then everyone who signed a contract.
import { json, type Env } from '../_lib/env';
import { roleNames } from '../_lib/tryouts';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const { results } = await env.DB.prepare(`SELECT m.handle, m.display_name, m.avatar, m.role, t.roles, t.updated AS since FROM members m LEFT JOIN tryouts t ON t.member = m.id AND t.state = 'signed'
    WHERE m.banned = 0 AND (m.role = 'admin' OR t.member IS NOT NULL) ORDER BY m.role <> 'admin', t.updated, m.handle`).all<{ handle: string; display_name: string; avatar: string; role: string; roles: string | null; since: number | null }>();
  return json({ ok: true, team: results.map((m) => ({ handle: m.handle, name: m.display_name || m.handle, avatar: m.avatar, roles: m.role === 'admin' ? ['Founder'] : roleNames(m.roles!), since: m.role === 'admin' ? null : m.since })) });
};
