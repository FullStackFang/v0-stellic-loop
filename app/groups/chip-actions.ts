'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { CampusError } from '@/lib/campus/errors';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { payApi } from '@/lib/pay/api';
import { hideChip, refundChip, setChipIn, stopChip } from '@/lib/chip/chip';
import type { PortalResult } from '@/components/emba/portal-types';

// What an owner or organizer does to the group's Chip in, from the Money page (openspec chip-in). lib/chip checks
// again who may do it.
type Signed = NonNullable<Awaited<ReturnType<typeof getPortalPrincipal>>>;
const value = (data: FormData, key: string) => String(data.get(key) ?? '');
const scope = (data: FormData) => ({ orgId: value(data, 'orgId'), loopId: value(data, 'loopId') });
const cents = (dollars: string) => Math.round(Number(dollars.replace(/[$,\s]/g, '')) * 100);

async function mutate(run: (principal: Signed) => Promise<void>, said: string): Promise<PortalResult> {
  const principal = await getPortalPrincipal();
  if (!principal) return { status: 'error', message: 'Sign in to continue.' };
  try { await run(principal); revalidatePath('/groups'); revalidatePath('/chip'); return { status: 'success', message: said }; } catch (error) {
    if (!(error instanceof CampusError)) console.error('chip in', error);
    return { status: 'error', message: error instanceof CampusError ? error.message : 'That did not save. Try again in a moment.' };
  }
}

export async function saveChipIn(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  const on = value(data, 'on') === 'true';
  return mutate(principal => setChipIn(db(), principal, { ...scope(data), on, line: value(data, 'line'), presets: value(data, 'presets').split(',').map(cents),
    goalCount: value(data, 'goalCount'), goalLine: value(data, 'goalLine') }, payApi()), on ? 'The giving page is on.' : 'The giving page is off.');
}
export async function hideChipGift(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  const hidden = value(data, 'hidden') === 'true';
  return mutate(principal => hideChip(db(), principal, { ...scope(data), chipId: value(data, 'chipId'), hidden }), hidden ? 'Hidden from the page.' : 'Back on the page.');
}
export async function refundChipGift(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(principal => refundChip(db(), principal, { ...scope(data), chipId: value(data, 'chipId') }, payApi()), 'Refunded. It reaches their card in a few days.');
}
export async function stopChipGift(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(principal => stopChip(db(), principal, { ...scope(data), subId: value(data, 'subId') }, payApi()), 'Stopped. Nothing more is taken.');
}
