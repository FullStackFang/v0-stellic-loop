import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { getPortalPrincipal, portalGroupTree } from '@/lib/emba/portal-session';
import { campusViewer } from '@/lib/campus/session';
import { myClubs } from '@/lib/clubs/official';
import { ELSEWHERE, LAST_HOME, START, landing } from '@/lib/home/landing';
import { logged } from '@/lib/errors/logged';

export const dynamic = 'force-dynamic';

/**
 * Where the sign-in forms send a person when their link named no destination (openspec after-sign-in, design D1):
 * `?then=start` to the start page, someone who runs a group to its Home, a member to their group or groups, and
 * anyone else to `?else=` (only ever `/` or `/groups`) when the front door has a place for them, else their groups.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const asked = params.get('else') ?? '/', otherwise = (ELSEWHERE as readonly string[]).includes(asked) ? asked : '/';
  const principal = await getPortalPrincipal().catch(logged('groups/start: principal', null));
  const groups = principal ? await portalGroupTree(principal).catch(logged('groups/start: portalGroupTree', [])) : [];
  const last = (await cookies()).get(LAST_HOME)?.value;
  // The front door places someone at a school, the admin, and someone on an official club's class list.
  const viewer = principal ? await campusViewer().catch(logged('groups/start: campusViewer', null)) : null;
  const placed = !!(viewer?.campus || viewer?.admin) || (viewer ? (await myClubs(db(), viewer.personId).catch(logged('groups/start: myClubs', []))).length > 0 : false);
  return NextResponse.redirect(new URL(landing(groups, last, otherwise, { start: params.get('then') === START, placed }), request.url));
}
