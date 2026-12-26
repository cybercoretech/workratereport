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
  assert.equal(visit(copy, '/forum/'), 'https://workratereport.com/forum/');
  assert.equal(visit(copy, '/forum/t/12', '?p=2', '#r5'), 'https://workratereport.com/forum/t/12?p=2#r5');
  assert.equal(visit(copy, '/account/'), 'https://workratereport.com/account/');
  assert.equal(visit(copy, '/u/someone'), 'https://workratereport.com/u/someone');
});

test('the real site, local work and other pages on a test copy stay put', () => {
  assert.equal(visit('workrate-report.pages.dev', '/forum/'), null);
  assert.equal(visit('localhost', '/forum/'), null);
  assert.equal(visit('feat-x.workrate-report.pages.dev', '/matches/'), null);
  assert.equal(visit('feat-x.workrate-report.pages.dev', '/forums-history/'), null);
});

test('every page names the new address as its own', () => {
  for (const page of ['', 'forum/', 'wrestlers/']) {
    const html = readFileSync(`dist/${page}index.html`, 'utf8');
    assert.match(html, new RegExp(`<link rel="canonical" href="https://workratereport\\.com/${page}"`), page);
    assert.doesNotMatch(html, /(?:content|href)="https:\/\/workrate-report\.pages\.dev/, page);
  }
});
