'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { setMemberHandle } from '@/lib/emba/tags';
import { acceptInvitation, acceptInvitationById, declineInvitation, revokeInvitation } from '@/lib/emba/invitations';
import { addMemberNow } from '@/lib/emba/add-member';
import type { PortalResult } from '@/components/emba/portal-types';
import { applyJoinChoices, joinFields } from '@/lib/people/grants';

const value = (data: FormData, key: string) => String(data.get(key) ?? '');
async function mutate(run: (principal: NonNullable<Awaited<ReturnType<typeof getPortalPrincipal>>>) => Promise<Partial<PortalResult> | void>): Promise<PortalResult> {
  const principal = await getPortalPrincipal();
  if (!principal) return { status: 'error', message: 'Sign in to continue.' };
  try {
    const result = await run(principal);
    revalidatePath('/groups');
    return { status: 'success', message: 'Saved.', ...result };
  } catch {
    return { status: 'error', message: 'This change could not be saved. Check your access and try again.' };
  }
}
export async function saveTagHandle(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  const handle = value(data, 'handle').trim().toLowerCase().replace(/^@/, '');
  return mutate(principal => setMemberHandle(db(), principal, { orgId: value(data, 'orgId'), handle: handle || null }));
}
/** Adds a person to the group at once. They have nothing to accept and are sent nothing. */
export async function addMember(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(async principal => {
    await addMemberNow(db(), principal, { orgId: value(data, 'orgId'), loopId: value(data, 'loopId'), email: value(data, 'email'), name: value(data, 'name'), role: value(data, 'role') as 'member' });
    return { message: 'Added.' };
  });
}
export async function cancelInvite(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(principal => revokeInvitation(db(), principal, value(data, 'id')));
}
export async function acceptInvite(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(async principal => {
    if (!data.has('id')) return acceptInvitation(db(), principal, value(data, 'token'));
    await acceptInvitationById(db(), principal, value(data, 'id'));
    // Accepted from "What this group will see": record exactly the fields the member left ticked (openspec member-control).
    if (data.has('choices')) {
      const { rows: [group] } = await db().query<{ orgId: string; loopId: string }>('select org_id as "orgId",loop_id as "loopId" from emba_invitation where id=$1 and accepted_at is not null', [value(data, 'id')]);
      if (group) await applyJoinChoices(db(), principal.personId, group, joinFields(data));
    }
  });
}
export async function declineInvite(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(principal => declineInvitation(db(), principal, value(data, 'id')));
}
