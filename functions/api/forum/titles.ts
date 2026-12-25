// Every belt's champions, oldest first: { belts: { <slug>: [reign, …] } }.
import { json, type Env } from '../../_lib/env';
import { champions, keepBelts, reigns } from '../../_lib/belts';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  await champions(env); // settles the month if this is its first visit
  await keepBelts(env);
  const belts: Record<string, Omit<Awaited<ReturnType<typeof reigns>>[number], 'belt'>[]> = {};
  for (const { belt, ...r } of await reigns(env)) (belts[belt] ??= []).push(r);
  return json({ ok: true, belts });
};
