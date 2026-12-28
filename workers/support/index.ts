// Answers support@workratereport.com: passes each message to the owner's inbox, then sends one
// automatic reply. Nothing is stored. Set up and deploy: see "Support email" in AGENT_HANDOFF.md.
import { replySubject, wantsReply } from '../reply.ts';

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
Est. 1980
`;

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
