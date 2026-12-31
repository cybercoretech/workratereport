// The "Coming up" bot: what it may publish by itself, and what has to wait for the owner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { aaaList, aewList, aewPage, approvals, decide, hogList, hogPage, isBigShow, mlwList, njpwShow, nwaList, questions, tnaList, wweList, wwePage } from '../scripts/update-shows.mjs';

const TODAY = '2026-12-26';
const read = (f) => readFileSync(f, 'utf8');
const aewCard = (n, name, printed, iso, venue, city) => `<time datetime="${iso}" class="events-card__date" data-v-1>${printed}</time><span class="events-card__time">7:30pm ET</span></p><h3 class="title"><a href="/events/${n}" class="events-card__title-link">${name}</a></h3><p><a class="events-location__value"><span class="events-location__venue" data-v-2>${venue}</span> ${city} <span class="sr-only">Opens in a new window</span></a>`;
const aewHtml = [
  aewCard(36, 'AEW Dynamite: New Year&#39;s Smash', 'January 1, 2027', '2027-01-01T20:30:00.000000Z', 'Gateway Arena', 'Atlanta, GA'),
  aewCard(39, 'AEW Dynamite: Cedar Park', 'January 6, 2027', '2027-01-07T00:30:00.000000Z', 'H-E-B Center', 'Cedar Park, TX'),
  aewCard(43, 'AEW Dynamite: Maximum Carnage', 'January 20, 2027', '2027-01-21T00:30:00.000000Z', 'UNO Lakefront Arena', 'New Orleans, LA'),
  aewCard(46, 'AEW Dynamite/Collision: Sugar Land', 'February 3, 2027', '2027-02-04T00:30:00.000000Z', 'Smart Financial Centre', 'Sugar Land, TX'),
  aewCard(24, 'AEW Dynasty', 'February 7, 2027', '2027-02-07T17:00:00.000000Z', 'M&amp;S Bank Arena', 'Liverpool'),
].join('');
const wweCard = (slug, name, printed, place) => `<a href="/event/${slug}" class="event-link"><img alt=""><h3 class="le-card-meta-title">${name}</h3> <p class="le-card-meta-date">${printed}</p> <p class="le-card-meta-venue">${place}</p></a>`;
const wweHtml = [
  wweCard('monday-night-raw-91', 'Rey Mysterio&#039;s Last Time in San Antonio', 'Monday, January 4th', 'San Antonio, TX'),
  wweCard('royal-rumble-2', 'Royal Rumble', 'Saturday, February 6th', 'Glendale, AZ'),
  wweCard('saturday-nights-main-event-orlando', 'Saturday Night&#039;s Main Event Orlando', 'Saturday, March 6th', 'Orlando, FL'),
].join('');

test('AEW: reads the printed date, not the one that rolls over at midnight', () => {
  const all = aewList(aewHtml);
  assert.equal(all.length, 5);
  assert.deepEqual(all[2], { promotion: 'aew', name: 'Dynamite: Maximum Carnage', date: '2027-01-20', place: 'UNO Lakefront Arena, New Orleans, LA', source: 'https://www.allelitewrestling.com/events/43' });
  assert.equal(all[4].place, 'M&S Bank Arena, Liverpool');
});

test('WWE: works out the year from the weekday', () => {
  const all = wweList(wweHtml, TODAY);
  assert.deepEqual(all[1], { promotion: 'wwe', name: 'Royal Rumble', date: '2027-02-06', place: 'Glendale, AZ', source: 'https://www.wwe.com/event/royal-rumble-2' });
  assert.throws(() => wweList(wweCard('x', 'Royal Rumble', 'Friday, February 6th', 'Glendale, AZ'), TODAY), /weekday/);
});

test('a page that has changed its layout stops the bot', () => {
  assert.throws(() => aewList('<p>New look!</p>'), /allelitewrestling/);
  assert.throws(() => wweList('<p>New look!</p>', TODAY), /wwe\.com/);
});

test('big shows and named specials only: no weekly TV, no house shows', () => {
  assert.deepEqual(aewList(aewHtml).filter(isBigShow).map((s) => s.name), ['Dynamite: New Year’s Smash', 'Dynamite: Maximum Carnage', 'Dynasty']);
  const wwe = (name) => isBigShow({ promotion: 'wwe', name, place: 'Glendale, AZ' });
  for (const n of ['Royal Rumble', 'Elimination Chamber: Newark', 'Saturday Night’s Main Event Orlando', 'WrestleMania 43', 'SummerSlam']) assert.ok(wwe(n), n);
  for (const n of ['Road to Royal Rumble', 'Road to WrestleMania', 'Monday Night RAW', 'Holiday Live Tour', 'WWE in Mexico City', 'Royal Rumble Ticket Package', 'AAA Live Tour']) assert.ok(!wwe(n), n);
});

