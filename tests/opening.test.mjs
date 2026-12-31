// The Grand Opening party: New Year's Eve 2026 through January 7, 2027, Pacific time, main page only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const code = () => readFileSync('public/js/opening.js', 'utf8');
const party = () => { const c = vm.createContext({}); vm.runInContext(code(), c); return c.WROpening; };
const css = () => readFileSync('src/styles/opening.css', 'utf8');

test('the party runs from New Year’s Eve through January 7, Pacific time, then stops by itself', () => {
  const { isParty } = party();
  const at = (s) => isParty(Date.parse(s));
  assert.equal(at('2026-12-30T23:59:59-08:00'), false);
  assert.equal(at('2026-12-31T00:00:00-08:00'), true);
  assert.equal(at('2027-01-07T23:59:59-08:00'), true);
  assert.equal(at('2027-01-08T00:00:00-08:00'), false);
});

test('the main page has the party, hidden until it is time', () => {
  const home = readFileSync('dist/index.html', 'utf8');
  assert.match(home, /<section[^>]*data-opening[^>]*\shidden/);
  assert.match(home, /\/js\/opening\.js\?v=/);
  for (const b of ['Set off the pyro', 'Ring the bell']) assert.ok(home.includes(b), b);
});

test('no other page has it, tributes least of all', () => {
  const pages = readdirSync('dist', { recursive: true }).filter((f) => f.endsWith('.html') && f !== 'index.html');
  assert.ok(pages.length > 100);
  for (const f of pages) assert.doesNotMatch(readFileSync(`dist/${f}`, 'utf8'), /data-opening|opening\.js/, f);
});

test('nothing moves with effects off or reduced motion, and nothing strobes', () => {
  assert.ok(existsSync('src/styles/opening.css'));
  for (const line of css().split('\n').filter((l) => /animation:/.test(l))) {
    assert.match(line, /^\s*\.pyro /, line);
    for (const [, s] of line.matchAll(/([\d.]+)s\b/g)) assert.ok(Number(s) >= 3, `too fast: ${line}`);
  }
  assert.match(code(), /classList\.contains\('pyro'\)/);
});

test('the bell only rings when somebody presses the button', () => {
  assert.equal(code().match(/WRBell/g).length, 1);
  assert.match(code(), /data-opening-bell[\s\S]{0,120}click[\s\S]{0,60}WRBell/);
});
