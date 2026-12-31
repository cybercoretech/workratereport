// Sal Marchetti, Outlaw Territory's agent: what he posts in the forum. He's a bot, and he never says what anybody is paid.
import { NAMES } from './bank';
import type { Env } from './env';
import { now } from './members';

const SITE = 'https://workratereport.com';
/** A member's name with nothing in it that could turn into a link or bold type. */
const plain = (name: string) => name.replace(/[[\]()*_`~<>#|\\\n]/g, '').trim() || 'A member';

/** One topic a week (match_id "deals-<season>-<round>"). It has no author; the staff log makes it Sal's, like The Ref's posts. */
export function report(env: Env, season: number, round: number, signings: { who: string; by: string; last: number }[]) {
  const t = now(), id = `deals-${season}-${round}`;
  const body = `**The ink’s dry for week ${round}.**\n\n${signings.map((s) => `- **${NAMES[s.who]}** signed with **${plain(s.by)}** through week ${s.last}.`).join('\n')}\n\nDon’t ask me what anybody’s getting paid. [See who’s still free](${SITE}/outlaw/contracts/)`;
  return [
    env.DB.prepare("INSERT INTO forum_threads (room, match_id, title, posts, created, last_post) VALUES ('booking', ?1, ?2, 1, ?3, ?3)").bind(id, `Who signed where: week ${round}`, t),
    env.DB.prepare('INSERT INTO forum_posts (thread, body, created) SELECT id, ?2, ?3 FROM forum_threads WHERE match_id = ?1').bind(id, body, t),
    env.DB.prepare("INSERT INTO staff_log (action, post, thread, created) SELECT 'sal-deals', p.id, t.id, ?2 FROM forum_threads t JOIN forum_posts p ON p.thread = t.id WHERE t.match_id = ?1").bind(id, t),
  ];
}
