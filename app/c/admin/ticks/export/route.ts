import { db } from '@/lib/db';
import { DEALS } from '@/lib/deal/pledge';
import { campusViewer } from '@/lib/campus/session';
import { pactReady } from '@/lib/campus/pact';
import { pactCounts, pactCsv } from '@/lib/campus/pact-ticks';
import { logged } from '@/lib/errors/logged';

// The pilot's numbers for one deal (openspec im-in-if, design D12): counts only, split by whether the email named a
// sender. The admin's alone.
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const viewer = await campusViewer();
  const slug = new URL(request.url).searchParams.get('deal') ?? 'granny-annies';
  if (!viewer?.admin || !DEALS[slug] || !await pactReady(db()).catch(logged('c/admin/ticks/export: pactReady', false))) return new Response('Not found', { status: 404 });
  return new Response(pactCsv(await pactCounts(db(), slug)), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="loopd-${slug}-invitations.csv"`, 'Cache-Control': 'no-store' },
  });
}
