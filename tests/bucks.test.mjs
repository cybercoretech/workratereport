// Outlaw Bucks: Outlaw Territory's play money. Never a dollar sign, and never green. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const B = JSON.parse(readFileSync('src/data/otw-bank.json', 'utf8')), ROSTER = JSON.parse(readFileSync('src/data/otw-roster.json', 'utf8')).flatMap((g) => g.people);
const page = (p) => readFileSync(`dist/outlaw/${p}index.html`, 'utf8'), words = (h) => h.replace(/<(script|style)[^]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
globalThis.window = {}; (0, eval)(readFileSync('public/js/bucks.js', 'utf8')); const { say, pile } = window.WRBucks;

test('an amount says Bucks, with no dollar sign', () => {
  assert.deepEqual([5000, 1, 0, -400].map(say), ['5,000 Bucks', '1 Buck', '0 Bucks', '−400 Bucks']);
});
test('a balance is counted out in bills, biggest first, and the rest is loose change', () => {
  assert.deepEqual(pile(5685), { bills: [[100, 56], [50, 1], [20, 1], [10, 1], [5, 1]], change: 0 }); assert.deepEqual(pile(203), { bills: [[100, 2]], change: 3 }); assert.deepEqual(pile(0), { bills: [], change: 0 }); assert.deepEqual(pile(-50), { bills: [], change: 0 });
  for (let n = 0; n < 700; n++) { const p = pile(n); assert.equal(p.bills.reduce((s, [b, c]) => s + b * c, p.change), n); assert.ok(p.change < 5); }
});
test('the five bills are 100, 50, 20, 10 and 5, each with somebody from the roster', () => {
  assert.deepEqual(B.bills.map((b) => b.worth), [100, 50, 20, 10, 5]); for (const b of B.bills) { assert.ok(ROSTER.some((p) => p.slug === b.face), b.face); for (const f of ['', '-small']) assert.ok(existsSync(`public/outlaw/bucks/${b.worth}${f}.webp`), `${b.worth}${f}`); }
});
test('the bank shows all five and says it’s play money', () => {
  const html = page('bank/'); for (const b of B.bills) assert.ok(html.includes(`/outlaw/bucks/${b.worth}.webp`)); assert.match(words(html), /play money/i);
});
test('no Outlaw Territory page or script puts a dollar sign on play money', () => {
  for (const p of ['', 'bank/', 'contracts/', 'tournament/', 'blackballed/']) assert.doesNotMatch(words(page(p)), /\$\d/, p);
  assert.match(words(page('contracts/')), /900 Bucks a week/); assert.match(words(page('bank/')), /Open an account with 5,000 Bucks/);
  for (const f of ['public/js/bank.js', 'public/js/contracts.js', 'functions/_lib/clock.ts', 'functions/api/contracts.ts']) assert.doesNotMatch(readFileSync(f, 'utf8'), /\$\$\{|'\$'/, f);
});
