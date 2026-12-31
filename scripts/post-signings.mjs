// Sal Marchetti's Monday news in Discord: who signed where. .github/workflows/otw-signings.yml runs it.
//   node scripts/post-signings.mjs         shows what would be posted, posts nothing
//   node scripts/post-signings.mjs post    posts it, if offers were opened in the last day
// The webhook's address works like a password: it lives in the GitHub secret OTW_DISCORD_WEBHOOK and is never printed.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { send } from './post-poster.mjs';

const SITE = 'https://workratereport.com', DAY = 86400;
const PURPLE = parseInt(JSON.parse(readFileSync(new URL('../src/look.json', import.meta.url), 'utf8')).fixed.neon, 16);
const plain = (s) => s.replace(/[[\]()*_`~<>#|\\\n]/g, '').trim() || 'A member';

export const signed = (n) => ({
  username: 'Sal Marchetti', avatar_url: `${SITE}/avatars/sal.webp`, allowed_mentions: { parse: [] },
  embeds: [{
    title: `Who signed where: week ${n.round}`, url: `${SITE}/outlaw/contracts/`, color: PURPLE,
    description: `${n.signings.map((s) => `**${s.name}** signed with ${plain(s.by)} through week ${s.last}.`).join('\n')}\n\nDon’t ask me what anybody’s getting paid.`,
    footer: { text: 'Sal is a bot. Outlaw Territory Wrestling is our own made-up league.' },
  }],
});
export const fresh = (n, now) => Boolean(n?.signings?.length && now - n.settled < DAY);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const post = process.argv[2] === 'post';
  try {
    const r = await fetch(`${SITE}/api/clock`, { signal: AbortSignal.timeout(20000) }).catch(() => null), n = r?.ok ? await r.json().catch(() => null) : null;
    if (!n && post) throw new Error('The site didn’t answer.');
    if (!fresh(n, Date.now() / 1000)) console.log('No signings in the last day. Nothing to post.');
    else if (post) { await send(process.env.OTW_DISCORD_WEBHOOK?.trim(), signed(n)); console.log(`Posted week ${n.round}.`); } else console.log(signed(n).embeds[0].description);
  } catch (e) { console.error(e.message); process.exit(1); }
}
