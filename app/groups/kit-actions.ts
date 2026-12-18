'use server';

import { revalidatePath } from 'next/cache';
import { ZodError } from 'zod';
import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { ToolError } from '@/lib/tools/core';
import { ImportError } from '@/lib/kit/launchbrief';
import { createKit, importKit, markPost, previewKit, saveBrand, savePost } from '@/lib/kit/store';
import type { State } from '@/lib/kit/kit';

// The Campaign kit (openspec tool-nat). The signed-in person comes from the session, never the page; each library call
// checks that they run the group. Nothing here sends or posts anything.
export type Done<T> = ({ ok: true } & T) | { ok: false; message: string };
async function run<T>(work: (principal: NonNullable<Awaited<ReturnType<typeof getPortalPrincipal>>>) => Promise<T>): Promise<Done<T>> {
  const principal = await getPortalPrincipal();
  if (!principal) return { ok: false, message: 'Sign in to continue.' };
  try { return { ok: true, ...await work(principal) }; }
  catch (error) {
    if (error instanceof ToolError || error instanceof ImportError) return { ok: false, message: error.message };
    return { ok: false, message: error instanceof ZodError ? 'Check what you entered. A link starts with https://.' : 'That could not be done.' };
  }
}

export const previewPosts = async (input: unknown) => run(async principal => ({ posts: await previewKit(db(), principal, input) }));
export const makeKit = async (input: unknown) => run(async principal => { const id = await createKit(db(), principal, input); revalidatePath('/groups'); return { id }; });
export const editPost = async (input: unknown) => run(async principal => ({ state: await savePost(db(), principal, input) as State }));
export const markAs = async (input: unknown) => run(async principal => ({ state: await markPost(db(), principal, input) as State }));
export const changeBrand = async (input: unknown) => run(async principal => { await saveBrand(db(), principal, input); revalidatePath('/groups'); return {}; });

/** Brings in a LaunchBrief campaign: its campaign file and its card files, each as the text of the file. */
export async function bringIn(scope: { orgId: string; loopId: string }, files: { name: string; text: string }[]) {
  return run(async principal => {
    if (files.length > 61 || files.some(file => file.text.length > 200000)) throw new ImportError('Those files are too large for a campaign.');
    const parsed = files.map(file => { try { return { name: file.name, json: JSON.parse(file.text) as unknown }; } catch { throw new ImportError(`${file.name} is not a JSON file.`); } });
    const campaign = parsed.find(file => typeof file.json === 'object' && file.json !== null && Array.isArray((file.json as { cards?: unknown }).cards));
    if (!campaign) throw new ImportError('Add the campaign file (campaign.json) with its card files.');
    const id = await importKit(db(), principal, { ...scope, campaign: campaign.json, cards: Object.fromEntries(parsed.filter(file => file !== campaign).map(file => [file.name, file.json])) });
    revalidatePath('/groups');
    return { id };
  });
}
