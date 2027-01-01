// The real forum and staff API on the real migrations, with an in-memory SQLite
// database standing in for D1. No network and no Google.
import { beforeEach } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';

export const SITE = 'https://site.test';
const load = async (file) => {
  const out = await build({ entryPoints: [`functions/${file}`], bundle: true, format: 'esm', platform: 'neutral', mainFields: ['browser', 'module', 'main'], write: false, logLevel: 'error' });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
};
const names = { shows: 'api/shows', tournament: 'api/tournament', bank: 'api/bank', contracts: 'api/contracts', clock: 'api/clock', five: 'api/staff/five', outlaw: 'api/outlaw', wantedPage: 'outlaw/wanted/[[path]]', me: 'api/me', early: 'early/[[path]]', membership: 'api/membership', stripe: 'api/stripe', supporters: 'api/supporters', dream: 'api/dream', pickem: 'api/pickem', ratings: 'api/ratings/[match]', darkstar: 'api/ratings/index', switch: 'api/staff/switch', google: 'api/auth/google', tryout: 'api/tryout', tryouts: 'api/staff/tryouts', crew: 'api/team', help: 'api/help', forumMap: 'sitemap-forum.xml', pictures: 'api/forum/pictures', pic: 'media/pic/[token]', front: 'api/forum/index', rooms: 'api/forum/rooms', threads: 'api/forum/threads', thread: 'api/forum/thread/[id]', match: 'api/forum/match/[id]', post: 'api/forum/post/[id]', report: 'api/forum/report', titles: 'api/forum/titles', mod: 'api/forum/mod', contact: 'api/contact', mail: 'api/staff/mail', avatar: 'api/avatar', picture: 'media/avatar/[token]', me: 'api/me', notices: 'api/forum/notices', staff: 'api/staff/index', team: 'api/staff/team', control: 'api/staff/control', page: 'api/profile', find: 'api/staff/find', watch: 'api/staff/watch', alerts: 'api/staff/alerts', log: 'api/staff/log', member: 'api/members/[handle]', callback: 'api/auth/callback' };
const api = Object.fromEntries(await Promise.all(Object.entries(names).map(async ([k, f]) => [k, await load(`${f}.ts`)])));

class Statement {
  constructor(db, sql, args = []) { Object.assign(this, { db, sql, args }); }
  bind(...args) { return new Statement(this.db, this.sql, args); }
  // D1 stores true and false as 1 and 0; older Node versions refuse them.
  rows() { return this.db.prepare(this.sql).all(...this.args.map((a) => (typeof a === 'boolean' ? Number(a) : a))); }
  async all() { return { results: this.rows() }; }
  async first() { return this.rows()[0] ?? null; }
  async run() { return { results: this.rows() }; }
}
/** The safety model: says "safe" unless a test sets ai.say to an answer, a function of the text, or an Error. */
export const ai = { say: 'safe', look: 'OK', asked: [], vector: null, matched: [] };
/** Who can be in a dream match bracket: 30 a side, one of them on both. */
export const pool = [...Array.from({ length: 30 }, (_, i) => ({ id: `new-${i}`, name: `New ${i}`, sides: ['modern'], draw: i < 29 })), ...Array.from({ length: 30 }, (_, i) => ({ id: `old-${i}`, name: `Old ${i}`, sides: ['classic'], draw: true })), { id: 'both', name: 'Both', sides: ['modern', 'classic'], draw: true }];
/** The matches and faces a member can put on their own page. */
export const shelf = { matches: Object.fromEntries(['m1', 'm2', 'm3', 'm4', 'm5', 'm6'].map((id) => [id, { title: `Match ${id}`, event: 'A show', pics: [] }])), faces: { flair: 'Ric Flair', steamboat: 'Ricky Steamboat', sting: 'Sting', bret: 'Bret Hart', owen: 'Owen Hart' } };
/** The pick'em cards. Tests move `closes` to ring the bell. */
export const cards = [];
const CARD = (id, name, date) => ({ id, name, promotion: 'AEW', date, place: 'Somewhere', closes: '', main: 'Ann vs. Bo', source: 'https://x.test/', matches: [
  { id: 'world', title: 'World title', sides: [{ id: 'ann', name: 'Ann', champ: true }, { id: 'bo', name: 'Bo' }] }, { id: 'tag', title: 'Tag match', sides: [{ id: 'cy', name: 'Cy' }, { id: 'di', name: 'Di' }, { id: 'ed', name: 'Ed' }] }, { id: 'opener', title: 'Opener', sides: [{ id: 'flo', name: 'Flo' }, { id: 'gus', name: 'Gus' }] }] });
