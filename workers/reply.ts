// When an automatic reply is right, and what its subject says. Used by both email Workers.

/** Senders that are programs, and our own addresses. */
const ROBOT = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|bounces?|notifications?)\b|@workratereport\.com$/i;

/** True when a person wrote this and it starts a conversation. Answering robots can loop forever. */
export function wantsReply(from: string, headers: Headers): boolean {
  if (!from || ROBOT.test(from)) return false;
  if ((headers.get('auto-submitted') ?? 'no').trim().toLowerCase() !== 'no') return false;
  if (/bulk|list|junk/i.test(headers.get('precedence') ?? '')) return false;
  return !['list-id', 'list-unsubscribe', 'x-auto-response-suppress', 'x-autoreply', 'in-reply-to'].some((h) => headers.has(h));
}

export function replySubject(subject: string | null): string {
  const s = (subject ?? '').replace(/\s+/g, ' ').trim();
  // "=?" marks a subject written in an encoded form, which would come out as gibberish.
  if (!s || s.includes('=?')) return 'We got your message';
  return (/^re:/i.test(s) ? s : `Re: ${s}`).slice(0, 200);
}
