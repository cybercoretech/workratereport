// Get Blackballed. GET is your own outlaw; ?id= is anybody's that's up;
// ?wall=1 is everybody's, newest first (&before= for the next part);
// ?waiting=1 is the staff's list. POST { action }:
//   draft  { …form }                 the AI writes a bio and a promo
//   hang   { …form, bio, promo, enter }  The Ref checks it, then it goes up; enter: the Opening Five
//   remove                           deletes yours
//   up     { id }                    staff
//   down   { id, note }              staff
import { fail, json, type Env } from '../_lib/env';
import { enter, isOpen, leave, rowOf } from '../_lib/five';
import { idOf, line, writer } from '../_lib/forum';
import { allow, currentMember, now } from '../_lib/members';
import { badName, draftsLeft, giveBack, mentions, mineOf, out, readForm, readStory, ROW, save, SITE_DRAFTS, DRAFTS, typed, wasTakenDown, write, type Row } from '../_lib/outlaws';
import { parsed } from '../_lib/outlaw-sheet';
import { buzz } from '../_lib/phone';
import { isFirst, judge } from '../_lib/ref';
import { isMod, logged, notice, outranks, staffOnly } from '../_lib/staff';
import { switches } from '../_lib/switches';

/** Posters in one part of the wall. */
const WALL = 24;
const one = (env: Env, id: number) => env.DB.prepare(`${ROW} AND o.id = ?1`).bind(id).first<Row>();

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request), q = new URL(request.url).searchParams;
  if (q.has('waiting')) {
    const no = staffOnly(me);
    if (no) return no;
    const { results } = await env.DB.prepare(`${ROW} AND o.state = 'waiting' ORDER BY o.updated LIMIT 50`).all<Row>();
    return json({ ok: true, waiting: results.map((o) => ({ ...out(o), note: o.note, updated: o.updated })) });
  }
  if (q.has('wall')) {
    const at = q.get('before')?.match(/^(\d{1,12})\.(\d{1,12})$/), from = at ? [Number(at[1]), Number(at[2])] : [Number.MAX_SAFE_INTEGER, 0];
    const [list, count] = await Promise.all([
      env.DB.prepare(`${ROW} AND o.state = 'up' AND (o.hung, o.id) < (?1, ?2) ORDER BY o.hung DESC, o.id DESC LIMIT ?3`).bind(...from, WALL + 1).all<Row>(),
      env.DB.prepare("SELECT COUNT(*) AS n FROM outlaws o JOIN members m ON m.id = o.member WHERE m.banned = 0 AND o.state = 'up'").first<{ n: number }>(),
    ]);
    const part = list.results.slice(0, WALL), last = part.at(-1);
    return json({ ok: true, total: count?.n ?? 0, next: list.results.length > WALL && last ? `${last.hung}.${last.id}` : null, wall: part.map((o) => { const { id, name, style, face, look, why, by, five } = out(o); return { id, name, style, face, look, why, by, ...(five && { five }) }; }) });
  }
  if (q.has('id')) {
    const o = await one(env, idOf(q.get('id'))), mine = o && me?.id === o.member, staff = isMod(me);
    if (!o || (o.state !== 'up' && !mine && !(staff && o.state !== 'draft'))) return fail(404, 'No poster here');
    return json({ ok: true, outlaw: { ...out(o), ...(mine && { mine: true }), ...((mine || staff) && { state: o.state, note: o.note }), ...(outranks(me, o.role) && { manage: true }) } });
  }
  if (!me) return json({ ok: true, signedIn: false, left: DRAFTS, mine: null, five: { open: isOpen(), entered: false } });
  const [o, f] = await Promise.all([mineOf(env, me.id), rowOf(env, me.id)]);
  const { member: _, ...mine } = o ?? { member: '' };
  return json({ ok: true, signedIn: true, left: await draftsLeft(env, me.id), mine: o ? { ...mine, look: parsed(o.look), skills: parsed(o.skills) } : null, five: { open: isOpen() && me.role === 'member', entered: Boolean(f) } });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const { me, body } = w, { action } = body;

  if (action === 'up' || action === 'down') {
    const no = staffOnly(me);
    if (no) return no;
    const o = await one(env, idOf(body.id));
    if (!o || o.state === 'draft') return fail(404, 'No such outlaw');
    if (!outranks(me, o.role)) return fail(403, 'You can only do that to people below you on the staff');
    const why = action === 'down' ? line(body.note, 3, 200) : '';
    if (why === null) return fail(422, 'Tell them why, in 3 to 200 letters');
    await env.DB.batch([
      env.DB.prepare(`UPDATE outlaws SET state = ?2, note = ?3, hung = ${action === 'up' ? 'COALESCE(hung, ?4)' : 'hung'}, updated = ?4 WHERE id = ?1`).bind(o.id, action, why, now()),
      logged(env, me, `outlaw-${action}`, { about: o.member, detail: action === 'down' ? `${o.name}: ${why}` : o.name }),
      notice(env, o.member, 'outlaw', action === 'up' ? `${o.name} is up. The Office won’t like it.` : `The staff took down ${o.name}: ${why} You can change it and try again.`),
    ]);
    return json({ ok: true });
  }

  if (me.played_by) return fail(403, 'Characters can’t have an outlaw of their own');
  if (action === 'remove') { await leave(env, me.id); await env.DB.prepare('DELETE FROM outlaws WHERE member = ?1').bind(me.id).run(); return json({ ok: true }); }
  if (action !== 'draft' && action !== 'hang') return fail(422, 'Unknown action');

  if (me.muted_until > now()) return fail(403, 'The staff muted you for now. You can still read.');
  if (!isMod(me) && !(await switches(env)).posting) return fail(503, 'Posting is paused for a little while. Try again later.');
  const form = readForm(body);
  if (typeof form === 'string') return fail(422, form);
  const bad = await badName(env, request, me, form.name);
  if (bad) return fail(422, bad);
  const words = typed(form), mine = await mineOf(env, me.id);

  if (action === 'draft') {
    if (!(await draftsLeft(env, me.id))) return fail(429, 'That was your last draft today. You can still write it yourself.', { left: 0 });
    const call = await judge(env, me, words.join('\n'));
    if (call.do === 'hide' && call.why !== 'a threat') return fail(422, `The Ref can’t allow that: ${call.why}`);
    if (!(await allow(env, 'outlaw-ai', SITE_DRAFTS, 86400))) return fail(429, 'The writer’s hand is tired. Come back tomorrow, or write it yourself.');
    if (!(await allow(env, `outlaw:${me.id}`, DRAFTS, 86400))) return fail(429, 'That was your last draft today. You can still write it yourself.', { left: 0 });
    const story = await write(env, form);
    if (!story) { await giveBack(env, me.id); return fail(503, 'The writer didn’t answer. Try again, or write it yourself.', { left: await draftsLeft(env, me.id) }); }
    // One that's up or waiting stays as it is until they press the button.
    if (!mine || mine.state === 'draft') await save(env, me, form, story, 'draft');
    return json({ ok: true, ...story, left: await draftsLeft(env, me.id) });
  }

  const story = readStory(body);
  if (typeof story === 'string') return fail(422, story);
  const real = await mentions(env, request, [...words, story.bio, story.promo].join('\n'));
  if (real) return fail(422, `Leave ${real} out of it. Outlaw Territory has no real wrestlers.`);
  if (!isMod(me) && !(await allow(env, `outlaw-hang:${me.id}`, 10, 3600))) return fail(429, 'That’s a lot of changes. Try again in an hour.');
  const call = await judge(env, me, [...words, story.bio, story.promo].join('\n'));
  // A wrestler promising to hurt somebody is a promo. A person looks at it instead.
  if (call.do === 'hide' && call.why !== 'a threat') return fail(422, `The Ref can’t allow that: ${call.why}`);
  const why = call.do !== 'ok' ? call.why : isMod(me) ? '' : await wasTakenDown(env, me.id) ? 'The staff took the last one down' : await isFirst(env, me) ? 'A new member’s first' : '';
  const state = why ? 'waiting' : 'up', saved = await save(env, me, form, story, state, why);
  await enter(env, me, body.enter === true);
  if (why && mine?.state !== 'waiting') await buzz(env, 'an outlaw is waiting');
  return json({ ok: true, id: saved!.id, state });
};
