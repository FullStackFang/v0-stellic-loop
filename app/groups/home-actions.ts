'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { CampusError } from '@/lib/campus/errors';
import { askPro } from '@/lib/home/pro';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import type { PortalResult } from '@/components/emba/portal-types';

// A group's Home (openspec organizer-home). "Get Pro" takes no payment: it puts the person on the list (design D7).
export async function getPro(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  const principal = await getPortalPrincipal();
  if (!principal) return { status: 'error', message: 'Sign in to continue.' };
  try {
    await askPro(db(), principal, { orgId: String(data.get('orgId') ?? ''), loopId: String(data.get('loopId') ?? '') });
    revalidatePath('/groups');
    return { status: 'success', message: "You're on the list. We'll tell you when Pro opens." };
  } catch (error) {
    return { status: 'error', message: error instanceof CampusError ? error.message : 'That could not be saved. Try again.' };
  }
}
