#!/usr/bin/env node
// The "Coming up" bot. The rules it follows are in docs/coming-up-bot.md.
//
//   node scripts/update-shows.mjs            # look, report, change nothing
//   node scripts/update-shows.mjs --write    # also save the verified shows
//
// It only ever writes src/data/shows-auto.json. Dates written by hand
// (src/data/happening.json) win, and anything it is unsure about goes to the owner.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const AUTO = 'src/data/shows-auto.json';
const AEW = 'https://www.allelitewrestling.com';
const WWE = 'https://www.wwe.com';
const HOG = 'https://www.tickettailor.com';
const NJPW = 'https://app.njpw1972.com/series';
const DAY = 86_400_000;
const MAX_NEW = 6; // more new shows than this from one promotion in one day is not normal
const MAX_AHEAD = 400; // days

/** Promotions the bot may publish without asking, and the only addresses it accepts for them. */
const AEW_PAGE = /^https:\/\/www\.allelitewrestling\.com\/events\/\d+$/, WWE_PAGE = /^https:\/\/www\.wwe\.com\/event\/[a-z0-9-]+$/;
const TRUSTED = {
  aew: AEW_PAGE, roh: AEW_PAGE, // AEW owns ROH and lists its shows
  wwe: WWE_PAGE, aaa: WWE_PAGE, // WWE owns AAA and lists its shows
  njpw: /^https:\/\/www\.njpw1972\.com\/tornament\/\d+$/,
  hog: /^https:\/\/www\.tickettailor\.com\/events\/houseofglorywrestling\/\d+$/,
};
/** Promotions whose dates need the owner's tick (they tape weeks ahead), and where their pages live. */
const ON_REQUEST = { mlw: 'https://mlw.com/', nwa: 'https://www.nationalwrestlingalliance.com/', tna: 'https://tnawrestling.com/events/' };
const WWE_BIG = /^(WrestleMania|Royal Rumble|Elimination Chamber|Backlash|SummerSlam|Survivor Series|Money in the Bank|Saturday Night’s Main Event|Clash in |Night of Champions|Wrestlepalooza|Crown Jewel|Bad Blood|King (and Queen )?of the Ring|Evolution|Worlds Collide|(NXT )?(Stand & Deliver|Deadline|Vengeance Day|Battleground|No Mercy|The Great American Bash|Halloween Havoc))\b/;
const NOT_A_SHOW = /ticket|package|presale|pre-sale|meet (&|and) greet|signing|fan ?fest|experience|live tour|road to|on location|watch party|press conference|\btapings?\b/i;
const OFF = /cancel|postpon|reschedul|moved|\bTB[AD]\b/i;

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const NAMED = { amp: '&', quot: '"', apos: "'", nbsp: ' ', lt: '<', gt: '>', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘' };
const text = (html) => html.replace(/<!--.*?-->|<[^>]+>/gs, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&([a-z]+);/gi, (all, n) => NAMED[n.toLowerCase()] ?? all)
  .replace(/(\w)'(\w)/g, '$1’$2').replace(/\s+/g, ' ').trim();
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const time = (date) => Date.parse(`${date}T12:00:00Z`);
/** "January 1, 2027" or "Jan 15 2027" to 2027-01-01. */
const printed = (s) => {
  const m = /([A-Z][a-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?,? (20\d\d)/i.exec(s);
  const month = m ? MONTHS.findIndex((name) => name.startsWith(m[1].toLowerCase())) + 1 : 0;
  return month ? iso(m[3], month, m[2]) : undefined;
};
/** WWE prints "Saturday, February 6th" with no year, so the weekday has to agree. */
const nextDate = (s, today) => {
  const m = /([A-Z][a-z]+day), ([A-Z][a-z]+) (\d{1,2})/.exec(s);
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0;
  if (!month) return undefined;
  const year = Number(today.slice(0, 4)), first = iso(year, month, m[3]);
  const date = time(first) < time(today) - 2 * DAY ? iso(year + 1, month, m[3]) : first;
  const weekday = new Date(time(date)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  if (weekday !== m[1]) throw new Error(`${WWE}/events: the weekday does not fit the date (${m[0]})`);
  return date;
};
const enough = (shows, url) => { if (!shows.length) throw new Error(`No shows found on ${url}. The page has probably changed.`); return shows; };

/** ROH shows are on AEW's own events page. */
const company = (name) => (/^(ROH|Ring of Honor)\b/i.test(name) ? { promotion: 'roh', name: name.replace(/^(ROH|Ring of Honor):? /i, '') } : { promotion: 'aew', name: name.replace(/^AEW:? /, '') });

export function aewList(html) {
  return enough([...html.matchAll(/class="events-card__date"[^>]*>([^<]+)<\/time>.*?<a href="(\/events\/\d+)" class="events-card__title-link"[^>]*>([^<]+)<\/a>.*?class="events-location__venue"[^>]*>([^<]*)<\/span>([^<]*)</gs)]
    .map(([, date, path, name, venue, city]) => ({ ...company(text(name)), date: printed(date), place: `${text(venue)}, ${text(city)}`, source: AEW + path })), `${AEW}/events`);
}
export function aewPage(html) {
  const m = /class="[^"]*event__title[^"]*"[^>]*>(.*?)<\/h1>.*?class="event__date"[^>]*>([^<]+)<.*?class="events-location__venue"[^>]*>([^<]*)<\/span>([^<]*)</s.exec(html);
  return m ? { name: company(text(m[1])).name, date: printed(m[2]), place: `${text(m[3])}, ${text(m[4])}` } : undefined;
}
export function wweList(html, today) {
  return enough([...html.matchAll(/<a href="(\/event\/[^"]+)" class="event-link">.*?le-card-meta-title">([^<]+)<.*?le-card-meta-date">([^<]+)<.*?le-card-meta-venue">([^<]+)</gs)]
    .map(([, path, name, date, place]) => ({ promotion: 'wwe', name: text(name), date: nextDate(text(date), today), place: text(place), source: WWE + path })), `${WWE}/events`);
}
/** AAA's arena shows, from the full list on WWE's page. The day comes from each show's own page. */
export function aaaList(html) {
  const rows = new Map([...html.matchAll(/events-search-results--title"><a href="(\/event\/[^"]+)"[^>]*>([^<]*\bAAA\b[^<]*)<.*?<p>([^<]+)<\/p>.*?<time [^>]*>[^<]*<\/time>\s*\|\s*([^<]+)</gs)]
    .map(([, path, name, city, venue]) => [path, { promotion: 'aaa', name: text(name).replace(/^AAA /, ''), place: `${text(venue)}, ${text(city)}`, source: WWE + path }]));
  return [...rows.values()].filter((s) => !/live tour/i.test(s.name));
}
export function wwePage(html, today) {
  const m = /content--date--day">.*?>([^<]+)<\/time>.*?content--date--venue">([^<]+)<.*?content--date--location">([^<]+)</s.exec(html);
  return m ? { date: nextDate(text(m[1]), today), place: `${text(m[2])}, ${text(m[3])}` } : undefined;
}
export function mlwList(html) {
  return html.split('<article').flatMap((part) => {
    const m = /Date: ([A-Z][a-z]+ \d+, 20\d\d) Venue: (.+?) City: (.+?) (?:Bell Time|Doors)/.exec(text(part)), link = /href="(https:\/\/mlw\.com\/20\d\d\/[^"]+)"/.exec(part);
    return m && link ? [{ promotion: 'mlw', name: `MLW in ${m[3].split(',')[0]}`, date: printed(m[1]), place: `${m[2]}, ${m[3]}`, source: link[1] }] : [];
  });
}
export function nwaList(xml) {
  return xml.split('<item>').slice(1).flatMap((item) => {
    const name = text((/<title>(.*?)<\/title>/s.exec(item)?.[1] ?? '').replace(/<!\[CDATA\[|\]\]>/g, '')), link = /<link>([^<]+)</.exec(item)?.[1], date = printed(name);
    return date && link && !/recap/i.test(name) ? [{ promotion: 'nwa', name, date, place: 'see the NWA’s post', source: link }] : [];
  });
}
export function hogList(html) {
  return [...html.matchAll(/href="([^"]+)" class="event__link">([^<]+)<.*?event-meta__date">(.*?)<span class="event-meta__location">(.*?)<\/span>/gs)]
    .map(([, path, name, when, place]) => ({ promotion: 'hog', name: text(name), date: printed(text(when).replace(/^\w+ /, '').replace(/ ,/, '')), place: text(place).replace(/, \d{5}$/, ''), source: HOG + text(path) }));
}
export function hogPage(html, show) {
  const words = text(html), date = printed(words.replace(/ ,/g, ',').replace(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) /g, ''));
  return date === show.date && words.includes(show.place) ? { date, place: show.place } : undefined;
}
export function tnaList(html) {
  const slugs = new Set([...html.matchAll(/https:\/\/tnawrestling\.com\/events\/([a-z0-9-]+-[a-z]+-\d{1,2}-20\d\d)"/gi)].map((m) => m[1]));
  return [...slugs].filter((s) => !/impact/i.test(s)).map((s) => {
    const [, name, month, day, year] = /^(.*)-([a-z]+)-(\d+)-(\d+)$/i.exec(s);
    return { promotion: 'tna', name: name.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '), date: printed(`${month} ${day}, ${year}`), place: 'see the TNA page', source: `https://tnawrestling.com/events/${s}` };
  });
}
export function njpwShow(schedule, post) {
  const t = schedule.tournaments[0];
  const place = text((t.venue?.stadium_name ?? '').normalize('NFKC').replace(/(\S)\(/g, '$1 (')), second = String(post.event_start_date).replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3');
  // The show and its series are two records; both have to give the same day.
  return { promotion: 'njpw', name: text(post.series_title), date: t.event_start_date.slice(0, 10), place, source: `https://www.njpw1972.com/tornament/${t.post_id}`, page: { date: second, place } };
}

/** Pay-per-views and named specials. Weekly TV is named after its city; house shows and ticket offers are left out. */
export function isBigShow({ promotion, name, place }) {
  if (NOT_A_SHOW.test(name)) return false;
  if (promotion === 'wwe') return WWE_BIG.test(name);
  if (promotion !== 'aew') return true;
  const weekly = /^(?:Dynamite|Collision|Rampage)(?:\/\w+)?(?:: (.+))?$/.exec(name);
  return !weekly || Boolean(weekly[1] && !place.toLowerCase().includes(weekly[1].toLowerCase()));
}

const key = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const sameShow = (a, b) => key(a.name).startsWith(key(b.name)) || key(b.name).startsWith(key(a.name));

const NEEDS_TICK = 'tick the box to put it on the site';
const plain = (s) => String(s).replace(/[@<>`[\]*_#\r\n]/g, '').slice(0, 160);
/** The show as it is written in an issue. A tick approves exactly this. */
const label = (s) => `${s.promotion.toUpperCase()}, ${s.date}, ${plain(s.name)}, ${plain(s.place)}. ${s.source}`;
/** What the owner has ticked in the bot's issues. */
export const approvals = (issues) => new Set(issues.flatMap(({ body }) => [...body.matchAll(/^- \[x\] (.+?)\r?$/gim)].map((m) => m[1].trim())));

/** Why this show may not be published by itself, or nothing when every check passes. */
function problem(s, today, approved) {
  if (!TRUSTED[s.promotion]) {
    if (!s.date || !s.source.startsWith(ON_REQUEST[s.promotion] ?? 'none') || time(s.date) > time(today) + MAX_AHEAD * DAY) return 'the date or the link looks odd';
    return approved.has(label(s)) ? undefined : NEEDS_TICK;
  }
  if (!TRUSTED[s.promotion].test(s.source)) return 'the link is not the promotion’s own event page';
  if (OFF.test(s.name)) return 'it may be cancelled or moved';
  if (!/^[\p{L}\p{N} ’&:!.,/-]{3,70}$/u.test(s.name) || !/^[\p{L}\p{N} ’&:!.,/()-]{3,90}$/u.test(s.place)) return 'the name or place looks odd';
  if (!s.date || time(s.date) > time(today) + MAX_AHEAD * DAY) return 'the date is missing or too far away';
  if (!s.page) return 'its own page could not be read';
  if (s.page.date !== s.date) return `its own page says ${s.page.date}`;
  if (!s.page.place.endsWith(s.place)) return `its own page says ${s.page.place}`;
}

/** Sorts what was found into shows to publish and questions for the owner. */
export function decide({ found, auto, hand, today, skipped = [], approved = new Set() }) {
  const keep = auto.filter((s) => s.date >= today), shows = [], fresh = [], ask = [];
  for (const s of found.filter((f) => !f.date || f.date >= today)) {
    const mine = hand.filter((h) => h.promotion === s.promotion);
    if (mine.some((h) => h.date === s.date)) continue;
    const known = keep.find((k) => k.source === s.source), why = !TRUSTED[s.promotion] && known?.date === s.date ? undefined : problem(s, today, approved);
    const twin = mine.find((h) => sameShow(h, s) && Math.abs(time(h.date) - time(s.date)) < 120 * DAY);
    if (twin) ask.push({ ...s, why: `our list says ${twin.date}` });
    else if (why) ask.push({ ...s, why });
    else {
      const show = { id: `auto-${s.promotion}-${s.date}-${key(s.name)}`, promotion: s.promotion, name: s.name, date: s.date, place: s.page?.place ?? s.place, source: s.source };
      if (known) shows.push(show); else fresh.push(show);
    }
  }
  const from = (s) => fresh.filter((f) => f.promotion === s.promotion).length, added = fresh.filter((s) => from(s) <= MAX_NEW);
  shows.push(...added);
  ask.push(...fresh.filter((s) => from(s) > MAX_NEW).map((s) => ({ ...s, why: `${from(s)} new shows in one day is not normal` })));
  for (const k of keep.filter((s) => !shows.some((x) => x.source === s.source))) {
    if (hand.some((h) => h.promotion === k.promotion && h.date === k.date)) continue; // now written by hand
    shows.push(k);
    if (!found.some((f) => f.source === k.source) && !skipped.includes(k.promotion) && time(k.date) > time(today) + DAY) ask.push({ ...k, why: 'it is on our site, but no longer on the official list' });
  }
  shows.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return { shows, ask, added: added.map((s) => s.name), changed: JSON.stringify(shows) !== JSON.stringify(auto) };
}

/** One line per question, leaving out the ones already in an earlier issue. */
export function questions(ask, earlier) {
  return ask.filter((s) => !earlier.includes(label(s))).map((s) => (s.why === NEEDS_TICK ? `- [ ] ${label(s)}` : `- ${label(s)} (${plain(s.why)})`));
}

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
async function get(url) {
  for (let left = 1; ; left -= 1) {
    await wait(1200);
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'schedule-check/1.0' }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`${url} answered ${res.status}`);
      return await res.text();
    } catch (error) { if (!left) throw error; }
  }
}

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const hand = JSON.parse(readFileSync('src/data/happening.json', 'utf8')).shows, { shows: auto } = JSON.parse(readFileSync(AUTO, 'utf8'));
  const found = [], skipped = [], broken = [];
  const look = async (id, find, also = []) => {
    try { found.push(...await find()); }
    catch (error) { skipped.push(id, ...also); broken.push({ promotion: id, date: today.slice(0, 7), name: 'Schedule page', place: 'whole page', why: 'it could not be read, so nothing was changed', source: '' }); console.error(`${id}: ${error.message}`); }
  };
  // Big shows get a second look on their own page, unless they are already written by hand.
  const checked = async (list, read) => {
    for (const s of list) if (!hand.some((h) => h.promotion === s.promotion && h.date === s.date)) s.page = read(await get(s.source).catch(() => ''), s);
    return list;
  };
  await look('aew', async () => checked(aewList(await get(`${AEW}/events`)).filter(isBigShow), aewPage), ['roh']);
  await look('wwe', async () => {
    const html = await get(`${WWE}/events`), read = (page) => wwePage(page, today);
    const aaa = await checked(aaaList(html), read);
    for (const s of aaa) s.date = s.page?.date;
    return [...await checked(wweList(html, today).filter(isBigShow), read), ...aaa.filter((s) => s.date)];
  }, ['aaa']);
  await look('mlw', async () => mlwList(await get('https://mlw.com/category/upcoming-events/')));
  await look('nwa', async () => nwaList(await get('https://www.nationalwrestlingalliance.com/blog-feed.xml')));
  await look('hog', async () => checked(hogList(await get(`${HOG}/events/houseofglorywrestling`)), hogPage));
  await look('tna', async () => tnaList(await get('https://tnawrestling.com/events')));
  await look('njpw', async () => {
    const list = [], first = JSON.parse(await get(`${NJPW}/tournaments/schedule/pagination/1.json`));
    const posts = [...first.posts];
    for (let page = 2; page <= Math.min(first.AllCount, 4); page += 1) posts.push(...JSON.parse(await get(`${NJPW}/tournaments/schedule/pagination/${page}.json`)).posts);
    for (const { post_id: id } of posts) list.push(njpwShow(JSON.parse(await get(`${NJPW}/tournaments/schedule/list/${Number(id)}.json`)), JSON.parse(await get(`${NJPW}/posts/${Number(id)}.json`))));
    return list.filter(isBigShow); // no tour stops or press conferences
  });

  const issues = process.env.EARLIER && existsSync(process.env.EARLIER) ? JSON.parse(readFileSync(process.env.EARLIER, 'utf8')) : [];
  const { shows, ask, added, changed } = decide({ found, auto, hand, today, skipped, approved: approvals(issues) });
  const earlier = issues.map((i) => i.body).join('\n').replaceAll('\r', '');
  const lines = questions([...broken, ...ask], earlier);
  console.log([changed ? `Published by the bot: ${added.join(', ') || 'a change or a past show taken down'}.` : 'Nothing new to publish.', ...(lines.length ? ['\nFor you to check. Tick a box to put that date on the site. Leave it empty, or close this, for no.\n', ...lines] : [])].join('\n'));
  if (changed && process.argv.includes('--write')) writeFileSync(AUTO, `${JSON.stringify({ shows }, null, 2)}\n`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\nask=${lines.length > 0}\ncount=${lines.length}\nadded=${plain(added.join(', '))}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
