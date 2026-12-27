// The WRW brand: header mark, icons, share card, belt and member avatars.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const html = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const png = (f) => { const b = readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const AVATARS = ['belt', 'mask', 'bell', 'mic', 'chair', 'ropes', 'boots', 'turnbuckle', 'emblem', 'ladder', 'ref', 'stars', 'luchador', 'announcer', 'manager', 'fan'];

test('header, drawer and footer show the WRW logo', () => {
  const home = html('/');
  const header = home.slice(home.indexOf('<header class="site-header"'), home.indexOf('</header>'));
  assert.match(header, /src="\/brand\/wrw-mark\.webp"/);
  assert.match(header, /aria-label="The Workrate Report, home"/);
  assert.match(home.slice(home.indexOf('id="siteDrawer"')), /wrw-mark\.webp/);
  assert.match(home.slice(home.indexOf('<footer class="site-footer"')), /src="\/brand\/wrw-logo\.webp"[^>]*alt="WRW: Workrate Report Wrestling"/);
});

test('icons and share card exist at the right sizes', () => {
  assert.deepEqual(png('dist/favicon-32.png'), [32, 32]);
  assert.deepEqual(png('dist/favicon-192.png'), [192, 192]);
  assert.deepEqual(png('dist/apple-touch-icon.png'), [180, 180]);
  assert.deepEqual(png('dist/brand/og-card.png'), [1200, 630]);
  assert.ok(!existsSync('dist/favicon.svg'), 'the old WR icon is gone');
  assert.doesNotMatch(html('/'), /favicon\.svg/);
});

test('every member avatar has art, and nothing asks for the old files', () => {
  const account = html('/account/');
  for (const a of AVATARS) {
    assert.ok(existsSync(`dist/avatars/${a}.webp`), a);
    assert.ok(!existsSync(`dist/avatars/${a}.svg`), a);
    assert.ok(account.includes(`/avatars/${a}.webp`), a);
  }
  assert.doesNotMatch(readFileSync('public/js/member.js', 'utf8'), /\/avatars\/[^`]*\.svg/);
});

test('The Ref has its own face, and members can’t pick it', () => {
  assert.ok(statSync('dist/avatars/the-ref.webp').size / 1024 < 40);
  assert.ok(!html('/account/').includes('the-ref'), 'not in the picker');
  assert.match(html('/forum/rules/'), /<img[^>]*src="\/avatars\/the-ref\.webp"/);
  const staff = readFileSync('public/js/staff.js', 'utf8');
  assert.match(staff, /\/avatars\/the-ref\.webp/);
  assert.doesNotMatch(staff, /\/avatars\/ref\.webp/);
});

test('champion plates use the metal belt', () => {
  // The title's own belt drawing, or the W belt for a title without a history page.
  assert.match(html('/wrestlers/mjf/'), /class="champ-text"><small><img src="\/titles\/aew-world\.webp"[^>]*alt=""/);
});

test('brand images stay light', () => {
  const kb = (f) => statSync(f).size / 1024;
  assert.ok(kb('dist/brand/wrw-mark.webp') < 40);
  assert.ok(kb('dist/brand/wrw-logo.webp') < 90);
  assert.ok(kb('dist/brand/belt.webp') < 12);
  for (const a of AVATARS) assert.ok(kb(`dist/avatars/${a}.webp`) < 40, a);
});

test('the tagline is the owner’s, not about ratings', () => {
  const home = html('/');
  const h1 = home.match(/<h1[^>]*>(.*?)<\/h1>/s)[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.equal(h1, 'The Workrate Report');
  assert.ok(home.includes('</h1><p class="tagline"><span>Since 1980</span><i aria-hidden="true"></i><span>Released 2027</span></p>'));
  assert.match(home, /<title>The Workrate Report: Since 1980 \/ Released 2027<\/title>/);
  assert.doesNotMatch(home, /Every match\. <em>|Match ratings from a fan|Pro wrestling match reviews/);
});

test('the old tagline is gone from the whole site', () => {
  for (const page of ['index.html', 'forum/index.html', 'about/index.html', 'support/index.html']) {
    const html = readFileSync(`dist/${page}`, 'utf8');
    assert.doesNotMatch(html, /For the fans/i, page); assert.match(html, /<span>Since 1980<\/span>.*<span>Released 2027<\/span>/, page); assert.doesNotMatch(html, /Released: 2027/, page);
  }
});

test('every page ends with the inspired-by line', () => {
  for (const page of ['index.html', 'forum/index.html', 'about/index.html', 'matches/index.html']) {
    const page_ = readFileSync(`dist/${page}`, 'utf8'), line = page_.match(/<p class="inspired">(.*?)<\/p>/s)?.[1].replace(/<[^>]+>/g, '');
    assert.equal(line, '// INSPIRED BY: ’80s &amp; ’90s pop culture', page);
  }
});
