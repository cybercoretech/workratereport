// Outlaw Territory's contracts clock.
//   POST  rung by workers/clock. Open to anybody: it only does what's already due, so there's nothing to gain by calling it.
//   GET   who signed in the last round, for the Discord post
import { latest, tick } from '../_lib/clock';
import { fail, json, type Env } from '../_lib/env';
import { allow } from '../_lib/members';
import { buzz } from '../_lib/phone';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => json({ ok: true, ...(await latest(env)) });

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try { await tick(env, request); return json({ ok: true }); } catch (e) {
    console.error('The contracts clock stopped.', (e as Error).message);
    if (await allow(env, 'clock-broke', 1, 86400)) await buzz(env, 'the contracts clock stopped', true);
    return fail(500, 'The clock stopped');
  }
};
