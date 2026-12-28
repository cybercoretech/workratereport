// Member pages: banners by rank, the top five, Mount Rushmore, the pinned post, and who gets to see what.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { call, db, DAY, now } from './helpers/forum-api.mjs';

const BANNERS = JSON.parse(readFileSync('functions/_lib/banners.json', 'utf8'));
const mine = (who) => call(who, 'page', 'GET');
const save = (who, body, extra) => call(who, 'page', 'PUT', { body: { banner: 'turnbuckle', top: [], faces: [], pinned: null, ...body }, ...extra });
const see = (who, id = 'ann') => call(who, 'member', 'GET', { id });
/** Gives somebody posts in a topic of their own; returns the ids. */
const write = (who, n, { state = 'ok', hidden = 0, room = 'main-event', spoiler = 0, body = 'Hello **there**' } = {}) => {
  const t = Number(db.prepare('INSERT INTO forum_threads (room, title, author, created, last_post, posts, hidden, spoiler) VALUES (?, ?, ?, 1, 1, ?, ?, ?)').run(room, `Topic by ${who}`, `id-${who}`, n, hidden, spoiler).lastInsertRowid);
  return { t, ids: Array.from({ length: n }, () => Number(db.prepare('INSERT INTO forum_posts (thread, author, body, created, state) VALUES (?, ?, ?, 5, ?)').run(t, `id-${who}`, body, state).lastInsertRowid)) };
};
const seat = (who, plan = 'front', until = now() + 9 * DAY) => db.prepare("INSERT INTO memberships (member, live, customer, subscription, plan, per, amount, status, until, ending, checked, seat, since) VALUES (?, 0, 'cus_secret', 'sub_secret', ?, 'month', 500, 'active', ?, 0, 1, 7, 100)").run(`id-${who}`, plan, until);
const open = async (who) => (await mine(who)).banners.filter((b) => b.open).map((b) => b.id);
const banner = async (who, id) => (await see(who, id)).page.banner;

