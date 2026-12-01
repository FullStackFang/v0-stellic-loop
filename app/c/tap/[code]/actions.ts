'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { campusViewer } from '@/lib/campus/session';
import { pressTap, type TapDone, type TapRefusal } from '@/lib/campus/tap';

/** The press on /c/tap/<code>: the link's code, for the signed-in person it was made for (openspec campus-assistant-tools, design D6). */
export async function tapAction(code: string): Promise<TapDone | TapRefusal | { done: false; reason: 'sign_in' }> {
  const viewer = await campusViewer();
  if (!viewer) return { done: false, reason: 'sign_in' };
  // The principal lets a group's join step run as the person's own sign-in (openspec campus-find-my-groups, D7).
  const result = await pressTap(db(), viewer.personId, code, 'link', new Date(), viewer.principal);
  if (result.done) { revalidatePath('/c', 'layout'); revalidatePath('/o', 'layout'); if (result.action === 'group_join') revalidatePath('/groups', 'layout'); }
  return result;
}
