// Pictures and video in posts: who may add them, what is stored and who sees it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAY, ai, bucket, call, db, now, start } from './helpers/forum-api.mjs';

const forum = {};
new Function('module', readFileSync('public/js/forum.js', 'utf8'))(forum);
const { format, quoted } = forum.exports;

const jpeg = (w = 1200, h = 800, extra = [], fill = 300) => Uint8Array.from([0xff, 0xd8, ...extra, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, ...Array(fill).fill(7), 0xff, 0xd9]);
const upload = (who, raw = jpeg(), type = 'image/jpeg', origin) => call(who, 'pictures', 'PUT', { raw, type, ...(origin && { origin }) });
/** Gives a member this many posts, so they hold that rank. */
function posts(handle, n) {
  const t = db.prepare("INSERT INTO forum_threads (room, title, author, created, last_post) VALUES ('main-event', 'Old posts', ?, 1, 1) RETURNING id").get(`id-${handle}`).id;
  const add = db.prepare("INSERT INTO forum_posts (thread, author, body, created, state) VALUES (?, ?, 'x', 1, 'ok')");
  for (let i = 0; i < n; i++) add.run(t, `id-${handle}`);
}
const links = (n) => Array.from({ length: n }, (_, i) => `https://a.test/${i}`).join(' ');
const pic = (id, alt = 'Bret') => `![${alt}](pic:${id})`;
const say = async (who, body, id) => call(who, 'thread', 'POST', { id: id ?? await start('boss'), body: { body } });
const see = (who, id) => call(who, 'pic', 'GET', { id });
const media = async (who) => { const { links: l, pictures: p } = (await call(who, 'me', 'GET')).member.media; return [l, p]; };

test('links and pictures open up with rank', async () => {
  for (const [n, want] of [[0, [1, 0]], [10, [3, 0]], [40, [6, 1]], [100, [6, 4]]]) { posts('ann', n); assert.deepEqual(await media('ann'), want, `${n} more posts`); }
  posts('newbie', 60);
  assert.deepEqual(await media('newbie'), [1, 0], 'three days first');
  for (const s of ['mod', 'boss']) assert.deepEqual(await media(s), [null, 4], s);
});

test('a post over the link limit is refused and says when more open up', async () => {
  assert.equal((await say('bob', links(1))).status, 201);
  const no = await say('bob', links(2));
  assert.equal(no.status, 422); assert.match(no.error, /1 link.*10 posts/);
  posts('bob', 10);
  assert.equal((await say('bob', links(3))).status, 201);
  assert.equal((await say('bob', links(4))).status, 422);
  assert.equal((await say('mod', links(9))).status, 201);
});

test('an older post with more links can still be edited, but not given more', async () => {
  const { post } = await say('bob', 'Two links here');
  db.prepare('UPDATE forum_posts SET body = ? WHERE id = ?').run(links(2), post);
  assert.equal((await call('bob', 'post', 'PATCH', { id: post, body: { body: `Fixed ${links(2)}` } })).status, 200);
  assert.equal((await call('bob', 'post', 'PATCH', { id: post, body: { body: links(3) } })).status, 422);
});

test('only clean pictures of a sensible size are kept', async () => {
  posts('ann', 150);
  const ok = await upload('ann');
  assert.equal(ok.status, 201); assert.match(ok.id, /^[\w-]{24}$/); assert.equal(bucket.size, 1);
  const svg = new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg">${' '.repeat(300)}</svg>`);
  for (const [name, bytes] of Object.entries({ svg, exif: jpeg(800, 600, [0xff, 0xe1, 0, 6, 1, 2, 3, 4]), wide: jpeg(1700, 400), tiny: jpeg(20, 20), cut: jpeg().slice(0, 250) })) assert.equal((await upload('ann', bytes)).status, 422, name);
  assert.equal((await upload('ann', jpeg(800, 600, [], 700_000))).status, 422);
  assert.equal((await upload('ann', jpeg(), 'image/png')).status, 415);
  assert.equal((await upload(null)).status, 401);
  assert.equal((await upload('ann', jpeg(), 'image/jpeg', 'https://evil.test')).status, 403);
  assert.equal((await upload('bob')).status, 403);
  assert.equal(bucket.size, 1);
});

