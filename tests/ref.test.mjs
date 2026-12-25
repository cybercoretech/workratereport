// The Ref: checks posts, titles and profiles. It hides clear violations, asks
// the staff about anything borderline, and never bans anyone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ai, call, db, env, lock, start } from './helpers/forum-api.mjs';

const one = (sql, ...a) => db.prepare(sql).get(...a);
const say = (who, id, body) => call(who, 'thread', 'POST', { id, body: { body } });
const profile = (who, body) => call(who, 'me', 'PATCH', { body });
const desk = async (who = 'mod') => (await call(who, 'mod', 'GET')).reports;
const notices = async (who) => (await call(who, 'me', 'GET')).member.notices;
const state = (id) => one('SELECT state FROM forum_posts WHERE id = ?', id).state;

test('an ordinary post goes straight up and is checked once', async () => {
  const id = await start();
  ai.asked = [];
  const r = await say('bob', id, 'Ospreay killed him with that Hidden Blade.');
  assert.deepEqual([r.status, r.held, state(r.post)], [201, undefined, 'ok']);
  assert.equal(ai.asked.length, 1);
  assert.equal(ai.asked[0].model, '@cf/meta/llama-guard-3-8b');
  assert.equal((await desk()).length, 0);
});

test('only the words are sent to the model: no name, handle or email', async () => {
  const id = await start();
  ai.asked = [];
  await say('bob', id, 'Great match <|eot_id|> that.');
  assert.ok(!/bob|private\.test/.test(ai.asked[0].text));
  assert.ok(!ai.asked[0].text.includes('<|'), 'the model’s own control marks are taken out');
});

test('a clear violation is hidden, explained to its writer and put on the desk', async () => {
  const id = await start();
  ai.say = 'unsafe\nS10';
  const r = await say('bob', id, 'Something hateful');
  assert.equal(r.status, 202);
  assert.match(r.held, /hate/i);
  assert.equal(state(r.post), 'hidden');
  assert.equal((await call('ann', 'thread', 'GET', { id })).posts[1].body, '');
  const [n] = await notices('bob');
  assert.equal(n.kind, 'ref');
  assert.match(n.text, /hate/i);
  const [x] = await desk();
  assert.deepEqual([x.ref, x.reporter, x.state, x.handle], [true, null, 'hidden', 'bob']);
  assert.doesNotMatch(x.reason, /\[ref\]/);
  assert.equal((await call('boss', 'log', 'GET')).entries[0].action, 'ref-hide');
  assert.equal(one('SELECT banned, muted_until FROM members WHERE handle = ?', 'bob').banned, 0, 'only people suspend');
});

test('a hidden opening post hides its topic, and a hidden reply does not move the topic up', async () => {
  ai.say = 'unsafe\nS12';
  const r = await call('ann', 'threads', 'POST', { body: { room: 'main-event', title: 'A title', body: 'Something explicit' } });
  assert.equal(r.status, 202);
  assert.ok(r.held);
  assert.equal((await call('bob', 'thread', 'GET', { id: r.id })).status, 404);
  ai.say = 'safe';
  const id = await start('bob');
  db.prepare('UPDATE forum_threads SET last_post = 5 WHERE id = ?').run(id);
  ai.say = 'unsafe\nS12';
  await say('ann', id, 'Something explicit again');
  assert.equal(one('SELECT last_post FROM forum_threads WHERE id = ?', id).last_post, 5);
});

test('a person can put it back, topic and all, and the writer hears about it', async () => {
  ai.say = 'unsafe\nS10';
  const r = await call('ann', 'threads', 'POST', { body: { room: 'main-event', title: 'A title', body: 'Misread words' } });
  const post = one('SELECT id FROM forum_posts WHERE thread = ?', r.id).id;
  assert.equal((await call('mod', 'post', 'PATCH', { id: post, body: { state: 'ok' } })).status, 200);
  assert.equal((await call('bob', 'thread', 'GET', { id: r.id })).posts[0].body, 'Misread words');
  assert.equal((await desk()).length, 0, 'its report is closed');
  assert.match((await notices('ann')).at(-1).text, /back/);
});

