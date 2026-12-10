import { db } from '@/lib/db';
import { campusViewer } from '@/lib/campus/session';
import { researchRows, toCsv } from '@/lib/people/research';

// The field-test export (openspec people-graph, design D15): one row per person × plan, by id only. The admin's alone.
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const viewer = await campusViewer();
  if (!viewer?.admin) return new Response('Not found', { status: 404 });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(toCsv(await researchRows(db())), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="loopd-research-${day}.csv"`, 'Cache-Control': 'no-store' },
  });
}
