import { timingSafeEqual } from 'node:crypto';
import { db } from '@/lib/db';
import { resendSender } from '@/lib/email/resend';
import { clerkEmailOf } from '@/lib/emba/clerk-identity';
import { drainIntentMail, intentMailOn } from '@/lib/campus/intent-mail';
import { intentsReady } from '@/lib/campus/intents';
import { pactReady } from '@/lib/campus/pact';
import { drainPactMail, pactMailOn } from '@/lib/campus/pact-send';

// Every 15 minutes, for wants (openspec conditional-intents, design D7, D8): lapse plans that started without being on,
// ask "Same time next week?" after plans that happened, and send the queued emails. With INTENT_MAIL_SENDING off, or no
// email provider, everything is still queued and nothing is sent.
// Then the same for "I'd go with…" (openspec im-in-if, design D8): expire picks, gather invitations, send, behind
// PACT_MAIL_SENDING. Each part runs on its own, so one not being set up never stops the other.
export const maxDuration = 60;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET, provided = Buffer.from(request.headers.get('authorization') ?? ''), expected = Buffer.from(`Bearer ${secret ?? ''}`);
  if (!secret || provided.length !== expected.length || !timingSafeEqual(provided, expected)) return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });
  const headers = { 'Cache-Control': 'no-store' }, on = intentMailOn(), pactOn = pactMailOn();
  if ((on || pactOn) && !(process.env.NEXT_PUBLIC_APP_URL ?? '').startsWith('https://')) return Response.json({ on, pactOn, error: 'NEXT_PUBLIC_APP_URL is not set' }, { status: 503, headers });
  const wants = async () => {
    if (!await intentsReady(db())) return { ready: false };
    try { return await drainIntentMail(db(), { address: personId => clerkEmailOf(db(), personId), email: on ? resendSender() : null }); }
    catch { return { error: 'Sending unavailable' }; }
  };
  const pacts = async () => {
    if (!await pactReady(db())) return { ready: false };
    try { return await drainPactMail(db(), { email: pactOn ? resendSender() : null, address: personId => clerkEmailOf(db(), personId) }); }
    catch { return { error: 'Sending unavailable' }; }
  };
  const [w, p] = [await wants(), await pacts()];
  const failed = 'error' in w || 'error' in p;
  return Response.json({ on, ...w, pact: { on: pactOn, ...p } }, { status: failed ? 503 : 200, headers });
}
