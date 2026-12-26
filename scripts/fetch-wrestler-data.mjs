#!/usr/bin/env node
// Fetches wrestler facts (Wikidata, CC0) and freely licensed photos
// (Wikimedia Commons) for every file in src/content/wrestlers/.
//
//   node scripts/fetch-wrestler-data.mjs            # only wrestlers not fetched yet
//   node scripts/fetch-wrestler-data.mjs --all      # refresh everyone
//   node scripts/fetch-wrestler-data.mjs ric-flair  # just these slugs
//   node scripts/fetch-wrestler-data.mjs --photos   # only the hand-picked photos that changed
//
// src/data/photo-picks.json holds photos chosen by hand (newer than Wikidata's):
//   { "slug": { "file": "Commons file name.jpg", "crop": [x, y, width, height] } }
// The crop is optional and in fractions of the picture.
//
// Writes src/data/wrestler-facts.json and public/wrestlers/<slug>.jpg (400px wide,
// metadata stripped, via ImageMagick when it's installed).
// Photos are kept ONLY when Commons reports a free license (CC0, public
// domain, CC BY, CC BY-SA); the credit and license are stored and shown
// on the site, as those licenses require.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const UA = process.env.FETCH_UA ?? 'workrate-report/0.1 (https://workrate-report.pages.dev; info@cybercoretech.net)';
const WRESTLER = 'Q13474373'; // occupation: professional wrestler
const DIR = 'src/content/wrestlers';
const OUT = 'src/data/wrestler-facts.json';
const IMG = 'public/wrestlers';
const PICKS = JSON.parse(readFileSync('src/data/photo-picks.json', 'utf8'));

