// Stripe calls this when a subscription starts, renews, changes or ends. The message only says which
// one to look at; what gets saved is Stripe's own answer when asked. An error makes Stripe try again.
import { fail, json, type Env } from '../_lib/env';
import { refresh, signedByStripe } from '../_lib/membership';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.STRIPE_KEY || !env.STRIPE_WEBHOOK_SECRET) return fail(503, 'Memberships are off');
  const body = await request.text();
  if (!(await signedByStripe(env.STRIPE_WEBHOOK_SECRET, request.headers.get('stripe-signature') ?? '', body))) return fail(400, 'Bad signature');
  const { type, data } = JSON.parse(body) as { type: string; data: { object: { id: string; subscription?: string } } };
  const id = type.startsWith('customer.subscription.') ? data.object.id : type === 'checkout.session.completed' ? data.object.subscription : null;
  if (!id || !/^sub_\w+$/.test(id)) return json({ ok: true });
  try { await refresh(env, id); } catch (e) { console.error(String(e)); return fail(500, 'Try again later'); }
  return json({ ok: true });
};
