// Pop-up alerts on the staff's phones, sent through their browser (Web Push).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, createHash, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ai, call, db, hold, later, lock, now, start } from './helpers/forum-api.mjs';

const u = (b) => Buffer.from(b).toString('base64url');
/** A pretend phone: it makes keys like a browser and reads alerts with them. */
function phone(name = 'one', host = 'fcm.googleapis.com', secret, auth = randomBytes(16)) {
  const ecdh = createECDH('prime256v1'); if (secret) ecdh.setPrivateKey(secret); else ecdh.generateKeys();
  return {
    sub: { endpoint: `https://${host}/fcm/send/${name}`, keys: { p256dh: u(ecdh.getPublicKey()), auth: u(auth) } },
    read(body) { return JSON.parse(this.text(body)); },
    text(body) {
      const salt = body.subarray(0, 16), len = body[20], from = body.subarray(21, 21 + len), sealed = body.subarray(21 + len);
      const ikm = hkdfSync('sha256', ecdh.computeSecret(from), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), from]), 32);
      const key = Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: aes128gcm\0', 16)), iv = Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: nonce\0', 12));
      const d = createDecipheriv('aes-128-gcm', key, iv); d.setAuthTag(sealed.subarray(-16));
      const text = Buffer.concat([d.update(sealed.subarray(0, -16)), d.final()]); assert.equal(text.at(-1), 2);
      return text.subarray(0, -1).toString();
    },
  };
}
/** The push service, answering with a status or failing outright. */
function service(t, status = 201) {
  const got = []; t.mock.method(globalThis, 'fetch', async (url, o) => { got.push({ url: String(url), headers: o.headers, body: Buffer.from(o.body) }); if (!status) throw new Error('down'); return new Response(null, { status }); });
  return got;
}
const post = (who, body) => call(who, 'alerts', 'POST', { body });
const on = (who, p) => post(who, { action: 'on', sub: p.sub });
const devices = () => db.prepare('SELECT COUNT(*) AS n FROM alert_devices').get().n;
const again = () => db.exec("DELETE FROM rate_limits WHERE bucket = 'phone'");
const reply = (who, id, body) => call(who, 'thread', 'POST', { id, body: { body } });

