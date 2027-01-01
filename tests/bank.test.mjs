// Last Chance Savings & Loan: the made-up money behind Outlaw Territory's contracts. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DAY, call, db, join, now, start } from './helpers/forum-api.mjs';

const bank = (who) => call(who, 'bank', 'GET');
const open = (who, extra) => call(who, 'bank', 'POST', { body: { action: 'open' }, ...extra });
const kinds = (r) => r.book.map((l) => [l.kind, l.amount]);
const ago = (who, days = 1) => db.prepare("UPDATE otw_bank SET at = at - ? WHERE member = ? AND kind = 'open'").run(days * DAY, `id-${who}`);
const rate = (who, n, from = 0) => { for (let i = from; i < from + n; i++) db.prepare('INSERT INTO fan_ratings (member, match_id, rating, created, updated) VALUES (?1, ?2, 4, ?3, ?3)').run(`id-${who}`, `match-${i}`, now() - 60 + i); };
const poster = (who, state = 'up') => db.prepare(`INSERT INTO outlaws (member, name, home, say, style, side, face, why, bio, promo, state, note, created, updated, hung) VALUES (?1, 'Mack', 'Ohio', 'they', 'brawler', 'hero', '', 'why', 'bio', 'promo', ?2, '', 1, 1, 1)`).run(`id-${who}`, state);

test('you open an account yourself, once, and it starts with 5,000 Bucks', async () => {
  assert.equal((await open(null)).status, 401); assert.equal((await open('ann', { origin: 'https://evil.test' })).status, 403);
  const before = await bank('ann'); assert.deepEqual([before.signedIn, before.open, before.balance], [true, false, 0]); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_bank').get().n, 0);
  assert.equal((await open('ann')).balance, 5000); assert.equal((await open('ann')).balance, 5000, 'pressing it twice pays once');
  assert.deepEqual(kinds(await bank('ann')), [['open', 5000]]);
});
test('visitors see nobody’s money, and nobody sees anybody else’s', async () => {
  await open('ann'); const r = await bank(null); assert.deepEqual([r.status, r.signedIn, r.open, r.book.length], [200, false, false, 0]); assert.equal((await bank('bob')).open, false);
});
test('the owner and the characters don’t get an account', async () => {
  db.prepare("UPDATE members SET role = 'admin' WHERE id = 'id-ann'").run(); assert.equal((await open('ann')).status, 403); assert.equal((await bank('ann')).owner, true);
  db.prepare("UPDATE members SET played_by = 'id-ann' WHERE id = 'id-bob'").run(); assert.equal((await open('bob')).status, 403);
});
test('hanging your wrestler’s poster pays once, even if you take it down and start over', async () => {
  await open('ann'); poster('ann', 'waiting'); assert.equal((await bank('ann')).balance, 5000, 'not while it’s waiting');
  db.prepare("UPDATE outlaws SET state = 'up'").run(); assert.equal((await bank('ann')).balance, 6000); assert.equal((await bank('ann')).balance, 6000);
  db.prepare('DELETE FROM outlaws').run(); poster('ann'); assert.equal((await bank('ann')).balance, 6000);
});
test('rating matches pays 25 Bucks each, five a week, and the rest wait for next week', async () => {
  await open('ann'); ago('ann'); rate('ann', 7); const r = await bank('ann'); assert.equal(r.balance, 5125); assert.equal(r.left.rating, 0);
  assert.equal((await bank('ann')).balance, 5125); db.prepare('UPDATE otw_bank SET week = week - 1').run(); assert.equal((await bank('ann')).balance, 5175); assert.equal((await bank('ann')).left.rating, 3);
});
test('taking a rating back and giving it again doesn’t pay twice', async () => {
  await open('ann'); ago('ann'); rate('ann', 1); await bank('ann'); db.prepare('DELETE FROM fan_ratings').run(); db.prepare('UPDATE otw_bank SET week = week - 1').run(); rate('ann', 1); assert.equal((await bank('ann')).balance, 5025);
});
test('nothing from before the account opened counts', async () => {
  rate('ann', 3); db.prepare('UPDATE fan_ratings SET created = created - ?').run(DAY); await open('ann'); assert.equal((await bank('ann')).balance, 5000);
});
test('a thanked post pays once however many people thank it, and you can’t thank yourself rich', async () => {
  await open('ann'); ago('ann'); await start('ann'); const post = db.prepare("SELECT id FROM forum_posts WHERE author = 'id-ann'").get().id, thank = (who) => db.prepare('INSERT INTO forum_thanks (post, member) VALUES (?, ?)').run(post, `id-${who}`);
  thank('ann'); assert.equal((await bank('ann')).balance, 5000); thank('bob'); assert.equal((await bank('ann')).balance, 5020); join('cat'); thank('cat'); assert.equal((await bank('ann')).balance, 5020);
});
test('right picks pay 100 Bucks each once the show is finished, and a corrected result corrects the money', async () => {
  await open('ann'); ago('ann'); db.prepare("INSERT INTO pickem_entries (show, member, picks, got, points, at) VALUES ('s1', 'id-ann', '{}', 3, 3, ?)").run(now());
  db.prepare("INSERT INTO pickem_results (show, season, winners, decided, done, at) VALUES ('s1', '2027-1', '{}', 5, 0, ?)").run(now()); assert.equal((await bank('ann')).balance, 5000, 'not while it’s still going');
  db.prepare('UPDATE pickem_results SET done = 1').run(); assert.equal((await bank('ann')).balance, 5300); db.prepare('UPDATE pickem_entries SET got = 2').run(); assert.equal((await bank('ann')).balance, 5200);
});
test('the passbook adds up line by line, newest first', async () => {
  await open('ann'); ago('ann'); poster('ann'); rate('ann', 2); const { book, balance } = await bank('ann');
  assert.equal(book[0].balance, balance); assert.equal(book.at(-1).balance, 5000); for (let i = 0; i < book.length - 1; i++) assert.equal(book[i].balance, book[i + 1].balance + book[i].amount);
  assert.equal(balance, 6050); assert.ok(book.every((l) => l.what && l.at));
});
test('paying for a seat never pays you here, and deleting your account closes the book', async () => {
  for (const f of ['functions/_lib/bank.ts', 'functions/api/bank.ts']) assert.doesNotMatch(readFileSync(f, 'utf8'), /memberships|seat|stripe/i, f);
  await open('ann'); db.exec('PRAGMA foreign_keys = ON'); db.prepare("DELETE FROM members WHERE id = 'id-ann'").run(); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM otw_bank').get().n, 0);
});
test('the page has the bank’s name, every way to earn, and says the money isn’t real', () => {
  const html = readFileSync('dist/outlaw/bank/index.html', 'utf8'), B = JSON.parse(readFileSync('src/data/otw-bank.json', 'utf8'));
  assert.match(html, /Last Chance Savings &(amp;|#38;)? Loan/); for (const p of B.pay) assert.ok(html.includes(`${p.amount.toLocaleString('en-US')} Bucks`), p.id);
  assert.match(html, /can’t be bought/); assert.match(html, /made up/); assert.ok(existsSync('public/js/bank.js')); assert.match(readFileSync('dist/outlaw/index.html', 'utf8'), /href="\/outlaw\/bank\/"/); assert.match(readFileSync('dist/privacy/index.html', 'utf8'), /Last Chance Savings/);
});
