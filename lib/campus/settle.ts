// The rule that says who is going on a plan (openspec conditional-intents, design D2, D4). Pure: no database, no clock.

export type Person = { id: string;
  /** The fewest people they would go with, counting themselves (2 to 50). */
  minPeople: number;
  /** The most they would pay, in cents; null for no limit. */
  maxCents: number | null };
export type Arm = 'threshold' | 'open';

const affords = (person: Person, cost: number) => person.maxCents === null || person.maxCents >= cost;

/**
 * The people going, from everyone who answered "I can": the largest set in which every member can afford the plan and
 * has their fewest-people number met by the set's size. Empty when that set has fewer than two people. The set is unique:
 * each step only drops people no subset of what is left could satisfy.
 * In the open arm everyone who can afford it is going, one person included.
 */
export function settle(people: readonly Person[], cost: number, arm: Arm = 'threshold'): Person[] {
  let left = people.filter(person => affords(person, cost));
  if (arm === 'open') return left;
  for (;;) {
    const kept = left.filter(person => person.minPeople <= left.length);
    if (kept.length === left.length) break;
    left = kept;
  }
  return left.length >= 2 ? left : [];
}

/**
 * How many more people answering "I can", at the person's own terms, it would take for them to be going: 0 when they
 * already would be, null when the plan costs more than their limit. Found by adding people who would go with anyone.
 */
export function short(person: Person, people: readonly Person[], cost: number, arm: Arm = 'threshold'): number | null {
  if (!affords(person, cost)) return null;
  const others = people.filter(each => each.id !== person.id);
  for (let more = 0; more <= 50; more++) {
    const extra = Array.from({ length: more }, (_, i) => ({ id: `\u0000more${i}`, minPeople: 2, maxCents: null }));
    if (settle([person, ...others, ...extra], cost, arm).some(each => each.id === person.id)) return more;
  }
  return null;
}