test('the pretend phone reads the standard’s own example (RFC 8291, appendix A)', () => {
  const raw = (t) => Buffer.from(t, 'base64url'), p = phone('rfc', 'x', raw('q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94'), raw('BTBZMqHH6r4Tts7J_aSIgg'));
  assert.equal(p.text(raw('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')), 'When I grow up, I want to be a watermelon');
});
test('only staff with their tools unlocked can turn alerts on', async () => {
  const p = phone();
  assert.equal((await on(null, p)).status, 401); assert.equal((await on('ann', p)).status, 403);
  lock('mod'); assert.equal((await on('mod', p)).status, 403); assert.equal((await call('ann', 'alerts', 'GET')).status, 403);
  assert.equal(devices(), 0);
});
test('the site makes its key once, and never shows the private half', async () => {
  const a = await call('boss', 'alerts', 'GET'), b = await call('deputy', 'alerts', 'GET');
  assert.equal(a.key, b.key); assert.equal(Buffer.from(a.key, 'base64url').length, 65);
  assert.ok(!JSON.stringify(a).includes(JSON.parse(db.prepare('SELECT private FROM alert_keys').get().private).d));
});
test('only real push services are accepted', async () => {
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://evil.test/x', 'https://fcm.googleapis.com.evil.test/x', 'https://127.0.0.1/x', 'nope']) {
    const p = phone(); p.sub.endpoint = endpoint; assert.equal((await on('boss', p)).status, 422, endpoint);
  }
  for (const h of ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'wns2-x.notify.windows.com']) assert.equal((await on('boss', phone(h, h))).status, 200, h);
  const p = phone(); p.sub.keys.p256dh = 'short'; assert.equal((await on('boss', p)).status, 422);
});
test('turning it on twice keeps one device, and off removes only your own', async () => {
  const p = phone(); await on('boss', p); await on('boss', p); assert.equal(devices(), 1);
  await post('deputy', { action: 'off', endpoint: p.sub.endpoint }); assert.equal(devices(), 1);
  await post('boss', { action: 'off', endpoint: p.sub.endpoint }); assert.equal(devices(), 0);
});
test('a test alert reaches your own devices, sealed and signed', async (t) => {
  const mine = phone('mine'), other = phone('other'); await on('boss', mine); await on('deputy', other);
  const got = service(t), r = await post('boss', { action: 'test' });
  assert.equal(r.sent, 1); assert.deepEqual(got.map((x) => x.url), [mine.sub.endpoint]);
  assert.match(mine.read(got[0].body).title, /test/i);
  const [, jwt, k] = got[0].headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/), [h, c, s] = jwt.split('.'), raw = Buffer.from(k, 'base64url'), claims = JSON.parse(Buffer.from(c, 'base64url'));
  assert.equal(claims.aud, 'https://fcm.googleapis.com'); assert.ok(claims.exp > Date.now() / 1000 && claims.exp < Date.now() / 1000 + 86400);
  const key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: u(raw.subarray(1, 33)), y: u(raw.subarray(33)) }, format: 'jwk' });
  assert.ok(verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
});
test('a failed test says why, without the address', async (t) => {
  await on('boss', phone('private-address')); service(t, 403);
  const r = await post('boss', { action: 'test' }); assert.equal(r.sent, 0); assert.match(r.why, /403/); assert.doesNotMatch(JSON.stringify(r), /private-address/);
});
test('a test with no device says so', async () => { const r = await post('boss', { action: 'test' }); assert.equal(r.sent, 0); assert.match(r.why, /turn/i); });
test('every staff device hears about held posts and reports, without names or words', async (t) => {
  const a = phone('a'), b = phone('b'); await on('boss', a); await on('mod', b);
  const id = await start(), got = service(t); hold(true);
  assert.equal((await reply('bob', id, 'My very first secret words')).status, 202); assert.equal(got.length, 2);
  again(); await call('newbie', 'report', 'POST', { body: { post: 1, reason: 'He insulted my mother' } }); assert.equal(got.length, 4);
  const seen = got.map((x) => (x.url.endsWith('/a') ? a : b).read(x.body));
  assert.doesNotMatch(JSON.stringify(seen), /\bann\b|bob|newbie|secret words|insulted/); assert.match(seen[0].title, /first post/);
});
test('it buzzes at most once in ten minutes', async (t) => {
  await on('boss', phone()); const id = await start(), got = service(t); ai.say = 'unsafe\nS10';
  await reply('ann', id, 'Bad one'); await reply('bob', id, 'Bad two'); assert.equal(got.length, 1);
});
test('testing doesn’t use up the real alert', async (t) => {
  await on('boss', phone()); const id = await start(), got = service(t); await post('boss', { action: 'test' }); ai.say = 'unsafe\nS10'; await reply('ann', id, 'Bad one'); assert.equal(got.length, 2);
});
test('someone who leaves the staff or is suspended gets nothing more', async (t) => {
  await on('mod', phone('a')); await on('deputy', phone('b')); db.exec("UPDATE members SET role = 'member' WHERE handle = 'mod'"); db.exec("UPDATE members SET banned = 1 WHERE handle = 'deputy'");
  const id = await start(), got = service(t); ai.say = 'unsafe\nS10'; await reply('ann', id, 'Bad one'); assert.equal(got.length, 0);
});
test('a device that said no more is forgotten', async (t) => { await on('boss', phone()); service(t, 410); await post('boss', { action: 'test' }); assert.equal(devices(), 0); });
test('a broken push service never breaks a post', async (t) => {
  await on('boss', phone()); const id = await start(); service(t, 0); hold(true); assert.equal((await reply('bob', id, 'Hello')).status, 202);
});
/** Google says yes to this account; push alerts go to `got`. `answer` is what the push service does. */
function google(t, answer = async () => new Response(null, { status: 201 })) {
  const got = [], who = { sub: '', email: '' };
  t.mock.method(globalThis, 'fetch', async (url, o) => {
    if (String(url).includes('/token')) return Response.json({ access_token: 'a' });
    if (String(url).includes('userinfo')) return Response.json({ ...who, email_verified: true });
    got.push({ url: String(url), body: Buffer.from(o.body) }); return answer();
  });
  const signIn = async (sub) => {
    Object.assign(who, { sub, email: `${sub}@private.test` });
    db.prepare('INSERT INTO oauth_states VALUES (?, ?, ?, ?, ?)').run('st', createHash('sha256').update('br').digest('base64url'), 'v', '/forum/', now() + 60);
    return (await call(null, 'callback', 'GET', { query: '?state=st&code=c', cookie: 'wr_oauth=br' })).status;
  };
  return { got, signIn };
}
test('a new member buzzes the owner only, without a name or email', async (t) => {
  const mine = phone('mine'); await on('boss', mine); await on('mod', phone('mod')); await on('deputy', phone('deputy'));
  const { got, signIn } = google(t); assert.equal(await signIn('secretfan'), 302); await Promise.all(later);
  assert.deepEqual(got.map((x) => x.url), [mine.sub.endpoint]);
  const said = mine.read(got[0].body); assert.match(said.title, /new member joined/);
  const { handle } = db.prepare("SELECT handle FROM members WHERE google_sub = 'secretfan'").get();
  assert.ok(!JSON.stringify(said).includes(handle)); assert.doesNotMatch(JSON.stringify(said), /secretfan|private\.test/);
});
test('someone signing in again doesn’t buzz', async (t) => {
  await on('boss', phone()); const { got, signIn } = google(t);
  assert.equal(await signIn('sub-ann'), 302); await Promise.all(later); assert.equal(got.length, 0);
});
test('a rush of sign-ups buzzes once, and the owner’s mail still gets through', async (t) => {
  await on('boss', phone()); const { got, signIn } = google(t);
  await signIn('one'); await signIn('two'); await Promise.all(later); assert.equal(got.length, 1);
  assert.deepEqual(db.prepare("SELECT bucket FROM rate_limits WHERE bucket LIKE 'phone%'").all().map((r) => r.bucket), ['phone-signup']);
});
test('a slow or broken push service never holds up a sign-up', async (t) => {
  await on('boss', phone()); let fail, sending; const sent = new Promise((ok) => { sending = ok; });
  const { got, signIn } = google(t, () => new Promise((_, no) => { fail = no; sending(); }));
  assert.equal(await signIn('patient'), 302); // answered while the alert is still on its way
  await sent; assert.equal(got.length, 1);
  fail(new Error('down')); await Promise.all(later);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM members WHERE google_sub = 'patient'").get().n, 1);
});
test('the alert worker opens the control page and leaves every other page alone', () => {
  const js = readFileSync('public/alerts.js', 'utf8'); assert.match(js, /\/forum\/mod\//); assert.doesNotMatch(js, /addEventListener\('fetch'/);
});
test('a new member starts with the WRW emblem, never the owner’s title belt', async (t) => {
  await google(t).signIn('new-face');
  assert.equal(db.prepare("SELECT avatar FROM members WHERE google_sub = 'new-face'").get().avatar, 'preset:emblem');
});
