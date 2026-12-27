// The owner's switches for the whole site, set on the control page.
import type { Env } from './env';

/** Where each switch starts until the owner touches it. */
export const STARTS = { hold_first: true, posting: true, signups: true };
export type Switch = keyof typeof STARTS;
export async function switches(env: Env): Promise<Record<Switch, boolean>> {
  const { results } = await env.DB.prepare('SELECT name, is_on FROM site_switches').all<{ name: string; is_on: number }>();
  return { ...STARTS, ...Object.fromEntries(results.filter((r) => Object.hasOwn(STARTS, r.name)).map((r) => [r.name, Boolean(r.is_on)])) };
}
