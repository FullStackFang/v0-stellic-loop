'use server';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { isOperator } from '@/lib/emba/pilot-metrics';
import { setTrial } from '@/lib/campus/intent-trial';

/** The operator marks a want as test, so the trial's counts leave it out, or puts it back. */
export async function markTrialAction(form: FormData): Promise<void> {
  if (!isOperator(await getPortalPrincipal())) return;
  const id = String(form.get('want') ?? '').trim().replace(/^.*\/i\//, '').replace(/[/?#].*$/, '');
  await setTrial(db(), id, form.get('back') === 'yes');
  revalidatePath('/groups/metrics');
}
