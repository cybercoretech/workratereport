// The Worker behind three addresses. The rule for all of them: an email never gets lost.
//   mods@      saved in the staff's Mail tab. If that fails, forwarded to the owner instead
//   security@  forwarded, a phone alert, and one "we got it" reply
//   alerts@    forwarded and a phone alert. Never a reply: two machines could answer each other forever
// Anything else pointed here is forwarded. Set up and deploy: see "Mail Worker" in AGENT_HANDOFF.md.
import PostalMime from 'postal-mime';
import type { Env as SiteEnv } from '../../functions/_lib/env';
import { line, text } from '../../functions/_lib/forum';
import { allow, now } from '../../functions/_lib/members';
import { buzz } from '../../functions/_lib/phone';
import { replySubject, wantsReply } from '../reply';

interface Env {
  DB: D1Database;
  /** Where mail is forwarded. A secret, because it is a private address. */
  INBOX?: string;
}

const THANKS = `Thanks for letting us know.

Your report reached The Workrate Report, and Darkstar will read it. We take security seriously, and we'll write back if we need to know more.

Until it's fixed, please don't post it publicly, and please don't look at or change anybody else's account.

It helps to send:
- the page or address where it happens
- the steps to make it happen again
- what you think somebody could do with it

Thank you for looking out for us,
The Workrate Report
`;

/** The words of a mail that only came as a web page. */
const plain = (html: string) => html.replace(/<(script|style|head)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<(br|\/p|\/div|\/li|\/tr)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '‹').replace(/&gt;/gi, '›').replace(/&amp;/gi, '&').replace(/[ \t]+/g, ' ');

/** Puts mail for the moderators in the same mailbox as the contact form. False when it couldn't. */
async function saved(message: ForwardableEmailMessage, env: Env) {
  try {
    if (message.rawSize > 2_000_000 || !(await allow(env as SiteEnv, 'mail:mods', 100, 86400))) return false;
    const m = await PostalMime.parse(message.raw), subject = line(m.subject, 1, 200) ?? '';
    const words = text(`${subject}\n\n${m.text || plain(m.html ?? '')}`.trim().slice(0, 5000));
    if (!words) return false;
    // A name that is really an address would show it to the moderators.
    const name = line(m.from?.name?.slice(0, 80), 1, 80);
    // The sender's address is easy to fake, so this mail is never tied to a member's account.
    await env.DB.prepare("INSERT INTO site_mail (topic, name, email, text, created) VALUES ('mods', ?1, ?2, ?3, ?4)").bind(name && !name.includes('@') ? name : 'Somebody', message.from.slice(0, 200), words, now()).run();
    return true;
  } catch (e) { console.error('Mail for the moderators went to the owner instead:', e instanceof Error ? e.message : 'unknown reason'); return false; }
}

export default {
  async email(message, env) {
    const box = message.to.split('@')[0].toLowerCase();
    if (box === 'mods' && await saved(message, env)) { await buzz(env as SiteEnv, 'new mail for the mods'); return; }
    if (!env.INBOX) throw new Error('INBOX is not set');
    // Not caught: if this fails, the sender's mail server tries again later.
    await message.forward(env.INBOX);
    if (box !== 'security' && box !== 'alerts') return;
    await buzz(env as SiteEnv, box === 'security' ? 'a security report came in' : 'a warning came in by email', 'security');
    if (box !== 'security' || !wantsReply(message.from, message.headers)) return;
    try {
      await message.reply({
        from: { name: 'The Workrate Report', email: message.to }, subject: replySubject(message.headers.get('subject')), text: THANKS,
        headers: { 'Auto-Submitted': 'auto-replied', 'X-Auto-Response-Suppress': 'All' },
      });
    } catch (e) {
      // Cloudflare refuses replies when the sender's mail fails its DMARC check. The message is already in.
      console.warn('No automatic reply sent:', e instanceof Error ? e.message : 'unknown reason');
    }
  },
} satisfies ExportedHandler<Env>;