/** The picture store. */
export const bucket = new Map();
/** Work a page left running after it answered (Cloudflare's waitUntil). */
export const later = [];
export let db, env;
export const DAY = 86400, now = () => Math.floor(Date.now() / 1000);
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  for (const f of readdirSync('migrations').sort()) db.exec(readFileSync(`migrations/${f}`, 'utf8'));
  ai.say = 'safe'; ai.look = 'OK'; ai.asked = []; ai.vector = null; ai.matched = []; bucket.clear(); later.length = 0;
  cards.splice(0, 9, CARD('one', 'Show One', '2027-01-04'), CARD('two', 'Show Two', '2027-02-07'), CARD('spring', 'Spring Show', '2027-04-10'));
  cards.forEach((c, i) => { c.closes = new Date((now() + (i + 1) * DAY) * 1000).toISOString(); });
  env = {
    AI: { run: async (model, { messages, text: words }) => {
      if (words) { ai.matched.push({ model, words }); if (ai.vector instanceof Error) throw ai.vector; return { data: [ai.vector] }; }
      if (messages.some((m) => Array.isArray(m.content))) { if (ai.look instanceof Error) throw ai.look; return { choices: [{ message: { content: ai.look } }] }; }
      const text = messages.map((m) => m.content).join('\n');
      ai.asked.push({ model, text });
      const say = typeof ai.say === 'function' ? ai.say(text) : ai.say;
      if (say instanceof Error) throw say;
      return { response: typeof say === 'string' ? `\n\n${say}` : say };
    } },
    WEEK: { opens: '2000-01-01T00:00:00Z', closes: '2000-01-02T00:00:00Z' }, // opening week is over, whatever today is
    SESSION_SECRET: 'test-secret',
    PICTURES: { put: async (k, v) => { bucket.set(k, new Uint8Array(v)); }, get: async (k) => (bucket.has(k) ? { body: bucket.get(k) } : null), delete: async (k) => { for (const x of [k].flat()) bucket.delete(x); } },
    DB: { prepare: (sql) => new Statement(db, sql), batch: async (list) => { db.exec('BEGIN'); try { const r = list.map((s) => ({ results: s.rows() })); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } },
    ASSETS: { fetch: async (u) => String(u).endsWith('/dream.json') ? Response.json(pool) : String(u).endsWith('/profile.json') ? Response.json(shelf) : String(u).endsWith('/pickem.json') ? Response.json(cards) : String(u).endsWith('/outlaw/wanted/') ? new Response(readFileSync('dist/outlaw/wanted/index.html', 'utf8'), { headers: { 'content-type': 'text/html' } }) : Response.json({ wrestlers: ['"Macho Man" Randy Savage', 'Sting', 'Big Show'].map((name) => ({ name })), matches: [{ id: 'flair-steamboat', data: { title: 'Ric Flair vs. Ricky Steamboat', event: 'WrestleWar' } }] }) },
  };
  hold(false); // most tests are about something else; control.test.mjs turns it on
  join('ann'); join('bob'); join('mod', 'moderator'); join('deputy', 'supermod'); join('boss', 'admin'); join('newbie', 'member', 60);
});
/** Adds a member with a live session. Staff start with their tools unlocked; see lock(). */
export function join(handle, role = 'member', age = 30 * DAY) {
  db.prepare('INSERT INTO members (id, google_sub, email, handle, role, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?)').run(`id-${handle}`, `sub-${handle}`, `${handle}@private.test`, handle, role, now() - age, now());
  db.prepare('INSERT INTO member_sessions (token_hash, member, created, expires, staff_until) VALUES (?, ?, ?, ?, ?)').run(createHash('sha256').update(`token-${handle}`).digest('base64url'), `id-${handle}`, now(), now() + DAY, role === 'member' ? 0 : now() + 3600);
}
/** Whether a new member's first post waits for the staff. */
export const hold = (on) => db.prepare("INSERT INTO site_switches (name, is_on, updated) VALUES ('hold_first', ?1, 0) ON CONFLICT(name) DO UPDATE SET is_on = ?1").run(Number(on));
/** Staff who signed in with Google but haven't passed the second step. */
export const lock = (handle) => db.prepare('UPDATE member_sessions SET staff_until = 0 WHERE member = ?').run(`id-${handle}`);
/** call('ann', 'thread', 'POST', { id: 1, body: {…} }) → { status, …json } */
export async function call(who, route, method, { id, query = '', path = '/x', params, body, origin = SITE, type = 'application/json', raw, cookie, headers: extra } = {}) {
  const headers = { ...((who || cookie) && { cookie: cookie ?? `wr_member=token-${who}` }), ...(method !== 'GET' && { origin, 'content-type': type }), ...extra };
  const request = new Request(`${SITE}${path}${query}`, { method, headers, body: method === 'GET' ? undefined : raw ?? JSON.stringify(body ?? {}) });
  const res = await api[route][`onRequest${method[0]}${method.slice(1).toLowerCase()}`]({ request, env, waitUntil: (job) => { later.push(job); }, params: params ?? { match: String(id), id: String(id), token: String(id), handle: String(id) } });
  if (!(res.headers.get('content-type') ?? '').includes('json')) return { status: res.status, headers: res.headers, bytes: new Uint8Array(await res.arrayBuffer()) };
  return { status: res.status, ...(await res.json()) };
}
export const start = async (who = 'ann', extra = {}) => (await call(who, 'threads', 'POST', { body: { room: 'main-event', title: 'Best opener ever?', body: 'Mine is Bret and Owen.', ...extra } })).id;
