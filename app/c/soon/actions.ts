'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { CampusError } from '@/lib/campus/errors';
import { campusViewer } from '@/lib/campus/session';
import { addSoon, removeSoon, setSoon, SOON_PAGE, toggleWant } from '@/lib/campus/soon';

// What is done on the Coming soon page. Each step asks afresh who the caller is; lib/campus/soon refuses anyone who
// may not take it. Each answers with words only when something went wrong.
type Said = { error?: string };
async function run(step: (viewer: NonNullable<Awaited<ReturnType<typeof campusViewer>>>) => Promise<unknown>): Promise<Said> {
  const viewer = await campusViewer();
  if (!viewer) return { error: 'Sign in to continue.' };
  try { await step(viewer); } catch (error) {
    if (!(error instanceof CampusError)) console.error('coming soon', error);
    return { error: error instanceof CampusError ? error.message : 'That did not save. Try again in a moment.' };
  }
  revalidatePath(SOON_PAGE);
  return {};
}

export const wantSoon = async (id: string) => run(viewer => toggleWant(db(), viewer.personId, id));
export const addSoonLine = async (name: string, line: string) => run(viewer => addSoon(db(), viewer.admin, { name, line }));
export const moveSoon = async (id: string, state: string) => run(viewer => setSoon(db(), viewer.admin, { id, state }));
export const dropSoon = async (id: string) => run(viewer => removeSoon(db(), viewer.admin, id));
