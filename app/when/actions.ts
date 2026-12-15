'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { resendSender } from '@/lib/email/resend';
import { clerkEmailOf } from '@/lib/emba/clerk-identity';
import { getSignedInPrincipal } from '@/lib/emba/portal-session';
import { signInHref } from '@/lib/campus/session';
import { saveGuestAnswer, saveInviteEmail } from '@/lib/when/guests';
import { drainWhen, whenSendingOn } from '@/lib/when/outbox';
import { groupByRef } from '@/lib/when/groups';
import { POLL_ID, WhenError, createPoll, recordOpen, saveAnswer, updatePoll } from '@/lib/when/polls';
import { repeatPoll } from '@/lib/when/repeat';
import { sendPoll } from '@/lib/when/send';
import { GUEST } from './guest-key';

// The presses of Loopd When's pages. Each asks afresh who is signed in, and says what went wrong in plain words.

export type Said = { error: string } | null;
const WORDS: Record<WhenError['code'], string> = {
  invalid: 'Check the details and try again.',
  limit: 'That is ten polls today. Try again tomorrow.',
  not_found: 'This poll is gone.',
  forbidden: 'Only the person who asked can do that.',
  sent: 'The time is already set, so the poll cannot change.',
  full: 'This poll has all the answers it can take.',
  long: 'That is too many times for one poll. Pick fewer days or fewer hours.',
  days: 'Skipping days is not switched on yet. Pick days in a row, or weekdays in a row.',
};
const said = (error: unknown): { error: string } => {
  if (error instanceof WhenError) return { error: WORDS[error.code] };
  console.error('when', error);
  return { error: 'That did not save. Try again.' };
};
/** Sends what is waiting for one poll now. If it cannot, the scheduled run sends it within fifteen minutes. */
async function flush(pollId: string): Promise<void> {
  if (!whenSendingOn()) return;
  await drainWhen(db(), { address: personId => clerkEmailOf(db(), personId), email: resendSender() }, { pollId, budgetMs: 8000 }).catch(error => console.error('when flush', error));
}

const PLAN = ['title', 'startDate', 'endDate', 'hourStart', 'hourEnd', 'timezone', 'expectedSize', 'deadline', 'threshold', 'weekends', 'duration', 'place', 'days'];
const planOf = (data: FormData) => Object.fromEntries(PLAN.map(key => [key, data.get(key) ?? undefined]));

/** "Create the link". */
export async function createPollAction(_: Said, data: FormData): Promise<Said> {
  const who = await getSignedInPrincipal(), ref = String(data.get('group') ?? '');
  if (!who) redirect(signInHref(ref ? `/when/new?group=${encodeURIComponent(ref)}` : '/when/new'));
  let id: string;
  try {
    // A poll started from a group belongs to it, if its maker may post there.
    const group = ref ? await groupByRef(db(), who, ref) : null;
    if (ref && !group) return { error: 'You cannot start a poll for that group. Open it from the group\'s page.' };
    ({ id } = await createPoll(db(), who, planOf(data), new Date(), group?.scope));
  } catch (error) { return said(error); }
  redirect(`/when/${id}`);
}

/** "Save the changes": the organizer changes an open poll's plan. */
export async function updatePollAction(_: Said, data: FormData): Promise<Said> {
  const who = await getSignedInPrincipal(), pollId = String(data.get('pollId') ?? '');
  if (!who) return { error: 'Sign in to change it.' };
  if (!POLL_ID.test(pollId)) return { error: WORDS.not_found };
  try {
    await updatePoll(db(), who, { ...planOf(data), pollId });
    await flush(pollId);
  } catch (error) { return said(error); }
  revalidatePath(`/when/${pollId}`);
  redirect(`/when/${pollId}`);
}

const kept = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/when', maxAge: 31_536_000 };

/** "Save my times". Someone signed in saves as themselves; anyone else saves under the name they typed. */
export async function saveAnswerAction(pollId: string, slots: string[], name?: string): Promise<Said> {
  const who = await getSignedInPrincipal();
  try {
    let ready: boolean;
    if (who) ({ ready } = await saveAnswer(db(), who, { pollId, slots }));
    else {
      if (!name?.trim()) return { error: 'Type your name, then save.' };
      const jar = await cookies(), made = await saveGuestAnswer(db(), jar.get(GUEST)?.value, { pollId, slots, name });
      jar.set(GUEST, made.key, kept);
      ready = made.ready;
    }
    if (ready) await flush(pollId);
  } catch (error) { return said(error); }
  revalidatePath(`/when/${pollId}`);
  return null;
}

/** "Send it to me": a guest leaves the address this poll's invite goes to. */
export async function inviteEmailAction(pollId: string, email: string): Promise<Said> {
  try {
    await saveInviteEmail(db(), (await cookies()).get(GUEST)?.value, { pollId, email });
    await flush(pollId);
  } catch (error) { return error instanceof WhenError && error.code === 'invalid' ? { error: 'That does not look like an email.' } : said(error); }
  revalidatePath(`/when/${pollId}`);
  return null;
}

/** "Send it to everyone": the organizer sets the time, and the invites leave at once. */
export async function sendPollAction(_: Said, data: FormData): Promise<Said> {
  const who = await getSignedInPrincipal(), pollId = String(data.get('pollId') ?? '');
  if (!who) return { error: 'Sign in to send it.' };
  try {
    await sendPoll(db(), who, { pollId, slot: String(data.get('slot') ?? ''), note: String(data.get('note') ?? ''), minute: data.get('minute') ?? undefined, duration: data.get('duration') ?? undefined });
    await flush(pollId);
  } catch (error) { return said(error); }
  redirect(`/when/${pollId}`);
}

/** "Ask the group again": the next poll of the series, and on to it. If it cannot be made, back to the poll it came from. */
export async function repeatPollAction(data: FormData): Promise<void> {
  const who = await getSignedInPrincipal(), pollId = String(data.get('pollId') ?? '');
  if (!who) redirect(signInHref('/when/new'));
  let next = /^[A-Za-z0-9_-]{12}$/.test(pollId) ? `/when/${pollId}` : '/when/new';
  try { next = `/when/${(await repeatPoll(db(), who, { pollId })).id}`; } catch (error) { if (!(error instanceof WhenError)) console.error('when repeat', error); }
  redirect(next);
}

const VISITOR = 'wn_v';
/** A browser opened a poll. It is counted once for that poll, by a mark kept in the browser that says nothing about who it is. */
export async function openedAction(pollId: string): Promise<void> {
  try {
    const jar = await cookies();
    let visitor = jar.get(VISITOR)?.value;
    if (!visitor || !/^[0-9a-f]{32}$/.test(visitor)) {
      visitor = randomBytes(16).toString('hex');
      jar.set(VISITOR, visitor, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/when', maxAge: 31_536_000 });
    }
    await recordOpen(db(), pollId, visitor);
  } catch (error) { console.error('when opened', error); }
}
