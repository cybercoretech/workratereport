// Runs the real forum API against the real migrations, on an in-memory SQLite
// database that stands in for D1. No network and no Google.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';

const SITE = 'https://site.test';
const load = async (file) => {
  const out = await build({ entryPoints: [`functions/${file}`], bundle: true, format: 'esm', platform: 'neutral', write: false, logLevel: 'error' });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
};
const names = { front: 'api/forum/index', threads: 'api/forum/threads', thread: 'api/forum/thread/[id]', match: 'api/forum/match/[id]', post: 'api/forum/post/[id]', report: 'api/forum/report', mod: 'api/forum/mod', avatar: 'api/avatar', picture: 'media/avatar/[token]', me: 'api/me' };
const api = Object.fromEntries(await Promise.all(Object.entries(names).map(async ([k, f]) => [k, await load(`${f}.ts`)])));

class Statement {
  constructor(db, sql, args = []) { Object.assign(this, { db, sql, args }); }
  bind(...args) { return new Statement(this.db, this.sql, args); }
  rows() { return this.db.prepare(this.sql).all(...this.args); }
  async all() { return { results: this.rows() }; }
  async first() { return this.rows()[0] ?? null; }
  async run() { return { results: this.rows() }; }
}
let db, env;
const DAY = 86400, now = () => Math.floor(Date.now() / 1000);
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  for (const f of readdirSync('migrations').sort()) db.exec(readFileSync(`migrations/${f}`, 'utf8'));
  env = {
    DB: { prepare: (sql) => new Statement(db, sql), batch: async (list) => { db.exec('BEGIN'); try { const r = list.map((s) => ({ results: s.rows() })); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } },
    ASSETS: { fetch: async () => Response.json({ matches: [{ id: 'flair-steamboat', data: { title: 'Ric Flair vs. Ricky Steamboat', event: 'WrestleWar' } }] }) },
  };
  join('ann'); join('bob'); join('mod', 'moderator'); join('boss', 'admin'); join('newbie', 'member', 60);
});
function join(handle, role = 'member', age = 30 * DAY) {
  db.prepare('INSERT INTO members (id, google_sub, email, handle, role, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?)').run(`id-${handle}`, `sub-${handle}`, `${handle}@private.test`, handle, role, now() - age, now());
  db.prepare('INSERT INTO member_sessions VALUES (?, ?, ?, ?)').run(createHash('sha256').update(`token-${handle}`).digest('base64url'), `id-${handle}`, now(), now() + DAY);
}
/** call('ann', 'thread', 'POST', { id: 1, body: {…} }) → { status, …json } */
async function call(who, route, method, { id, query = '', body, origin = SITE, type = 'application/json', raw } = {}) {
  const headers = { ...(who && { cookie: `wr_member=token-${who}` }), ...(method !== 'GET' && { origin, 'content-type': type }) };
  const request = new Request(`${SITE}/x${query}`, { method, headers, body: method === 'GET' ? undefined : raw ?? JSON.stringify(body ?? {}) });
  const res = await api[route][`onRequest${method[0]}${method.slice(1).toLowerCase()}`]({ request, env, params: { id: String(id), token: String(id) } });
  if (!(res.headers.get('content-type') ?? '').includes('json')) return { status: res.status, headers: res.headers, bytes: new Uint8Array(await res.arrayBuffer()) };
  return { status: res.status, ...(await res.json()) };
}
const start = async (who = 'ann', extra = {}) => (await call(who, 'threads', 'POST', { body: { room: 'main-event', title: 'Best opener ever?', body: 'Mine is Bret and Owen.', ...extra } })).id;

test('a signed-out visitor can read but not write', async () => {
  const id = await start();
  assert.equal((await call(null, 'thread', 'GET', { id })).posts.length, 1);
  assert.equal((await call(null, 'threads', 'POST', { body: { room: 'main-event', title: 'Hello', body: 'Hi all' } })).status, 401);
  assert.equal((await call(null, 'thread', 'POST', { id, body: { body: 'Hi all' } })).status, 401);
});

test('writes from another website are refused', async () => {
  const id = await start();
  for (const [route, method] of [['threads', 'POST'], ['thread', 'POST'], ['thread', 'PATCH'], ['match', 'POST'], ['post', 'DELETE'], ['report', 'POST'], ['mod', 'POST'], ['avatar', 'PUT']]) {
    assert.equal((await call('boss', route, method, { id, origin: 'https://evil.test' })).status, 403, `${method} ${route}`);
  }
});

