'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { CampusError } from '@/lib/campus/errors';
import { signInHref } from '@/lib/campus/session';
import { getSignedInPrincipal } from '@/lib/emba/portal-session';
import * as booking from '@/lib/booking/booking';
import * as hold from '@/lib/booking/hold';
import { readAmount } from '@/lib/dues/dues';
import { holdApi } from '@/lib/pay/hold-api';
import { appUrl } from '@/lib/url';
import { headers } from 'next/headers';

// The presses of a group booking's pages (openspec group-booking). Each asks afresh who is signed in, and lib/booking
// checks again who may do it. A wrong press comes back as plain words under the button.

export type Said = { error: string } | null;
type Who = NonNullable<Awaited<ReturnType<typeof getSignedInPrincipal>>>;
const fields = (data: FormData) => Object.fromEntries([...data.keys()].map(key => [key, String(data.get(key) ?? '')]));

async function press(id: string, run: (who: Who, input: Record<string, string>) => Promise<unknown>, data: FormData): Promise<Said> {
  const who = await getSignedInPrincipal();
  if (!who) redirect(signInHref(`/book/${id}`));
  try { await run(who, fields(data)); } catch (error) {
    if (error instanceof CampusError) return { error: error.message };
    console.error('book', error);
    return { error: 'That did not save. Try again.' };
  }
  revalidatePath(`/book/${id}`);
  return null;
}

export async function createBookingAction(_: Said, data: FormData): Promise<Said> {
  const who = await getSignedInPrincipal();
  if (!who) redirect(signInHref('/book/new'));
  let id: string;
  try { ({ id } = await booking.createBooking(db(), who, { ...fields(data), going: data.get('going') === 'on' })); } catch (error) {
    if (error instanceof CampusError) return { error: error.message };
    console.error('book', error);
    return { error: 'That did not save. Try again.' };
  }
  // The outing is made. If paying by card could not be switched on, its form opens again and says why.
  let card = '';
  try { await hold.setCard(db(), who, id, fields(data), holdApi()); } catch (error) { if (!(error instanceof CampusError)) console.error('book', error); card = error instanceof CampusError ? error.message : 'Paying by card could not be switched on.'; }
  redirect(card ? `/book/${id}/edit?card=${encodeURIComponent(card)}` : `/book/${id}`);
}
export async function updateBookingAction(id: string, _: Said, data: FormData): Promise<Said> {
  const said = await press(id, async (who, input) => {
    await hold.beforeChange(db(), id, readAmount(input.price ?? ''));
    await booking.updateBooking(db(), who, id, input);
    await hold.setCard(db(), who, id, input, holdApi());
    await hold.afterChange(db(), id, holdApi());
  }, data);
  if (said) return said;
  redirect(`/book/${id}`);
}
export async function cancelBookingAction(id: string, _: Said, data: FormData): Promise<Said> {
  const said = await press(id, async who => { await hold.beforeCancel(db(), id); await booking.cancelBooking(db(), who, id); await hold.afterChange(db(), id, holdApi()); }, data);
  if (said) return said;
  redirect('/book');
}

export async function joinAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, who => booking.join(db(), who, id), data); }
export async function leaveAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, async who => { await booking.leave(db(), who, id); await hold.afterChange(db(), id, holdApi()); }, data); }
export async function bookedAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, (who, input) => booking.markBooked(db(), who, id, input), data); }
export async function unbookAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, who => booking.unbook(db(), who, id), data); }
export async function wayAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, (who, input) => booking.payBack(db(), who, id, input), data); }
export async function paidAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, (who, input) => booking.payBack(db(), who, id, input, true), data); }
export async function gotAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, (who, input) => booking.markGot(db(), who, id, input), data); }
export async function undoGotAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, (who, input) => booking.undoGot(db(), who, id, input), data); }
export async function askAccountAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, who => booking.askAccount(db(), who, id), data); }
export async function linkAccountAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, (who, input) => booking.linkAccount(db(), who, id, input), data); }
export async function madeAccountAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, (who, input) => booking.madeAccount(db(), who, id, input), data); }
export async function cameAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, (who, input) => booking.markCame(db(), who, id, input), data); }
export async function signAction(id: string, _: Said, data: FormData): Promise<Said> {
  const said = await press(id, (who, input) => booking.signWaiver(db(), who, id, input), data);
  if (said) return said;
  redirect(`/book/${id}`);
}

// Pay only if it goes (openspec pay-if-it-goes). The card sheet calls the first two straight from the browser; lib/booking/hold
// checks again who may, and believes only what Stripe says about the card.
export async function askAgainAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, (who, input) => hold.askAgain(db(), who, id, input), data); }
export async function refundCardAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, (who, input) => hold.refundTicket(db(), who, id, input, holdApi()), data); }

const failed = (error: unknown) => { if (!(error instanceof CampusError)) console.error('book', error); return { error: error instanceof CampusError ? error.message : 'Stripe could not be reached. Try again in a moment.' }; };
/** I'm in, on an outing that asks for a card: what the sheet saves the card with. */
export async function startCardAction(id: string): Promise<hold.Started | { error: string }> {
  const who = await getSignedInPrincipal();
  if (!who) return { error: 'Sign in to continue.' };
  try {
    const list = await headers(), host = list.get('x-forwarded-host') ?? list.get('host') ?? '';
    const origin = appUrl('') || `${list.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')}://${host}`;
    // A bank's own page sends the person back here with the checkout's id: the page then asks Stripe about it.
    return await hold.startSave(db(), who, id, holdApi(), `${origin}/book/${id}?saved={CHECKOUT_SESSION_ID}`);
  } catch (error) { return failed(error); }
}
/** The sheet says the card was saved: Stripe is asked. Answers where the card stands now. */
export async function savedCardAction(id: string, session: string): Promise<{ state: hold.CardState } | { error: string }> {
  const who = await getSignedInPrincipal();
  if (!who) return { error: 'Sign in to continue.' };
  try { const state = await hold.saveCard(db(), who, id, session, holdApi()); revalidatePath(`/book/${id}`); return { state }; } catch (error) { return failed(error); }
}
