import { timingSafeEqual } from 'node:crypto';
import { db } from '@/lib/db';
import { sweepCards } from '@/lib/booking/hold';
import { holdApi } from '@/lib/pay/hold-api';

// Every 15 minutes, for outings that ask for a card (openspec pay-if-it-goes, design D7): an outing whose time to
// decide by has passed is marked as not going and its saved cards are removed at Stripe; a charge that could not be
// made when an outing went is asked again. With no Stripe keys there is nothing to do.
export const maxDuration = 60;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET, provided = Buffer.from(request.headers.get('authorization') ?? ''), expected = Buffer.from(`Bearer ${secret ?? ''}`);
  const headers = { 'Cache-Control': 'no-store' };
  if (!secret || provided.length !== expected.length || !timingSafeEqual(provided, expected)) return new Response('Unauthorized', { status: 401, headers });
  try { return Response.json(await sweepCards(db(), holdApi()), { headers }); } catch { return Response.json({ error: 'Unavailable' }, { status: 503, headers }); }
}
