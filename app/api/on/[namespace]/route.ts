import { db } from '@/lib/db';
import { outsideOn } from '@/lib/emba/team-conditions';
import { logged } from '@/lib/errors/logged';

// What an official club has on, for anyone's assistant without a Loopd sign-in (openspec tool-members, spec
// member-assistant-answers, "Anyone's assistant can ask what is on, counts only"): events with when, where and how many
// are going, open headcounts with how many are counted, and the link to join each. Never a name. Plain JSON any
// assistant can fetch: GET /api/on/<club>.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'public, max-age=60', 'Access-Control-Allow-Origin': '*' };

export async function GET(_request: Request, { params }: { params: Promise<{ namespace: string }> }) {
  const { namespace } = await params;
  const on = await outsideOn(db(), namespace.toLowerCase()).catch(logged('api/on: outsideOn', undefined));
  if (on === undefined) return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  if (!on) return Response.json({ error: 'not_found', note: 'Only official clubs answer here. A member can connect their own assistant to see more.' }, { status: 404, headers });
  return Response.json(on, { headers });
}
