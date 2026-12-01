'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { CampusError } from '@/lib/campus/errors';
import { listGroup, unlistGroup } from '@/lib/campus/groups-found';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import type { PortalResult } from '@/components/emba/portal-types';

// Listing a group on its organizer's campus (openspec campus-find-my-groups, D3): owners and organizers only, which
// listGroup checks again.
const value = (data: FormData, key: string) => String(data.get(key) ?? '');
async function mutate(run: (principal: NonNullable<Awaited<ReturnType<typeof getPortalPrincipal>>>) => Promise<void>): Promise<PortalResult> {
  const principal = await getPortalPrincipal();
  if (!principal) return { status: 'error', message: 'Sign in to continue.' };
  try {
    await run(principal);
    revalidatePath('/groups');
    return { status: 'success', message: 'Saved.' };
  } catch (error) {
    return { status: 'error', message: error instanceof CampusError ? error.message : 'The listing could not be changed. Check the line and your access.' };
  }
}
export async function listOnCampus(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(principal => listGroup(db(), principal, { orgId: value(data, 'orgId'), loopId: value(data, 'loopId'), about: value(data, 'about') }));
}
export async function unlistFromCampus(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(principal => unlistGroup(db(), principal, { orgId: value(data, 'orgId'), loopId: value(data, 'loopId') }));
}