// Wikidata labels that differ from the site's display name.
const LOOKUP = {
  'the-rock': 'Dwayne Johnson', 'big-show': 'Paul Wight', 'batista': 'Dave Bautista', 'jbl': 'John Bradshaw Layfield',
  'sherri-martel': 'Sherri Martel', 'madusa': 'Madusa', 'sid': 'Sid Eudy', 'christian': 'Christian Cage',
  'mjf': 'Maxwell Jacob Friedman', 'britt-baker': 'Britt Baker', 'hangman-adam-page': 'Adam Page', 'mercedes-mone': 'Mercedes Moné',
  'iyo-sky': 'Iyo Sky', 'the-sandman': 'The Sandman', 'edge': 'Edge', 'kane': 'Kane', 'undertaker': 'The Undertaker',
  'ultimate-warrior': 'The Ultimate Warrior', 'iron-sheik': 'The Iron Sheik', 'road-warrior-hawk': 'Road Warrior Hawk',
  'road-warrior-animal': 'Road Warrior Animal', 'gunther': 'Gunther', 'big-e': 'Big E', 'lita': 'Lita', 'triple-h': 'Triple H',
  'bryan-danielson': 'Bryan Danielson', 'jon-moxley': 'Jon Moxley', 'steve-austin': 'Stone Cold Steve Austin',
  'ted-dibiase': 'Ted DiBiase', 'curt-hennig': 'Curt Hennig', 'rick-rude': 'Rick Rude', 'roddy-piper': 'Roddy Piper',
  'jake-roberts': 'Jake Roberts', 'jerry-lawler': 'Jerry Lawler', 'michael-hayes': 'Michael Hayes', 'steve-williams': 'Steve Williams',
  'randy-savage': 'Randy Savage', 'andre-the-giant': 'André the Giant', 'magnum-ta': 'Magnum T. A.', 'dusty-rhodes': 'Dusty Rhodes',
  'the-miz': 'The Miz', 'cm-punk': 'CM Punk', 'aj-styles': 'AJ Styles', 'zack-sabre-jr': 'Zack Sabre Jr.',
  'diamond-dallas-page': 'Diamond Dallas Page', 'raven': 'Raven',
};
// Records checked by hand whose occupation isn't tagged "professional wrestler" on Wikidata.
const PIN = { 'konosuke-takeshita': 'Q11598665', 'yota-tsuji': 'Q52320073', 'yuya-uemura': 'Q52320070', 'ryohei-oiwa': 'Q115802415', 'willow-nightingale': 'Q111170869', 'kelani-jordan': 'Q123677815',
  'seth-rollins': 'Q715014', 'rey-mysterio': 'Q44152', 'steve-williams': 'Q1364352',
  // Current champions, matched by their Wikipedia article.
  'liv-morgan': 'Q20807289', 'tiffany-stratton': 'Q112123744', 'chad-gable': 'Q5087022', 'damian-priest': 'Q28963127', 'jacy-jayne': 'Q109279345',
  'penta': 'Q18686112', 'jevon-evans': 'Q126870821', 'alexa-bliss': 'Q16525974', 'tatum-paxley': 'Q115497389', 'tama-tonga': 'Q4726815',
  'talla-tonga': 'Q41671742', 'grayson-waller': 'Q109120783', 'kendal-grey': 'Q128228001', 'jackson-drake': 'Q134710359', 'izzi-dame': 'Q124987917',
  'noam-dar': 'Q22958903', 'nikkita-lyons': 'Q110939231', 'queen-aminata': 'Q96251147', 'ilja-dragunov': 'Q72743507', 'jamie-hayter': 'Q67499163',
  'alex-windsor': 'Q115273183', 'austin-creed': 'Q2026559', 'josh-bishop': 'Q142092223', 'templario': 'Q95567171', 'masha-slamovich': 'Q111749670', 'shotzi': 'Q81737982',
  'silas-mason': 'Q138691017', 'kento-miyahara': 'Q11453386', 'yoshiki-kato': 'Q123406179',
  'el-grande-americano': 'Q134839736', 'la-catalina': 'Q82925716', 'rey-fenix': 'Q15663642', 'la-parka': 'Q139815838', 'hijo-de-dr-wagner-jr': 'Q16212582', 'galeno': 'Q117350958',
  'daga': 'Q5797462', 'angel': 'Q29452484', 'berto': 'Q60655517', 'big-mami': 'Q66283781', 'nino-hamburguesa': 'Q93314181',
  // The best matches of 2025.
  'kyle-fletcher': 'Q108761177', 'gabe-kidd': 'Q101199248', 'bandido': 'Q57259907', 'hirooki-goto': 'Q1997769', 'oba-femi': 'Q124109792',
  'trick-williams': 'Q109669685', 'mariah-may': 'Q112669126', 'mistico': 'Q317717', 'volador-jr': 'Q5969742', 'montez-ford': 'Q24867184',
  'angelo-dawkins': 'Q17161649', 'natalia-markova': 'Q111525646',
  // The best matches of 2024.
  'pac': 'Q2896228', 'kris-statlander': 'Q79453077', 'kenta': 'Q3114150', 'hazuki': 'Q17350344', 'dijak': 'Q19842927',
  'josh-briggs': 'Q101216324', 'ec3': 'Q1370964', 'matt-cardona': 'Q139880',
  // The best matches of 2023.
  'alex-hammerstone': 'Q64387191', 'jacob-fatu': 'Q62059165', 'el-hijo-del-vikingo': 'Q60672956', 'jimmy-uso': 'Q2627833', 'carmelo-hayes': 'Q105095158',
  'cash-wheeler': 'Q18225677', 'dax-harwood': 'Q17231196', 'juice-robinson': 'Q3180169', 'kamille': 'Q109980678', 'orange-cassidy': 'Q66481446',
  'ricky-saints': 'Q95996088', 'shota-umino': 'Q65985076', 'claudio-castagnoli': 'Q123969', 'wheeler-yuta': 'Q110806856' };
