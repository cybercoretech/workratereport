// MLW's titles and the watcher that spots changes on mlw.com. Run `npm run build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { championsOnPage, compare, titleNews } from '../scripts/watch-mlw.mjs';

const json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const main = (path) => readFileSync(`dist${path}index.html`, 'utf8').split('<main')[1].split('</main>')[0];
const TITLES = ['mlw-world', 'mlw-womens', 'mlw-openweight', 'mlw-tag', 'mlw-middleweight', 'mlw-southern-crown', 'mlw-junior'];

test('every MLW title has a page with its history and is linked from the MLW page', () => {
  const history = json('src/data/title-history.json');
  const promo = main('/promotions/mlw/');
  for (const id of TITLES) {
    assert.ok(history[id]?.reigns.length, id);
    assert.ok(promo.includes(`href="/titles/${id}/"`), id);
    assert.ok(main(`/titles/${id}/`).includes(history[id].reigns[0].champion.split(' ')[0]), id);
  }
});

test('MLW champions match mlw.com, and no history runs ahead of them', () => {
  const held = Object.fromEntries(json('src/data/champions.json').titles.filter((t) => t.promotion === 'mlw').map((t) => [t.title, t]));
  assert.deepEqual(Object.fromEntries(Object.entries(held).map(([k, t]) => [k, t.holders])), {
    'MLW World Heavyweight Champion': ['josh-bishop'],
    "MLW Women's World Champion": ['masha-slamovich'],
    'MLW National Openweight Champion': ['austin-aries'],
    'MLW World Tag Team Champions': ['karl-anderson', 'doc-gallows'],
    'MLW World Middleweight Champion': ['templario'],
    'MLW Southern Crown Champion': ['joe-coffey'],
  });
  for (const t of Object.values(held)) assert.match(t.source, /^https:\/\/mlw\.com\//, t.title);
  const last = (id) => json('src/data/title-history.json')[id].reigns.at(-1).champion;
  assert.match(last('mlw-openweight'), /Aries/);
  assert.match(last('mlw-southern-crown'), /Coffey/);
});

const pic = (file, href) => (href ? `<a href="https://mlw.com/${href}/">` : '') + `<img src="https://i0.wp.com/mlw.com/wp-content/uploads/2026/11/${file}?resize=225%2C225" alt="">`;
const roster = (...pics) => `<img src="/x/MLW-Champions-Bar.png">${pics.join('')}<img src="/x/MLW-Roster.png">${pic('Killer-Kross-1.png', 'killer-kross-5')}`;
const titles = [
  { title: 'MLW World Heavyweight Champion', promotion: 'mlw', holders: ['josh-bishop'] },
  { title: "MLW Women's World Champion", promotion: 'mlw', holders: ['masha-slamovich'] },
  { title: 'MLW World Tag Team Champions', promotion: 'mlw', holders: ['karl-anderson', 'doc-gallows'] },
  { title: 'WWE Champion', promotion: 'wwe', holders: ['somebody-else'] },
];
const same = roster(pic('Josh-Bishop-as-MLW-World-Heavyweight-Champion.png', 'josh-bishop'), pic('Masha-with-title.png', 'masha-2'), pic('Karl-Anderson-Tag-Team-Title.png'), pic('Doc-Gallows-Tag-Team-Title.png'));

test('the watcher reads only the champions, and stays quiet when nothing changed', () => {
  assert.equal(championsOnPage(same).length, 4);
  assert.deepEqual(compare(championsOnPage(same), titles), []);
});

test('the watcher names a new champion and the one who is gone', () => {
  const changed = same.replace('Josh-Bishop-as-MLW-World-Heavyweight-Champion.png', 'New-Name-as-MLW-World-Heavyweight-Champion.png').replace('/josh-bishop/', '/new-name/');
  const out = compare(championsOnPage(changed), titles).join('\n');
  assert.match(out, /new-name/);
  assert.match(out, /josh-bishop.*MLW World Heavyweight Champion/);
});

test('the watcher fails loudly when MLW changes its page', () => {
  assert.throws(() => championsOnPage('<p>nothing here</p>'), /mlw\.com\/roster/);
});

test('the watcher picks out title-change headlines newer than our last check', () => {
  const post = (date, rendered) => ({ date, link: 'https://mlw.com/x/', title: { rendered } });
  const posts = [post('2026-12-28T10:00:00', 'Fusion Recap: New Southern Crown champion!'), post('2026-12-28T09:00:00', 'Tickets on sale'), post('2026-12-18T09:00:00', 'Masha dethrones Shotzi')];
  assert.deepEqual(titleNews(posts, '2026-12-23').map((p) => p.date), ['2026-12-28']);
});

test('Masha links to Masha Slamovich, with a photo, on her title page', () => {
  const html = main('/titles/mlw-womens/');
  assert.ok(html.includes('href="/wrestlers/masha-slamovich/"'));
  assert.match(html, /src="\/wrestlers\/masha-slamovich\.jpg"/);
});

test('MLW title pages say that dates are the taping, and a single reign reads right', () => {
  assert.match(main('/titles/mlw-womens/'), /MLW tapes ahead/);
  assert.ok(!main('/titles/iwgp-heavy/').includes('tapes ahead'));
  assert.doesNotMatch(main('/titles/mlw-junior/'), />1 reigns|>1 champions/);
});
