// Every belt's champions, oldest first, with this month's contenders and the record book:
// { belts: { <slug>: [reign, …] }, contenders: { <slug>: [contender, …] }, records: { <record>: [line, …] } }.
import { json, type Env } from '../../_lib/env';
import { champions, contenders, keepBelts, records, reigns } from '../../_lib/belts';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  await champions(env); // settles the month if this is its first visit
  await keepBelts(env);
  const belts: Record<string, Omit<Awaited<ReturnType<typeof reigns>>[number], 'belt'>[]> = {};
  const [all, race, book] = await Promise.all([reigns(env), contenders(env), records(env)]);
  for (const { belt, ...r } of all) (belts[belt] ??= []).push(r);
  return json({ ok: true, belts, contenders: race, records: book });
};
