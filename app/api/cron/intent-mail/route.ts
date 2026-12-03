import { timingSafeEqual } from 'node:crypto';
import { db } from '@/lib/db';
import { resendSender } from '@/lib/email/resend';
import { clerkEmailOf } from '@/lib/emba/clerk-identity';
import { drainIntentMail, intentMailOn } from '@/lib/campus/intent-mail';
import { intentsReady } from '@/lib/campus/intents';

// Every 15 minutes, for wants (openspec conditional-intents, design D7, D8): lapse plans that started without being on,
// ask "Same time next week?" after plans that happened, and send the queued emails. With INTENT_MAIL_SENDING off, or no
// email provider, everything is still queued and nothing is sent.
export const maxDuration = 60;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET, provided = Buffer.from(request.headers.get('authorization') ?? ''), expected = Buffer.from(`Bearer ${secret ?? ''}`);
  if (!secret || provided.length !== expected.length || !timingSafeEqual(provided, expected)) return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });
  const headers = { 'Cache-Control': 'no-store' }, on = intentMailOn();
  if (!await intentsReady(db())) return Response.json({ on, ready: false }, { headers });
  if (on && !(process.env.NEXT_PUBLIC_APP_URL ?? '').startsWith('https://')) return Response.json({ on, error: 'NEXT_PUBLIC_APP_URL is not set' }, { status: 503, headers });
  try {
    return Response.json({ on, ...await drainIntentMail(db(), { address: personId => clerkEmailOf(db(), personId), email: on ? resendSender() : null }) }, { headers });
  } catch {
    return Response.json({ on, error: 'Sending unavailable' }, { status: 503, headers });
  }
}
