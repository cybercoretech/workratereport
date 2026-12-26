// The Manager: finds which written answer (_lib/help.json) fits a question.
// The model only turns words into numbers to compare; it never writes anything.
import { fail, json, type Env } from '../_lib/env';
import { unb64 } from '../_lib/crypto';
import { allow, now, sha256 } from '../_lib/members';
import { line } from '../_lib/forum';
import HELP from '../_lib/help.json';
import SAVED from '../_lib/help-vectors.json';

const WAIT = 4000, DAY = 86400;
/** At or above SURE he answers. Between the two he offers a choice. Measured with scripts/help-vectors.mjs --try. */
const SURE = 0.72, MAYBE = 0.66;
/** Questions one visitor can ask in an hour, and everyone together in a day: The Ref shares the free allowance. */
const HOURLY = 30, DAILY = 3000;

// One row of numbers for each wording of each question, in the order of help.json.
const owner = HELP.flatMap((g) => g.items).flatMap((x) => [x.q, ...x.ask].map(() => x.id));
const rows = new Int8Array(unb64(SAVED.data).buffer);

function closest(v: number[]) {
  const n = SAVED.size, best = new Map<string, number>(), long = Math.hypot(...v);
  owner.forEach((id, r) => {
    let dot = 0, sq = 0;
    for (let i = 0; i < n; i++) { const x = rows[r * n + i]; dot += x * v[i]; sq += x * x; }
    const score = dot / (Math.sqrt(sq) * long || 1);
    if (score > (best.get(id) ?? -1)) best.set(id, score);
  });
  return [...best].sort((a, b) => b[1] - a[1]);
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (request.headers.get('origin') !== new URL(request.url).origin) return fail(403, 'Ask from the help page');
  let q: string | null = null;
  try { q = line(((await request.json()) as { q?: unknown }).q, 2, 200); } catch { /* handled below */ }
  if (!q) return fail(422, 'Ask in 2 to 200 characters');
  if (!env.AI) return fail(503, 'The Manager is out');
  // Counted against a scrambled address; the question itself is never kept.
  const who = await sha256(`help:${env.SESSION_SECRET}:${request.headers.get('cf-connecting-ip') ?? ''}`);
  await env.DB.prepare("DELETE FROM rate_limits WHERE bucket > 'help:' AND bucket < 'help;' AND window < ?1").bind(now() - 2 * DAY).run();
  if (!(await allow(env, `help:${who}`, HOURLY, 3600)) || !(await allow(env, 'help:all', DAILY, DAY))) return fail(429, 'The Manager needs a minute');
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const out = await Promise.race([
      env.AI.run(SAVED.model as '@cf/baai/bge-base-en-v1.5', { text: [q] }),
      new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('too slow')), WAIT); }),
    ]);
    const v = (out as { data?: number[][] }).data?.[0];
    if (v?.length !== SAVED.size) throw new Error('unexpected answer');
    const [top, ...rest] = closest(v);
    if (top[1] < MAYBE) return json({ ok: true, answer: null, near: [] });
    return top[1] >= SURE
      ? json({ ok: true, answer: top[0], near: rest.slice(0, 2).map((x) => x[0]) })
      : json({ ok: true, answer: null, near: [top, ...rest.slice(0, 2)].map((x) => x[0]) });
  } catch (err) {
    console.warn('The Manager could not match:', err instanceof Error ? err.message : 'unknown reason');
    return fail(503, 'The Manager is out');
  } finally { if (timer) clearTimeout(timer); }
};
