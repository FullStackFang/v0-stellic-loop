'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { appUrl } from '@/lib/url';
import { CampusError } from '@/lib/campus/errors';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { payApi } from '@/lib/pay/api';
import { connectPay, refundPay, setPay, startCheckout } from '@/lib/pay/pay';
import type { PortalResult } from '@/components/emba/portal-types';

// Loopd Pay (openspec group-dues, Part B). Every step is taken by a signed-in person on the site; lib/pay checks
// again who may take it. Two of them end on Stripe's own pages: setting the account up, and paying.
type Signed = NonNullable<Awaited<ReturnType<typeof getPortalPrincipal>>>;
const value = (data: FormData, key: string) => String(data.get(key) ?? '');
const scope = (data: FormData) => ({ orgId: value(data, 'orgId'), loopId: value(data, 'loopId') });
const failed = (error: unknown): PortalResult => ({ status: 'error', message: error instanceof CampusError ? error.message : 'Stripe could not be reached. Try again in a moment.' });

/** The Money page of the group the press came from, as a full address Stripe can send the person back to. */
async function moneyUrl(data: FormData): Promise<string> {
  const base = value(data, 'base');
  if (!/^\/groups\/[a-z0-9-]+(\/in\/[a-z0-9-]+)?$/.test(base)) throw new CampusError('That could not be opened. Reload the page and try again.');
  const list = await headers(), host = list.get('x-forwarded-host') ?? list.get('host') ?? '';
  const origin = appUrl('') || `${list.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')}://${host}`;
  return `${origin}${base}/money`;
}
/** Runs a step that ends on Stripe, and goes there. `redirect` leaves by throwing, so it is called outside the try. */
async function toStripe(data: FormData, run: (principal: Signed, money: string) => Promise<string>): Promise<PortalResult> {
  const principal = await getPortalPrincipal();
  if (!principal) return { status: 'error', message: 'Sign in to continue.' };
  let to: string;
  try { to = await run(principal, await moneyUrl(data)); } catch (error) { return failed(error); }
  redirect(to);
}

export async function connectLoopdPay(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return toStripe(data, (principal, money) => connectPay(db(), principal, scope(data), payApi(), { back: money }));
}
export async function payByCard(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return toStripe(data, (principal, money) => startCheckout(db(), principal, scope(data), payApi(), { done: `${money}?paid={CHECKOUT_SESSION_ID}`, back: money }));
}
async function mutate(run: (principal: Signed) => Promise<void>, said: string): Promise<PortalResult> {
  const principal = await getPortalPrincipal();
  if (!principal) return { status: 'error', message: 'Sign in to continue.' };
  try { await run(principal); revalidatePath('/groups'); return { status: 'success', message: said }; } catch (error) { return failed(error); }
}
export async function setLoopdPay(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  const on = value(data, 'on') === 'true';
  return mutate(principal => setPay(db(), principal, { ...scope(data), on }, payApi()), on ? 'Members can pay by card.' : 'Card payments are off.');
}
export async function refundLoopdPay(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  return mutate(principal => refundPay(db(), principal, { ...scope(data), personId: value(data, 'personId') }, payApi()), 'Refunded. It reaches their card in a few days.');
}