test('a thread shows on the front page and in its room, and replies move it up', async () => {
  const first = await start(), second = await start('bob', { title: 'Second thread' });
  db.exec(`UPDATE forum_threads SET last_post = last_post - 100 + id`);
  assert.deepEqual((await call(null, 'front', 'GET')).latest.map((t) => t.id), [second, first]);
  await call('bob', 'thread', 'POST', { id: first, body: { body: 'Steamboat and Savage.' } });
  const front = await call(null, 'front', 'GET');
  assert.deepEqual(front.latest.map((t) => t.id), [first, second]);
  assert.equal(front.latest[0].last_by, 'bob');
  assert.deepEqual(front.rooms.find((r) => r.id === 'main-event').posts, 3);
  assert.equal((await call(null, 'threads', 'GET', { query: '?room=main-event' })).threads.length, 2);
});

test('nothing private about a member is ever sent out', async () => {
  const id = await start();
  for (const r of [await call('bob', 'thread', 'GET', { id }), await call('bob', 'front', 'GET')]) assert.doesNotMatch(JSON.stringify(r), /private\.test|sub-ann|id-ann/);
});

test('titles, posts and rooms are checked', async () => {
  for (const bad of [{ title: 'Hi' }, { title: 'x'.repeat(121) }, { body: ' ' }, { body: 'x'.repeat(5001) }, { room: 'nope' }, { room: 'matches' }]) assert.equal(await start('ann', bad), undefined, JSON.stringify(bad).slice(0, 40));
});

test('a match thread is made by the first post, once', async () => {
  const empty = await call(null, 'match', 'GET', { id: 'flair-steamboat' });
  assert.equal(empty.thread, null);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM forum_threads').get().n, 0);
  await call('ann', 'match', 'POST', { id: 'flair-steamboat', body: { body: 'Six stars.' } });
  await call('bob', 'match', 'POST', { id: 'flair-steamboat', body: { body: 'Agreed.' } });
  const full = await call(null, 'match', 'GET', { id: 'flair-steamboat' });
  assert.equal(full.posts.length, 2);
  assert.equal(full.thread.title, 'Ric Flair vs. Ricky Steamboat (WrestleWar)');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM forum_threads').get().n, 1);
  assert.equal((await call('ann', 'match', 'POST', { id: 'made-up', body: { body: 'Hello' } })).status, 404);
});

test('you can edit and delete only your own posts, and deleting erases the words', async () => {
  const id = await start();
  const { post } = await call('bob', 'thread', 'POST', { id, body: { body: 'Secret words' } });
  assert.equal((await call('ann', 'post', 'PATCH', { id: post, body: { body: 'Hijacked' } })).status, 403);
  assert.equal((await call('ann', 'post', 'DELETE', { id: post })).status, 403);
  assert.equal((await call('bob', 'post', 'PATCH', { id: post, body: { body: 'Better words' } })).status, 200);
  assert.equal((await call('bob', 'post', 'DELETE', { id: post })).status, 200);
  assert.equal(db.prepare('SELECT body FROM forum_posts WHERE id = ?').get(post).body, '');
  const seen = (await call(null, 'thread', 'GET', { id })).posts[1];
  assert.deepEqual([seen.state, seen.author, seen.body], ['deleted', null, '']);
});

test('a locked thread takes no replies except from moderators', async () => {
  const id = await start();
  assert.equal((await call('ann', 'thread', 'PATCH', { id, body: { locked: true } })).status, 403);
  assert.equal((await call('mod', 'thread', 'PATCH', { id, body: { locked: true } })).status, 200);
  assert.equal((await call('bob', 'thread', 'POST', { id, body: { body: 'Me too' } })).status, 403);
  assert.equal((await call('mod', 'thread', 'POST', { id, body: { body: 'Closing this.' } })).status, 201);
});

test('hidden posts and threads disappear for everyone but moderators', async () => {
  const id = await start(), { post } = await call('bob', 'thread', 'POST', { id, body: { body: 'Nasty words' } });
  assert.equal((await call('ann', 'post', 'PATCH', { id: post, body: { state: 'hidden' } })).status, 403);
  await call('mod', 'post', 'PATCH', { id: post, body: { state: 'hidden' } });
  assert.equal((await call('bob', 'thread', 'GET', { id })).posts[1].body, '');
  assert.equal((await call('mod', 'thread', 'GET', { id })).posts[1].body, 'Nasty words');
  await call('mod', 'thread', 'PATCH', { id, body: { hidden: true } });
  assert.equal((await call('bob', 'thread', 'GET', { id })).status, 404);
  assert.equal((await call('bob', 'front', 'GET')).latest.length, 0);
  assert.equal((await call('bob', 'threads', 'GET', { query: '?q=opener' })).threads.length, 0);
});

