#!/usr/bin/env node
// Watches mlw.com for title changes. MLW tapes weeks or months ahead, so results
// leak long before they air; mlw.com only shows a new champion once it has aired.
//
//   node scripts/watch-mlw.mjs    # prints a report and exits 0; "changed" is in the report
//
// Compares the champions pictured on mlw.com/roster with src/data/champions.json,
// and lists title-change headlines newer than our "checked" date. It never edits
// the site: a person confirms the change first (see README, "MLW watcher").
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ROSTER = 'https://mlw.com/roster/';
const NEWS = 'https://mlw.com/wp-json/wp/v2/posts?per_page=40&_fields=date,link,title';

/** The pictures between the "Champions" and "Roster" banners: { who, picture }. */
export function championsOnPage(html) {
  const from = html.indexOf('MLW-Champions-Bar');
  const to = html.indexOf('MLW-Roster', from);
  const found = from < 0 || to < 0 ? [] : [...html.slice(from, to).matchAll(/(?:<a [^>]*href="https:\/\/mlw\.com\/([^"/]+)\/"[^>]*>\s*)?<img [^>]*?\bsrc="[^"]*\/uploads\/\d{4}\/\d\d\/([^"?]+)/g)]
    .map(([, link, file]) => ({ who: (link ?? file).toLowerCase().replace(/-\d+$/, ''), picture: file }));
  if (!found.length) throw new Error(`No champions found on ${ROSTER}. MLW has probably changed the page.`);
  return found;
}

/** What differs from our list, in plain words. An empty list means no change. */
export function compare(pictured, titles) {
  const ours = titles.filter((t) => t.promotion === 'mlw').flatMap((t) => t.holders.map((slug) => ({ slug, title: t.title })));
  // MLW shortens some names ("Masha"), so a page named after the first name counts too.
  const is = (p, slug) => `${p.who} ${p.picture.toLowerCase()}`.includes(slug) || p.who === slug.split('-')[0];
  return [
    ...pictured.filter((p) => !ours.some((o) => is(p, o.slug))).map((p) => `On mlw.com but not on our list: ${p.who} (${p.picture})`),
    ...ours.filter((o) => !pictured.some((p) => is(p, o.slug))).map((o) => `On our list but not on mlw.com: ${o.slug} (${o.title})`),
  ];
}

/** Headlines that read like a title change, newer than the day we last checked. */
export function titleNews(posts, checked) {
  return posts
    .filter((p) => p.date.slice(0, 10) > checked && /\bnew\b.*\bchampions?\b|\bdethron|\bcrowned\b|\b(wins?|captures?|claims?)\b.*\b(title|gold|championship)\b/i.test(p.title.rendered))
    .map((p) => ({ date: p.date.slice(0, 10), link: p.link }));
}

async function get(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'title-history-check/1.0' }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res;
}

async function main() {
  const { checked, titles } = JSON.parse(readFileSync('src/data/champions.json', 'utf8'));
  const changes = compare(championsOnPage(await (await get(ROSTER)).text()), titles);
  const news = titleNews(await (await get(NEWS)).json(), checked);
  const report = [
    changes.length ? `The champions on ${ROSTER} no longer match our list:\n` : 'The champions on mlw.com match our list.',
    ...changes.map((c) => `- ${c}`),
    ...(news.length ? [`\nHeadlines since ${checked} that may be title changes:\n`, ...news.map((n) => `- ${n.date}: ${n.link}`)] : []),
  ].join('\n');
  console.log(report);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changes.length + news.length > 0}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
