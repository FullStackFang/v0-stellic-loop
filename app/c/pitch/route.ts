// The pitch demo's live count (lib/campus/pitch-run.ts). GET is read by the judges' phones at /run and by the
// presenter's screen (public/demo/pitch.html) about once a second. POST {in: true|false} is a phone's I'm in, kept with
// the browser's random number (the lp_v cookie of app/c/seen); nobody signs in. POST {reset: need} starts it over and
// is the admin's alone. Before the migration is run every answer is the four from the deck.
import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { db } from '@/lib/db';
import { isAdmin } from '@/lib/campus/admin';
import { getSignedInPrincipal } from '@/lib/emba/portal-session';
import { readRun, resetRun, tapRun, unpressed } from '@/lib/campus/pitch-run';
import { limited } from '@/lib/ratelimit';
import { logged } from '@/lib/errors/logged';

export const dynamic = 'force-dynamic';
const VISITOR = 'lp_v';
const fresh = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const mineOf = async () => { const kept = (await cookies()).get(VISITOR)?.value; return kept && /^[0-9a-f]{32}$/.test(kept) ? kept : null; };
const missing = (error: unknown) => (error as { code?: string })?.code === '42P01';

export async function GET() {
  try { return fresh(await readRun(db(), await mineOf())); }
  catch (error) { if (missing(error)) return fresh(unpressed()); throw error; }
}

export async function POST(request: Request) {
  try { return await press(request); }
  catch (error) { if (missing(error)) return fresh({ error: 'the count is not set up yet' }, 503); throw error; }
}

async function press(request: Request) {
  if ((request.headers.get('sec-fetch-site') ?? 'same-origin') !== 'same-origin') return fresh({ error: 'not here' }, 403);
  if (await limited('pitch')) return fresh({ error: 'slow down' }, 429);
  const body = await request.json().catch(() => null) as { in?: unknown; reset?: unknown } | null;
  if (body && typeof body.reset === 'number') {
    if (!isAdmin(await getSignedInPrincipal().catch(logged('c/pitch: getSignedInPrincipal', null)))) return fresh({ error: 'admin only' }, 403);
    return fresh(await resetRun(db(), body.reset));
  }
  if (!body || typeof body.in !== 'boolean') return fresh({ error: 'say in: true or false' }, 400);
  const jar = await cookies();
  let visitor = await mineOf();
  if (!visitor) {
    visitor = randomBytes(16).toString('hex');
    jar.set(VISITOR, visitor, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 31_536_000 });
  }
  return fresh(await tapRun(db(), visitor, body.in));
}