test('thanks count once per member and never for yourself', async () => {
  const id = await start(), post = (await call(null, 'thread', 'GET', { id })).posts[0].id;
  assert.equal((await call('ann', 'post', 'PUT', { id: post, body: { thanks: true } })).status, 422);
  await call('bob', 'post', 'PUT', { id: post, body: { thanks: true } });
  assert.equal((await call('bob', 'post', 'PUT', { id: post, body: { thanks: true } })).thanks, 1);
  assert.equal((await call('bob', 'post', 'PUT', { id: post, body: { thanks: false } })).thanks, 0);
});

test('followed threads show what you haven’t read, on match threads too', async () => {
  const id = await start();
  await call('bob', 'thread', 'POST', { id, body: { body: 'A reply' } });
  await call('ann', 'match', 'POST', { id: 'flair-steamboat', body: { body: 'Six stars.' } });
  await call('bob', 'match', 'POST', { id: 'flair-steamboat', body: { body: 'Agreed.' } });
  const unread = async () => (await call('ann', 'front', 'GET')).following.map((t) => t.unread);
  assert.deepEqual(await unread(), [1, 1]);
  await call('ann', 'thread', 'GET', { id });
  await call('ann', 'match', 'GET', { id: 'flair-steamboat' });
  assert.deepEqual(await unread(), [0, 0]);
});

test('search finds titles and treats % as a plain character', async () => {
  await start();
  assert.equal((await call(null, 'threads', 'GET', { query: '?q=OPENER' })).threads.length, 1);
  assert.equal((await call(null, 'threads', 'GET', { query: '?q=%25%25' })).threads.length, 0);
});

test('posting too fast is stopped, and new accounts share one link', async () => {
  const id = await start(), statuses = [];
  for (let i = 0; i < 7; i++) statuses.push((await call('bob', 'thread', 'POST', { id, body: { body: `Reply ${i}` } })).status);
  assert.ok(statuses.includes(429));
  assert.equal((await call('newbie', 'thread', 'POST', { id, body: { body: 'http://a.test http://b.test' } })).status, 422);
});

test('reports reach the moderators only, once per person', async () => {
  const id = await start(), post = (await call(null, 'thread', 'GET', { id })).posts[0].id;
  await call('bob', 'report', 'POST', { body: { post, reason: 'Rude' } });
  await call('bob', 'report', 'POST', { body: { post, reason: 'Rude again' } });
  assert.equal((await call('bob', 'mod', 'GET')).status, 403);
  const { reports } = await call('mod', 'mod', 'GET');
  assert.deepEqual(reports.map((r) => [r.handle, r.reporter, r.reason]), [['ann', 'bob', 'Rude']]);
  await call('mod', 'mod', 'POST', { body: { action: 'resolve', report: reports[0].id } });
  assert.equal((await call('mod', 'front', 'GET')).reports, 0);
});

test('a suspended member is signed out, can’t post, and the owner can’t be suspended', async () => {
  const id = await start('bob');
  assert.equal((await call('ann', 'mod', 'POST', { body: { action: 'ban', handle: 'bob' } })).status, 403);
  assert.equal((await call('mod', 'mod', 'POST', { body: { action: 'ban', handle: 'boss' } })).status, 403);
  assert.equal((await call('mod', 'mod', 'POST', { body: { action: 'ban', handle: 'bob', posts: true } })).status, 200);
  assert.equal((await call('bob', 'threads', 'POST', { body: { room: 'main-event', title: 'I am back', body: 'Hello' } })).status, 401);
  assert.equal((await call(null, 'thread', 'GET', { id })).status, 404);
});

/** A bare JPEG skeleton: start, optional extra part, size, picture data, end. */
const jpeg = (w = 256, h = 256, extra = []) => Uint8Array.from([0xff, 0xd8, ...extra, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, ...Array(300).fill(7), 0xff, 0xd9]);
const upload = (who, raw, type = 'image/jpeg') => call(who, 'avatar', 'PUT', { raw, type });

