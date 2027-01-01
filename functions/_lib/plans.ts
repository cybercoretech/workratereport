// A member's game plan for the week: how they fight, how they behave and who they want. It nudges the odds and never decides a match.
import S from '../../src/data/otw-shows.json';
import type { Nudge } from './match';

const P = S.plans;
export interface Plan { approach: string; attitude: string; rival?: boolean }
type Choice = { name: string; note: string; beats?: string };
export const APPROACH = P.approach as Record<string, Choice>, ATTITUDE = P.attitude as Record<string, Choice>;
const over = (list: Record<string, Choice>, a: string, b: string) => Number(list[a].beats === b) - Number(list[b].beats === a);
/** What two plans do to the first side's odds. `rival` means they're facing the one they asked for. No plan is no help to either side. */
export function nudge(a: Plan | null, b: Plan | null): Nudge {
  const met = a && b ? P.edge * (over(APPROACH, a.approach, b.approach) + over(ATTITUDE, a.attitude, b.attitude)) : 0;
  return { add: met + P.rival * (Number(Boolean(a?.rival)) - Number(Boolean(b?.rival))), scale: [a, b].some((p) => p?.attitude === 'broke') ? P.broke : 1 };
}
