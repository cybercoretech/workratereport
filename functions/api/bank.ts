// Your own passbook at Last Chance Savings & Loan. Nobody else can see it, not even their total.
//   GET                      your passbook
//   POST { action: 'open' }  opens the account
import { fail, json, type Env } from '../_lib/env';
import { barred, openAccount, passbook } from '../_lib/bank';
import { writer } from '../_lib/forum';
import { currentMember, type Member } from '../_lib/members';

const shown = async (env: Env, me: Member) => json({ ok: true, signedIn: true, owner: me.role === 'admin', name: me.display_name || me.handle, ...(await passbook(env, me)) });

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const me = await currentMember(env, request);
  return me ? shown(env, me) : json({ ok: true, signedIn: false, open: false, balance: 0, book: [], left: {} });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  if (w.body.action !== 'open') return fail(422, 'Unknown action');
  const no = barred(w.me);
  if (no) return fail(403, no);
  await openAccount(env, w.me);
  return shown(env, w.me);
};