test('a new member starts with four banners, and each rank opens two more', async () => {
  const by = (n) => BANNERS.filter((b) => b.posts !== undefined && b.posts <= n).map((b) => b.id);
  assert.deepEqual([0, 10, 50, 150, 400].map((n) => by(n).length), [4, 6, 8, 10, 12]);
  assert.deepEqual(await open('ann'), by(0));
  write('ann', 10); assert.deepEqual(await open('ann'), by(10));
  write('ann', 140); assert.deepEqual(await open('ann'), by(150));
  write('ann', 300, { state: 'deleted' }); assert.deepEqual(await open('ann'), by(150), 'deleted posts don’t count');
});
test('a locked banner is refused, whatever the browser sends', async () => {
  for (const id of ['cage', 'gold', 'champ', 'nope', '', null, '__proto__', ['turnbuckle']]) assert.equal((await save('ann', { banner: id })).status, 422, String(id));
  assert.equal((await save(null, {})).status, 401);
  assert.equal((await save('ann', {}, { origin: 'https://evil.test' })).status, 403);
  assert.equal((await save('ann', { banner: 'bell' })).status, 200);
  assert.equal((await see(null)).page.banner.id, 'bell');
});
test('Front Row banners last as long as the seat', async () => {
  seat('ann', 'ringside'); assert.equal((await save('ann', { banner: 'gold' })).status, 422, 'Ringside doesn’t have them');
  db.exec('DELETE FROM memberships'); seat('ann');
  assert.equal((await save('ann', { banner: 'gold' })).status, 200); assert.equal((await banner(null, 'ann')).id, 'gold');
  db.exec('UPDATE memberships SET until = 5'); assert.equal((await banner(null, 'ann')).id, 'turnbuckle');
});
test('the Champion banner is for belt holders only, and money can’t buy it', async () => {
  seat('ann'); write('ann', 400); assert.equal((await save('ann', { banner: 'champ' })).status, 422);
  await see(null); // settles the month
  db.exec("INSERT INTO belt_reigns (belt, member, won) VALUES ('television', 'id-ann', 5)");
  assert.equal((await save('ann', { banner: 'champ' })).status, 200);
  db.exec("UPDATE belt_reigns SET lost = 9 WHERE member = 'id-ann'"); assert.equal((await banner(null, 'ann')).id, 'turnbuckle');
  assert.equal((await save('boss', { banner: 'champ' })).status, 200);
});
test('staff get everything that’s earned, but Front Row extras still need a seat', async () => {
  const got = await open('deputy'); assert.ok(got.includes('cage') && got.includes('champ')); assert.ok(!got.includes('gold'));
  assert.ok((await open('boss')).includes('gold'), 'the owner has every extra');
});
test('the top five takes five matches from the site, in order, once each', async () => {
  for (const top of [['m1', 'm1'], ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'], ['nope'], ['constructor'], [5], 'm1', null, [null]]) assert.equal((await save('ann', { top })).status, 422, JSON.stringify(top));
  assert.equal((await save('ann', { top: ['m3', 'm1'] })).status, 200);
  db.exec("INSERT INTO fan_ratings (member, match_id, rating, created, updated) VALUES ('id-ann', 'm3', 4.75, 1, 1), ('id-bob', 'm1', 2, 1, 1)");
  assert.deepEqual((await see(null)).page.top, [{ id: 'm3', rating: 4.75 }, { id: 'm1', rating: null }], 'with their own ratings only');
});
test('Mount Rushmore opens at 150 posts, with four faces at most', async () => {
  assert.equal((await save('ann', { faces: ['flair'] })).status, 422);
  write('ann', 150);
  for (const faces of [['flair', 'flair'], ['flair', 'sting', 'bret', 'owen', 'steamboat'], ['nobody'], ['toString']]) assert.equal((await save('ann', { faces })).status, 422, JSON.stringify(faces));
  assert.equal((await save('ann', { faces: ['flair', 'sting'] })).status, 200);
  assert.deepEqual((await see(null)).page.faces, ['flair', 'sting']);
  db.exec("UPDATE forum_posts SET state = 'deleted'"); assert.deepEqual((await see(null)).page.faces, []);
});
test('a pinned post is your own, still up, and opens at 50 posts', async () => {
  const early = write('ann', 1).ids[0]; assert.equal((await save('ann', { pinned: early })).status, 422);
  const { ids, t } = write('ann', 60), theirs = write('bob', 1).ids[0], hidden = write('ann', 1, { state: 'hidden' }).ids[0], buried = write('ann', 1, { hidden: 1 }).ids[0];
  for (const pinned of [theirs, hidden, buried, 99999, 'x', -1, [ids[0]]]) assert.equal((await save('ann', { pinned })).status, 422, String(pinned));
  assert.equal((await save('ann', { pinned: ids[30] })).status, 200);
  const p = (await see(null)).page.pinned;
  assert.deepEqual([p.id, p.thread, p.at, p.title, p.text, p.room], [ids[30], t, 2, 'Topic by ann', 'Hello there', 'Main Event']);
  assert.equal(p.body, undefined);
  db.exec(`UPDATE forum_threads SET hidden = 1 WHERE id = ${t}`); assert.equal((await see(null)).page.pinned, null);
  db.exec(`UPDATE forum_threads SET hidden = 0, spoiler = 1 WHERE id = ${t}`); assert.doesNotMatch((await see(null)).page.pinned.text, /Hello/, 'spoilers stay covered');
});
test('recent posts leave out anything hidden, deleted or in a closed room, one line per topic', async () => {
  const a = write('ann', 3).t; write('ann', 1, { hidden: 1 }); write('ann', 1, { state: 'hidden' }); write('ann', 1, { state: 'deleted' }); const v = write('ann', 1, { room: 'vault' }).t;
  assert.deepEqual((await see(null)).recent.map((x) => x.thread), [v, a]);
  db.exec("UPDATE forum_rooms SET state = 'closed' WHERE id = 'vault'"); assert.deepEqual((await see(null)).recent.map((x) => x.thread), [a]);
});
test('the ticket stub shows a paid seat and nothing about the payment', async () => {
  assert.equal((await see(null)).seat, null); seat('ann');
  const r = await see(null); assert.deepEqual(r.seat, { plan: 'front', name: 'Front Row', seat: 7, founder: true, since: 100 });
  assert.doesNotMatch(JSON.stringify(r), /cus_|sub_|private\.test|amount|until/);
  db.exec('UPDATE memberships SET until = 5'); assert.equal((await see(null)).seat, null);
});
test('the tale of the tape is for members looking at somebody else', async () => {
  write('bob', 3); db.exec("UPDATE members SET watching_since = 1980, visibility = 'private' WHERE id = 'id-bob'");
  const v = (await see('bob')).viewer; assert.deepEqual([v.handle, v.watching_since, v.posts, v.rated], ['bob', 1980, 3, 0]);
  assert.equal((await see(null)).viewer, null); assert.equal((await see('ann')).viewer, null);
});
test('a private or members-only page gives nothing away', async () => {
  write('ann', 60); seat('ann'); await save('ann', { banner: 'gold', top: ['m1'] });
  for (const [v, who] of [['private', null], ['private', 'bob'], ['members', null]]) {
    db.prepare("UPDATE members SET visibility = ? WHERE id = 'id-ann'").run(v); const r = await see(who);
    assert.equal(r.member.hidden, true); assert.deepEqual(Object.keys(r).sort(), ['member', 'ok', 'status']);
  }
  assert.equal((await see('bob')).member.hidden, undefined); 
});
test('the editor lists your own posts to pin, and nobody else can read it', async () => {
  write('bob', 1); const { ids } = write('ann', 2); write('ann', 1, { hidden: 1 });
  const r = await mine('ann'); assert.deepEqual(r.posts.map((p) => p.id), [ids[1], ids[0]]); assert.deepEqual(r.can, { pin: false, faces: false }); assert.equal(r.count, 3);
  assert.equal((await mine(null)).status, 401);
});
test('while the owner looks at the site as somebody else, nothing can be saved', async () => {
  db.exec("UPDATE member_sessions SET acting = 'view:member' WHERE member = 'id-boss'"); assert.equal((await save('boss', {})).status, 401);
});
test('a page goes when its member does', async () => {
  await save('ann', { top: ['m1'] }); db.exec("PRAGMA foreign_keys = ON; DELETE FROM members WHERE id = 'id-ann'");
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM member_pages').get().n, 0);
});

test('every banner is our own art, and the page is built with its parts', () => {
  for (const b of BANNERS) assert.ok(existsSync(`dist${b.art}`), b.art);
  assert.ok(!BANNERS.some((b) => /ecw|photos/.test(b.art)), 'no photos');
  assert.match(readFileSync('dist/u/index.html', 'utf8'), /data-profile[\s\S]*\/js\/profile\.js\?v=/);
  const acct = readFileSync('dist/account/index.html', 'utf8'); assert.match(acct, /id="pageForm"/); assert.match(acct, /\/js\/mypage\.js\?v=/);
  assert.match(readFileSync('dist/forum/titles/index.html', 'utf8'), /Laced up/);
});
test('the match and face list only has things with a page on the site', () => {
  const d = JSON.parse(readFileSync('dist/data/profile.json', 'utf8'));
  assert.ok(Object.keys(d.matches).length > 50 && Object.keys(d.faces).length > 150);
  for (const id of Object.keys(d.matches)) assert.ok(existsSync(`dist/matches/${id}/index.html`), id);
  for (const id of Object.keys(d.faces)) assert.ok(existsSync(`dist/wrestlers/${id}/index.html`) && existsSync(`dist/wrestlers/${id}.jpg`), id);
  assert.ok(!Object.keys(d.faces).some((id) => /benoit|snuka/.test(id)));
});
test('the Privacy page says what a member page shows', () => assert.match(readFileSync('dist/privacy/index.html', 'utf8'), /Your page\.[\s\S]*ticket stub[\s\S]*never what you paid/));
test('the shine on the rating stars can’t make a page wider than the phone', () => assert.match(readFileSync('src/styles/global.css', 'utf8'), /\.stars-row \{[^}]*overflow: clip/));
