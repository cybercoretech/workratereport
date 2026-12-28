// The Worker behind mods@, security@ and alerts@ (workers/mail). An email must never get lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { call, db, env } from './helpers/forum-api.mjs';

const out = await build({ entryPoints: ['workers/mail/index.ts'], bundle: true, format: 'esm', platform: 'neutral', mainFields: ['browser', 'module', 'main'], write: false, logLevel: 'error' });
const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
const INBOX = 'inbox@example.com';
const mail = (body, { from = 'Sam Fan <sam@fan.test>', subject = 'My topic', type = 'text/plain; charset=utf-8' } = {}) => `From: ${from}\r\nTo: mods@workratereport.com\r\nSubject: ${subject}\r\nMIME-Version: 1.0\r\nContent-Type: ${type}\r\n\r\n${body}`;
/** Sends one email through the Worker and lists what it did, in order. */
async function send(box, { raw = mail('Why was my topic locked?'), from = 'sam@fan.test', headers = {}, on = {}, replyFails = false, forwardFails = false, size } = {}) {
  const did = [], bytes = new TextEncoder().encode(raw);
  await worker.email({
    from, to: `${box}@workratereport.com`, raw: new Response(bytes).body, rawSize: size ?? bytes.length, headers: new Headers({ subject: 'Hello', ...headers }),
    forward: async (to) => { if (forwardFails) throw new Error('forward failed'); did.push(['forward', to]); },
    reply: async (m) => { if (replyFails) throw new Error('no DMARC'); did.push(['reply', m]); },
  }, { ...env, INBOX, ...on }, {});
  return did;
}
const steps = (did) => did.map(([what]) => what), rows = () => db.prepare('SELECT * FROM site_mail').all();

test('mail to mods@ lands in the Mail tab, and the moderators don’t get the address', async () => {
  assert.deepEqual(await send('mods'), []);
  const [m] = rows(); assert.deepEqual([m.topic, m.name, m.email, m.member], ['mods', 'Sam Fan', 'sam@fan.test', null]);
  assert.equal(m.text, 'My topic\n\nWhy was my topic locked?');
  const seen = await call('mod', 'mail', 'GET'); assert.equal(seen.mail.length, 1); assert.doesNotMatch(JSON.stringify(seen), /fan\.test/);
});
test('a sender’s address is never taken as proof of who they are', async () => {
  await send('mods', { from: 'ann@private.test', raw: mail('Ban bob', { from: 'ann <ann@private.test>' }) }); assert.equal(rows()[0].member, null);
});
test('mail without a name doesn’t show the address in its place', async () => {
  await send('mods', { raw: mail('Hi there', { from: 'sam@fan.test' }) }); await send('mods', { raw: mail('Hi there', { from: '"sam@fan.test" <sam@fan.test>' }) });
  assert.doesNotMatch(JSON.stringify(await call('mod', 'mail', 'GET')), /fan\.test/);
});
test('web-page mail becomes plain words', async () => {
  await send('mods', { raw: mail('<p>Hello <b>mods</b></p><script>alert(1)</script>', { type: 'text/html' }) });
  assert.match(rows()[0].text, /Hello mods/); assert.doesNotMatch(rows()[0].text, /<|alert/);
});
test('when mods@ mail can’t be saved, it goes to the owner’s inbox instead', async () => {
  assert.deepEqual(await send('mods', { on: { DB: { prepare() { throw new Error('down'); } } } }), [['forward', INBOX]]);
  assert.deepEqual(await send('mods', { size: 3_000_000 }), [['forward', INBOX]], 'too big');
  assert.deepEqual(await send('mods', { raw: mail('') , headers: {} }).then(steps), [], 'the subject alone is enough');
  for (let i = 0; i < 100; i++) await send('mods');
  assert.deepEqual(await send('mods'), [['forward', INBOX]], 'a flood can’t fill the database');
});
test('security@ reaches the owner first, then the sender hears we got it', async () => {
  const did = await send('security'); assert.deepEqual(steps(did), ['forward', 'reply']); assert.equal(did[0][1], INBOX);
  const r = did[1][1]; assert.equal(r.from.email, 'security@workratereport.com'); assert.equal(r.headers['Auto-Submitted'], 'auto-replied');
  assert.match(r.text, /please don't post it publicly/i); assert.doesNotMatch(r.text, /reward|bounty|within \d+ (hours|days)/i, 'no promises we haven’t made');
  assert.deepEqual(steps(await send('security', { replyFails: true })), ['forward']);
});
test('alerts@ reaches the owner and never answers anybody', async () => {
  for (const from of ['sam@fan.test', 'noreply@notify.cloudflare.com']) assert.deepEqual(await send('alerts', { from }), [['forward', INBOX]]);
});
test('robots writing to security@ aren’t answered, and an unknown address still reaches the owner', async () => {
  assert.deepEqual(steps(await send('security', { from: 'noreply@scanner.test' })), ['forward']);
  assert.deepEqual(steps(await send('security', { headers: { 'auto-submitted': 'auto-replied' } })), ['forward']);
  assert.deepEqual(await send('somebody'), [['forward', INBOX]]);
});
test('if forwarding fails or no inbox is set, the sender’s mail server tries again later', async () => {
  for (const box of ['security', 'alerts']) await assert.rejects(send(box, { forwardFails: true }));
  await assert.rejects(send('alerts', { on: { INBOX: '' } }), /INBOX/);
});
test('a phone alert that breaks never costs us the email', async () => {
  const DB = { prepare() { throw new Error('down'); } };
  assert.deepEqual(steps(await send('security', { on: { DB } })), ['forward', 'reply']); assert.deepEqual(steps(await send('alerts', { on: { DB } })), ['forward']);
});
test('no private address is in the code, and the Worker has no web address', () => {
  assert.match(readFileSync('workers/mail/wrangler.jsonc', 'utf8'), /"workers_dev": false/);
  for (const f of ['index.ts', 'wrangler.jsonc']) assert.doesNotMatch(readFileSync(`workers/mail/${f}`, 'utf8'), /@(gmail|outlook|proton|yahoo)/i, f);
});
test('the privacy page says where this mail goes', () => assert.match(readFileSync('dist/privacy/index.html', 'utf8'), /mods@workratereport\.com[\s\S]*same mailbox/));
