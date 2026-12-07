'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { CampusError } from '@/lib/campus/errors';
import { signInHref } from '@/lib/campus/session';
import { getSignedInPrincipal } from '@/lib/emba/portal-session';
import * as booking from '@/lib/booking/booking';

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
  redirect(`/book/${id}`);
}
export async function updateBookingAction(id: string, _: Said, data: FormData): Promise<Said> {
  const said = await press(id, (who, input) => booking.updateBooking(db(), who, id, input), data);
  if (said) return said;
  redirect(`/book/${id}`);
}
export async function cancelBookingAction(id: string, _: Said, data: FormData): Promise<Said> {
  const said = await press(id, who => booking.cancelBooking(db(), who, id), data);
  if (said) return said;
  redirect('/book');
}

export async function joinAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, who => booking.join(db(), who, id), data); }
export async function leaveAction(id: string, _: Said, data: FormData): Promise<Said> { return press(id, who => booking.leave(db(), who, id), data); }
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
