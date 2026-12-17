import { groupHref, treeOrder } from '../emba/group-path';

// Where a person lands after signing in (openspec after-sign-in, design D1; organizer-hub, design D6). First that
// applies: came from "Start your group" → the start page; runs a group → that group's Home (the one they last opened,
// while they still run it, else the first in tree order); in exactly one group → that group; in several → their
// groups; placed by the front door (a campus, the admin, a club's class list) → where they went before; else their
// groups, which say they are not in one yet. A sign-in link's own destination never reaches here: the form follows it first.

/** The cookie a Home sets so the next sign-in comes back to it. It holds a group's address and nothing else. */
export const LAST_HOME = 'loopd_home';
/** The cookie the side panel's switcher sets: the address of the group it showed last, shown again on a page that is no group's. */
export const PANEL_GROUP = 'loopd_panel';
/** The two places sign-in went before this change. */
export const ELSEWHERE = ['/', '/groups'] as const;
/** The one value of `then` the sign-in pages carry: the person pressed "Start your group". */
export const START = 'start';

type Runs = { loopId: string; parentLoopId: string | null; orgName: string; namespace: string; slug: string; canStart: boolean };
/** What else decides the landing: whether they came to start a group, and whether the front door has a place for them. */
export type After = { start?: boolean; placed: boolean };

export function landing(groups: readonly Runs[], last: string | null | undefined, otherwise: string, after: After): string {
  if (after.start) return '/groups/new';
  // Ordered as a tree first, so a group inside one the person does not run keeps its place.
  const tree = treeOrder([...groups]);
  const mine = tree.filter(group => group.canStart).map(groupHref);
  if (mine.length) return `${last && mine.includes(last) ? last : mine[0]}/home`;
  // A group inside another is reached from its top, so only the tops count.
  const tops = tree.filter(group => !group.parentLoopId);
  if (tops.length === 1) return `${groupHref(tops[0])}/team`;
  if (tops.length > 1) return '/groups';
  if (after.placed) return (ELSEWHERE as readonly string[]).includes(otherwise) ? otherwise : '/';
  return '/groups';
}

/**
 * The groups page's order (openspec after-sign-in): each top-level group with what is inside it, those where anything
 * waits on the person first, else as they were. `waits` counts, per group, what waits on them there.
 */
export function waitingFirst<T extends { loopId: string; parentLoopId: string | null }>(tree: readonly T[], waits: ReadonlyMap<string, number>): T[] {
  const blocks: T[][] = [];
  for (const group of tree) if (!group.parentLoopId || !blocks.length) blocks.push([group]); else blocks[blocks.length - 1].push(group);
  const waiting = (block: T[]) => block.some(group => (waits.get(group.loopId) ?? 0) > 0);
  return [...blocks.filter(waiting), ...blocks.filter(block => !waiting(block))].flat();
}