// Second-chance searches by real name, for one-word ring names that search badly.
const REAL = {
  asuka: 'Kanako Urai', goldberg: 'Bill Goldberg', gunther: 'Walter Hahn', kane: 'Glenn Jacobs', lita: 'Amy Dumas',
  'robert-gibson': 'Robert Gibson wrestler', sabu: 'Terry Brunk', 'seth-rollins': 'Seth Rollins', taz: 'Peter Senerchia', vader: 'Leon White',
};
const FREE = /^(cc0|cc[- ]?zero|public domain|pd\b|pd-|cc by(-sa)?(\s|-)?\d|cc-by(-sa)?-\d|cc by(-sa)?$|attribution)/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Wikimedia says how long to wait when we ask too fast; do as it says.
const waitFor = (res, tries) => Math.max(2000 * (tries + 1), (Number(res.headers.get('retry-after')) || 0) * 1000 + 1000);
async function get(url, params) {
  const u = new URL(url);
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  for (let tries = 0; tries < 8; tries++) {
    const res = await fetch(u, { headers: { 'user-agent': UA, accept: 'application/json' } });
    if (res.status === 429 || res.status >= 500) { await sleep(waitFor(res, tries)); continue; }
    if (!res.ok) throw new Error(`${u.host} ${res.status}`);
    return res.json();
  }
  throw new Error(`${u.host}: gave up`);
}
const wd = (params) => get('https://www.wikidata.org/w/api.php', { format: 'json', origin: '*', ...params });
const commons = (params) => get('https://commons.wikimedia.org/w/api.php', { format: 'json', origin: '*', ...params });
const claim = (e, p) => e.claims?.[p]?.[0]?.mainsnak?.datavalue?.value;
const year = (t) => (t?.time ? t.time.slice(1, 5) : null);
const date = (t) => (t?.time ? t.time.slice(1, 11).replace(/-00/g, '') : null);
const strip = (html) => String(html ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

function frontName(slug) {
  const text = readFileSync(`${DIR}/${slug}.md`, 'utf8');
  const m = text.match(/^name:\s*"((?:[^"\\]|\\.)*)"/m);
  return m ? JSON.parse(`"${m[1]}"`) : slug;
}
// '"Rowdy" Roddy Piper' -> 'Roddy Piper'
const plain = (name) => name.replace(/"[^"]*"\s*/g, '').replace(/^The\s+/, '').trim();

