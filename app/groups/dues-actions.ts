'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { CampusError } from '@/lib/campus/errors';
import { endRound, markPaid, saidSent, setDues, undoPaid } from '@/lib/dues/dues';
import { remindUnpaid } from '@/lib/dues/remind';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import type { PortalResult } from '@/components/emba/portal-types';

// A group's dues (openspec group-dues). Every step is taken by a signed-in person on the site; each function in
// lib/dues checks again who may take it.
type Signed = NonNullable<Awaited<ReturnType<typeof getPortalPrincipal>>>;
const value = (data: FormData, key: string) => String(data.get(key) ?? '');
const scope = (data: FormData) => ({ orgId: value(data, 'orgId'), loopId: value(data, 'loopId') });
async function mutate(run: (principal: Signed) => Promise<void>, said = 'Saved.'): Promise<PortalResult> {
  const principal = await getPortalPrincipal();
  if (!principal) return { status: 'error', message: 'Sign in to continue.' };
  try {
    await run(principal);
    revalidatePath('/groups');
    return { status: 'success', message: said };
  } catch (error) {
    return { status: 'error', message: error instanceof CampusError ? error.message : 'That could not be saved. Check what you entered and your access.' };
  }
}

export async function saveDues(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(principal => setDues(db(), principal, { ...scope(data), round: value(data, 'round'), amount: value(data, 'amount'), covers: value(data, 'covers'), feeOn: value(data, 'feeOn'), venmo: value(data, 'venmo'), manual: value(data, 'manual') === 'true' }));
}
export async function endDuesRound(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(principal => endRound(db(), principal, scope(data)), 'The round is ended.');
}
export async function sentOnVenmo(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(principal => saidSent(db(), principal, scope(data)), 'Noted.');
}
export async function markDuesPaid(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(principal => markPaid(db(), principal, { ...scope(data), personId: value(data, 'personId'), way: value(data, 'way') }));
}
export async function undoDuesPaid(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(principal => undoPaid(db(), principal, { ...scope(data), personId: value(data, 'personId') }));
}
export async function remindDues(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  let reminded = 0;
  const result = await mutate(async principal => { reminded = (await remindUnpaid(db(), principal, scope(data))).reminded; });
  return result.status === 'success' ? { ...result, message: `Loopd is reminding ${reminded} ${reminded === 1 ? 'member' : 'members'}.` } : result;
}
