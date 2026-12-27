// The WRW brand: header mark, icons, share card, belt and member avatars.
import test from 'node:test';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const html = (p) => readFileSync(`dist${p}index.html`, 'utf8');
const png = (f) => { const b = readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const AVATARS = ['belt', 'mask', 'bell', 'mic', 'chair', 'ropes', 'boots', 'turnbuckle', 'emblem', 'ladder', 'ref', 'stars', 'luchador', 'announcer', 'manager', 'fan'];

test('header, drawer and footer show the WRW logo', () => {
  const home = html('/');
  const header = home.slice(home.indexOf('<header class="site-header"'), home.indexOf('</header>'));
  assert.match(header, /src="\/brand\/wrw-mark\.webp\?v=purple"/);
  assert.match(header, /aria-label="The Workrate Report, home"/);
  assert.match(home.slice(home.indexOf('id="siteDrawer"')), /wrw-mark\.webp/);
  assert.match(home.slice(home.indexOf('<footer class="site-footer"')), /src="\/brand\/wrw-logo\.webp\?v=purple"[^>]*alt="WRW: Workrate Report Wrestling"/);
});

test('the banner shows the name as a drawn nameplate, with the real words kept for search and screen readers', () => {
  for (const [page, words] of [['/', 'The Workrate Report'], ['/forum/', 'The Workrate Report forum'], ['/pickem/', 'The Workrate Report']]) {
    const b = html(page).split('class="b-banner"')[1].split('class="b-bar"')[0];
    assert.match(b, new RegExp(`<span class="visually-hidden">${words}</span>`), page);
    assert.match(b, /<source media="\(max-width: 820px\)" srcset="\/brand\/name-stack\.webp"[^>]*>\s*<img src="\/brand\/name-line\.webp" alt=""/, page);
  }
  for (const f of ['name-line', 'name-stack']) assert.ok(statSync(`dist/brand/${f}.webp`).size / 1024 < 60, f);
});

test('no page asks for the red logo: browsers keep pictures for hours, so the new one has a new address', () => {
  for (const f of ['dist/index.html', 'dist/forum/index.html', 'dist/about/index.html', 'public/js/tryout.js', 'src/styles/global.css']) assert.doesNotMatch(readFileSync(f, 'utf8'), /wrw-(?:logo|mark)\.webp(?!\?v=purple)/, f);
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
  assert.match(home, /<\/h1>\s*<p class="tagline"><span>Est\. 1980<\/span><time data-clock hidden><\/time><\/p>/);
  assert.match(home, /<title>The Workrate Report: a pro wrestling fan site, Est\. 1980<\/title>/);
  assert.doesNotMatch(home, /Every match\. <em>|Match ratings from a fan|Pro wrestling match reviews/);
});

test('the old tagline is gone from the whole site', () => {
  for (const page of ['index.html', 'forum/index.html', 'about/index.html', 'support/index.html']) {
    const html = readFileSync(`dist/${page}`, 'utf8');
    assert.doesNotMatch(html, /For the fans/i, page); assert.match(html, /<span>Est\. 1980<\/span>/, page); assert.doesNotMatch(html, /Released:? 2027/i, page);
  }
});

test('every page ends with the inspired-by line', () => {
  for (const page of ['index.html', 'forum/index.html', 'about/index.html', 'matches/index.html']) {
    const page_ = readFileSync(`dist/${page}`, 'utf8'), line = page_.match(/<p class="inspired">(.*?)<\/p>/s)?.[1].replace(/<[^>]+>/g, '');
    assert.equal(line, '// INSPIRED BY: ’80s &amp; ’90s pop culture', page);
  }
});

test('the clock beside “Est. 1980” shows the visitor’s own date and time, and keeps ticking', () => {
  const code = html('/').split('<script>').map((s) => s.split('</script>')[0]).find((s) => s.includes('wrClock'));
  const clocks = [0, 1].map(() => ({ hidden: true, innerHTML: '', dateTime: '' })); let now = Date.UTC(2026, 11, 27, 22, 45, 8, 300), next;
  class D extends Date { constructor() { super(now); } }
  const ctx = { window: {}, Date: D, clearTimeout() {}, setTimeout: (f, ms) => { next = [f, ms]; }, matchMedia: () => ({ matches: false }), document: { querySelectorAll: () => clocks } };
  process.env.TZ = 'America/Los_Angeles'; vm.runInNewContext(code, ctx);
  const text = () => clocks.map((c) => c.innerHTML.replace(/<[^>]+>/g, ''));
  assert.deepEqual(text(), ['Live: Sun, Dec 27, 2:45:08 PM', 'Live: Sun, Dec 27, 2:45:08 PM']); assert.equal(clocks[0].hidden, false); assert.equal(next[1], 700);
  now += 700; next[0](); assert.match(text()[0], /2:45:09 PM$/);
  now = Date.UTC(2027, 0, 1, 8, 0, 0); next[0](); assert.match(text()[0], /Fri, Jan 1, 12:00:00 AM$/);
});
test('visitors who ask for less motion get a clock without seconds', () => {
  const code = html('/').split('<script>').map((s) => s.split('</script>')[0]).find((s) => s.includes('wrClock')), c = {};
  vm.runInNewContext(code, { window: {}, Date, clearTimeout() {}, setTimeout() {}, matchMedia: () => ({ matches: true }), document: { querySelectorAll: () => [c] } });
  assert.match(c.innerHTML.replace(/<[^>]+>/g, ''), /, \d+:\d\d [AP]M$/);
});