async function findEntity(slug, name) {
  if (PIN[slug]) return (await wd({ action: 'wbgetentities', ids: PIN[slug], props: 'claims|labels', languages: 'en' })).entities[PIN[slug]];
  const tries = [...new Set([LOOKUP[slug], name.replace(/"/g, ''), plain(name), `The ${plain(name)}`, REAL[slug]].filter(Boolean))];
  for (const q of tries) {
    const r = await wd({ action: 'wbsearchentities', search: q, language: 'en', type: 'item', limit: '20' });
    const ids = (r.search || []).map((s) => s.id);
    if (!ids.length) continue;
    const ents = (await wd({ action: 'wbgetentities', ids: ids.slice(0, 50).join('|'), props: 'claims|labels', languages: 'en' })).entities;
    // Keep search order; take the first that is actually a professional wrestler.
    const hit = ids.map((id) => ents[id]).find((e) => (e?.claims?.P106 || []).some((c) => c.mainsnak?.datavalue?.value?.id === WRESTLER));
    if (hit) return hit;
  }
  return null;
}

async function label(id) {
  if (!id) return null;
  const e = (await wd({ action: 'wbgetentities', ids: id, props: 'labels', languages: 'en' })).entities[id];
  return e?.labels?.en?.value ?? null;
}

// ImageMagick arguments for a crop given in fractions of the picture.
function cropArgs(file, crop) {
  if (!crop) return [];
  // Measure the file itself: Commons sends small originals below the size it reports.
  const size = spawnSync('magick', ['identify', '-format', '%w %h', file], { encoding: 'utf8' }).stdout.split(' ').map(Number);
  const [x, y, w, h] = crop.map((n, i) => Math.round(n * size[i % 2]));
  return ['-crop', `${w}x${h}+${x}+${y}`, '+repage'];
}

async function photo(slug, wikidataFile) {
  const { file = wikidataFile, crop } = PICKS[slug] ?? {};
  if (!file) return null;
  const r = await commons({ action: 'query', titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url|extmetadata|size', iiurlwidth: crop ? '1280' : '480' });
  const info = Object.values(r.query.pages)[0]?.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata || {};
  const license = strip(meta.LicenseShortName?.value);
  if (!FREE.test(license) || /fair use|non-free/i.test(license)) return { rejected: license || 'unknown license' };
  let res = await fetch(info.thumburl, { headers: { 'user-agent': UA } });
  if (res.status === 429) { await sleep(waitFor(res, 0)); res = await fetch(info.thumburl, { headers: { 'user-agent': UA } }); }
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(`${IMG}/${slug}.jpg`, buf);
  // Shrink for the web and strip metadata (camera EXIF can include GPS). Needs ImageMagick.
  const shrunk = spawnSync('magick', [`${IMG}/${slug}.jpg`, '-auto-orient', ...cropArgs(`${IMG}/${slug}.jpg`, crop), '-resize', '400x>', '-strip', '-sampling-factor', '4:2:0', '-quality', '80', '-interlace', 'JPEG', `${IMG}/${slug}.jpg`]);
  if (shrunk.status !== 0) console.warn(`  (ImageMagick not available; ${slug}.jpg kept full size with metadata)`);
  const dims = spawnSync('magick', ['identify', '-format', '%w %h', `${IMG}/${slug}.jpg`], { encoding: 'utf8' }).stdout?.split(' ').map(Number);
  return {
    src: `/wrestlers/${slug}.jpg`,
    width: dims?.[0] || info.thumbwidth, height: dims?.[1] || info.thumbheight,
    credit: strip(meta.Artist?.value) || 'Unknown author',
    license, license_url: meta.LicenseUrl?.value ?? null,
    source: info.descriptionurl,
  };
}

const args = process.argv.slice(2);
mkdirSync(IMG, { recursive: true });
mkdirSync('src/data', { recursive: true });
const facts = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};

if (args.includes('--photos')) {
  const shown = (s) => decodeURIComponent(facts[s]?.photo?.source ?? '').split('/File:')[1]?.replaceAll('_', ' ');
  const named = args.filter((a) => !a.startsWith('--'));
  for (const slug of Object.keys(PICKS)) {
    if (named.length ? !named.includes(slug) : shown(slug) === PICKS[slug].file) continue;
    const pic = await photo(slug);
    if (!pic || pic.rejected) { console.log(`✖ ${slug}: ${pic?.rejected ?? 'not found'}`); continue; }
    facts[slug] = { ...facts[slug], photo: pic };
    writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(facts).sort()), null, 2) + '\n');
    console.log(`📷 ${slug}: ${pic.credit}, ${pic.license}`);
    await sleep(1500);
  }
  process.exit(0);
}

const slugs = readdirSync(DIR).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort()
  .filter((s) => (args.includes('--all') ? true : args.filter((a) => !a.startsWith('--')).length ? args.includes(s) : !facts[s]?.qid));

const report = { found: 0, photos: 0, rejected: [], missing: [] };
for (const slug of slugs) {
  const name = frontName(slug);
  try {
    const e = await findEntity(slug, name);
    if (!e) { report.missing.push(slug); facts[slug] = { qid: null }; continue; }
    const pic = await photo(slug, claim(e, 'P18'));
    if (pic?.rejected) report.rejected.push(`${slug} (${pic.rejected})`);
    const heightClaim = claim(e, 'P2048');
    facts[slug] = {
      qid: e.id,
      wikidata_label: e.labels?.en?.value ?? null,
      birth_name: claim(e, 'P1477')?.text ?? null,
      born: date(claim(e, 'P569')),
      died: date(claim(e, 'P570')),
      birthplace: await label(claim(e, 'P19')?.id),
      height_cm: heightClaim && /Q11573|Q174728/.test(heightClaim.unit) ? Math.round(Number(heightClaim.amount) * (/Q11573/.test(heightClaim.unit) ? 100 : 1)) : null,
      debut: year(claim(e, 'P2031')),
      photo: pic && !pic.rejected ? pic : null,
    };
    report.found++;
    if (facts[slug].photo) report.photos++;
    process.stdout.write(`${facts[slug].photo ? '📷' : '  '} ${slug} → ${e.id} ${e.labels?.en?.value ?? ''}\n`);
  } catch (err) {
    report.missing.push(`${slug} (${err.message})`);
  }
  await sleep(250);
}
writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(facts).sort()), null, 2) + '\n');
console.log(`\nfound ${report.found}/${slugs.length}, photos ${report.photos}`);
if (report.rejected.length) console.log('photos skipped (not free):', report.rejected.join(', '));
if (report.missing.length) console.log('not found on Wikidata:', report.missing.join(', '));
