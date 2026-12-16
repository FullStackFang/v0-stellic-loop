import { groupHref, treeOrder } from '../emba/group-path';

// Where a person lands after signing in (openspec organizer-hub, design D6). Someone who runs a group starts on that
// group's Home: the one they last opened, while they still run it, else the first in tree order. Everyone else goes
// where they went before. A sign-in link's own destination never reaches here: the form follows it first.

/** The cookie a Home sets so the next sign-in comes back to it. It holds a group's address and nothing else. */
export const LAST_HOME = 'loopd_home';
/** The two places sign-in went before this change. */
export const ELSEWHERE = ['/', '/groups'] as const;

type Runs = { loopId: string; parentLoopId: string | null; orgName: string; namespace: string; slug: string; canStart: boolean };

export function landing(groups: readonly Runs[], last: string | null | undefined, otherwise: string): string {
  // Ordered as a tree first, so a group inside one the person does not run keeps its place.
  const mine = treeOrder([...groups]).filter(group => group.canStart).map(groupHref);
  if (!mine.length) return (ELSEWHERE as readonly string[]).includes(otherwise) ? otherwise : '/';
  return `${last && mine.includes(last) ? last : mine[0]}/home`;
}
