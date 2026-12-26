// Turns every wording in functions/_lib/help.json into numbers The Manager can compare.
// Run it after changing a question or its "ask" list (answers don't matter):
//   node scripts/help-vectors.mjs            saves functions/_lib/help-vectors.json
//   node scripts/help-vectors.mjs --try "how do i get a belt" "who won in 1992"
// Uses your wrangler login and a sliver of the free Workers AI allowance.
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPlatformProxy } from 'wrangler';

const MODEL = '@cf/baai/bge-base-en-v1.5', OUT = 'functions/_lib/help-vectors.json';
const items = JSON.parse(readFileSync('functions/_lib/help.json', 'utf8')).flatMap((g) => g.items);
const words = items.flatMap((x) => [x.q, ...x.ask]);
const config = join(mkdtempSync(join(tmpdir(), 'help-')), 'wrangler.toml');
writeFileSync(config, 'name = "help-vectors"\ncompatibility_date = "2026-10-01"\n[ai]\nbinding = "AI"\nremote = true\n');
const { env, dispose } = await getPlatformProxy({ configPath: config, persist: false, envFiles: [] });
const embed = async (list) => {
  const out = [];
  for (let i = 0; i < list.length; i += 50) out.push(...(await env.AI.run(MODEL, { text: list.slice(i, i + 50) })).data);
  return out;
};
/** Scaled so the largest number is 127: one byte each, and the direction is what counts. */
const small = (v) => { const top = Math.max(...v.map(Math.abs)); return v.map((x) => Math.round((x / top) * 127)); };
try {
  if (process.argv[2] === '--try') {
    const { size, data } = JSON.parse(readFileSync(OUT, 'utf8')), rows = new Int8Array(new Uint8Array(Buffer.from(data, 'base64')).buffer);
    const owner = items.flatMap((x) => [x.q, ...x.ask].map(() => x.id)), asked = process.argv.slice(3);
    (await embed(asked)).forEach((v, n) => {
      const best = {};
      owner.forEach((id, r) => {
        const row = rows.subarray(r * size, (r + 1) * size), score = v.reduce((s, x, i) => s + x * row[i], 0) / (Math.hypot(...row) * Math.hypot(...v));
        best[id] = Math.max(best[id] ?? -1, score);
      });
      console.log(asked[n], '->', Object.entries(best).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, s]) => `${id} ${s.toFixed(3)}`).join(', '));
    });
  } else {
    const rows = (await embed(words)).map(small), size = rows[0].length;
    writeFileSync(OUT, JSON.stringify({ model: MODEL, size, of: createHash('sha256').update(JSON.stringify(words)).digest('hex'), data: Buffer.from(Int8Array.from(rows.flat()).buffer).toString('base64') }) + '\n');
    console.log(`Saved ${rows.length} wordings to ${OUT}`);
  }
} finally { await dispose(); }
process.exit(0);