test('the show’s own page has to give the same day and place', () => {
  const aew = '<h1 class="title title--1 event__title" data-v-5><!--[-->AEW Dynasty<!--]--></h1><time datetime="2027-02-07T17:00:00.000000Z" class="event__date" data-v-5>February 7, 2027</time><span class="events-location__venue">M&amp;S Bank Arena</span> Liverpool <span>';
  assert.deepEqual(aewPage(aew), { name: 'Dynasty', date: '2027-02-07', place: 'M&S Bank Arena, Liverpool' });
  const wwe = '<p class="event-promo-content--date--day"> <time datetime="2027-02-06T20:30:00+00:00" class="datetime">Saturday, February 6 | 3:30 PM</time> </p> <p class="event-promo-content--date--venue"> State Farm Stadium </p> <p class="event-promo-content--date--location"> Glendale, AZ </p>';
  assert.deepEqual(wwePage(wwe, TODAY), { date: '2027-02-06', place: 'State Farm Stadium, Glendale, AZ' });
});

const dynasty = { promotion: 'aew', name: 'Dynasty', date: '2027-02-07', place: 'M&S Bank Arena, Liverpool', source: 'https://www.allelitewrestling.com/events/24' };
const run = (over = {}) => decide({ found: [{ ...dynasty, page: { date: dynasty.date, place: dynasty.place } }], auto: [], hand: [], today: TODAY, ...over });

test('a verified WWE or AEW show is published by itself', () => {
  const { shows, added, ask } = run();
  assert.deepEqual(added, ['Dynasty']);
  assert.deepEqual(ask, []);
  assert.deepEqual(shows, [{ id: 'auto-aew-2027-02-07-dynasty', ...dynasty }]);
});

test('anything that does not check out waits for the owner', () => {
  const page = { date: dynasty.date, place: dynasty.place };
  const bad = {
    'no page of its own': { ...dynasty },
    'two different days': { ...dynasty, page: { ...page, date: '2027-02-08' } },
    'two different cities': { ...dynasty, page: { ...page, place: 'The O2, London' } },
    'another site': { ...dynasty, page, source: 'https://www.allelitewrestling.com.example.net/events/24' },
    'cancelled': { ...dynasty, page, name: 'Dynasty (Cancelled)' },
    'code in the name': { ...dynasty, page, name: 'Dynasty<script>' },
    'more than 13 months away': { ...dynasty, date: '2028-06-01', page: { ...page, date: '2028-06-01' } },
    'another promotion': { ...dynasty, page, promotion: 'mlw', source: 'https://mlw.com/2026/09/30/atlanta/' },
  };
  for (const [why, show] of Object.entries(bad)) {
    const { shows, ask } = run({ found: [show] });
    assert.deepEqual(shows, [], why);
    assert.equal(ask.length, 1, why);
  }
});

test('too many new shows at once from one promotion publishes none of them', () => {
  const found = Array.from({ length: 7 }, (_, i) => ({ ...dynasty, name: `Special ${i}`, date: `2027-03-0${i + 1}`, source: `https://www.allelitewrestling.com/events/${50 + i}`, page: { date: `2027-03-0${i + 1}`, place: dynasty.place } }));
  const { shows, ask } = run({ found });
  assert.deepEqual(shows, []);
  assert.equal(ask.length, 7);
});

test('what the owner wrote is never repeated or changed', () => {
  const hand = [{ id: 'dynasty-2027', date: '2027-02-07', promotion: 'aew', name: 'Dynasty', place: 'M&S Bank Arena, Liverpool, England' }];
  const quiet = run({ hand });
  assert.deepEqual([quiet.shows, quiet.ask], [[], []]);
  // The official date moves: say so, change nothing.
  const moved = run({ hand: [{ ...hand[0], date: '2027-02-14' }] });
  assert.deepEqual(moved.shows, []);
  assert.match(moved.ask[0].why, /our list says 2027-02-14/);
});

test('a show the bot added follows its official page, and past shows go', () => {
  const old = { id: 'auto-aew-2027-02-06-dynasty', ...dynasty, date: '2027-02-06' };
  const past = { id: 'auto-aew-2026-12-19-worlds-end', ...dynasty, name: 'Worlds End', date: '2026-12-19', source: 'https://www.allelitewrestling.com/events/20' };
  const { shows, changed } = run({ auto: [past, old] });
  assert.deepEqual(shows.map((s) => s.date), ['2027-02-07']);
  assert.ok(changed);
});

