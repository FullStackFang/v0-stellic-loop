// "I'm in if…" (openspec tool-members). The shape of a member's conditions (design D1) and the one count rule
// everyone sees the same way (design D3). Pure: no database, no clock. Nothing here returns what a member typed.

import { z } from 'zod';

/** A member's conditions on their yes. The first four are checked; max_people, not_with and other are kept and flagged, never solved. */
export type Conditions = {
  /** Counted once at least this many are counted, them included. */
  min_people?: number;
  /** Most they will pay, in dollars. */
  max_cost?: number;
  /** A member of the same group who must be counted too. */
  with_person?: string;
  /** The session must start inside this range. */
  window?: { from: string; to: string };
  max_people?: number;
  not_with?: string;
  other?: string;
};
export const CHECKED = ['min_people', 'max_cost', 'with_person', 'window'] as const;
export const FLAGGED = ['max_people', 'not_with', 'other'] as const;

const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const stamp = z.string().refine(value => !Number.isNaN(Date.parse(value)), 'a time');
/** Conditions as stored and as accepted from a member, a reader or an assistant. Unknown keys are dropped. */
export const conditionsSchema = z.object({
  min_people: z.number().int().min(2).max(50).optional(),
  max_cost: z.number().min(0).max(100000).optional(),
  with_person: uuid.optional(),
  window: z.object({ from: stamp, to: stamp }).refine(w => Date.parse(w.from) <= Date.parse(w.to), 'from before to').optional(),
  max_people: z.number().int().min(1).max(10000).optional(),
  not_with: uuid.optional(),
  other: z.string().trim().min(1).max(200).optional(),
});

/** True when there is nothing to hold: a plain yes. */
export const plain = (c: Conditions | null | undefined) => !c || Object.values(c).every(value => value === undefined);

/** One yes to a headcount: the member, and the conditions they confirmed (null for a plain yes). */
export type Yes = { person: string; conditions: Conditions | null };
/** What is known about the ask the conditions are checked against. Unknown facts cannot fail a condition: they flag it. */
export type Facts = { cost?: number | null; startsAt?: string | null };
export type Settled = {
  /** Who is counted, in the order given. */
  counted: string[];
  /** Who said yes but is not counted, because a checked condition fails for the people left. */
  dropped: string[];
  /** Who has a condition Loopd cannot check: a kind it does not solve, or a fact the ask does not have. Still counted if nothing else fails. */
  unresolved: string[];
};

/** Whether one member's checked conditions hold for this set of counted people. */
function holds(c: Conditions, set: ReadonlySet<string>, facts: Facts): boolean {
  if (c.min_people !== undefined && set.size < c.min_people) return false;
  if (c.with_person !== undefined && !set.has(c.with_person)) return false;
  if (c.max_cost !== undefined && facts.cost != null && facts.cost > c.max_cost) return false;
  if (c.window && facts.startsAt) {
    const at = Date.parse(facts.startsAt);
    if (at < Date.parse(c.window.from) || at > Date.parse(c.window.to)) return false;
  }
  return true;
}

/** Whether a member's conditions need a person to look at them: a kind never solved, or a checked kind the ask has no fact for. */
function needsYou(c: Conditions, facts: Facts): boolean {
  return FLAGGED.some(key => c[key] !== undefined) || (c.max_cost !== undefined && facts.cost == null) || (c.window !== undefined && !facts.startsAt);
}

/**
 * Drop and repeat (design D3): start with every yes, take out each member whose checked conditions fail for those
 * left, and repeat until nobody drops. One member leaving can drop others in turn.
 */
export function settle(yeses: readonly Yes[], facts: Facts = {}): Settled {
  let set = new Set(yeses.map(yes => yes.person));
  for (;;) {
    const next = new Set(yeses.filter(yes => set.has(yes.person) && (!yes.conditions || holds(yes.conditions, set, facts))).map(yes => yes.person));
    if (next.size === set.size) break;
    set = next;
  }
  return {
    counted: yeses.filter(yes => set.has(yes.person)).map(yes => yes.person),
    dropped: yeses.filter(yes => !set.has(yes.person)).map(yes => yes.person),
    unresolved: yeses.filter(yes => yes.conditions && needsYou(yes.conditions, facts)).map(yes => yes.person),
  };
}

const people = (count: number) => `${count} ${count === 1 ? 'person' : 'people'}`;
const needs = (count: number) => (count === 1 ? 'needs' : 'need');

/**
 * What an organizer sees about the conditions on an ask (design D4): totals only, never whose and never the words.
 * One line for each fewest number asked for, one for named members, one for the conditions that need a person.
 */
export function conditionTotals(yeses: readonly Yes[], facts: Facts = {}): string[] {
  const held = yeses.filter(yes => !plain(yes.conditions));
  const byLeast = new Map<number, number>();
  for (const yes of held) if (yes.conditions!.min_people !== undefined) byLeast.set(yes.conditions!.min_people, (byLeast.get(yes.conditions!.min_people) ?? 0) + 1);
  const named = held.filter(yes => yes.conditions!.with_person !== undefined).length;
  const flagged = held.filter(yes => needsYou(yes.conditions!, facts)).length;
  return [
    ...[...byLeast].sort((a, b) => b[0] - a[0]).map(([least, count]) => `${people(count)} ${needs(count)} at least ${least}`),
    ...(named ? [`${people(named)} ${needs(named)} a named member there`] : []),
    ...(flagged ? [`${flagged} ${flagged === 1 ? 'condition needs' : 'conditions need'} you`] : []),
  ];
}

/**
 * What a member is told about their own yes. `names` gives the name of a member they named, for their own screen only.
 * Counted, or the first condition that keeps them out.
 */
export function standing(person: string, yeses: readonly Yes[], result: Settled, names: (id: string) => string, facts: Facts = {}): { counted: boolean; line: string } {
  const own = yeses.find(yes => yes.person === person);
  if (!own) return { counted: false, line: '' };
  if (result.counted.includes(person)) {
    const least = own.conditions?.min_people;
    return { counted: true, line: least ? `You're in. ${result.counted.length} are in, so your "at least ${least}" holds.` : "You're in." };
  }
  const c = own.conditions ?? {};
  if (c.with_person !== undefined && !result.counted.includes(c.with_person)) return { counted: false, line: `Counted once ${names(c.with_person)} is in.` };
  if (c.max_cost !== undefined && facts.cost != null && facts.cost > c.max_cost) return { counted: false, line: `Not counted: it costs more than $${c.max_cost}.` };
  if (c.window && facts.startsAt) return { counted: false, line: 'Not counted: the time is outside yours.' };
  return { counted: false, line: `Counted once ${c.min_people ?? 2} are in.` };
}
