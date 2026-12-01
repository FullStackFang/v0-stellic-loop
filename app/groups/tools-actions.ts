'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { ToolError } from '@/lib/tools/core';
import { connectDiscord, disconnectDiscord } from '@/lib/tools/discord';
import { addRoster, rosterPreview, type RosterPreview } from '@/lib/tools/roster';
import { makeSheetAddress, stopSheetAddress } from '@/lib/tools/sheet';
import { makeInviteLink } from '@/lib/tools/whatsapp';
import type { PortalResult } from '@/components/emba/portal-types';

// A group's tools (openspec group-tools-shelf): owners and organizers only, which each library call checks again.
/** What a tool's action answers: the usual result, and for a pasted roster who it would add. */
export type ToolResult = PortalResult & { preview?: RosterPreview };
const value = (data: FormData, key: string) => String(data.get(key) ?? '');
const scope = (data: FormData) => ({ orgId: value(data, 'orgId'), loopId: value(data, 'loopId') });
async function mutate(run: (principal: NonNullable<Awaited<ReturnType<typeof getPortalPrincipal>>>) => Promise<Partial<ToolResult> | void>): Promise<ToolResult> {
  const principal = await getPortalPrincipal();
  if (!principal) return { status: 'error', message: 'Sign in to continue.' };
  try {
    const result = await run(principal);
    revalidatePath('/groups');
    return { status: 'success', message: 'Saved.', ...result };
  } catch (error) {
    return { status: 'error', message: error instanceof ToolError ? error.message : 'That could not be done. Check what you entered and your access.' };
  }
}

export async function connectDiscordChannel(_previous: PortalResult, data: FormData): Promise<ToolResult> {
  return mutate(async principal => { await connectDiscord(db(), principal, { ...scope(data), address: value(data, 'address') }); return { message: 'Connected. Loopd posted a test message in the channel.' }; });
}
export async function disconnectDiscordChannel(_previous: PortalResult, data: FormData): Promise<ToolResult> {
  return mutate(async principal => { await disconnectDiscord(db(), principal, scope(data)); return { message: 'Disconnected. Loopd posts nothing to Discord.' }; });
}
/** Makes the sheet address, or replaces it. The page then shows the new one. */
export async function makeSheet(_previous: PortalResult, data: FormData): Promise<ToolResult> {
  return mutate(async principal => { await makeSheetAddress(db(), principal, scope(data)); return { message: value(data, 'replace') === 'true' ? 'Replaced. The old address has stopped. Paste the new formula into your sheet.' : 'Made. Paste the formula into a cell of your sheet.' }; });
}
export async function stopSheet(_previous: PortalResult, data: FormData): Promise<ToolResult> {
  return mutate(async principal => { await stopSheetAddress(db(), principal, scope(data)); return { message: 'Turned off. The address has stopped.' }; });
}
/** Makes the join link the WhatsApp invite carries. `fresh` replaces a link made on Add people, which stops it. */
export async function makeInvite(_previous: PortalResult, data: FormData): Promise<ToolResult> {
  return mutate(async principal => { await makeInviteLink(db(), principal, { ...scope(data), fresh: value(data, 'fresh') === 'true' }); return { message: 'The invite is ready to copy.' }; });
}
/** Reads a pasted roster and answers with who it would add. Nobody is added. */
export async function checkRoster(_previous: PortalResult, data: FormData): Promise<ToolResult> {
  return mutate(async principal => {
    const preview = await rosterPreview(db(), principal, { ...scope(data), text: value(data, 'text') });
    if (!preview.found) return { status: 'error', message: 'Loopd found no email addresses in that. Paste the roster again, with the email column.' };
    return { preview, message: '' };
  });
}
/** The confirm: adds the people the check named, as members. */
export async function confirmRoster(_previous: PortalResult, data: FormData): Promise<ToolResult> {
  return mutate(async principal => {
    const { added, failed, over } = await addRoster(db(), principal, { ...scope(data), text: value(data, 'text') });
    const said = [`${added} added as ${added === 1 ? 'a member' : 'members'}.`, failed ? `${failed} could not be added.` : '', over ? `${over} more are past the 200 one paste can add. Paste the rest again.` : ''].filter(Boolean).join(' ');
    return { status: added || !failed ? 'success' : 'error', message: said };
  });
}
