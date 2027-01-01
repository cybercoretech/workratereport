// The WRW titles: a page for each belt, the record book, this month's contenders,
// The Ref's report on the 1st, the main page's numbers and the nightly check. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { call, db, join, now, start } from './helpers/forum-api.mjs';
import { problems } from '../scripts/check-titles.mjs';

const { titles, contest, crowd } = JSON.parse(readFileSync('functions/_lib/board.json', 'utf8'));
const page = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const d = new Date(), month = (n, day = 1) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, day) / 1000;
const FANS = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'];
const fans = () => FANS.forEach((f) => join(f));
function post(who, room, stars, created) {
  const t = db.prepare('INSERT INTO forum_threads (room, title, created, last_post) VALUES (?, ?, 1, 1) RETURNING id').get(room, 'Old').id;
  const p = db.prepare("INSERT INTO forum_posts (thread, author, body, created) VALUES (?, ?, 'x', ?) RETURNING id").get(t, `id-${who}`, created).id;
  stars.forEach((s, i) => db.prepare('INSERT INTO forum_ratings (post, member, stars, at) VALUES (?, ?, ?, ?)').run(p, `id-${FANS[i % FANS.length]}`, s, created));
}
const old = (who, room, stars) => post(who, room, stars, month(-1, 15));
const get = () => call(null, 'titles', 'GET');
const reign = (belt, who, won, lost, defenses = 0) => db.prepare('INSERT INTO belt_reigns (belt, member, won, lost, defenses) VALUES (?, ?, ?, ?, ?)').run(belt, `id-${who}`, won, lost, defenses);
const settledAlready = () => db.prepare('INSERT INTO belt_months (month, settled) VALUES (?, ?)').run(month(0), now());

/* ---------- contenders ---------- */
test('contenders are this month’s best, the ones who qualify first', async () => {
  fans(); settledAlready();
  post('ann', 'live', [4, 4, 4, 4, 4], month(0)); post('bob', 'live', [5], month(0));
  const { contenders } = await get();
  assert.deepEqual(contenders.television.map((c) => [c.who.handle, c.score, c.votes, c.ready]), [['ann', 4, 5, true], ['bob', 5, 1, false]]);
  assert.deepEqual(contenders.streaming, []);
  assert.deepEqual(Object.keys(contenders).sort(), titles.filter((t) => t.kind === 'fan').map((t) => t.slug).sort());
});
test('five contenders at most, and staff are never among them', async () => {
  fans(); settledAlready();
  for (const f of FANS) post(f, 'live', [3], month(0));
  post('mod', 'live', [5, 5, 5, 5, 5], month(0));
  const list = (await get()).contenders.television;
  assert.equal(list.length, 5); assert.ok(list.every((c) => c.who.handle !== 'mod'));
});

/* ---------- the record book ---------- */
test('the record book counts wins, days, defenses and belts held at once', async () => {
  settledAlready();
  reign('television', 'ann', month(-6), month(-4), 1); reign('television', 'bob', month(-4), month(-3)); reign('television', 'ann', month(-3), null, 2);
  reign('streaming', 'ann', month(-5), month(-4));
  const { records: r } = await get(), days = (a, b) => Math.round((b - a) / 86400);
  assert.deepEqual(r.titles.map((x) => [x.who.handle, x.n]), [['ann', 3], ['bob', 1]]);
  assert.equal(r.days[0].who.handle, 'ann');
  assert.ok(Math.abs(r.days[0].n - (days(month(-6), month(-4)) + days(month(-3), now()) + days(month(-5), month(-4)))) <= 1);
  assert.deepEqual([r.longest[0].who.handle, r.longest[0].belt], ['ann', 'television']);
  assert.deepEqual(r.defenses.map((x) => [x.who.handle, x.n]), [['ann', 2], ['ann', 1]]);
  assert.deepEqual(r.doubles.map((x) => [x.who.handle, x.n]), [['ann', 2]]);
});
test('staff belts stay out of the record book, and private members don’t show how old their account is', async () => {
  settledAlready();
  reign('television', 'ann', month(0), null);
  assert.deepEqual((await get()).records.titles.map((x) => x.who.handle), ['ann']);
  assert.equal((await get()).records.youngest[0].who.handle, 'ann');
  db.exec("UPDATE members SET visibility = 'private' WHERE handle = 'ann'");
  assert.deepEqual((await get()).records.youngest, []);
  assert.doesNotMatch(JSON.stringify(await get()), /private\.test|sub-|id-ann/);
});

