'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { appUrl } from '@/lib/url';
import { CampusError } from '@/lib/campus/errors';
import { payApi } from '@/lib/pay/api';
import { chipThanks, startChip, stopByToken, type Started, type Thanks } from '@/lib/chip/chip';

// The presses of a group's open Chip in page (openspec chip-in). No sign-in: lib/chip believes nothing sent here
// beyond an amount in range and some short text, and a gift is paid on Stripe's word alone.

const PAGE = /^\/chip\/[a-z0-9-]+(\/in\/[a-z0-9-]+)?$/;
type Scope = { orgId: string; loopId: string };
export type Gift = { amount: number; kind: 'once' | 'monthly'; name: string; message: string };

/** Starts a gift. Answers what the window pays with, or the words to show under its button. */
export async function startGift(scope: Scope, path: string, gift: Gift): Promise<Started | { error: string }> {
  try {
    if (!PAGE.test(path)) throw new CampusError('That could not be opened. Reload the page and try again.');
    const list = await headers(), host = list.get('x-forwarded-host') ?? list.get('host') ?? '';
    const origin = appUrl('') || `${list.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')}://${host}`;
    // A bank's own page sends the giver back here, with the checkout's id: the page then asks Stripe about it.
    return await startChip(db(), null, { ...scope, ...gift, cover: false, private: false }, payApi(), `${origin}${path}?paid={CHECKOUT_SESSION_ID}`);
  } catch (error) {
    if (!(error instanceof CampusError)) console.error('chip in', error);
    return { error: error instanceof CampusError ? error.message : 'Stripe could not be reached. Try again in a moment.' };
  }
}

/** The window says a checkout was paid: Stripe is asked. Null while Stripe has not said so yet. */
export async function giftPaid(scope: Scope, path: string, session: string): Promise<Thanks | null> {
  const thanks = await chipThanks(db(), scope, session, payApi()).catch(error => { console.error('chip in', error); return null; });
  if (thanks && PAGE.test(path)) revalidatePath(path);
  return thanks;
}

/** The supporter stops their own monthly gift, from the address they were given. */
export async function stopGift(token: string): Promise<void> {
  await stopByToken(db(), token, payApi());
  revalidatePath(`/chip/stop/${token}`);
}
