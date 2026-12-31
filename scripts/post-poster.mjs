// Posts one Outlaw Territory wanted poster a week to Discord. .github/workflows/otw-poster.yml runs it on Fridays.
//   node scripts/post-poster.mjs            shows this week's poster and the next one, posts nothing
//   node scripts/post-poster.mjs test       posts a short test line
//   node scripts/post-poster.mjs poster     posts this week's poster
//   node scripts/post-poster.mjs welcome    posts the welcome message, to pin at the top of the channel
// The webhook's address works like a password: it lives in the GitHub secret OTW_DISCORD_WEBHOOK and is never printed.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const START = '2027-01-01T20:00:00Z';
const SITE = 'https://workratereport.com', WEEK = 7 * 864e5;
const PURPLE = parseInt(JSON.parse(readFileSync(new URL('../src/look.json', import.meta.url), 'utf8')).fixed.neon, 16);
const roster = JSON.parse(readFileSync(new URL('../src/data/otw-roster.json', import.meta.url), 'utf8')).flatMap((g) => g.people);

// One a week, top to bottom. New people go at the END: moving anyone already posted would repeat or skip somebody.
export const ORDER = `
ace-sterling silas-crowe roxie-reign the-clockmaker hank-maddox jason-ellingson stone-hayes tessa-morgan
lucky-malone colt-rivers lexi-lavish the-collector alana-dolor jade-phoenix victor-sly blackout
dominic-cross thad-worthington riley-hart ava-storm tommy-raines carter-kingsley miles-maverick ragin-red-stevens
trixie-vandal solomon-graves the-conductor preston-vale zane-carter mortimer-pike vivienne-black jett-black
sterling-vance tartarus evan-edwards jonathan-pierce jaxon-steele-davenport
rebecca-hayes samantha-rivers walt-dempsey bobby-tate gil-pruitt sal-marchetti`.trim().split(/\s+/);

export const posterFor = (now) => roster.find((p) => p.slug === ORDER[Math.floor((now - Date.parse(START)) / WEEK)]);

const AS = { username: 'Outlaw Territory', avatar_url: `${SITE}/outlaw/channel-icon.jpg`, allowed_mentions: { parse: [] } };

export const message = (p) => ({
  ...AS,
  embeds: [{
    title: `WANTED: ${p.name}`,
    url: `${SITE}/outlaw/roster/${p.slug}/`,
    description: `${p.line}\n\n**Blackballed by The Office:** ${p.why}`,
    color: PURPLE,
    image: { url: `${SITE}/outlaw/roster/${p.slug}-share.jpg` },
    footer: { text: 'Outlaw Territory Wrestling is our own made-up league. It hasn’t opened yet.' },
  }],
});

export const WELCOME = {
  ...AS,
  embeds: [
    {
      title: 'Every territory needs an outlaw',
      url: `${SITE}/outlaw/`,
      description: 'It’s 1985. The Office runs professional wrestling, and everyone on our roster has been blackballed. So they went out and started their own.',
      color: PURPLE,
      image: { url: `${SITE}/outlaw/channel-banner.jpg` },
    },
    {
      title: 'What goes up here',
      description: [
        '**Wanted posters:** a new one every Friday, starting January 1.',
        `**The roster:** [meet all ${roster.length} outlaws](${SITE}/outlaw/roster/)`,
        `**The belts:** [see all eight titles](${SITE}/outlaw/)`,
        `**Talk about it:** [pull up a chair in the forum](${SITE}/forum/)`,
        '',
        'The league hasn’t opened yet. Outlaw Territory, The Office and everyone in them are made up by The Workrate Report.',
      ].join('\n'),
      color: PURPLE,
    },
  ],
};

export async function send(hook, body, get = fetch) {
  if (!/^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(hook ?? '')) throw new Error('OTW_DISCORD_WEBHOOK is missing or is not a Discord webhook address.');
  let r;
  // Errors from fetch can carry the address, so they are replaced, not passed on.
  try { r = await get(`${hook}?wait=true`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }); } catch { throw new Error('Could not reach Discord. Look in the channel before running it again.'); }
  if (!r.ok) throw new Error(`Discord said no (${r.status}).${r.status === 404 || r.status === 401 ? ' The webhook was probably deleted: make a new one and update the secret.' : ''}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const what = process.argv[2] ?? 'preview', now = Date.now(), p = posterFor(now), hook = process.env.OTW_DISCORD_WEBHOOK?.trim();
  try {
    if (what === 'test') { await send(hook, { ...AS, content: 'Mic check. The wanted posters go up here every Friday.' }); console.log('Test line posted.'); }
    else if (what === 'welcome') { await send(hook, WELCOME); console.log('Welcome posted. Pin it in Discord.'); }
    else if (what === 'poster') {
      if (p) { await send(hook, message(p)); console.log(`Posted ${p.name}.`); } else console.log('No poster this week.');
    } else console.log(`This week: ${p?.name ?? 'nobody'}. Next week: ${posterFor(now + WEEK)?.name ?? 'nobody'}. Nothing was posted.`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