test('The Ref refuses bad pictures and holds the ones it can’t judge', async () => {
  posts('ann', 150);
  ai.look = 'SEXUAL';
  const no = await upload('ann');
  assert.equal(no.status, 422); assert.match(no.error, /The Ref/); assert.equal(bucket.size, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM staff_log WHERE action = 'ref-picture'").get().n, 1);
  for (const odd of ['UNSURE', 'I think this is fine', '', new Error('down')]) { ai.look = odd; assert.equal((await upload('ann')).held, true, String(odd)); }
  ai.look = 'OK.';
  assert.equal((await upload('ann')).held, false);
});

test('a picture is private until its post is up, and gone when the post is', async () => {
  posts('ann', 150);
  const { id } = await upload('ann');
  assert.equal((await see(null, id)).status, 404); assert.equal((await see('bob', id)).status, 404); assert.equal((await see('ann', id)).status, 200);
  const { post } = await say('ann', `Look\n${pic(id)}`), out = await see(null, id);
  assert.deepEqual([out.status, out.headers.get('content-type'), out.headers.get('x-content-type-options')], [200, 'image/jpeg', 'nosniff']);
  assert.deepEqual(out.bytes, jpeg());
  await call('mod', 'post', 'PATCH', { id: post, body: { state: 'hidden' } });
  assert.equal((await see(null, id)).status, 404); assert.equal((await see('mod', id)).status, 200);
  await call('mod', 'post', 'PATCH', { id: post, body: { state: 'ok' } });
  assert.equal((await see(null, id)).status, 200);
  await call('ann', 'post', 'DELETE', { id: post });
  assert.equal((await see('mod', id)).status, 404); assert.equal(bucket.size, 0);
  assert.equal((await see(null, 'nonsense')).status, 404);
});

test('you can only post your own pictures, each in one post, up to your limit', async () => {
  posts('ann', 50); posts('bob', 150);
  const mine = (await upload('ann')).id, two = (await upload('ann')).id, theirs = (await upload('bob')).id;
  assert.equal((await say('ann', pic(theirs))).status, 422);
  assert.equal((await say('ann', pic('x'.repeat(24)))).status, 422);
  assert.equal((await say('ann', `${pic(mine)} ${pic(two)}`)).status, 422);
  assert.equal((await say('ann', pic(mine))).status, 201);
  assert.equal((await say('ann', pic(mine))).status, 422);
  const topic = await start('bob', { body: `My topic ${pic(theirs)}` });
  assert.ok(topic); assert.equal((await see(null, theirs)).status, 200);
});

test('taking a picture out of a post deletes it, and staff edits keep it', async () => {
  posts('ann', 150);
  const { id } = await upload('ann'), { post } = await say('ann', `Look ${pic(id)}`);
  assert.equal((await call('mod', 'post', 'PATCH', { id: post, body: { body: `Tidied ${pic(id)}` } })).status, 200);
  assert.equal((await see(null, id)).status, 200);
  assert.equal((await call('mod', 'post', 'PATCH', { id: post, body: { body: 'Picture removed' } })).status, 200);
  assert.equal((await see('ann', id)).status, 404); assert.equal(bucket.size, 0);
});

test('a held picture waits for the staff', async () => {
  posts('ann', 150); ai.look = 'UNSURE';
  const { id } = await upload('ann'), { post, status } = await say('ann', `Look ${pic(id)}`);
  assert.equal(status, 201);
  assert.equal((await see(null, id)).status, 404); assert.equal((await see('ann', id)).status, 200); assert.equal((await see('mod', id)).status, 200);
  const [report] = (await call('mod', 'mod', 'GET')).reports;
  assert.deepEqual([report.post, report.ref, report.held], [post, true, 1]); assert.match(report.reason, /picture/i);
  assert.equal((await call('bob', 'mod', 'POST', { body: { action: 'pictures', post } })).status, 403);
  assert.equal((await call('mod', 'mod', 'POST', { body: { action: 'pictures', post } })).status, 200);
  assert.equal((await see(null, id)).status, 200);
  assert.equal((await call('mod', 'mod', 'GET')).reports.length, 0);
});

test('a mute costs links and pictures for 30 days after it ends, and staff can give them back', async () => {
  posts('bob', 150);
  await call('mod', 'mod', 'POST', { body: { action: 'mute', handle: 'bob', days: 1, reason: 'Cool off' } });
  db.exec('UPDATE members SET muted_until = 1');
  assert.deepEqual(await media('bob'), [0, 0]);
  assert.equal((await say('bob', links(1))).status, 422); assert.equal((await upload('bob')).status, 403);
  const off = db.prepare("SELECT media_off_until AS t FROM members WHERE handle = 'bob'").get().t;
  assert.ok(Math.abs(off - now() - 31 * DAY) < 5);
  await call('mod', 'mod', 'POST', { body: { action: 'media', handle: 'bob' } });
  assert.deepEqual(await media('bob'), [6, 4]);
  assert.deepEqual(await media('ann'), [1, 0]);
  await call('mod', 'mod', 'POST', { body: { action: 'media', handle: 'ann' } });
  assert.deepEqual(await media('ann'), [6, 4]);
  await call('mod', 'mod', 'POST', { body: { action: 'media-off', handle: 'ann' } });
  assert.deepEqual(await media('ann'), [0, 0]);
});

test('uploads that were never posted are cleared after two days', async () => {
  posts('ann', 150);
  const old = (await upload('ann')).id;
  db.exec(`UPDATE forum_pictures SET created = created - ${3 * DAY}`);
  const fresh = (await upload('ann')).id;
  assert.deepEqual([(await see('ann', old)).status, (await see('ann', fresh)).status, bucket.size], [404, 200, 1]);
});

test('pictures and YouTube links show in a post, and nothing else can', () => {
  const id = 'aB3_-'.repeat(5).slice(0, 24);
  assert.match(format(pic(id, 'Bret "Hitman"')), new RegExp(`<img class="f-pic" src="/media/pic/${id}" alt="Bret &quot;Hitman&quot;"`));
  for (const bad of ['![x](https://a.test/x.png)', '![x](pic:short)', '![x](pic:../../etc)', `![x](pic:${id}")`]) assert.doesNotMatch(format(bad), /<img/, bad);
  for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ?si=abc', 'https://m.youtube.com/watch?app=x&v=dQw4w9WgXcQ&t=9', 'https://www.youtube.com/shorts/dQw4w9WgXcQ']) assert.match(format(`Watch\n${u}\nWow`), /<p>Watch<\/p><div class="video f-video" data-yt="dQw4w9WgXcQ">.*<\/div><p>Wow<\/p>/, u);
  for (const u of ['see https://youtu.be/dQw4w9WgXcQ', '> https://youtu.be/dQw4w9WgXcQ', 'https://evil.test/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ', 'https://youtu.be/short']) assert.doesNotMatch(format(u), /f-video/, u);
  assert.doesNotMatch(quoted('Ann', `Look ${pic(id)}`), /pic:/);
});
