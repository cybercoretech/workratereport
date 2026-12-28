// POST { topic, name, email, text }: a message from the contact form. Anyone can send one.
// It's saved first, so nothing is lost if an alert or an email fails.
import { fail, json, type Env } from '../_lib/env';
import { line, text } from '../_lib/forum';
import { allow, currentMember, now, sha256 } from '../_lib/members';
import { buzz } from '../_lib/phone';
import topics from '../_lib/topics.json';

/** Finished mail is kept this long. The Privacy page says so. */
const KEEP = 180 * 86400;

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (request.headers.get('origin') !== new URL(request.url).origin) return fail(403, 'Bad origin');
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return fail(415, 'Send JSON');
  let b: Record<string, unknown>;
  try { b = Object(await request.json()); } catch { return fail(400, 'Bad JSON'); }
  // People never see this box. Robots fill it in, and hear that all went well.
  if (b.website) return json({ ok: true }, 201);
  const topic = String(b.topic), name = line(b.name, 1, 80), words = text(b.text), email = String(b.email ?? '').trim();
  if (!Object.hasOwn(topics, topic)) return fail(422, 'Pick what it’s about');
  if (!name) return fail(422, 'Add your name or handle');
  if (email.length > 200 || !/^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/.test(email)) return fail(422, 'That email address doesn’t look right');
  if (!words || words.length < 5) return fail(422, 'Write a few words, up to 5,000 letters');
  const who = await sha256(`contact:${env.SESSION_SECRET}:${request.headers.get('cf-connecting-ip') ?? ''}`);
  if (!(await allow(env, `contact:${who}`, 5, 3600)) || !(await allow(env, 'contact:all', 200, 86400))) return fail(429, 'That’s a lot of messages. Try again in an hour, or use one of the email addresses.');
  const me = await currentMember(env, request);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO site_mail (topic, member, name, email, text, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(topic, me?.id ?? null, name, email, words, now()),
    env.DB.prepare("DELETE FROM site_mail WHERE state = 'done' AND closed < ?1").bind(now() - KEEP),
  ]);
  await (topic === 'mods' ? buzz(env, 'new mail for the mods') : buzz(env, 'new mail for you', true));
  return json({ ok: true }, 201);
};
