'use server';

import { db } from '@/lib/db';
import { agentReady, lumaProfileId, removeMe } from '@/lib/campus/agent';

// Remove me (openspec browser-agent-cross-service, design D13). The answer is the same whether anything was found.
export async function removeMeAction(profile: string): Promise<{ said: string }> {
  if (!lumaProfileId(profile)) return { said: 'That is not a Luma profile link. It looks like luma.com/user/usr-…' };
  if (await agentReady(db())) await removeMe(db(), profile);
  return { said: 'Done. Loopd keeps nothing for that profile, and won’t from now on.' };
}
