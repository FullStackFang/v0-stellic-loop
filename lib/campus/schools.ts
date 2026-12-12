// Which school an email address belongs to (design D21). A subdomain counts: stern.nyu.edu is NYU, baruch.cuny.edu is CUNY.
// No 'server-only': the sign-in card follows the email as it is typed with this same rule.

export function schoolOfEmail<T extends { domains: readonly string[] }>(schools: readonly T[], email: string | null | undefined): T | null {
  const [, domain = ''] = (email ?? '').trim().toLowerCase().split('@');
  if (!domain.includes('.')) return null;
  return schools.find(school => school.domains.some(own => domain === own || domain.endsWith(`.${own}`))) ?? null;
}

/**
 * The campus screen is the front door and the groups site opens for the admin only (design D17). That is how the site
 * runs unless LOOP_FRONT=groups is set, which puts the groups site back in front for everyone.
 */
export const frontIsCampus = () => process.env.LOOP_FRONT !== 'groups';

/**
 * A school can have more than one campus. A campus that is part of a school is named here with its school, by slug.
 * Nobody is placed at a part by their email: a person's own campus is the school's first, and a part is somewhere
 * they may look at and join things (the swap on the map).
 */
const PART_OF: Record<string, string> = { 'cornell-tech': 'cornell', 'weill-cornell': 'cornell' };
/** The school a campus belongs to: its parent, or itself. */
export const schoolOf = (slug: string) => PART_OF[slug] ?? slug;
/** What a campus's ticket says in the swap, for the campuses of a school with more than one. */
export const SWAP_TICKET: Record<string, { title: string; line: string; mark: 'tower' | 'tram' }> = {
  cornell: { title: 'Ithaca', line: 'The hill, Collegetown, downtown', mark: 'tower' },
  'cornell-tech': { title: 'New York', line: 'Cornell Tech and Roosevelt Island', mark: 'tram' },
};

/**
 * The cookie that names the campus this browser was last looking at. The campus screen leaves it
 * (components/campus/looking-at.tsx) and the pages that are not a campus's own read it (lookingAt in session.ts).
 * It lasts until the browser is closed.
 */
export const AT_COOKIE = 'loop-at';
/** The front door, asked to decide for itself: the proxy does not send this one on to the campus last looked at (proxy.ts). A campus page that cannot be shown sends its visitor here. */
export const FRONT_DOOR = '/?door';

/** The campus shown to a signed-in person whose email is at none of the schools (the admin's start): New York, where the pilot runs (founder, 2026-12-10). */
export const DEFAULT_CAMPUS = 'cornell-tech';
/** Where a new person of a school is placed when nothing says which of its campuses is nearer: Cornell's is New York, not Ithaca (founder, 2026-12-10). */
export const FIRST_PART: Record<string, string> = { cornell: 'cornell-tech' };
