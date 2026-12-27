// The Live tab: the newest posts, who is here, and warnings when something
// looks like trouble. The page asks again every few seconds.
import { json, type Env } from '../../_lib/env';
import { currentMember, now } from '../../_lib/members';
import { staffOnly } from '../../_lib/staff';

/** When a warning shows. Raise these as the forum grows. */
const LIMIT = { flood: 10, rush: 40, signups: 10, hidden: 5 };
const clip = (s: string) => (s.length > 240 ? `${s.slice(0, 240)}…` : s);

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const no = staffOnly(await currentMember(env, request));
  if (no) return no;
  const t = now(), ten = t - 600, hour = t - 3600;
  const [posts, here, counts, floods] = await Promise.all([
    env.DB.prepare(`SELECT p.id, p.thread, p.body, p.state, p.created, t.title, m.handle, COALESCE(NULLIF(m.display_name, ''), m.handle) AS name, m.avatar, m.role
      FROM forum_posts p JOIN forum_threads t ON t.id = p.thread LEFT JOIN members m ON m.id = p.author WHERE p.state <> 'deleted' ORDER BY p.id DESC LIMIT 25`).all<{ body: string }>(),
    env.DB.prepare(`SELECT handle, COALESCE(NULLIF(display_name, ''), handle) AS name, visibility FROM members WHERE banned = 0 AND played_by IS NULL AND last_seen > ?1 ORDER BY last_seen DESC LIMIT 200`).bind(t - 900).all<{ handle: string; name: string; visibility: string }>(),
    env.DB.prepare(`SELECT (SELECT COUNT(*) FROM forum_posts WHERE created > ?1) AS rush, (SELECT COUNT(*) FROM forum_posts WHERE created > ?2) AS hour,
      (SELECT COUNT(*) FROM members WHERE played_by IS NULL AND created > ?2) AS signups, (SELECT COUNT(*) FROM staff_log WHERE action = 'ref-hide' AND created > ?2) AS hidden,
      (SELECT COUNT(*) FROM forum_reports WHERE resolved IS NULL) AS waiting`).bind(ten, hour).first<{ rush: number; hour: number; signups: number; hidden: number; waiting: number }>(),
    env.DB.prepare(`SELECT m.handle, COUNT(*) AS n FROM forum_posts p JOIN members m ON m.id = p.author WHERE p.created > ?1 GROUP BY p.author HAVING n >= ?2 ORDER BY n DESC LIMIT 5`).bind(ten, LIMIT.flood).all<{ handle: string; n: number }>(),
  ]);
  const c = counts!;
  const warnings: { kind: string; n: number; handle?: string }[] = floods.results.map(({ handle, n }) => ({ kind: 'flood', handle, n }));
  for (const kind of ['rush', 'signups', 'hidden'] as const) if (c[kind] >= LIMIT[kind]) warnings.push({ kind, n: c[kind] });
  return json({
    ok: true, at: t, warnings, waiting: c.waiting, hour: c.hour, signups: c.signups,
    online: here.results.length, here: here.results.filter((m) => m.visibility === 'public').map(({ handle, name }) => ({ handle, name })),
    posts: posts.results.map(({ body, ...p }) => ({ ...p, text: clip(body) })),
  });
};
