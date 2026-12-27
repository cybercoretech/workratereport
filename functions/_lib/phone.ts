// A pop-up on the owner's phone, through the ntfy app. The address is a secret,
// and the message never carries a name or anything a member wrote.
import type { Env } from './env';
import { allow } from './members';

/** At most one every ten minutes, so a busy night doesn't mean a buzzing pocket. Never stops what called it. */
export async function buzz(env: Env, title: string) {
  if (!env.OWNER_PUSH_URL) return;
  try {
    if (!(await allow(env, 'phone', 1, 600))) return;
    await fetch(env.OWNER_PUSH_URL, { method: 'POST', body: 'Tap to open the control page.', headers: { Title: `WRW: ${title}`, Click: 'https://workratereport.com/forum/mod/' }, signal: AbortSignal.timeout(2000) });
  } catch { /* the control page still lists it */ }
}
