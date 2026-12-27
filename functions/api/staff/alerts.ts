// Phone alerts for the staff. GET: the site's public key. POST { action }:
//   on { sub }        this browser wants alerts
//   off { endpoint }  it doesn't any more
//   test              sends one to your own devices now
import { fail, json, type Env } from '../../_lib/env';
import { writer } from '../../_lib/forum';
import { allow, currentMember, now } from '../../_lib/members';
import { test } from '../../_lib/phone';
import { device, keys } from '../../_lib/push';
import { staffOnly } from '../../_lib/staff';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const no = staffOnly(await currentMember(env, request));
  return no ?? json({ ok: true, key: (await keys(env)).public });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const no = staffOnly(w.me);
  if (no) return no;
  const { action, sub, endpoint } = w.body;
  if (action === 'test') return await allow(env, `phone-test:${w.me.id}`, 10, 3600) ? json({ ok: true, ...(await test(env, w.me.id)) }) : fail(429, 'That’s a lot of tests. Try again in an hour.');
  if (action === 'off') {
    await env.DB.prepare('DELETE FROM alert_devices WHERE endpoint = ?1 AND member = ?2').bind(String(endpoint ?? ''), w.me.id).run();
    return json({ ok: true });
  }
  const d = action === 'on' ? device(sub) : null;
  if (!d) return fail(422, 'This browser’s alerts aren’t supported');
  await env.DB.batch([
    env.DB.prepare('INSERT INTO alert_devices (endpoint, member, p256dh, auth, created) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(endpoint) DO UPDATE SET member = ?2, p256dh = ?3, auth = ?4').bind(d.endpoint, w.me.id, d.p256dh, d.auth, now()),
    // Five devices each. The oldest goes first.
    env.DB.prepare('DELETE FROM alert_devices WHERE member = ?1 AND endpoint NOT IN (SELECT endpoint FROM alert_devices WHERE member = ?1 ORDER BY created DESC, rowid DESC LIMIT 5)').bind(w.me.id),
  ]);
  return json({ ok: true });
};
