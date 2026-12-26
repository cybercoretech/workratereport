// Links and pictures in posts: how many each rank may add, and what happens to
// the files. A post names its pictures as ![words](pic:<id>). A picture shows to
// everyone only while its post does.
import { fail, type Env } from './env';
import { now, type Member } from './members';
import { level } from './staff';
import BOARD from './board.json';

export const MONTH = 30 * 86400;
const DAYS = 3 * 86400;
/** Uploads nobody posted are cleared after this long. */
const STALE = 2 * 86400;

export const idsIn = (body: string) => [...new Set([...body.matchAll(/!\[[^[\]\n]*\]\(pic:([\w-]{24})\)/g)].map((m) => m[1]))];
export const linksIn = (body: string) => (body.match(/https?:\/\//gi) ?? []).length;

export interface Limits { links: number | null; pictures: number; note: string }
const many = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** What a member may put in one post. `links: null` means no limit. */
export async function limitsOf(env: Env, me: Member): Promise<Limits> {
  if (level(me.role) || me.played_by) return { links: null, pictures: 4, note: '' };
  const t = now(), top = BOARD.ranks[BOARD.ranks.length - 1];
  if (me.media_off_until > t) return { links: 0, pictures: 0, note: `The staff turned off links and pictures for you until ${new Date(me.media_off_until * 1000).toUTCString().slice(5, 16)}.` };
  if (me.media_ok) return { links: top.links, pictures: top.pictures, note: '' };
  const posts = (await env.DB.prepare("SELECT COUNT(*) AS n FROM forum_posts WHERE author = ?1 AND state = 'ok'").bind(me.id).first<{ n: number }>())!.n;
  const fresh = me.created > t - DAYS, at = fresh ? BOARD.ranks[0] : BOARD.ranks.filter((r) => posts >= r.posts).at(-1)!;
  const next = BOARD.ranks.find((r) => r.links > at.links || r.pictures > at.pictures);
  return { links: at.links, pictures: at.pictures, note: next ? `You’ll get ${many(next.links, 'link')}${next.pictures ? ` and ${many(next.pictures, 'picture')}` : ''} per post at ${next.posts} posts${fresh ? ', once your account is three days old' : ''}.` : '' };
}

/** Refuses links or pictures over the limit. What the post already had may stay when it's edited. */
export async function overLimit(env: Env, me: Member, body: string, had = '') {
  const links = linksIn(body), pictures = idsIn(body).length;
  if (links <= linksIn(had) && pictures <= idsIn(had).length) return null;
  const max = await limitsOf(env, me);
  if (max.links !== null && links > Math.max(max.links, linksIn(had))) return fail(422, max.links ? `You can share ${many(max.links, 'link')} per post. ${max.note}`.trim() : max.note);
  if (pictures > Math.max(max.pictures, idsIn(had).length)) return fail(422, max.pictures ? `You can add ${many(max.pictures, 'picture')} per post. ${max.note}`.trim() : max.note);
  return null;
}

/** Checks that the pictures named in a post are its writer's and not used elsewhere. */
export async function readyPictures(env: Env, owner: string | null, body: string, post = 0): Promise<{ no: Response | null; held: boolean }> {
  const ids = idsIn(body);
  if (!ids.length) return { no: null, held: false };
  const { results } = await env.DB.prepare(`SELECT state FROM forum_pictures WHERE id IN (SELECT value FROM json_each(?1)) AND member = ?2 AND (post IS NULL OR post = ?3)`)
    .bind(JSON.stringify(ids), owner ?? '', post).all<{ state: string }>();
  return results.length === ids.length ? { no: null, held: results.some((r) => r.state === 'held') } : { no: fail(422, 'One of the pictures is gone or belongs to another post. Take it out and add it again.'), held: false };
}

async function erase(env: Env, ids: string[]) {
  if (!ids.length) return;
  await env.PICTURES.delete(ids);
  await env.DB.prepare('DELETE FROM forum_pictures WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(ids)).run();
}
/** Ties a saved post to its pictures and deletes the ones it no longer uses. */
export async function keepPictures(env: Env, post: number, owner: string | null, body: string) {
  const ids = JSON.stringify(idsIn(body));
  await env.DB.prepare('UPDATE forum_pictures SET post = ?1 WHERE id IN (SELECT value FROM json_each(?2)) AND member = ?3').bind(post, ids, owner ?? '').run();
  const { results } = await env.DB.prepare('SELECT id FROM forum_pictures WHERE post = ?1 AND id NOT IN (SELECT value FROM json_each(?2))').bind(post, ids).all<{ id: string }>();
  await erase(env, results.map((r) => r.id));
}
export async function clearStale(env: Env) {
  const { results } = await env.DB.prepare('SELECT id FROM forum_pictures WHERE post IS NULL AND created < ?1 LIMIT 20').bind(now() - STALE).all<{ id: string }>();
  await erase(env, results.map((r) => r.id));
}
