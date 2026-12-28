// One Outlaw Territory wanted poster a week in Discord: which one, what it says, and what must never happen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ORDER, START, WELCOME, message, posterFor, send } from '../scripts/post-poster.mjs';

const roster = JSON.parse(readFileSync('src/data/otw-roster.json', 'utf8')).flatMap((g) => g.people);
const WEEK = 7 * 864e5, at = (weeks, extra = 0) => new Date(Date.parse(START) + weeks * WEEK + extra);
const HOOK = 'https://discord.com/api/webhooks/123/not-a-real-token';

test('everyone on the roster gets one poster, and nobody gets two', () => {
  assert.deepEqual([...ORDER].sort(), roster.map((p) => p.slug).sort());
});

test('the first goes up on opening day, then one a week, and it stops at the end', () => {
  assert.equal(START, '2027-01-01T20:00:00Z');
  assert.equal(posterFor(at(0, -1)), undefined);
  assert.equal(posterFor(at(0)).slug, ORDER[0]);
  assert.equal(posterFor(at(0, 5 * 36e5)).slug, ORDER[0], 'a late run still posts the same week');
  assert.equal(posterFor(at(1)).slug, ORDER[1]);
  assert.equal(posterFor(at(ORDER.length)), undefined);
});

test('a poster uses the words and picture already on the site, and says the league is made up', () => {
  for (const p of roster) {
    const m = message(p), [e] = m.embeds;
    assert.ok(e.title.includes(p.name) && e.description.includes(p.line) && e.description.includes(p.why), p.slug);
    assert.equal(e.url, `https://workratereport.com/outlaw/roster/${p.slug}/`);
    assert.ok(existsSync(`public${new URL(e.image.url).pathname}`), e.image.url);
    assert.match(e.footer.text, /made-up/);
    assert.deepEqual(m.allowed_mentions, { parse: [] }, 'never pings anyone');
  }
});

test('it only posts to a Discord webhook, and an error never shows the address', async () => {
  let calls = 0;
  const no = async () => { calls++; return new Response('{}', { status: 404 }); };
  for (const bad of [undefined, '', 'nonsense', 'https://example.com/api/webhooks/1/x', 'http://discord.com/api/webhooks/1/x']) await assert.rejects(send(bad, {}, no), /OTW_DISCORD_WEBHOOK/);
  assert.equal(calls, 0);
  await assert.rejects(send(HOOK, {}, no), (e) => /404/.test(e.message) && !e.message.includes('not-a-real-token'));
  await assert.rejects(send(HOOK, {}, async () => { throw new Error(`failed: ${HOOK}`); }), (e) => !e.message.includes('not-a-real-token'));
  let sent;
  await send(HOOK, { content: 'hi' }, async (url, init) => { sent = [String(url), JSON.parse(init.body)]; return new Response('{}'); });
  assert.deepEqual(sent, [`${HOOK}?wait=true`, { content: 'hi' }]);
});

test('the workflow: Fridays, and a pull request can only preview', () => {
  const y = readFileSync('.github/workflows/otw-poster.yml', 'utf8');
  assert.match(y, /cron: '0 20 \* \* 5'/);
  assert.equal(new Date(START).getUTCDay(), 5);
  assert.match(y, /github\.event_name == 'schedule' && 'poster' \|\| inputs\.what \|\| 'preview'/);
  assert.match(y, /secrets\.OTW_DISCORD_WEBHOOK/);
  assert.doesNotMatch(y, /discord\.com/);
});

test('the welcome post for the top of the channel: our own art, real links, and it says what is made up', () => {
  const text = WELCOME.embeds.map((e) => `${e.title} ${e.description}`).join(' ');
  assert.match(text, /made up/); assert.match(text, /hasn’t opened yet/); assert.match(text, /January 1/);
  assert.deepEqual(WELCOME.allowed_mentions, { parse: [] });
  for (const u of [WELCOME.avatar_url, WELCOME.embeds[0].image.url]) assert.ok(existsSync(`public${new URL(u).pathname}`), u);
  for (const [, path] of text.matchAll(/\(https:\/\/workratereport\.com(\/[^)]*)\)/g)) assert.ok(existsSync(`dist${path}index.html`), path);
  assert.equal(message(roster[0]).avatar_url, WELCOME.avatar_url);
  assert.match(readFileSync('.github/workflows/otw-poster.yml', 'utf8'), /options: \[preview, test, poster, welcome\]/);
});
