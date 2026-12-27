// A pop-up on the owner's phone, through the ntfy app. The address is a secret,
// and the message never carries a name or anything a member wrote.
import type { Env } from './env';
import { allow } from './members';

/** The address as pasted into Cloudflare: forgives spaces, quotes and a missing "https://ntfy.sh/". */
function address(env: Env) {
  const v = env.OWNER_PUSH_URL?.trim().replace(/^["']|["']$/g, '') ?? '';
  if (!v || /^https:\/\//.test(v)) return v;
  return v.startsWith('ntfy.sh/') ? `https://${v}` : `https://ntfy.sh/${v}`;
}

/** Sends one alert. The answer says what went wrong in words the owner can act on, never the address. */
export async function send(env: Env, title: string): Promise<{ sent: boolean; why: string }> {
  const to = address(env);
  if (!to) return { sent: false, why: 'No alert address is set in Cloudflare yet.' };
  try {
    const r = await fetch(to, { method: 'POST', body: 'Tap to open the control page.', headers: { Title: `WRW: ${title}`, Click: 'https://workratereport.com/forum/mod/' }, signal: AbortSignal.timeout(4000) });
    if (r.ok) return { sent: true, why: '' };
    return { sent: false, why: `ntfy answered ${r.status}${r.status === 429 ? ': too many messages from this sender' : r.status === 404 || r.status === 400 ? ': the address looks wrong' : ''}.` };
  } catch (e) { return { sent: false, why: (e as Error).name === 'TimeoutError' ? 'ntfy took too long to answer.' : 'The site couldn’t reach ntfy. The address may be wrong.' }; }
}

/** At most one every ten minutes, so a busy night doesn't mean a buzzing pocket. Never stops what called it. */
export async function buzz(env: Env, title: string) {
  if (!env.OWNER_PUSH_URL) return;
  try {
    if (!(await allow(env, 'phone', 1, 600))) return;
    const { sent, why } = await send(env, title);
    if (!sent) console.error('Phone alert failed.', why);
  } catch { /* the control page still lists it */ }
}
