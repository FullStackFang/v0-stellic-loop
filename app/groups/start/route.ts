import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { getPortalPrincipal, portalGroupTree } from '@/lib/emba/portal-session';
import { ELSEWHERE, LAST_HOME, landing } from '@/lib/home/landing';
import { logged } from '@/lib/errors/logged';

export const dynamic = 'force-dynamic';

/**
 * Where the sign-in forms send a person when their link named no destination (openspec organizer-hub, design D6):
 * someone who runs a group to its Home, everyone else to `?else=`, which is only ever `/` or `/groups`.
 */
export async function GET(request: NextRequest) {
  const asked = request.nextUrl.searchParams.get('else') ?? '/', otherwise = (ELSEWHERE as readonly string[]).includes(asked) ? asked : '/';
  const principal = await getPortalPrincipal().catch(logged('groups/start: principal', null));
  const groups = principal ? await portalGroupTree(principal).catch(logged('groups/start: portalGroupTree', [])) : [];
  const last = (await cookies()).get(LAST_HOME)?.value;
  return NextResponse.redirect(new URL(landing(groups, last, otherwise), request.url));
}
