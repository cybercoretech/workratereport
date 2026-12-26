// What search engines get: titles, descriptions, the sitemap, structured data
// and forum topics they can read. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { call, db, start } from './helpers/forum-api.mjs';

const SITE = 'https://workratereport.com';
const unescape = (s) => s.replace(/&quot;|&#34;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const pages = readdirSync('dist', { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => {
  const html = readFileSync(`dist/${f}`, 'utf8'), get = (r) => unescape(html.match(r)?.[1] ?? '');
  return { path: `/${f.replace(/index\.html$/, '')}`, html, title: get(/<title>(.*?)<\/title>/), text: get(/<meta name="description" content="([^"]*)"/), hidden: /name="robots" content="noindex/.test(html), moved: /http-equiv="refresh"/.test(html) };
}).filter((p) => !p.moved);
const open = pages.filter((p) => !p.hidden && p.path !== '/forum/t/');
const twice = (key) => Object.entries(Object.groupBy(open, (p) => p[key])).filter(([, v]) => v.length > 1).map(([k, v]) => `${k}: ${v.map((p) => p.path)}`);
const data = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

test('every page has its own title and description, short enough to show', () => {
  assert.ok(open.length > 600);
  assert.deepEqual(twice('title'), []);
  assert.deepEqual(twice('text'), []);
  assert.deepEqual(open.filter((p) => p.text.length < 40 || p.text.length > 165).map((p) => `${p.path} ${p.text.length} ${p.text}`), []);
});

test('private, empty and search pages stay out of search engines', () => {
  const hidden = pages.filter((p) => p.hidden).map((p) => p.path);
  for (const p of ['/account/', '/desk/', '/forum/mod/', '/forum/new/', '/search/', '/u/', '/404.html']) assert.ok(hidden.includes(p), p);
  assert.ok(hidden.includes('/matches/promotion/awa/'), 'a list with no matches');
  for (const p of ['/', '/forum/', '/wrestlers/mjf/', '/titles/', '/now/', '/on-this-day/01-04/']) assert.ok(!hidden.includes(p), p);
});

test('the sitemap lists every open page once, and robots.txt points to it', () => {
  const map = [...readFileSync('dist/sitemap-pages.xml', 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(map.toSorted(), open.map((p) => SITE + p.path).toSorted());
  const index = readFileSync('dist/sitemap.xml', 'utf8');
  for (const f of ['sitemap-pages.xml', 'sitemap-forum.xml']) assert.match(index, new RegExp(`<loc>${SITE}/${f}</loc>`));
  const robots = readFileSync('dist/robots.txt', 'utf8');
  assert.match(robots, /^Sitemap: https:\/\/workratereport\.com\/sitemap\.xml$/m);
  assert.match(robots, /^Allow: \/api\/forum/m);
  assert.match(robots, /^Disallow: \/desk\/$/m);
});

test('pages describe themselves in structured data that matches what they show', () => {
  const at = (path) => data(pages.find((p) => p.path === path).html);
  const site = at('/').find((d) => d['@type'] === 'WebSite');
  assert.deepEqual([site.name, site.url], ['The Workrate Report', `${SITE}/`]);
  const crumbs = at('/wrestlers/mjf/').find((d) => d['@type'] === 'BreadcrumbList').itemListElement;
  assert.deepEqual(crumbs.map((c) => [c.position, c.name]), [[1, 'Home'], [2, 'Wrestlers'], [3, 'Modern roster'], [4, 'MJF']]);
  assert.equal(crumbs[1].item, `${SITE}/wrestlers/`);
  const mjf = at('/wrestlers/mjf/').find((d) => d['@type'] === 'ProfilePage').mainEntity;
  assert.deepEqual([mjf['@type'], mjf.name, mjf.url], ['Person', 'MJF', `${SITE}/wrestlers/mjf/`]);
  for (const p of pages) for (const d of data(p.html)) assert.equal(d['@context'], 'https://schema.org', p.path);
});

const out = await build({ entryPoints: ['functions/_lib/topic.ts'], bundle: true, format: 'esm', write: false });
const { plain, topicHead, topicBody } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
const post = (body, more = {}) => ({ id: 5, body, created: 1798253629, handle: 'darkstar', name: 'Darkstar', ...more });

test('forum text is turned into plain words without giving spoilers away', () => {
  assert.equal(plain('## Why him?\nHe’s **the** *modern* “Total Package”.'), 'Why him? He’s the modern “Total Package”.');
  assert.equal(plain('***1/2 for me, ****1/4 for the main'), '***1/2 for me, ****1/4 for the main');
  assert.equal(plain('> Bret wrote:\n> old\n\nI agree, see [this](https://a.test/x) ||Cody loses||'), 'I agree, see this (spoiler)');
  assert.equal(plain('Look ![Bret at ringside](pic:aaaaaaaaaaaaaaaaaaaaaaaa) wow'), 'Look wow');
  assert.equal(plain('via [Commons](https://a.test/Kyle_(cropped).jpg), thanks'), 'via Commons, thanks');
  assert.equal(plain('- one\n1. two\n```\ncode\n```'), 'one two code');
});

test('a topic page carries its own description, posts and data', () => {
  const t = { id: 12, title: 'Spotlight: </script><b>', spoiler: 0 }, list = [post('MJF is a once in a lifetime talent. '.repeat(12)), post('I say <img src=x onerror=alert(1)>', { id: 6, handle: 'bob', name: 'Bob' })];
  const head = topicHead(t, list), body = topicBody(t, list);
  assert.ok(head.text.startsWith('MJF is a once')); assert.ok(head.text.length <= 165);
  assert.doesNotMatch(head.data, /<\/script|<b>/);
  const d = JSON.parse(head.data);
  assert.deepEqual([d['@type'], d.headline, d.url, d.author.name, d.comment.length, d.comment[0].author.name], ['DiscussionForumPosting', t.title, `${SITE}/forum/t/12/`, 'Darkstar', 1, 'Bob']);
  assert.match(body, /^<h1>Spotlight: &lt;\/script&gt;&lt;b&gt;<\/h1>/); assert.doesNotMatch(body, /<img|<b>/); assert.match(body, /I say &lt;img/);
});

test('a topic marked as a spoiler shows only its title', () => {
  const t = { id: 3, title: 'Tonight’s main event', spoiler: 1 }, list = [post('Cody loses the title to Gunther')];
  const head = topicHead(t, list);
  assert.doesNotMatch(head.text + head.data + topicBody(t, list), /Cody|Gunther/); assert.match(head.text, /spoilers/i);
});

test('the forum sitemap lists open topics only', async () => {
  const id = await start(), gone = await start('bob', { title: 'Removed topic' });
  db.prepare('UPDATE forum_threads SET hidden = 1 WHERE id = ?').run(gone);
  const r = await call(null, 'forumMap', 'GET'), xml = new TextDecoder().decode(r.bytes);
  assert.match(r.headers.get('content-type'), /xml/);
  assert.match(xml, new RegExp(`<loc>${SITE}/forum/t/${id}/</loc><lastmod>\\d{4}-\\d\\d-\\d\\d`)); assert.doesNotMatch(xml, new RegExp(`/t/${gone}/`));
});

test('descriptions name champions plainly and don’t stop at “vs.”', () => {
  assert.match(open.find((p) => p.path === '/wrestlers/mjf/').text, /^MJF \(AEW World Champion\): /);
  assert.deepEqual(open.filter((p) => /\b(?:vs|Jr|Sr|St|Dr|Mr)\.$/.test(p.text) && !/Jr\.$/.test(p.title.split(' ·')[0])).map((p) => p.text), []);
});
