// Each part of the site has a scene behind it. src/look.json says which one, in one place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, globSync, readFileSync, statSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const { scenes, sections, start } = JSON.parse(read('src/look.json')).background;
const scene = (f) => read(`dist/${f}`).match(/<html[^>]*data-scene="([a-z]+)"/)?.[1];

test('every scene has its pictures, small enough to load fast', () => {
  assert.ok(scenes[start], 'the first scene is missing');
  for (const [name, s] of Object.entries(scenes)) for (const f of [s.page, s.header]) {
    assert.ok(existsSync(`public${f}`), `${name}: ${f} is missing`);
    assert.ok(statSync(`public${f}`).size < 160_000, `${f} is too big`);
  }
});

test('sections only name scenes that exist', () => {
  for (const [href, name] of Object.entries(sections)) assert.ok(scenes[name], `${href} wants ${name}`);
});

test('WRW Towers stands behind Outlaw Territory, the forum and the site pages', () => {
  for (const f of ['outlaw/index.html', 'outlaw/roster/index.html', 'forum/index.html', 'forum/rules/index.html', 'about/index.html', 'privacy/index.html', 'help/index.html', 'membership/index.html', 'account/index.html', 'search/index.html', '404.html']) assert.equal(scene(f), 'towers', f);
});

test('the stadium stands behind the wrestling pages and the tributes', () => {
  for (const f of ['index.html', 'matches/index.html', 'titles/index.html', 'current/index.html', 'wrestlers/index.html', 'tapes/index.html', 'vault/index.html', 'tributes/index.html']) assert.equal(scene(f), 'stadium', f);
});

test('every page has exactly one scene, and the header takes its picture from it', () => {
  for (const f of globSync('dist/**/*.html').filter((f) => read(f).includes('site-header'))) assert.ok(scenes[read(f).match(/<html[^>]*data-scene="([a-z]+)"/)?.[1]], f);
  const css = read('src/styles/forum.css');
  assert.match(css, /\.b-banner \{[^}]*var\(--scene\)/);
  assert.doesNotMatch(css, /\.b-banner \{[^}]*repeating-linear-gradient/, 'the square pattern is back');
  for (const f of globSync('src/styles/*.css')) assert.doesNotMatch(read(f), /\/scenes\//, `${f} names a scene picture itself`);
});

test('the forum front page has the same header as the rest, so its screens do not cover WRW Towers', () => {
  assert.doesNotMatch(read('src/styles/forum.css'), /\.is-index \.b-banner/);
});

test('a changed picture shows right away, not hours later', () => {
  const css = read('dist/index.html');
  for (const s of Object.values(scenes)) for (const f of [s.page, s.header]) assert.match(css, new RegExp(`url\\(${f.replaceAll('.', '\\.')}\\?v=[0-9a-f]{10}\\)`), f);
});

test('no spotlights over the city', () => {
  assert.match(read('public/js/lights.js'), /dataset\.scene === 'towers'/);
});