test('a show that vanishes stays up, and the owner is asked', () => {
  const auto = [{ id: 'auto-aew-2027-02-07-dynasty', ...dynasty }];
  const { shows, ask, changed } = run({ found: [], auto });
  assert.deepEqual(shows, auto);
  assert.match(ask[0].why, /no longer/);
  assert.ok(!changed);
  // The site was down: nothing is known, so nothing is asked.
  assert.deepEqual(run({ found: [], auto, skipped: ['aew'] }).ask, []);
});

test('nothing new means nothing to publish', () => {
  const auto = run().shows;
  assert.equal(run({ auto }).changed, false);
});

test('MLW, NWA and House of Glory dates are found', () => {
  const mlw = mlwList('<article id="post-1"><a href="https://mlw.com/2026/09/30/atlanta-february-20/" rel="bookmark">Atlanta</a><p>Date: February 20, 2027 Venue: Center Stage City: Atlanta, GA Bell Time: 7:00pm ET</p></article>');
  assert.deepEqual(mlw, [{ promotion: 'mlw', name: 'MLW in Atlanta', date: '2027-02-20', place: 'Center Stage, Atlanta, GA', source: 'https://mlw.com/2026/09/30/atlanta-february-20/' }]);
  const nwa = nwaList('<item><title><![CDATA[NWA POWERRR December 19th Recap!]]></title><link>https://www.nationalwrestlingalliance.com/post/recap</link></item><item><title><![CDATA[NWA Returns to Tampa, FL for NWA POWERRR LIVE! February 27th, 2027!]]></title><link>https://www.nationalwrestlingalliance.com/post/tampa</link></item>');
  assert.deepEqual(nwa.map((s) => [s.date, s.source]), [['2027-02-27', 'https://www.nationalwrestlingalliance.com/post/tampa']]);
  const hog = hogList('<h3 class="event__title"> <a notranslate href="&#x2F;events&#x2F;houseofglorywrestling&#x2F;2485046" class="event__link">Repentance - Chicago</a> </h3> <span class="event-meta__date"> <span isolate>Fri</span> <span isolate>Jan</span> <var>15</var>, <var>2027</var> <var>8:00 PM</var> CST </span> <span class="event-meta__location"> <i class="x"></i> Logan Square Auditorium, 60647 </span>');
  assert.deepEqual(hog, [{ promotion: 'hog', name: 'Repentance - Chicago', date: '2027-01-15', place: 'Logan Square Auditorium', source: 'https://www.tickettailor.com/events/houseofglorywrestling/2485046' }]);
});

test('New Japan and House of Glory publish by themselves, checked twice like the rest', () => {
  const njpw = njpwShow({ tournaments: [{ post_id: 676981, event_start_date: '2027-01-05T00:00:00+09:00', venue: { stadium_name: 'EBARA WAVE ARENA Ota（City Gym） ' } }] }, { series_title: 'NEW YEAR DASH!!', event_start_date: '20270105' });
  assert.deepEqual(njpw, { promotion: 'njpw', name: 'NEW YEAR DASH!!', date: '2027-01-05', place: 'EBARA WAVE ARENA Ota (City Gym)', source: 'https://www.njpw1972.com/tornament/676981', page: { date: '2027-01-05', place: 'EBARA WAVE ARENA Ota (City Gym)' } });
  assert.deepEqual(run({ found: [njpw] }).added, ['NEW YEAR DASH!!']);
  assert.deepEqual(run({ found: [{ ...njpw, page: { ...njpw.page, date: '2027-01-06' } }] }).shows, []);
  assert.ok(!isBigShow({ ...njpw, name: 'Road to THE NEW BEGINNING' }) && !isBigShow({ ...njpw, name: '『WRESTLE KINGDOM 21』press conference' }));
  const hog = { promotion: 'hog', name: 'Repentance - Chicago', date: '2027-01-15', place: 'Logan Square Auditorium', source: 'https://www.tickettailor.com/events/houseofglorywrestling/2485046' };
  const page = hogPage('<h1>Repentance</h1><span>Fri</span> <span>Jan</span> <var>15</var>, <var>2027</var> <var>8:00 PM</var> CST <p> Logan Square Auditorium, 60647 </p>', hog);
  assert.deepEqual(run({ found: [{ ...hog, page }] }).added, ['Repentance - Chicago']);
  assert.equal(hogPage('<p>Sat Jan 16, 2027 Logan Square Auditorium</p>', hog), undefined);
});