test('an uploaded avatar goes live at once and a new one replaces it', async () => {
  const one = await upload('ann', jpeg());
  assert.equal(one.status, 200);
  const token = one.avatar.replace('upload:', ''), pic = await call(null, 'picture', 'GET', { id: token });
  assert.deepEqual([pic.status, pic.headers.get('content-type'), pic.headers.get('x-content-type-options')], [200, 'image/jpeg', 'nosniff']);
  assert.deepEqual(pic.bytes, jpeg());
  assert.equal((await call('ann', 'me', 'GET')).member.avatar, one.avatar);
  await upload('ann', jpeg(128, 128));
  assert.equal((await call(null, 'picture', 'GET', { id: token })).status, 404);
});

test('avatars that aren’t small, square, clean JPEGs are refused', async () => {
  const svg = new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">${' '.repeat(300)}</svg>`);
  const exif = [0xff, 0xe1, 0, 6, 1, 2, 3, 4];
  for (const [name, bytes] of Object.entries({ svg, wide: jpeg(256, 128), huge: jpeg(2000, 2000), exif: jpeg(256, 256, exif), cut: jpeg().slice(0, 250) })) assert.equal((await upload('ann', bytes)).status, 422, name);
  assert.equal((await upload('ann', jpeg(), 'image/png')).status, 415);
  assert.equal((await upload(null, jpeg())).status, 401);
});

test('picking a preset or a moderator removing it deletes the upload', async () => {
  const rows = () => db.prepare('SELECT COUNT(*) AS n FROM member_avatars').get().n;
  const { avatar } = await upload('ann', jpeg());
  assert.equal((await call('ann', 'me', 'PATCH', { body: { avatar, bio: 'Hello' } })).member.avatar, avatar);
  assert.equal(rows(), 1);
  await call('ann', 'me', 'PATCH', { body: { avatar: 'mask' } });
  assert.equal(rows(), 0);
  await upload('ann', jpeg());
  await call('mod', 'mod', 'POST', { body: { action: 'avatar', handle: 'ann' } });
  assert.deepEqual([rows(), (await call('ann', 'me', 'GET')).member.avatar], [0, 'preset:belt']);
  assert.equal((await call('bob', 'me', 'PATCH', { body: { avatar: 'upload:somebody-elses-token00' } })).status, 422);
});

