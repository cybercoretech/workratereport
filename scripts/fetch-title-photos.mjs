#!/usr/bin/env node
// Downloads photos of champions with their belts for /titles/ from Wikimedia Commons,
// free licenses only, and records who took them. Picks: src/data/title-photo-picks.json.
// Usage: node scripts/fetch-title-photos.mjs   (fetches the missing ones)
// License details come in one request; pictures one at a time, slowly. Needs ImageMagick.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const UA = process.env.FETCH_UA || 'photo-credit-check/1.0';
const OUT = 'src/data/title-photos.json', DIR = 'public/titles/photos', WIDTH = 900;
const FREE = /^(cc0|public domain|pd\b|cc by(-sa)? \d)/i;
const picks = JSON.parse(readFileSync('src/data/title-photo-picks.json', 'utf8'));
const done = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const strip = (s) => (s ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
async function get(url) {
  for (let n = 0; n < 5; n++) {
    const r = await fetch(url, { headers: { 'user-agent': UA } });
    if (r.status !== 429) return r;
    const wait = Number(r.headers.get('retry-after')) || 20;
    console.log(`waiting ${wait} s, as Wikimedia asked`);
    if (wait > 300) break;
    await sleep(wait * 1000 + 1000);
  }
  throw new Error('Wikimedia asked us to slow down; try again later');
}

mkdirSync(DIR, { recursive: true });
const ids = Object.keys(picks).filter((id) => !done[id]);
for (let i = 0; i < ids.length; i += 40) {
  const part = ids.slice(i, i + 40);
  const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', titles: part.map((id) => `File:${picks[id].file}`).join('|'), prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: String(WIDTH) });
  const { pages } = (await (await get(`https://commons.wikimedia.org/w/api.php?${q}`)).json()).query;
  for (const id of part) {
    const info = pages.find((p) => p.title === `File:${picks[id].file}`)?.imageinfo?.[0];
    if (!info) { console.log(`✖ ${id}: not found`); continue; }
    const m = info.extmetadata, license = strip(m.LicenseShortName?.value);
    if (!FREE.test(license)) { console.log(`✖ ${id}: ${license || 'unknown license'}`); continue; }
    await sleep(2500);
    const res = await get(info.thumburl);
    if (!res.ok) { console.log(`✖ ${id}: HTTP ${res.status}`); continue; }
    const path = `${DIR}/${id}.jpg`;
    // Shrink for the web and strip metadata (camera EXIF can include GPS).
    const r = spawnSync('magick', ['-', '-auto-orient', '-resize', `${WIDTH}x1100>`, '-background', 'black', '-flatten', '-strip', '-sampling-factor', '4:2:0', '-quality', '80', '-interlace', 'JPEG', path], { input: Buffer.from(await res.arrayBuffer()) });
    if (r.status !== 0) throw new Error(String(r.stderr));
    const [w, h] = spawnSync('magick', ['identify', '-format', '%w %h', path], { encoding: 'utf8' }).stdout.split(' ').map(Number);
    done[id] = { title: id, alt: picks[id].alt, src: `/titles/photos/${id}.jpg`, width: w, height: h, credit: strip(m.Artist?.value).replace(/^(Unknown author)\1$/, '$1') || 'Unknown author', license, license_url: m.LicenseUrl?.value ?? null, source: info.descriptionurl };
    writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(done).sort()), null, 2) + '\n');
    console.log(`${id}: ${w}x${h}, ${done[id].credit}, ${license}`);
  }
}
