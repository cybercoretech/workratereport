// The OTW Heavyweight Title Tournament.
//   GET                                          the bracket; ?desk=1 adds the results only the owner has seen
//   POST { action: 'draw' }                      seeds the field, until the first match is decided
//   POST { action: 'run' | 'write', round, spot }   decides a match, or asks for another story about it
//   POST { action: 'post', round, spot, story }  puts the result up. The owner can change the words, never the winner.
import T from '../../src/data/otw-tournament.json';
import { fail, json, type Env } from '../_lib/env';
import { text, writer } from '../_lib/forum';
import { currentMember } from '../_lib/members';
import { mentions } from '../_lib/outlaws';
import { staffOnly } from '../_lib/staff';
import { bracket, draw, post, readStory, rewrite, run } from '../_lib/tournament';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const desk = new URL(request.url).searchParams.has('desk'), no = desk ? staffOnly(await currentMember(env, request), 3) : null;
  return no ?? json({ ok: true, ...(await bracket(env, desk)) });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const w = await writer(env, request);
  if (w instanceof Response) return w;
  const { me, body } = w, no = staffOnly(me, 3);
  if (no) return no;
  if (body.action === 'draw') return (await draw(env, me)) ? json({ ok: true }) : fail(409, 'A match has been decided, so the draw is final');
  const { action, round, spot } = body;
  if (!Number.isInteger(round) || !Number.isInteger(spot) || (round as number) < 1 || (round as number) > T.rounds.length || (spot as number) < 0 || (spot as number) >= 16 >> (round as number)) return fail(422, 'Pick a match');
  const r = round as number, s = spot as number;
  if (action === 'run' || action === 'write') {
    const match = action === 'run' ? await run(env, request, me, r, s) : await rewrite(env, request, r, s);
    return match ? json({ ok: true, match }) : fail(409, action === 'run' ? 'That match isn’t ready, or it’s already been decided' : 'That result is already posted');
  }
  if (action !== 'post') return fail(422, 'Unknown action');
  const story = readStory(text(body.story, 5000));
  if (!story) return fail(422, 'The story needs 20 to 900 letters');
  const real = await mentions(env, request, story);
  if (real) return fail(422, `${real} is a real wrestler. Everybody in Outlaw Territory is made up.`);
  return (await post(env, me, r, s, story)) ? json({ ok: true }) : fail(409, 'That result is already posted, or the match hasn’t been decided');
};