const client = () => { const module = { exports: {} }; new Function('module', readFileSync('public/js/forum.js', 'utf8'))(module); return module.exports; };
test('post text can’t smuggle in HTML or script links', () => {
  const { format } = client();
  assert.equal(format('<img src=x onerror=alert(1)>'), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
  assert.doesNotMatch(format('javascript:alert(1) data:text/html,x'), /<a /);
  assert.doesNotMatch(format('https://a.test/"onmouseover="alert(1)'), /"\s*onmouseover/);
  assert.match(format('See https://a.test/x?a=1&b=2.'), /<a href="https:\/\/a\.test\/x\?a=1&amp;b=2" target="_blank" rel="nofollow ugc noopener noreferrer">[^<]+<\/a>\.<\/p>$/);
});
test('quotes and spoilers are formatted, and spoilers start hidden', () => {
  const { format, quoted } = client();
  assert.equal(format('> old\n> words\nMy reply\n\nMore'), '<blockquote>old<br>words</blockquote><p>My reply</p><p>More</p>');
  assert.match(format('Winner: ||Bret||'), /<span hidden>Bret<\/span>/);
  assert.equal(quoted('Ann', '> older\nHello'), '> Ann wrote:\n> Hello\n\n');
});
test('every review has a discussion and the forum pages are built', () => {
  assert.match(readFileSync('dist/matches/index.html', 'utf8'), /href="\/forum\//);
  const match = readdirSync('dist/matches', { withFileTypes: true }).find((d) => d.isDirectory() && /-/.test(d.name) && readFileSync(`dist/matches/${d.name}/index.html`, 'utf8').includes('data-fan-rating'));
  assert.match(readFileSync(`dist/matches/${match.name}/index.html`, 'utf8'), new RegExp(`data-match-thread="${match.name}"`));
  const rooms = JSON.parse(readFileSync('functions/_lib/rooms.json', 'utf8'));
  for (const p of ['', 't/', 'new/', 'mod/', 'rules/', ...rooms.map((r) => `r/${r.id}/`)]) assert.ok(readFileSync(`dist/forum/${p}index.html`, 'utf8').length > 1000, p);
});

/* ---------- the board: ranks, belts, signatures, stats and smilies ---------- */
const board = () => JSON.parse(readFileSync('functions/_lib/board.json', 'utf8'));
/** Gives a member posts straight in the database: fill('ann', 12) or fill('ann', 3, { state: 'hidden' }). */
function fill(who, n, { state = 'ok', created = now(), thread } = {}) {
  const t = thread ?? db.prepare("INSERT INTO forum_threads (room, title, created, last_post) VALUES ('vault', 'Filler', 1, 1) RETURNING id").get().id;
  return Array.from({ length: n }, () => db.prepare("INSERT INTO forum_posts (thread, author, body, state, created) VALUES (?, ?, 'x', ?, ?) RETURNING id").get(t, `id-${who}`, state, created).id);
}
const rankOf = async (who, id) => (await call(null, 'thread', 'GET', { id })).posts.find((p) => p.author?.handle === who).rank;

test('fans climb the ranks by posting, and hidden posts don’t count', async () => {
  const id = await start();
  assert.deepEqual(await rankOf('ann', id), { name: 'Dark Match', stars: 1, posts: 1 });
  fill('ann', 40, { state: 'hidden' });
  assert.equal((await rankOf('ann', id)).name, 'Dark Match');
  fill('ann', 9);
  assert.deepEqual(await rankOf('ann', id), { name: 'Curtain Jerker', stars: 2, posts: 10 });
  fill('ann', 2490);
  assert.equal((await rankOf('ann', id)).name, 'Hall of Famer');
});

test('the owner holds the WRW title and moderators hold the belt they were given', async () => {
  const id = await start('boss');
  await call('mod', 'thread', 'POST', { id, body: { body: 'Hello all' } });
  assert.deepEqual(await rankOf('boss', id), { name: 'WRW Champion', belt: 'wrw', role: 'Founder', posts: 1 });
  assert.deepEqual(await rankOf('mod', id), { name: 'Moderator', role: 'Moderator', posts: 1 });
  db.exec("UPDATE members SET title = 'internet' WHERE handle = 'mod'");
  assert.deepEqual(await rankOf('mod', id), { name: 'WRW Internet Champion', belt: 'internet', role: 'Moderator', posts: 1 });
  db.exec("UPDATE members SET title = 'wrw' WHERE handle = 'mod'");
  assert.equal((await rankOf('mod', id)).belt, undefined, 'only the owner can hold the WRW title');
});

test('nobody can hand themselves a belt, a role or a rank', async () => {
  const id = await start();
  await call('ann', 'me', 'PATCH', { body: { title: 'internet', role: 'admin', bio: 'Hi' } });
  db.exec("UPDATE members SET title = 'internet' WHERE handle = 'ann'");
  assert.deepEqual(await rankOf('ann', id), { name: 'Dark Match', stars: 1, posts: 1 });
  assert.equal(db.prepare("SELECT role FROM members WHERE handle = 'ann'").get().role, 'member');
});

test('last month’s most thanked fan holds the Fan Favorite belt', async () => {
  const id = await start(), d = new Date(), last = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 15) / 1000;
  await call('bob', 'thread', 'POST', { id, body: { body: 'Hello' } });
  assert.equal((await rankOf('ann', id)).belt, undefined);
  const thank = (post, ...who) => who.forEach((w) => db.prepare('INSERT INTO forum_thanks VALUES (?, ?)').run(post, `id-${w}`));
  const [a] = fill('ann', 1, { created: last }), [b] = fill('bob', 1, { created: last }), [m] = fill('mod', 1, { created: last }), [old] = fill('bob', 1, { created: last - 60 * DAY });
  thank(a, 'bob', 'mod'); thank(b, 'ann'); thank(m, 'ann', 'bob', 'boss'); thank(old, 'ann', 'mod', 'boss');
  const ann = await rankOf('ann', id);
  assert.deepEqual([ann.belt, ann.name], ['fan-favorite', 'WRW Fan Favorite Champion']);
  assert.equal((await rankOf('bob', id)).belt, undefined);
});

test('signatures are short, plain and shown under posts', async () => {
  const id = await start();
  assert.equal((await call('ann', 'me', 'PATCH', { body: { signature: 'x'.repeat(161) } })).status, 422);
  const r = await call('ann', 'me', 'PATCH', { body: { signature: '  Ring the\n\u202ebell!  ' } });
  assert.equal(r.member.signature, 'Ring the bell!');
  assert.equal((await call(null, 'thread', 'GET', { id })).posts[0].signature, 'Ring the bell!');
  await call('ann', 'me', 'PATCH', { body: { signature: '' } });
  assert.equal((await call(null, 'thread', 'GET', { id })).posts[0].signature, '');
});

test('removed and deleted posts send no signature or rank', async () => {
  const id = await start(), { post } = await call('bob', 'thread', 'POST', { id, body: { body: 'Bad words' } });
  await call('bob', 'me', 'PATCH', { body: { signature: 'Mine' } });
  for (const act of [() => call('mod', 'post', 'PATCH', { id: post, body: { state: 'hidden' } }), () => call('bob', 'post', 'DELETE', { id: post })]) {
    await act();
    const p = (await call(null, 'thread', 'GET', { id })).posts[1];
    assert.deepEqual([p.signature, p.rank], ['', null]);
  }
});

test('the index shows each room’s last topic and the board’s numbers', async () => {
  const a = await start(), b = await start('bob', { title: 'Newer topic' }), v = await start('bob', { title: 'Old school', room: 'vault' });
  db.exec(`UPDATE forum_threads SET last_post = last_post - 100 + id`);
  const r = await call(null, 'front', 'GET'), room = (id) => r.rooms.find((x) => x.id === id);
  assert.deepEqual([room('main-event').last.id, room('vault').last.id, room('live').last], [b, v, null]);
  assert.equal(room('main-event').last.title, 'Newer topic');
  assert.deepEqual([r.stats.topics, r.stats.posts, r.stats.members], [3, 3, 5]);
  await call('mod', 'thread', 'PATCH', { id: b, body: { hidden: true } });
  assert.equal((await call(null, 'front', 'GET')).rooms[0].last.id, a);
});

test('who’s online names recent members, but only counts private ones', async () => {
  db.exec("UPDATE members SET visibility = 'private' WHERE handle = 'bob'");
  db.exec("UPDATE members SET last_seen = 5 WHERE handle = 'mod'");
  await call('ann', 'front', 'GET'); await call('bob', 'front', 'GET');
  const { stats } = await call(null, 'front', 'GET');
  assert.equal(stats.online, 2);
  assert.deepEqual(stats.names, [{ handle: 'ann', name: 'ann', role: 'member' }]);
});

test('topic views are counted, and unanswered topics can be listed', async () => {
  const id = await start(), quiet = await start('bob', { title: 'Anyone there?' });
  await call('bob', 'thread', 'POST', { id, body: { body: 'A reply' } });
  await call(null, 'thread', 'GET', { id }); await call(null, 'thread', 'GET', { id });
  const list = (query) => call(null, 'threads', 'GET', { query }).then((r) => r.threads);
  assert.equal((await list('?room=main-event')).find((t) => t.id === id).views, 2);
  assert.deepEqual((await list('?view=unanswered')).map((t) => t.id), [quiet]);
  assert.equal((await list('?view=latest')).length, 2);
});

test('smilies become pictures, but not inside links or when they’re made up', () => {
  const { format, signature, SMILIES } = client();
  assert.match(format('What a match :five:'), /<img class="f-smile" src="\/board\/smilies\/five\.svg" alt=":five:"/);
  assert.equal(format('Ends at 10:30: ok :nope: :constructor:'), '<p>Ends at 10:30: ok :nope: :constructor:</p>');
  assert.doesNotMatch(format('https://a.test/:heat:/x'), /<img/);
  assert.deepEqual(SMILIES, board().smilies);
  for (const s of SMILIES) assert.match(readFileSync(`public/board/smilies/${s}.svg`, 'utf8'), /^<svg /, s);
  assert.equal(signature('<b>Hi</b> https://a.test'), '&lt;b&gt;Hi&lt;/b&gt; https://a.test');
});

test('every belt has its pictures and a place on the titles page', () => {
  const page = readFileSync('dist/forum/titles/index.html', 'utf8'), { titles, ranks } = board();
  assert.equal(titles.length, 11);
  for (const t of titles) {
    for (const size of ['', '-small']) assert.ok(readFileSync(`dist/board/belts/${t.slug}${size}.webp`).length > 3000, t.slug);
    assert.ok(page.includes(t.name) && page.includes(`/board/belts/${t.slug}.webp`), t.name);
  }
  for (const r of ranks) assert.ok(page.includes(r.name), r.name);
  for (const p of ['', 't/', 'new/', 'mod/', 'rules/', 'titles/', 'r/vault/']) assert.match(readFileSync(`dist/forum/${p}index.html`, 'utf8'), /data-board-style="blue"/, p);
});
