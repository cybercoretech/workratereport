// Pop-up alerts on the staff's phones, through their own browser. The message
// never carries a name or anything a member wrote.
import type { Env } from './env';
import { allow } from './members';
import { push, type Device } from './push';

const body = 'Tap to open the control page.';
/** Sends to one member's own devices. The answer says what went wrong, never an address. */
export async function test(env: Env, member: string): Promise<{ sent: number; why: string }> {
  const { results } = await env.DB.prepare('SELECT endpoint, p256dh, auth FROM alert_devices WHERE member = ?1').bind(member).all<Device>();
  if (!results.length) return { sent: 0, why: 'Turn alerts on first.' };
  const answers = await Promise.all(results.map((d) => push(env, d, { title: 'WRW: test alert, it works', body })));
  const sent = answers.filter((s) => s >= 200 && s < 300).length, bad = answers.find((s) => s < 200 || s >= 300);
  return { sent, why: sent ? '' : bad ? `The browser’s push service answered ${bad}.${bad === 404 || bad === 410 ? ' Turn alerts on again.' : ''}` : 'The browser’s push service didn’t answer.' };
}

/** Tells every staff device, or only the owner's, at most once every ten minutes. Never stops what called it.
 * 'security' and 'signup' are for the owner too, each with its own ten minutes. */
export async function buzz(env: Env, title: string, owner: boolean | 'security' | 'signup' = false) {
  try {
    const { results } = await env.DB.prepare(`SELECT d.endpoint, d.p256dh, d.auth FROM alert_devices d JOIN members m ON m.id = d.member WHERE m.role IN (${owner ? "'admin'" : "'moderator', 'supermod', 'admin'"}) AND m.banned = 0 LIMIT 40`).all<Device>();
    if (!results.length || !(await allow(env, typeof owner === 'string' ? `phone-${owner}` : owner ? 'phone-owner' : 'phone', 1, 600))) return;
    const answers = await Promise.all(results.map((d) => push(env, d, { title: `WRW: ${title}`, body }))), bad = answers.filter((s) => s < 200 || s >= 300);
    if (bad.length) console.error('Phone alerts that failed:', bad.join(', '));
  } catch (e) { console.error('Phone alerts failed.', (e as Error).message); }
}
