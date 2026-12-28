#!/usr/bin/env node
// Audits every theme in the chooser (src/look.json and src/themes.json)
// against WCAG contrast targets, before and after the guard in public/js/contrast.js.  Usage: node scripts/contrast-audit.mjs
import { readFileSync } from 'node:fs';

const load = (file) => { const module = { exports: {} }; new Function('module', readFileSync(file, 'utf8'))(module); return module.exports; };
const { guard, report } = load('public/js/contrast.js');
const LOOK = JSON.parse(readFileSync('src/look.json', 'utf8')), LIST = JSON.parse(readFileSync('src/themes.json', 'utf8'));
const themes = [{ id: LOOK.theme.id, p: LOOK.palette }, ...LIST.themes.map((t) => ({ id: t.id, p: t.palette }))];

let failsBefore = 0, failsAfter = 0, themesFixed = 0;
const worst = [];
for (const t of themes) {
  const before = report(t.p).filter((r) => r.ratio < r.target);
  const after = report(guard(t.p).palette).filter((r) => r.ratio < r.target);
  failsBefore += before.length; failsAfter += after.length;
  if (before.length) { themesFixed++; worst.push({ id: t.id, n: before.length, pairs: before.map((r) => `${r.fg}/${r.bg} ${r.ratio.toFixed(2)}`).join(', ') }); }
}
console.log(`Themes audited: ${themes.length}`);
console.log(`Failing colour pairs before the guard: ${failsBefore} across ${themesFixed} themes`);
console.log(`Failing colour pairs after the guard:  ${failsAfter}`);
console.log('\nMost-affected themes before the guard:');
worst.sort((a, b) => b.n - a.n).slice(0, 12).forEach((w) => console.log(`  ${w.id.padEnd(28)} ${w.pairs}`));
process.exit(failsAfter ? 1 : 0);
