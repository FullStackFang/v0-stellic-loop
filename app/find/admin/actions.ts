'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { campusViewer } from '@/lib/campus/session';
import { db } from '@/lib/db';
import { addSource, readSources, setSourceOn, type SourceInput } from '@/lib/find/sources';

// What the admin does on /find/admin. Each action asks afresh whether the caller is the admin, then ends back on the
// page, saying what happened.

const text = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
const sourceId = (data: FormData) => { const id = text(data, 'source'); if (!/^[0-9a-f-]{36}$/i.test(id)) notFound(); return id; };

async function admin(run: () => Promise<string>): Promise<never> {
  if (!(await campusViewer())?.admin) notFound();
  let said: string;
  try { said = await run(); } catch (error) { said = error instanceof Error ? error.message : 'That did not work'; }
  revalidatePath('/find/admin');
  redirect(`/find/admin?said=${encodeURIComponent(said)}`);
}

export async function addSourceAction(data: FormData): Promise<void> {
  // The form's words are checked by addSource.
  const given = Object.fromEntries(['name', 'kind', 'city', 'url', 'terms', 'audience', 'tier', 'borough'].map(key => [key, text(data, key)])) as SourceInput;
  await admin(async () => { await addSource(db(), given); return `${given.name} added. Press "Read now" to bring its events in.`; });
}
export async function setSourceOnAction(data: FormData): Promise<void> {
  const id = sourceId(data), on = text(data, 'on') === 'true';
  await admin(async () => { await setSourceOn(db(), id, on); return on ? 'Source on.' : 'Source off. It is not read, and its events do not show.'; });
}
export async function readSourceAction(data: FormData): Promise<void> {
  const id = sourceId(data);
  await admin(async () => (await readSources(db(), { sourceId: id })).failed ? 'It could not be read. Its events are as they were.' : 'Read.');
}
