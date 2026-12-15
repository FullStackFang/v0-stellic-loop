import { timingSafeEqual } from 'node:crypto';
import { db } from '@/lib/db';
import { readFeeds } from '@/lib/campus/import';
import { gatewayEventReader } from '@/lib/campus/intent-reader-gateway';
import { freezeForecasts } from '@/lib/people/research';
import { logged } from '@/lib/errors/logged';

// Every hour: read each campus calendar feed that is on. A feed that fails is recorded on the feed and does not stop the others.
export const maxDuration = 300;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const provided = Buffer.from(request.headers.get('authorization') ?? ''), expected = Buffer.from(`Bearer ${secret ?? ''}`);
  const headers = { 'Cache-Control': 'no-store' };
  if (!secret || provided.length !== expected.length || !timingSafeEqual(provided, expected)) return new Response('Unauthorized', { status: 401, headers });
  // Each hour, turnout forecasts are frozen for plans now within a day of starting, so every forecast has the same lead (openspec people-graph, D12).
  await freezeForecasts(db()).catch(logged('api/cron/campus-feeds: freezeForecasts', undefined));
  try {
    return Response.json(await readFeeds(db(), { read: gatewayEventReader }), { headers });
  } catch {
    return Response.json({ error: 'Feeds unavailable' }, { status: 503, headers });
  }
}
