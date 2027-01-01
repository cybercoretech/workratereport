// The nightly check on the WRW titles. It asks the live site for every reign and looks for
// mistakes: two champions at once, overlapping reigns, wrong dates or day counts.
// Just after the month turns, its visit is also what makes the site crown the new champions.
//   node scripts/check-titles.mjs   (exit code 1 when something is wrong)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { titles } = JSON.parse(readFileSync(new URL('../functions/_lib/board.json', import.meta.url), 'utf8'));
const DAY = 86400, day = (t) => new Date(t * 1000).toISOString().slice(0, 10);

/** Everything wrong with the answer, in plain words. An empty list is good news. */
export function problems(answer, now, status) {
  if (status === 0) return ['The site could not be reached, so no title was checked.'];
  if (status >= 400) return [`The site turned the check away (${status}), so no title was checked.`];
  if (!answer?.ok || !answer.belts) return ['The titles page did not answer.'];
  const out = [];
  for (const [slug, reigns] of Object.entries(answer.belts)) {
    const belt = titles.find((t) => t.slug === slug), name = belt?.name ?? slug;
    if (!belt) out.push(`There is no belt called "${slug}".`);
    if (reigns.filter((r) => !r.lost).length > 1) out.push(`${name}: two champions at the same time.`);
    const count = {};
    reigns.forEach((r, i) => {
      const end = r.lost ?? now, next = reigns[i + 1], at = `${name}, won ${day(r.won)}`;
      if (r.won > now || end > now) out.push(`${at}: the date is in the future.`);
      if (end < r.won) out.push(`${at}: it was lost before it was won.`);
      if (r.lost && next && r.lost > next.won) out.push(`${at}: it overlaps the next reign.`);
      if (Math.abs(r.days - (end - r.won) / DAY) > 1) out.push(`${at}: ${r.days} days is wrong.`);
      const d = new Date(r.won * 1000);
      if (belt?.kind === 'fan' && (d.getUTCDate() !== 1 || r.won % DAY)) out.push(`${at}: it should change hands on the 1st of the month.`);
      if (r.who) { count[r.who.handle] = (count[r.who.handle] ?? 0) + 1; if (r.no !== count[r.who.handle]) out.push(`${at}: the reign number is wrong.`); }
    });
  }
  if (!answer.belts.wrw?.some((r) => !r.lost)) out.push('There is no WRW Champion.');
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await fetch('https://workratereport.com/api/forum/titles', { signal: AbortSignal.timeout(30000) }).catch(() => null);
  const wrong = problems(await r?.json().catch(() => null), Math.floor(Date.now() / 1000), r?.status ?? 0);
  console.log(wrong.length ? wrong.map((x) => `- ${x}`).join('\n') : 'Every WRW title is right.');
  process.exitCode = wrong.length ? 1 : 0;
}