test('ROH shows on AEW’s site are ROH shows, and its tapings stay out', () => {
  const [show, tv] = aewList(aewCard(90, 'ROH Supercard of Honor', 'April 9, 2027', '', 'Some Arena', 'Los Angeles, CA') + aewCard(79, 'ROH HonorClub Taping', 'January 13, 2027', '', 'WJCT Studios', 'Jacksonville, FL'));
  assert.deepEqual([show.promotion, show.name, isBigShow(show)], ['roh', 'Supercard of Honor', true]);
  assert.deepEqual([tv.promotion, isBigShow(tv)], ['roh', false]);
  assert.deepEqual(run({ found: [{ ...show, page: { date: show.date, place: show.place } }] }).added, ['Supercard of Honor']);
});

test('AAA’s arena shows come from WWE’s site, without the live tour', () => {
  const row = (slug, name, city, day, venue) => `<h2 class="events-search-results--title"><a href="/event/${slug}" hreflang="en">${name}</a></h2><p>${city}</p><p><time datetime="2027-01-17T00:00:00+00:00" class="datetime">${day}</time> | ${venue}</p>`;
  const all = aaaList(row('aaa-lucha-libre-worldwide-7', 'AAA Lucha Libre Worldwide', 'Mexico City, MEX', '7:00 PM', 'Arena CDMX') + row('aaa-live-tour-3', 'AAA Live Tour', 'Lakeland, FL', '7:00 PM', 'RP Funding Center') + row('smackdown-x-aaa-road-to-rey-de-reyes', 'SmackDown x AAA Road to Rey de Reyes', 'Glendale, AZ', '4:30 PM', 'Desert Diamond Arena') + row('monday-night-raw-1', 'Monday Night RAW', 'Atlanta, GA', '7:30 PM', 'State Farm Arena'));
  assert.deepEqual(all.map((s) => [s.promotion, s.name, s.place]), [['aaa', 'Lucha Libre Worldwide', 'Arena CDMX, Mexico City, MEX'], ['aaa', 'SmackDown x AAA Road to Rey de Reyes', 'Desert Diamond Arena, Glendale, AZ']]);
  assert.equal(all[0].source, 'https://www.wwe.com/event/aaa-lucha-libre-worldwide-7');
});

test('TNA dates are found, for the owner to approve', () => {
  const link = (slug) => `<a href="https://tnawrestling.com/events/${slug}">VIEW EVENT</a>`;
  const tna = tnaList(link('genesis-2027-February-4-2027') + link('genesis-2027-February-4-2027') + link('thursday-night-impact-on-amc-february-6-2027'));
  assert.deepEqual(tna.map((s) => [s.name, s.date]), [['Genesis 2027', '2027-02-04']]);
});

