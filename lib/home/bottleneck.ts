// The one thing most holding an open ask up (openspec organizer-hub, design D3): the first of these that holds.
// Counts only: nothing here can name a member. The yes count is given, not counted here, so tool-members can swap
// in its drop-and-repeat count without touching this (design D4).

export type AskCounts = {
  /** The ask needs someone to host, and whether anyone has offered. */
  needsHost: boolean; hasHost: boolean;
  /** The fewest number, or null when the ask has none. */
  threshold: number | null;
  yes: number;
  /** Maybes that stop counting within the next 24 hours. */
  maybesLapsingSoon: number;
  /** Members the ask is put to who have not answered. */
  waiting: number;
};
export type Bottleneck = { kind: 'host' | 'short' | 'lapse' | 'waiting' | 'ready'; line: string };

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function bottleneck(c: AskCounts): Bottleneck {
  if (c.needsHost && !c.hasHost) return { kind: 'host', line: 'Needs a host' };
  if (c.threshold !== null && c.yes < c.threshold) return { kind: 'short', line: `${c.threshold - c.yes} short of ${c.threshold}` };
  if (c.maybesLapsingSoon > 0) return { kind: 'lapse', line: `${plural(c.maybesLapsingSoon, 'maybe lapses', 'maybes lapse')} tomorrow` };
  if (c.waiting > 0) return { kind: 'waiting', line: `Waiting on ${plural(c.waiting, 'person', 'people')}` };
  return { kind: 'ready', line: 'Ready' };
}
