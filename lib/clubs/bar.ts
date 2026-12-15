import { cookies } from 'next/headers';
import { db } from '@/lib/db';
import type { BarClub, BarClubItem } from '@/components/campus/club';
import { CLUB_COOKIE, myClubs, shortName, type Club } from './official';
import { report } from '@/lib/errors/logged';

/** Where a club's pill leads: its Games page. */
export const gamesHref = (namespace: string) => `/groups/${namespace}/games`;

/** The bar's pill from a person's clubs, the one opened last first: null with no club. */
export function toBarClub(clubs: Club[]): BarClub | null {
  const item = (club: Club): BarClubItem => ({ name: club.name, short: shortName(club.name), href: gamesHref(club.namespace), picture: club.picture });
  return clubs.length ? { ...item(clubs[0]), more: clubs.slice(1).map(item) } : null;
}

/** The club pill for the signed-in person's bar (openspec official-club D5). A failure here must not take the page down: no pill. */
export async function barClub(personId: string | null | undefined): Promise<BarClub | null> {
  if (!personId) return null;
  try {
    const last = (await cookies()).get(CLUB_COOKIE)?.value ?? null;
    return toBarClub(await myClubs(db(), personId, last));
  } catch (error) { report('bar club', error); return null; }
}
