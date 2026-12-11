'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { clubAt, joinClub } from '@/lib/clubs/official';

/**
 * "Join the club" (openspec official-club D3): a placed classmate becomes a member at once, with no organizer's yes.
 * `namespace` is bound by the page. Says why when it is refused; on success the page is drawn again, now open.
 */
export async function joinClubAction(namespace: string): Promise<string | null> {
  const principal = await getPortalPrincipal();
  if (!principal) return 'Sign in first.';
  const club = await clubAt(db(), namespace);
  if (!club) return 'This group is not an official club.';
  try { await joinClub(db(), principal, club); }
  catch (error) { return error instanceof Error ? error.message.slice(0, 200) : 'Not joined. Try again.'; }
  revalidatePath('/groups', 'layout');
  return null;
}