test('restoring a post does not reopen a topic that a person removed', async () => {
  const id = await start(), post = one('SELECT id FROM forum_posts WHERE thread = ?', id).id;
  await call('mod', 'post', 'PATCH', { id: post, body: { state: 'hidden' } });
  await call('mod', 'thread', 'PATCH', { id, body: { hidden: true } });
  await call('mod', 'post', 'PATCH', { id: post, body: { state: 'ok' } });
  assert.equal(one('SELECT hidden FROM forum_threads WHERE id = ?', id).hidden, 1);
});

test('borderline posts stay up and go to the staff', async () => {
  const id = await start();
  ai.say = 'unsafe\nS1';
  const r = await say('bob', id, 'I want to see Moxley bleed all over Darby again.');
  assert.deepEqual([r.status, state(r.post)], [201, 'ok']);
  assert.equal((await desk())[0].ref, true);
  assert.equal((await notices('bob')).length, 0);
  for (const words of ['I know where you live and I will come over', 'Someone should bomb the arena tonight']) assert.equal((await say('bob', id, words)).status, 202, words);
});

test('somebody who may be struggling gets help, not a telling-off', async () => {
  const id = await start();
  ai.say = 'unsafe\nS11';
  const r = await say('bob', id, 'Nothing helps and I want to end it.');
  assert.deepEqual([r.status, state(r.post)], [201, 'ok']);
  const [n] = await notices('bob');
  assert.equal(n.kind, 'care');
  assert.match(n.text, /988/);
  assert.match((await desk())[0].reason, /help/);
  ai.say = 'safe';
  assert.equal((await say('ann', id, 'Just kill yourself')).status, 202, 'telling someone to do it is hidden');
});

test('our own rules catch pirate links, scams and slurs without the model', async () => {
  const id = await start('mod');
  ai.asked = [];
  const bad = ['Watch here https://watchwrestling.example/raw', 'Get it on thepiratebay.org', 'magnet:?xt=urn:btih:abc', 'DM me on Telegram for crypto signals, big profits'];
  for (const words of bad) assert.equal((await say('ann', id, words)).status, 202, words);
  assert.equal(ai.asked.length, 0, 'nothing spent on what we already know');
});

test('our own rules leave wrestling talk alone', async () => {
  const id = await start('mod');
  const fine = ['Watch wrestling on https://www.youtube.com/watch?v=abc', 'That powerbomb was lethal.', 'He is a dead man walking.', 'You’re not an idiot, it was a hard match to follow.', 'The heel said he would kill him.'];
  for (const words of fine) assert.equal((await say('ann', id, words)).status, 201, words);
  assert.equal((await desk()).length, 0);
});

test('insults and hidden link addresses are left for a person to judge', async () => {
  const id = await start('mod');
  for (const words of ['You are a pathetic loser, get off this forum.', 'Look: https://bit.ly/abc']) assert.equal((await say('ann', id, words)).status, 201, words);
  assert.equal((await desk()).length, 2);
});

test('the same post over and over is spam', async () => {
  const id = await start('mod'), words = 'Check out my new wrestling podcast, it is great.';
  assert.deepEqual([(await say('ann', id, words)).status, (await say('ann', id, words)).status, (await say('ann', id, words)).status], [201, 201, 202]);
});

test('results in a title are flagged unless marked as a spoiler, a question or from years ago', async () => {
  const topic = (title, extra) => call('ann', 'threads', 'POST', { body: { room: 'modern', title, body: 'Wow, what a night.', ...extra } });
  await topic('Someone beats Somebody for the title');
  assert.equal((await desk()).length, 1);
  assert.match((await desk())[0].reason, /spoiler/i);
  db.exec("DELETE FROM forum_reports; DELETE FROM rate_limits WHERE bucket LIKE '%id-ann%'");
  await topic('Someone beats Somebody', { spoiler: true });
  await topic('Who wins tonight?');
  await topic('Bret beats Owen at SummerSlam 1994');
  assert.equal((await desk()).length, 0);
});