test('the bot asks about the same thing only once, and cannot tag anyone', () => {
  const ask = [{ ...dynasty, why: 'the official page gives another day' }, { ...dynasty, name: '@someone `x`', why: 'odd' }];
  const [first, second] = questions(ask, '');
  assert.doesNotMatch(second, /[@`<]/);
  assert.deepEqual(questions(ask, `earlier issue:\n${first}\n`), [second]);
});

const atlanta = { promotion: 'mlw', name: 'MLW in Atlanta', date: '2027-02-20', place: 'Center Stage, Atlanta, GA', source: 'https://mlw.com/2026/09/30/atlanta/' };

test('a date the owner ticked is published, and stays', () => {
  const [line] = questions(run({ found: [atlanta] }).ask, '');
  assert.match(line, /^- \[ \] MLW, 2027-02-20/);
  const waiting = [{ body: `Hello\n${line}\n` }], ticked = [{ body: `Hello\r\n${line.replace('[ ]', '[x]')}\r\n` }];
  assert.equal(approvals(waiting).size, 0);
  const yes = run({ found: [atlanta], approved: approvals(ticked) });
  assert.deepEqual([yes.added, yes.ask], [['MLW in Atlanta'], []]);
  assert.equal(yes.shows[0].place, atlanta.place);
  // Later runs keep it without asking again.
  const later = run({ found: [atlanta], auto: yes.shows });
  assert.deepEqual([later.changed, later.ask], [false, []]);
});

test('a tick counts only for exactly what was asked', () => {
  const approved = approvals([{ body: questions(run({ found: [atlanta] }).ask, '')[0].replace('[ ]', '[x]') }]);
  assert.deepEqual(run({ found: [{ ...atlanta, date: '2027-02-21' }], approved }).shows, []);
  assert.deepEqual(run({ found: [{ ...atlanta, source: 'https://example.com/x' }], approved }).shows, []);
  // A question that is not about a new date has nothing to tick.
  const moved = run({ hand: [{ id: 'x', date: '2027-02-14', promotion: 'aew', name: 'Dynasty', place: 'Liverpool' }] });
  assert.doesNotMatch(questions(moved.ask, '')[0], /\[ \]/);
});

test('the owner is told, and only ticks in the bot’s own issue start it', () => {
  const flow = read('.github/workflows/update-shows.yml');
  assert.match(flow, /--assignee/);
  assert.match(flow, /issues:\n\s+types: \[edited\]/);
  assert.match(flow, /github\.event\.issue\.user\.login == 'github-actions\[bot\]'/);
});

test('a phone notification goes out when there is something new, and its address stays secret', () => {
  const flow = read('.github/workflows/update-shows.yml'), step = flow.slice(flow.indexOf('name: Tell the owner’s phone'));
  assert.ok(step.length < flow.length, 'the step is there');
  assert.match(step, /PHONE: \$\{\{ secrets\.OWNER_PUSH_URL \}\}/);
  // GitHub refuses the whole file when a status check is used outside an "if".
  for (const l of flow.split('\n').filter((x) => /\b(failure|success|cancelled|always)\(\)/.test(x))) assert.match(l, /^\s+if:/, l);
  assert.match(step, /if \[ -z "\$PHONE" \]/); // no address yet: skip, do not fail
  assert.doesNotMatch(flow + read('docs/coming-up-bot.md'), /ntfy\.sh\/[\w-]{6,}/);
});

test('the bot can only write its own file, and tests run before it publishes', () => {
  const bot = read('scripts/update-shows.mjs'), flow = read('.github/workflows/update-shows.yml');
  assert.deepEqual([...bot.matchAll(/writeFileSync\((\w+)/g)].map((m) => m[1]), ['AUTO']);
  assert.match(bot, /const AUTO = 'src\/data\/shows-auto\.json'/);
  assert.ok(flow.indexOf('npm test') > 0 && flow.indexOf('npm test') < flow.indexOf('git push'));
  assert.match(flow, /persist-credentials: false/);
  assert.match(flow, /git add src\/data\/shows-auto\.json/);
  assert.doesNotMatch(flow, /git add (-A|\.|--all)/);
});

test('the bot’s shows are on the page in date order, and the rules are written down', () => {
  const { shows } = JSON.parse(read('src/data/shows-auto.json'));
  const h = read('dist/now/index.html'), soon = h.slice(h.indexOf('id="soon"')).split('<!--/block-->')[0];
  for (const s of shows) assert.ok(soon.includes(`href="${s.source}"`), s.id);
  const dates = [...soon.matchAll(/class="n-date" datetime="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(dates, [...dates].sort());
  assert.ok(existsSync('docs/coming-up-bot.md'));
});

test('the phone alert waits for the new dates to be live, and opens Coming up', () => {
  const flow = read('.github/workflows/update-shows.yml');
  assert.ok(flow.indexOf('Wait for the live page') > flow.indexOf('name: Publish'), 'after publishing');
  assert.ok(flow.indexOf('Wait for the live page') < flow.indexOf('Tell the owner’s phone'), 'before the alert');
  assert.ok(flow.includes("'https://workratereport.com/now/#soon'"));
});
test('a name in all capitals is written the normal way, and other names are left alone', () => {
  const soon = read('dist/now/index.html').split('id="soon"')[1].split('<!--/block-->')[0];
  const { shows } = JSON.parse(read('src/data/shows-auto.json'));
  if (shows.some((s) => s.name.startsWith('SHOTZI'))) {
    assert.match(soon, /Shotzi Blackheart’s House of Horrors - Los Angeles/);
    assert.match(soon, /The Globe Theatre/);
  }
  assert.match(soon, /UNO Lakefront Arena|WrestleMania 43/);
  assert.doesNotMatch(soon, /SHOTZI/);
});
test('Coming up has its own place in the menus and a clear link on the main page', () => {
  const home = read('dist/index.html');
  const menu = home.split('id="menu-current"')[1].split('<!--/menu-->')[0], drawer = home.split('id="siteDrawer"')[1].split('</aside>')[0];
  for (const part of [menu, drawer]) assert.match(part, /href="\/now\/#soon"/);
  assert.match(home.split('<main')[1], /href="\/now\/#soon">All upcoming shows</);
});
