// Forum rooms. GET lists the open ones and what you can do about a new one;
// ?manage=1 adds suggestions and closed rooms for the owner and SuperMod.
// POST: add (or suggest), yes and no to a suggestion, and the owner's edit, up,
// down, close and open. Closing hides a room from the lists. It never deletes.
import { fail, json, type Env } from '../../_lib/env';
import { allow, currentMember, now } from '../../_lib/members';
import { line, writer } from '../../_lib/forum';
import { FIXED, ICONS, RANKS, SECTIONS, mayAdd, openRooms, roomOf, roomsIn } from '../../_lib/rooms';
import { isMod, level, logged, notice, staffOnly } from '../../_lib/staff';
import { buzz } from '../../_lib/phone';
import { judge } from '../../_lib/ref';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request), may = await mayAdd(env, me);
  const manage = new URL(request.url).searchParams.has('manage') && isMod(me) && level(me!.role) >= 2;
  const [rooms, asked, closed] = await Promise.all([openRooms(env), manage ? roomsIn(env, 'asked') : undefined, manage ? roomsIn(env, 'closed') : undefined]);
  return json({ ok: true, rooms, may, ...(may && { groups: SECTIONS, icons: ICONS, ranks: RANKS }), ...(manage && { asked, closed, owner: me!.role === 'admin', fixed: FIXED }) });
};

const slug = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '');
/** The words and choices for a room, or what's wrong with them. */
function read(b: Record<string, unknown>) {
  const name = line(b.name, 3, 40), note = line(b.note, 5, 90)?.replace(/\.$/, ''), group = String(b.group), icon = String(b.icon), min = b.min ?? 0;
  if (!name || !slug(name)) return 'Give it a name of 3 to 40 characters';
  if (!note) return 'Say what it’s for in 5 to 90 characters';
  if (!SECTIONS.includes(group)) return 'Pick a part of the forum';
  if (!ICONS.includes(icon)) return 'Pick a picture';
  if (!RANKS.some((r) => r.posts === min)) return 'Pick who can start topics';
  return { name, note, group, icon, min: min as number };
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const { me, body } = w, act = body.action;
  const taken = (name: string, but = '') => env.DB.prepare("SELECT 1 FROM forum_rooms WHERE lower(name) = lower(?1) AND id <> ?2 AND state <> 'no'").bind(name, but).first();

  if (act === 'add') {
    const may = await mayAdd(env, me);
    if (may === 'locked') return staffOnly(me, 2)!;
    if (!may) return fail(403, 'You can suggest a room once you reach Main Eventer, at 400 posts');
    if (me.muted_until > now()) return fail(403, 'You’re muted, so you can’t suggest a room right now');
    const r = read(body), open = may === 'add';
    if (typeof r === 'string') return fail(422, r);
    if (await taken(r.name)) return fail(409, 'There’s already a room with that name');
    if (!open && await env.DB.prepare("SELECT 1 FROM forum_rooms WHERE added_by = ?1 AND state = 'asked'").bind(me.id).first()) return fail(409, 'Your last suggestion is still waiting for an answer');
    if (!open && !(await allow(env, `room:${me.id}`, 3, 86400))) return fail(429, 'That’s enough suggestions for one day');
    const call = await judge(env, me, `${r.name}\n\n${r.note}`);
    if (call.do === 'hide') return fail(422, `The Ref can’t allow that: ${call.why}`);
    // The address comes from the name and is never used twice, so old links stay right.
    const base = slug(r.name);
    let id = base;
    for (let n = 2; await roomOf(env, id); n++) id = `${base}-${n}`;
    const state = open ? 'open' : 'asked', min = open ? r.min : 0;
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO forum_rooms (id, name, note, section, icon, place, state, min_posts, added_by, created)
        VALUES (?1, ?2, ?3, ?4, ?5, (SELECT COALESCE(MAX(place), 0) + 1 FROM forum_rooms WHERE section = ?4), ?6, ?7, ?8, ?9)`).bind(id, r.name, r.note, r.group, r.icon, state, min, me.id, now()),
      ...(open ? [logged(env, me, 'room', { detail: `opened “${r.name}”` })] : []),
    ]);
    if (!open) await buzz(env, 'a new room was suggested');
    return json({ ok: true, room: { id, ...r, min, state } }, open ? 201 : 202);
  }

  const answer = act === 'yes' || act === 'no', no = staffOnly(me, answer ? 2 : 3);
  if (no) return no;
  const room = await roomOf(env, body.id);
  if (!room || room.state === 'no') return fail(404, 'No such room');
  const set = (sql: string, ...args: unknown[]) => env.DB.prepare(`UPDATE forum_rooms SET ${sql} WHERE id = ?1`).bind(room.id, ...args);

  if (answer) {
    if (room.state !== 'asked') return fail(409, 'That one already has an answer');
    const by = (await env.DB.prepare('SELECT added_by FROM forum_rooms WHERE id = ?1').bind(room.id).first<{ added_by: string | null }>())!.added_by;
    await env.DB.batch([
      set('state = ?2', act === 'yes' ? 'open' : 'no'),
      logged(env, me, 'room', { about: by, detail: `${act === 'yes' ? 'opened' : 'turned down'} “${room.name}”` }),
      ...(by ? [notice(env, by, 'room', act === 'yes' ? `“${room.name}” is open. Go start the first topic.` : `We’re not opening “${room.name}” right now, but thanks for the idea. You can suggest another one.`)] : []),
    ]);
  } else if (act === 'edit') {
    const r = read(body);
    if (typeof r === 'string') return fail(422, r);
    if (await taken(r.name, room.id)) return fail(409, 'There’s already a room with that name');
    await env.DB.batch([
      r.group === room.group ? set('name = ?2, note = ?3, icon = ?4, min_posts = ?5', r.name, r.note, r.icon, r.min)
        : set('name = ?2, note = ?3, icon = ?4, min_posts = ?5, section = ?6, place = (SELECT COALESCE(MAX(place), 0) + 1 FROM forum_rooms WHERE section = ?6)', r.name, r.note, r.icon, r.min, r.group),
      logged(env, me, 'room', { detail: `changed “${room.name}”${r.name === room.name ? '' : ` to “${r.name}”`}` }),
    ]);
  } else if (act === 'up' || act === 'down') {
    const list = (await openRooms(env)).filter((x) => x.group === room.group).map((x) => x.id), at = list.indexOf(room.id), to = at + (act === 'up' ? -1 : 1);
    if (at >= 0 && to >= 0 && to < list.length) {
      [list[at], list[to]] = [list[to], list[at]];
      await env.DB.batch(list.map((id, i) => env.DB.prepare('UPDATE forum_rooms SET place = ?2 WHERE id = ?1').bind(id, i + 1)));
    }
  } else if (act === 'close' || act === 'open') {
    if (act === 'close' && FIXED.includes(room.id)) return fail(422, 'The site opens topics in this room itself, so it has to stay open');
    if (room.state !== (act === 'close' ? 'open' : 'closed')) return fail(409, 'That’s already done');
    await env.DB.batch([set('state = ?2', act === 'close' ? 'closed' : 'open'), logged(env, me, 'room', { detail: `${act === 'close' ? 'closed' : 'reopened'} “${room.name}”` })]);
  } else return fail(422, 'Unknown action');
  return json({ ok: true });
};
