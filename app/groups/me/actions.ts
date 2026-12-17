'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { deletePersonalData, exportPersonalData, requestDeletion } from '@/lib/emba/privacy';
import { endProviderSessions } from '@/lib/emba/clerk-identity';
import { setGrant } from '@/lib/people/grants';
import { personalCsv } from '@/lib/people/my-information';
import { logged } from '@/lib/errors/logged';

// My information's actions (openspec member-control). Downloading and deleting ask for a sign-in in the last five
// minutes (the privacy rule of lib/emba/privacy.ts); when it is older, the answer says to sign in again.

export type Said = { ok: boolean; message: string; file?: { name: string; type: string; body: string } };
const AGAIN = 'For your safety, sign in again first, then press this within five minutes.';
const refused = (error: unknown) => (error as { code?: string })?.code === 'forbidden' || (error as Error)?.message === 'forbidden';

/** Turns one field on or off for one group. Takes effect for its organizers from this moment. */
export async function setGrantAction(orgId: string, loopId: string, field: string, on: boolean): Promise<Said> {
  const principal = await getPortalPrincipal();
  if (!principal) return { ok: false, message: 'Sign in to continue.' };
  try { await setGrant(db(), principal, { orgId, loopId, field, on }); }
  catch (error) { return { ok: false, message: error instanceof Error && !/^\[/.test(error.message) ? error.message.slice(0, 200) : 'Not saved. Try again.' }; }
  revalidatePath('/groups/me');
  return { ok: true, message: on ? 'They see it now.' : 'They no longer see it.' };
}

/** Everything held about the person, as JSON or as one spreadsheet. */
export async function downloadAction(format: 'json' | 'csv'): Promise<Said> {
  const principal = await getPortalPrincipal();
  if (!principal) return { ok: false, message: 'Sign in to continue.' };
  try {
    const data = await exportPersonalData(db(), principal) as unknown as Record<string, unknown>;
    return { ok: true, message: 'Your file is ready.', file: format === 'json' ? { name: 'loopd-my-information.json', type: 'application/json', body: JSON.stringify(data, null, 2) }
      : { name: 'loopd-my-information.csv', type: 'text/csv', body: personalCsv(data) } };
  } catch (error) { return { ok: false, message: refused(error) ? AGAIN : 'The download could not be made. Try again.' }; }
}

/** Delete with 30 days to undo, or at once with `now`. Either way the person is signed out everywhere. */
export async function deleteAction(now: boolean): Promise<Said> {
  const principal = await getPortalPrincipal();
  if (!principal) return { ok: false, message: 'Sign in to continue.' };
  let message: string;
  try {
    if (now) { await deletePersonalData(db(), principal); message = 'Your account is erased.'; }
    else { const { purgeAt } = await requestDeletion(db(), principal); message = `Your account goes on ${new Date(purgeAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}. Sign in before then to keep it.`; }
  } catch (error) { return { ok: false, message: refused(error) ? AGAIN : 'Not deleted. Try again.' }; }
  await endProviderSessions(principal.subject).catch(logged('groups/me: endProviderSessions', undefined));
  return { ok: true, message };
}
