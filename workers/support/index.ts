// Answers support@workratereport.com: passes each message to the owner's inbox, then sends one
// automatic reply. Nothing is stored. Set up and deploy: see "Support email" in AGENT_HANDOFF.md.

interface Env {
  /** Where support mail goes. A secret, because it is a private address. */
  SUPPORT_INBOX?: string;
}

const REPLY = `Hey, thanks for writing in!

Your message made it to The Workrate Report, and we'll get back to you as soon as we can. In the meantime, one of these might sort it out:

Trouble signing in?
Use the same Google account you joined with.

Deleting your account?
Send the request from the email you sign in with. If that's this one, you're all set.

Own a photo or video on the site?
Write to copyright@workratereport.com and we'll take care of it.

While you wait, come argue about star ratings in the forum: https://workratereport.com/forum/

Thanks for being a fan,
The Workrate Report
By a fan. For the fans. Since 1980.
`;

/** Senders that are programs, and our own addresses. */
const ROBOT = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|bounces?|notifications?)\b|@workratereport\.com$/i;

/** True when a person wrote this and it starts a conversation. Answering robots can loop forever. */
function wantsReply(from: string, headers: Headers): boolean {
  if (!from || ROBOT.test(from)) return false;
  if ((headers.get('auto-submitted') ?? 'no').trim().toLowerCase() !== 'no') return false;
  if (/bulk|list|junk/i.test(headers.get('precedence') ?? '')) return false;
  return !['list-id', 'list-unsubscribe', 'x-auto-response-suppress', 'x-autoreply', 'in-reply-to'].some((h) => headers.has(h));
}

function replySubject(subject: string | null): string {
  const s = (subject ?? '').replace(/\s+/g, ' ').trim();
  // "=?" marks a subject written in an encoded form, which would come out as gibberish.
  if (!s || s.includes('=?')) return 'We got your message';
  return (/^re:/i.test(s) ? s : `Re: ${s}`).slice(0, 200);
}

export default {
  async email(message, env) {
    if (!env.SUPPORT_INBOX) throw new Error('SUPPORT_INBOX is not set');
    // First, and not caught: if this fails, the sender's mail server tries again later.
    await message.forward(env.SUPPORT_INBOX);
    if (!wantsReply(message.from, message.headers)) return;
    try {
      await message.reply({
        from: { name: 'The Workrate Report', email: message.to },
        subject: replySubject(message.headers.get('subject')),
        text: REPLY,
        headers: { 'Auto-Submitted': 'auto-replied', 'X-Auto-Response-Suppress': 'All' },
      });
    } catch (err) {
      // Cloudflare refuses replies when the sender's mail fails its DMARC check. The message is already in.
      console.warn('No automatic reply sent:', err instanceof Error ? err.message : 'unknown reason');
    }
  },
} satisfies ExportedHandler<Env>;
