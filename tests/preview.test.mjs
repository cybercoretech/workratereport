// Test copies of the site must never look like a second forum. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const code = readFileSync('dist/forum/index.html', 'utf8').match(/<script data-one-site>([\s\S]*?)<\/script>/)?.[1] ?? '';
function visit(hostname, pathname, search = '', hash = '') {
  let to = null;
  new Function('location', code)({ hostname, pathname, search, hash, replace: (u) => { to = u; } });
  return to;
}

test('forum, account and member pages on a test copy open the real site, same page', () => {
  const copy = 'feat-roster-photos.workrate-report.pages.dev';
  assert.equal(visit(copy, '/forum/'), 'https://workrate-report.pages.dev/forum/');
  assert.equal(visit(copy, '/forum/t/12', '?p=2', '#r5'), 'https://workrate-report.pages.dev/forum/t/12?p=2#r5');
  assert.equal(visit(copy, '/account/'), 'https://workrate-report.pages.dev/account/');
  assert.equal(visit(copy, '/u/someone'), 'https://workrate-report.pages.dev/u/someone');
});

test('the real site, local work and other pages on a test copy stay put', () => {
  assert.equal(visit('workrate-report.pages.dev', '/forum/'), null);
  assert.equal(visit('localhost', '/forum/'), null);
  assert.equal(visit('feat-x.workrate-report.pages.dev', '/matches/'), null);
  assert.equal(visit('feat-x.workrate-report.pages.dev', '/forums-history/'), null);
});
