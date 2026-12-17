'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { clubAt, joinClub } from '@/lib/clubs/official';
import { applyJoinChoices, joinFields, joinPreview, type JoinPreview } from '@/lib/people/grants';

/**
 * "Join the club" (openspec official-club D3): a placed classmate becomes a member at once, with no organizer's yes.
 * `namespace` is bound by the page. Says why when it is refused; on success the page is drawn again, now open.
 */
export async function joinClubAction(namespace: string, _said?: string | null, data?: FormData): Promise<string | null> {
  const principal = await getPortalPrincipal();
  if (!principal) return 'Sign in first.';
  const club = await clubAt(db(), namespace);
  if (!club) return 'This group is not an official club.';
  try {
    const joined = await joinClub(db(), principal, club);
    // Joined from "What this group will see": record exactly the fields left ticked (openspec member-control).
    if (joined === 'joined' && data?.has('choices')) await applyJoinChoices(db(), principal.personId, club, joinFields(data));
  }
  catch (error) { return error instanceof Error ? error.message.slice(0, 200) : 'Not joined. Try again.'; }
  revalidatePath('/groups', 'layout');
  return null;
}

/** What the club will see of the signed-in classmate, shown before they join. Null when signed out or not a club. */
export async function clubPreviewAction(namespace: string): Promise<JoinPreview | null> {
  const principal = await getPortalPrincipal();
  const club = principal && await clubAt(db(), namespace);
  return club && principal ? joinPreview(db(), principal, club) : null;
}
