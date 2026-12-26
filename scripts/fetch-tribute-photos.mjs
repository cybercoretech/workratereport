#!/usr/bin/env node
// Downloads the photos for /tributes/ (or, with --eras, /eras/) from Wikimedia Commons, free licenses only,
// and records who took them. Picks: src/data/tribute-picks.json (era-picks.json).
// Usage: node scripts/fetch-tribute-photos.mjs [--eras] [id ...]   (no ids = the missing ones)
// One request at a time, slowly. Set FETCH_UA to name your client. Needs ImageMagick.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const UA = process.env.FETCH_UA || 'photo-credit-check/1.0';
const args = process.argv.slice(2).filter((a) => a !== '--eras'), eras = process.argv.includes('--eras');
const SET = eras ? 'era' : 'tribute', WEB = eras ? '/eras/photos' : '/tributes';
const OUT = `src/data/${SET}-photos.json`, DIR = `public${WEB}`;
const FREE = /^(cc0|public domain|pd\b|cc by(-sa)? \d)/i;
const picks = JSON.parse(readFileSync(`src/data/${SET}-picks.json`, 'utf8'));
const done = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const strip = (s) => (s ?? '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
async function get(url) {
  for (let n = 0; n < 3; n++) {
    const r = await fetch(url, { headers: { 'user-agent': UA } });
    if (r.status !== 429) return r;
    await sleep(Math.min(60, Number(r.headers.get('retry-after')) || 10) * 1000);
  }
  throw new Error('Wikimedia asked us to slow down; try again later');
}

mkdirSync(DIR, { recursive: true });
const ids = args.length ? args : Object.keys(picks).filter((id) => !done[id]);
for (const id of ids) {
  const { file, width } = picks[id];
  const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: String(width) });
  const info = (await (await get(`https://commons.wikimedia.org/w/api.php?${q}`)).json()).query.pages[0].imageinfo?.[0];
  if (!info) { console.log(`✖ ${id}: not found`); continue; }
  const m = info.extmetadata, license = strip(m.LicenseShortName?.value);
  if (!FREE.test(license)) { console.log(`✖ ${id}: ${license || 'unknown license'}`); continue; }
  const res = await get(info.thumburl);
  if (!res.ok) { console.log(`✖ ${id}: HTTP ${res.status}`); continue; }
  const path = `${DIR}/${id}.jpg`;
  writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  // Shrink for the web and strip metadata (camera EXIF can include GPS).
  const r = spawnSync('magick', [path, '-auto-orient', '-resize', `${width}x>`, '-strip', '-sampling-factor', '4:2:0', '-quality', '80', '-interlace', 'JPEG', path], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  const [w, h] = spawnSync('magick', ['identify', '-format', '%w %h', path], { encoding: 'utf8' }).stdout.split(' ').map(Number);
  const credit = strip(m.Artist?.value).replace(/^(Unknown author)\1$/, '$1');
  done[id] = { src: `${WEB}/${id}.jpg`, width: w, height: h, credit: credit || 'Unknown author', license, license_url: m.LicenseUrl?.value ?? null, source: info.descriptionurl };
  writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(done).sort()), null, 2) + '\n');
  console.log(`${id}: ${w}x${h}, ${done[id].credit}, ${license}`);
  await sleep(4000);
}
