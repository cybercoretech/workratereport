// The Worker behind support@workratereport.com (workers/support).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../workers/support/index.ts';

const INBOX = 'inbox@example.com';
/** Sends one email through the Worker and lists what it did, in order. */
async function send({ from = 'fan@example.com', headers = {}, env = { SUPPORT_INBOX: INBOX }, forwardFails = false, replyFails = false } = {}) {
  const did = [];
  const message = {
    from, to: 'support@workratereport.com',
    headers: new Headers({ 'message-id': '<1@example.com>', subject: 'Help', ...headers }),
    forward: async (to) => { if (forwardFails) throw new Error('forward failed'); did.push(['forward', to]); },
    reply: async (m) => { if (replyFails) throw new Error('no DMARC'); did.push(['reply', m]); },
    setReject: () => did.push(['reject']),
  };
  await worker.email(message, env, {});
  return did;
}
const steps = (did) => did.map(([what]) => what);

test('a message reaches the inbox first, then gets one automatic reply', async () => {
  const did = await send();
  assert.deepEqual(steps(did), ['forward', 'reply']);
  assert.equal(did[0][1], INBOX);
  const reply = did[1][1];
  assert.equal(reply.from.email, 'support@workratereport.com');
  assert.equal(reply.subject, 'Re: Help');
  assert.equal(reply.headers['Auto-Submitted'], 'auto-replied');
  assert.match(reply.text, /^Hey, thanks for writing in!/);
  assert.match(reply.text, /https:\/\/workratereport\.com\/forum\//);
  assert.match(reply.text, /copyright@workratereport\.com/);
  // Friendly, with no robot talk, and no claim that somebody has read it yet.
  assert.doesNotMatch(reply.text, /automatic|robot|human|real person|have read|I read/i);
});
test('robots, lists and bounces are forwarded but never answered', async () => {
  for (const c of [
    { from: '' }, { from: 'no-reply@shop.example' }, { from: 'noreply@shop.example' }, { from: 'donotreply@shop.example' },
    { from: 'MAILER-DAEMON@mail.example' }, { from: 'postmaster@mail.example' }, { from: 'bounces+12@news.example' }, { from: 'admin@workratereport.com' },
    { headers: { 'auto-submitted': 'auto-replied' } }, { headers: { precedence: 'bulk' } }, { headers: { 'list-id': '<news.example>' } },
    { headers: { 'list-unsubscribe': '<https://news.example>' } }, { headers: { 'x-auto-response-suppress': 'All' } }, { headers: { 'x-autoreply': 'yes' } },
  ]) assert.deepEqual(steps(await send(c)), ['forward'], JSON.stringify(c));
});
test('a person whose mail says "Auto-Submitted: no" still gets the reply', async () => {
  assert.deepEqual(steps(await send({ headers: { 'auto-submitted': 'no' } })), ['forward', 'reply']);
});
test('a follow-up in the same conversation is not answered again', async () => {
  assert.deepEqual(steps(await send({ headers: { 'in-reply-to': '<0@example.com>' } })), ['forward']);
});
test('a failed reply never costs us the message', async () => {
  assert.deepEqual(steps(await send({ replyFails: true })), ['forward']);
});
test('if forwarding fails the sender’s mail server is told to try again, and no reply goes out', async () => {
  await assert.rejects(send({ forwardFails: true }));
  await assert.rejects(send({ env: {} }), /SUPPORT_INBOX/);
});
test('the reply’s subject stays clean', async () => {
  const subject = async (s) => (await send({ headers: { subject: s } }))[1][1].subject;
  assert.equal(await subject('RE: Help'), 'RE: Help');
  assert.equal(await subject(''), 'We got your message');
  assert.equal(await subject('=?UTF-8?B?SGk=?='), 'We got your message');
  assert.ok((await subject('x'.repeat(900))).length <= 200);
});
test('no private address is written in the code, and the Worker has no web address', () => {
  const config = readFileSync('workers/support/wrangler.jsonc', 'utf8');
  assert.match(config, /"workers_dev": false/);
  for (const f of ['index.ts', 'wrangler.jsonc']) assert.doesNotMatch(readFileSync(`workers/support/${f}`, 'utf8'), /@(gmail|outlook|proton|yahoo)/i, f);
});
