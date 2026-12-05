'use server';

import { db } from '@/lib/db';
import { agentReady, giveConsent, withdrawConsent } from '@/lib/campus/agent';
import { campusViewer } from '@/lib/campus/session';

// The consent on /ext/connect (openspec browser-agent-cross-service, design D12): agreeing to the words lets the
// extension read the person's events and who is going on Luma; Stop takes it back, and the extension stops sending.

export async function consentAction(agree: boolean): Promise<{ ok: boolean }> {
  const viewer = await campusViewer();
  if (!viewer || !await agentReady(db())) return { ok: false };
  if (agree) await giveConsent(db(), viewer.personId); else await withdrawConsent(db(), viewer.personId);
  return { ok: true };
}