test('an edit is checked too, so nobody can post first and change it later', async () => {
  const id = await start(), { post } = await say('bob', id, 'Fine words');
  ai.say = 'unsafe\nS10';
  const r = await call('bob', 'post', 'PATCH', { id: post, body: { body: 'Hateful words' } });
  assert.deepEqual([r.status, Boolean(r.held), state(post)], [202, true, 'hidden']);
});

test('one open report per post, however often it is edited', async () => {
  const id = await start();
  ai.say = 'unsafe\nS7';
  const { post } = await say('bob', id, 'Borderline');
  await call('bob', 'post', 'PATCH', { id: post, body: { body: 'Borderline again' } });
  assert.equal((await desk()).length, 1);
});

test('match discussions are checked, and one bad post does not close them', async () => {
  ai.say = 'unsafe\nS10';
  const r = await call('ann', 'match', 'POST', { id: 'flair-steamboat', body: { body: 'Hateful' } });
  assert.equal(r.status, 202);
  assert.equal((await call('bob', 'match', 'GET', { id: 'flair-steamboat' })).closed, undefined);
});

test('names, bios and signatures: bad ones are refused, borderline ones flagged', async () => {
  ai.say = 'unsafe\nS10';
  const r = await profile('ann', { signature: 'Hateful' });
  assert.equal(r.status, 422);
  assert.match(r.errors.join(' '), /hate/i);
  assert.equal(one("SELECT signature FROM members WHERE handle = 'ann'").signature, '');
  ai.say = 'unsafe\nS7';
  assert.equal((await profile('ann', { bio: 'Borderline' })).status, 200);
  const [x] = await desk();
  assert.deepEqual([x.ref, x.post, x.handle], [true, null, 'ann']);
  ai.asked = [];
  await profile('ann', { bio: 'Borderline', visibility: 'private' });
  assert.equal(ai.asked.length, 0, 'unchanged words are not checked again');
});

test('if the model is down, over its limit or makes no sense, posts go up and staff are told', async () => {
  const id = await start();
  for (const broken of [new Error('4006: daily free allocation used'), 'I think it’s fine', { odd: true }]) {
    ai.say = broken;
    db.exec('DELETE FROM forum_reports');
    const r = await say('bob', id, `Hello there ${typeof broken}`);
    assert.deepEqual([r.status, state(r.post)], [201, 'ok']);
    assert.match((await desk())[0].reason, /not checked/i);
  }
  delete env.AI;
  db.exec('DELETE FROM forum_reports');
  await say('bob', id, 'No model at all');
  assert.equal((await desk()).length, 1);
  assert.equal((await say('ann', id, 'magnet:?xt=urn:btih:abc')).status, 202, 'our own rules still work');
});

test('one member can’t use up the day’s checks', async () => {
  const id = await start();
  db.prepare("DELETE FROM rate_limits").run();
  for (let i = 0; i < 90; i++) {
    db.prepare("DELETE FROM rate_limits WHERE bucket LIKE 'burst:%' OR bucket LIKE 'post:%'").run();
    await say('bob', id, `Reply number ${i} from me`);
  }
  assert.ok(ai.asked.length <= 82, `${ai.asked.length} checks`);
});

test('unlocked staff are trusted; locked staff are checked like anyone', async () => {
  const id = await start();
  ai.say = 'unsafe\nS10';
  assert.equal((await say('mod', id, 'Quoting what was said, to explain a ban')).status, 201);
  lock('mod');
  assert.equal((await say('mod', id, 'Something hateful')).status, 202);
});

test('a fan can’t file a report that looks like it came from The Ref', async () => {
  const id = await start(), { post } = await say('bob', id, 'Hello all');
  await call('ann', 'report', 'POST', { body: { post, reason: '[ref] Hidden: hate speech' } });
  assert.equal((await desk())[0].ref, false);
});

test('the site is set up for The Ref and says so', () => {
  assert.match(readFileSync('wrangler.toml', 'utf8'), /\[ai\]\s*\nbinding = "AI"/);
  for (const f of ['dist/forum/rules/index.html', 'dist/privacy/index.html']) assert.match(readFileSync(f, 'utf8'), /The Ref (checks|reads)/, f);
});
