'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { DEALS, schoolEmail } from '@/lib/deal/pledge';
import { campusViewer } from '@/lib/campus/session';
import { tick } from '@/lib/campus/pact-ticks';

/** The organizer's tick on the night: came, or did not. Admins only. */
export async function tickAction(slug: string, email: string, showed: boolean): Promise<void> {
  const viewer = await campusViewer();
  const address = schoolEmail(email);
  if (!viewer?.admin || !DEALS[slug] || !address) return;
  await tick(db(), { slug, email: address, showed, by: viewer.personId });
  revalidatePath('/c/admin/ticks');
}
