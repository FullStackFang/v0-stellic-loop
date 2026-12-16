'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ZodError } from 'zod';
import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { ASK_DENIED, askWords } from '@/lib/emba/ask-words';
import { createAsk } from '@/lib/emba/team-asks';
import { chooseHeadache } from '@/lib/home/hub';
import { jobOf } from '@/lib/tools/jobs';
import type { PortalResult } from '@/components/emba/portal-types';

// The organizer hub (openspec organizer-hub). The signed-in person comes from the session, never the form; the services
// decide what that person may do. `back` is only ever a group's own address on this site.
const value = (data: FormData, key: string) => String(data.get(key) ?? '');
const groupAddress = (data: FormData) => { const back = value(data, 'back'); return /^\/groups\/[a-z0-9-]+(\/in\/[a-z0-9-]+)?$/.test(back) ? back : '/groups'; };

/** Finishes a job's guided flow: builds its one ask from the answers, creates it, and goes back to Home, where it is first in Open now. */
export async function startJob(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  const principal = await getPortalPrincipal();
  if (!principal) return { status: 'error', message: 'Sign in to continue.' };
  const job = jobOf(value(data, 'job'));
  if (!job) return { status: 'error', message: 'That tool is not here yet.' };
  let saved = false;
  try {
    const answers = Object.fromEntries(job.questions.map(question => [question.key, value(data, `a-${question.key}`)]));
    const result = await createAsk(db(), principal, { orgId: value(data, 'orgId'), loopId: value(data, 'loopId'), ...job.build(answers) });
    if (!result.saved) return { status: 'error', message: askWords(result) };
    saved = true;
  } catch (error) {
    if (error instanceof ZodError) return { status: 'error', message: 'Not created. Check the name, the closing time and the number.' };
    return { status: 'error', message: ASK_DENIED };
  }
  if (saved) { revalidatePath('/groups'); redirect(`${groupAddress(data)}/home`); }
  return { status: 'error', message: ASK_DENIED };
}

/** Saves the answer to "What is your biggest headache?", which pins the key tool on Home. */
export async function setHeadache(_previous: PortalResult, data: FormData): Promise<PortalResult> {
  const principal = await getPortalPrincipal();
  if (!principal) return { status: 'error', message: 'Sign in to continue.' };
  try {
    const saved = await chooseHeadache(db(), principal, { orgId: value(data, 'orgId'), loopId: value(data, 'loopId'), headache: value(data, 'headache') });
    if (!saved) return { status: 'error', message: 'Only the group’s owners and organizers can choose this.' };
  } catch {
    return { status: 'error', message: 'Pick one of the answers.' };
  }
  revalidatePath('/groups');
  redirect(`${groupAddress(data)}/home`);
}