/* ---------- The Ref's report ---------- */
const report = () => db.prepare("SELECT id, title FROM forum_threads WHERE match_id LIKE 'belts-%'").all();
test('The Ref reports the title changes on the 1st, once', async () => {
  fans(); old('ann', 'live', [5, 5, 5, 5, 5]);
  await get(); await get();
  const [t, ...more] = report();
  assert.equal(more.length, 0);
  const r = await call('ann', 'thread', 'GET', { id: t.id });
  assert.deepEqual([r.thread.author.name, r.thread.match, r.thread.posts, r.posts[0].author.name, r.posts[0].author.bot], ['The Ref', null, 1, 'The Ref', true]);
  assert.match(r.posts[0].body, /\*\*ann\*\* is the new WRW Television Champion/);
  assert.match(r.posts[0].body, /\/forum\/titles\//);
  assert.ok(r.thread.created >= month(0));
});
test('a defense is reported, a name can’t break the post, and a quiet month says nothing', async () => {
  fans(); reign('television', 'ann', month(-1), null); old('ann', 'live', [5, 5, 5, 5, 5]);
  db.exec("UPDATE members SET display_name = '**Ann** [x](y)' WHERE handle = 'ann'");
  await get();
  const { body } = db.prepare('SELECT p.body FROM forum_posts p WHERE p.thread = ?').get(report()[0].id);
  assert.match(body, /\*\*Ann xy\*\* kept the WRW Television Championship/);
  assert.doesNotMatch(body, /\[x\]/);
});
test('no title changes, no topic', async () => { await get(); assert.equal(report().length, 0); });

/* ---------- the main page's numbers ---------- */
test('the forum totals carry the WRW Champion and the votes in an open bracket', async () => {
  await get(); await start();
  let s = (await call(null, 'front', 'GET')).stats;
  assert.deepEqual([s.champion.handle, s.champion.name, s.champion.days, s.votes], ['boss', 'boss', 30, null]);
  db.exec("INSERT INTO dream_brackets (id, state, closes, modern, classic) VALUES (50, 'open', 9999999999, '[]', '[]')");
  db.exec("INSERT INTO dream_matches (id, bracket, round, slot, a, b) VALUES (900, 50, 0, 0, 'x', 'y')");
  db.exec("INSERT INTO dream_votes (match, member, pick, at) VALUES (900, 'id-ann', 'x', 1)");
  s = (await call(null, 'front', 'GET')).stats;
  assert.equal(s.votes, 1);
});
test('the main page has one box of numbers, and small crowds stay hidden until they grow', () => {
  const main = page('/'), box = main.slice(main.indexOf('id="numbers"')).split('<!--/block-->')[0];
  assert.match(box, /WRW by the numbers/);
  for (const what of ['matches', 'wrestlers', 'title histories']) assert.ok(box.includes(what), what);
  for (const k of ['members', 'posts', 'online']) assert.match(box, new RegExp(`<li[^>]*data-crowd="${k}"[^>]*data-from="${crowd[k]}"[^>]*hidden`), k);
  assert.ok((box.match(/data-show="\d{4}-\d\d-\d\d"/g) ?? []).length >= 3, 'big shows');
  assert.doesNotMatch(main, /Who is online/);
  assert.match(page('/forum/'), /Who is online/);
});

/* ---------- pages ---------- */
test('every WRW belt has its own page, linked from the titles page', () => {
  const all = page('/forum/titles/');
  for (const t of titles) {
    const p = page(`/forum/titles/${t.slug}/`), main = p.split('<main')[1];
    assert.ok(all.includes(`href="/forum/titles/${t.slug}/"`), t.slug);
    assert.ok(main.includes(`>${t.name.replace(/ Champion$/, ' Championship')}</h1>`) && main.includes(`data-forum="belt" data-belt="${t.slug}"`), t.slug);
    assert.ok(main.includes(`/board/belts/${t.slug}.webp`));
    assert.equal(/id="contenders"/.test(main), t.kind === 'fan', t.slug);
    if (t.kind === 'fan' && !t.by) assert.ok(main.includes(`${contest.ratings} ratings`));
  }
  assert.ok(all.includes('href="/forum/titles/records/"') && existsSync('dist/forum/titles/records/index.html'));
  assert.match(page('/forum/titles/records/'), /data-forum="records"/);
});
test('belts under posts and on profiles go to their own page', () => {
  for (const f of ['forum.js', 'profile.js']) assert.match(readFileSync(`public/js/${f}`, 'utf8'), /\/forum\/titles\/\$\{esc\([a-z.]+\)\}\//, f);
});

/* ---------- the nightly check ---------- */
const good = () => ({ ok: true, belts: { wrw: [{ won: 1000, lost: null, days: 0, no: 1, who: { handle: 'boss' } }],
  television: [{ won: month(-2), lost: month(-1), days: Math.round((month(-1) - month(-2)) / 86400), no: 1, who: { handle: 'ann' } }, { won: month(-1), lost: null, days: Math.round((now() - month(-1)) / 86400), no: 1, who: { handle: 'bob' } }] } });
test('the nightly check is happy with the real thing', async () => {
  fans(); old('ann', 'live', [5, 5, 5, 5, 5]);
  assert.deepEqual(problems(await get(), now()), []);
  const g = good(); g.belts.wrw[0].days = Math.round((now() - 1000) / 86400);
  assert.deepEqual(problems(g, now()), []);
});
test('being turned away is not the same as a wrong title', () => {
  assert.deepEqual(problems(null, now(), 403), ['The site turned the check away (403), so no title was checked.']);
  assert.deepEqual(problems(null, now(), 0), ['The site could not be reached, so no title was checked.']);
  const job = readFileSync('.github/workflows/check-titles.yml', 'utf8'); assert.doesNotMatch(job, /a title record looks wrong/); assert.match(job, /the titles check needs a look/);
});
test('the nightly check catches what can go wrong', () => {
  const bad = (change, what) => { const g = good(); g.belts.wrw[0].days = Math.round((now() - 1000) / 86400); change(g); assert.match(problems(g, now()).join('\n'), what); };
  bad((g) => { g.ok = false; }, /did not answer/);
  bad((g) => { g.belts.television[0].lost = null; }, /two champions/);
  bad((g) => { g.belts.television[0].lost = month(-1) + 86400; }, /overlap/);
  bad((g) => { g.belts.television[1].won += 3600; }, /1st of the month/);
  bad((g) => { g.belts.television[1].won = month(1); }, /future/);
  bad((g) => { g.belts.television[0].days = 900; }, /days/);
  bad((g) => { g.belts.television[1].no = 2; }, /reign number/);
  bad((g) => { delete g.belts.wrw; }, /WRW Champion/);
  bad((g) => { g.belts.cruiser = []; }, /cruiser/);
});
