// The staff desk. GET lists open reports and muted or suspended members;
// GET ?member=<handle> is one member's record. POST takes an action.
import { keepBelts } from '../../_lib/belts';
import { fail, json, type Env } from '../../_lib/env';
import { FIRST_AVATAR, allow, currentMember, now } from '../../_lib/members';
import { idOf, line, writer } from '../../_lib/forum';
import { level, logged, longest, notice, outranks, staffOnly } from '../../_lib/staff';
import { MONTH } from '../../_lib/pictures';
import { FIRST, REF, closed } from '../../_lib/ref';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request), no = staffOnly(me);
  if (no) return no;
  const t = now(), handle = new URL(request.url).searchParams.get('member');
  if (handle) {
    const m = await env.DB.prepare('SELECT id, handle, display_name, avatar, signature, role, created, muted_until, media_ok, media_off_until, banned, banned_until, ban_reason, (SELECT COUNT(*) FROM forum_posts p WHERE p.author = members.id) AS posts FROM members WHERE handle = ?1')
      .bind(handle).first<{ id: string; role: string; banned: number; banned_until: number }>();
    if (!m) return fail(404, 'No member with that handle');
    const { results } = await env.DB.prepare(`SELECT l.action, l.detail, l.created, a.handle AS actor FROM staff_log l LEFT JOIN members a ON a.id = l.actor
      WHERE l.about = ?1 AND l.action IN ('warn', 'unwarn', 'mute', 'unmute', 'ban', 'unban', 'edit', 'hide', 'ref-hide', 'ref-hold', 'ref-refuse', 'ref-picture', 'media', 'media-off') ORDER BY l.id DESC LIMIT 20`).bind(m.id).all<{ action: string; detail: string }>();
    // Strikes: warnings, mutes and suspensions from the last year that nobody lifted. The third one is for good.
    const s = await env.DB.prepare(`SELECT COUNT(*) AS n FROM staff_log l WHERE l.about = ?1 AND l.created > ?2 AND l.action IN ('warn', 'mute', 'ban') AND COALESCE((SELECT x.action FROM staff_log x
      WHERE x.about = l.about AND x.id > l.id AND x.action IN (l.action, 'un' || l.action) ORDER BY x.id LIMIT 1), '') <> 'un' || l.action`).bind(m.id, t - 365 * 86400).first<{ n: number }>();
    const strikes = s?.n ?? 0, next = { strikes, action: strikes ? 'ban' : 'warn', days: strikes === 1 ? 7 : strikes > 1 && me!.role !== 'admin' ? longest(me!.role) : 0 };
    const { id, ...member } = m;
    return json({ ok: true, next, member: { ...member, banned: Boolean(m.banned) && (!m.banned_until || m.banned_until > t) }, history: results.map((h) => (h.action === 'edit' ? { ...h, detail: '' } : h)), manage: outranks(me, m.role), longest: longest(me!.role), forGood: me!.role === 'admin' });
  }
  const [reports, banned, muted] = await env.DB.batch([
    env.DB.prepare(`SELECT r.id, r.reason, r.created, r.post, p.body, p.state, p.thread, t.title, a.handle, a.display_name, a.avatar, a.banned, a.role, b.handle AS reporter, (SELECT COUNT(*) FROM forum_pictures c WHERE c.post = r.post AND c.state = 'held') AS held
      FROM forum_reports r LEFT JOIN forum_posts p ON p.id = r.post LEFT JOIN forum_threads t ON t.id = p.thread LEFT JOIN members a ON a.id = r.about LEFT JOIN members b ON b.id = r.reporter
      WHERE r.resolved IS NULL ORDER BY r.id DESC LIMIT 100`),
    env.DB.prepare('SELECT handle, display_name, banned_until, ban_reason FROM members WHERE banned = 1 AND (banned_until = 0 OR banned_until > ?1) ORDER BY updated DESC LIMIT 100').bind(t),
    env.DB.prepare('SELECT handle, display_name, muted_until FROM members WHERE muted_until > ?1 ORDER BY muted_until LIMIT 100').bind(t),
  ]);
  const at = level(me!.role);
  return json({ ok: true, role: me!.role, reports: (reports.results as { role: string; reason: string; reporter: string | null }[]).map((r) => {
    const ref = !r.reporter && r.reason.startsWith(REF);
    return { ...r, ref, first: ref && r.reason.startsWith(REF + FIRST), reason: ref ? r.reason.slice(REF.length) : r.reason, manage: level(r.role) < at };
  }), banned: banned.results, muted: muted.results });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const no = staffOnly(w.me);
  if (no) return no;
  const { action } = w.body, { me } = w, t = now();
  if (me.role !== 'admin' && !(await allow(env, `mod:${me.id}`, 120, 3600))) return fail(429, 'That’s a lot of staff actions in an hour. Take a break.');
  if (action === 'resolve') {
    const id = idOf(w.body.report), r = await env.DB.prepare('SELECT r.about, r.reason, r.reporter, p.state FROM forum_reports r LEFT JOIN forum_posts p ON p.id = r.post WHERE r.id = ?1 AND r.resolved IS NULL').bind(id).first<{ about: string | null; reason: string; reporter: string | null; state: string | null }>();
    const turned = r?.about && !r.reporter && r.state === 'hidden' && r.reason.startsWith(REF + FIRST);
    await env.DB.batch([...(turned ? [notice(env, r.about!, 'first-no', 'The staff didn’t put up your first post. Have a look at the house rules, then try again.')] : []), env.DB.prepare('UPDATE forum_reports SET resolved = ?2 WHERE id = ?1').bind(id, t), logged(env, me, 'resolve', { detail: `Report ${id}` })]);
    return json({ ok: true });
  }
  if (action === 'pictures') {
    const post = idOf(w.body.post), p = await env.DB.prepare('SELECT p.thread, p.author, m.role FROM forum_posts p JOIN members m ON m.id = p.author WHERE p.id = ?1').bind(post).first<{ thread: number; author: string; role: string }>();
    if (!p) return fail(404, 'No such post');
    if (!outranks(me, p.role)) return fail(403, 'You can only do that to people below you on the staff');
    await env.DB.batch([env.DB.prepare("UPDATE forum_pictures SET state = 'ok' WHERE post = ?1").bind(post), closed(env, post, p.author), logged(env, me, 'pictures', { about: p.author, post, thread: p.thread })]);
    return json({ ok: true });
  }
  const m = await env.DB.prepare('SELECT id, role, banned, banned_until FROM members WHERE handle = ?1').bind(String(w.body.handle ?? '')).first<{ id: string; role: string; banned: number; banned_until: number }>();
  if (!m) return fail(404, 'No member with that handle');
  if (!outranks(me, m.role)) return fail(403, m.id === me.id ? 'You can’t do that to yourself' : 'You can only do that to people below you on the staff');
  const log = (detail = '') => logged(env, me, String(action), { about: m.id, detail });
  const done = async (...jobs: D1PreparedStatement[]) => { await env.DB.batch(jobs); return json({ ok: true }); };

  if (action === 'avatar') return done(env.DB.prepare('UPDATE members SET avatar = ?2 WHERE id = ?1').bind(m.id, FIRST_AVATAR), env.DB.prepare('DELETE FROM member_avatars WHERE member = ?1').bind(m.id), log());
  if (action === 'signature') return done(env.DB.prepare("UPDATE members SET signature = '' WHERE id = ?1").bind(m.id), log());
  if (action === 'unmute') return done(env.DB.prepare('UPDATE members SET muted_until = 0, media_off_until = 0 WHERE id = ?1').bind(m.id), log());
  if (action === 'unwarn') return done(env.DB.prepare("DELETE FROM member_notices WHERE id = (SELECT MAX(id) FROM member_notices WHERE member = ?1 AND kind = 'warn')").bind(m.id), log());
  if (action === 'media') return done(env.DB.prepare('UPDATE members SET media_ok = 1, media_off_until = 0 WHERE id = ?1').bind(m.id), log());
  if (action === 'media-off') return done(env.DB.prepare('UPDATE members SET media_ok = 0, media_off_until = ?2 WHERE id = ?1').bind(m.id, t + MONTH), log());
  // A ban for good is the owner's call, so nobody else can lift or shorten it.
  if ((action === 'ban' || action === 'unban') && m.banned && !m.banned_until && me.role !== 'admin') return fail(403, 'Only the owner can change a permanent suspension');
  if (action === 'unban') return done(env.DB.prepare("UPDATE members SET banned = 0, banned_until = 0, ban_reason = '', updated = ?2 WHERE id = ?1").bind(m.id, t), log());

  if (action !== 'warn' && action !== 'mute' && action !== 'ban') return fail(422, 'Unknown action');
  const reason = line(w.body.reason, 3, 300);
  if (!reason) return fail(422, 'Give a reason, 3 to 300 characters. The member will see it.');
  if (action === 'warn') return done(notice(env, m.id, 'warn', reason), log(reason));

  const days = Number(w.body.days), most = longest(me.role), good = action === 'ban' && w.body.days === 0;
  if (good && me.role !== 'admin') return fail(403, 'Only the owner can suspend someone for good');
  if (!good && (!Number.isInteger(days) || days < 1 || days > most)) return fail(422, `Pick 1 to ${most} days`);
  const until = good ? 0 : t + days * 86400, length = good ? 'For good' : `${days} ${days === 1 ? 'day' : 'days'}`;
  if (action === 'mute') return done(env.DB.prepare('UPDATE members SET muted_until = ?2, media_off_until = ?3 WHERE id = ?1').bind(m.id, until, until + MONTH), notice(env, m.id, 'mute', `You can’t post for ${length.toLowerCase()}. Links and pictures come back 30 days after that. Reason: ${reason}`), log(`${length}: ${reason}`));
  const res = await done(
    env.DB.prepare('UPDATE members SET banned = 1, banned_until = ?2, ban_reason = ?3, updated = ?4 WHERE id = ?1').bind(m.id, until, reason, t),
    env.DB.prepare('DELETE FROM member_sessions WHERE member = ?1').bind(m.id),
    ...(w.body.posts === true ? [
      env.DB.prepare("UPDATE forum_posts SET state = 'hidden' WHERE author = ?1 AND state = 'ok'").bind(m.id),
      env.DB.prepare('UPDATE forum_threads SET hidden = 1 WHERE author = ?1').bind(m.id),
    ] : []),
    log(`${length}${w.body.posts === true ? ', posts removed' : ''}: ${reason}`),
  );
  await keepBelts(env); // a suspended champion gives the belt up
  return res;
};
