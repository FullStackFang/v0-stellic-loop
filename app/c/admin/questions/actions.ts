'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { campusViewer } from '@/lib/campus/session';
import { clubAt } from '@/lib/clubs/official';
import { addTypedQuestion } from '@/lib/games/questions';
import { questionById, stopQuestion } from '@/lib/games/store';

// The admin's questions page (openspec club-games-nyt D8). Each action asks afresh who is asking: the admin only.

async function admin() {
  const viewer = await campusViewer();
  if (!viewer?.admin) throw new Error('Only the admin can do this.');
}

/** Stop: the question leaves every queue at once. */
export async function stopQuestionAction(id: string): Promise<void> {
  await admin();
  if (!await questionById(db(), id)) throw new Error('No such question.');
  await stopQuestion(db(), id);
  revalidatePath('/c/admin/questions');
}

/** A This or that question the admin typed, for one club. Says why when it is refused. */
export async function addQuestionAction(club: string, _: string | null, form: FormData): Promise<string | null> {
  await admin();
  const scope = await clubAt(db(), club);
  if (!scope) return 'No such club.';
  try {
    await addTypedQuestion(db(), scope, { words: form.get('words'), left: form.get('left'), right: form.get('right'), field: form.get('field') });
  } catch (error) { return error instanceof Error ? error.message.slice(0, 200) : 'Not added.'; }
  revalidatePath('/c/admin/questions');
  return null;
}
