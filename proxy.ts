import { NextResponse, type NextRequest, type NextFetchEvent } from "next/server";
import { clerkClient, clerkMiddleware } from '@clerk/nextjs/server';
import { isAdmin } from "@/lib/campus/admin";
import { AT_COOKIE, frontIsCampus } from "@/lib/campus/schools";
import { ENTRY_COOKIE, entryFromUrl } from "@/lib/events";

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

/**
 * The pages of the current site that lead into groups (openspec loop-campus-rewards, design D17). With LOOP_FRONT=campus
 * they open for a signed-in person and send a signed-out visitor to `/`; whether that person is the admin or belongs
 * to a group is decided where the page is rendered (lib/emba/portal-session.ts), because that needs the database. The
 * older `/emba` pages stay the admin's alone. Sign-in stays reachable, and so does the link in every
 * email that stops the emails. An ask's own page and the answer link Loop emails are left to their pages (loop-on-you,
 * design D12): those open for the members of the ask's group and decide that themselves. Crons, the routes members' assistants connect through, the legal pages and /demo are
 * not on this list and are never gated.
 */
export function leadsIntoGroups(path: string): boolean {
  if (under(path, '/groups/sign-in') || under(path, '/emba/sign-in') || under(path, '/groups/reach/stop') || under(path, '/groups/reach/answer')) return false;
  return under(path, '/groups') || under(path, '/emba') || path.startsWith('/e/');
}
/** The campus app: the front door, the campus screen, share links and its sign-in. And the pages of the games Conga and Seats (app/conga, app/seats), which say who is playing: open to anyone, but the sign-in is read for it. Conga's game and its board are /conga/play and /conga/score; its pictures and scripts beside them are not read. */
const isCampus = (path: string) => path === '/' || path === '/conga' || path === '/conga/play' || path === '/conga/score' || path === '/seats' || under(path, '/c') || under(path, '/o') || under(path, '/places') || under(path, '/sign-in') || under(path, '/ext/connect') || under(path, '/find');
// A deal page and an invitation are open to anyone; the sign-in is read so the bar knows who is there (never a gate).
const usesSignIn = (path: string) => under(path, '/emba') || under(path, '/groups') || path.startsWith('/e/') || path.startsWith('/a/') || path.startsWith('/api/emba/documents/') || under(path, '/when') || under(path, '/book') || under(path, '/deal') || under(path, '/if');

// Whether a signed-in account is the admin. LOOP_ADMIN may list an email address, which the session does not carry,
// so the account is looked up, and the answer kept for a minute.
const known = new Map<string, { admin: boolean; until: number }>();
async function adminAccount(userId: string): Promise<boolean> {
  if (isAdmin({ subject: userId, verifiedEmail: null })) return true;
  if (!(process.env.LOOP_ADMIN ?? '').includes('@')) return false;
  const kept = known.get(userId);
  if (kept && kept.until > Date.now()) return kept.admin;
  let admin = false;
  try {
    const user = await (await clerkClient()).users.getUser(userId);
    const email = user.emailAddresses.find(each => each.id === user.primaryEmailAddressId && each.verification?.status === 'verified')?.emailAddress.trim().toLowerCase() ?? null;
    admin = isAdmin({ subject: userId, verifiedEmail: email });
  } catch { return false; }
  if (known.size > 500) known.clear();
  known.set(userId, { admin, until: Date.now() + 60_000 });
  return admin;
}

/**
 * Sign-in for the pages that use it, the admin gate (above), and how a visit entered, for event attribution. A
 * navigation from outside the site (a chat app, a pasted link) resets the entry from its URL:
 * a share token → proposal_link, else group_link. Navigation within the site
 * keeps it, so a share stays credited until the next outside entry.
 */
export function proxy(req: NextRequest,event:NextFetchEvent) {
  const path=req.nextUrl.pathname, front=frontIsCampus();
  // With the flag unset the front page is what it was: no sign-in work, nothing recorded.
  if(path==='/'&&!front) return NextResponse.next();
  if(usesSignIn(path)||isCampus(path)) {
    const gated=front&&leadsIntoGroups(path), toFront=()=>NextResponse.redirect(new URL('/',req.url));
    if(!(process.env.LOOP_AUTH_PROVIDER==='clerk'&&process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY&&process.env.CLERK_SECRET_KEY)) return gated?toFront():NextResponse.next();
    return clerkMiddleware(async auth=>{
      // The front door sends a signed-in person on to the campus they were last looking at. Decided here, before any of the
      // page is sent, it is one load. Left to the page (app/door.tsx), the door was drawn first and the campus loaded after
      // it: two loads, and the ticket twice. With no word of a campus the page still decides; the campus page checks it is theirs.
      // A campus page that could not be shown sends its visitor back as /?door: the campus is then forgotten, so the door decides, now and on the next visit.
      if(path==='/') { const at=req.cookies.get(AT_COOKIE)?.value; if(at&&req.nextUrl.searchParams.has('door')) { const on=NextResponse.next(); on.cookies.delete(AT_COOKIE); return on; } if(at&&/^[a-z0-9-]{1,64}$/.test(at)&&(await auth()).userId) return NextResponse.redirect(new URL(`/c/${at}`,req.url)); return; }
      if(!gated) return;
      const {userId}=await auth();
      if(!userId||(under(path,'/emba')&&!await adminAccount(userId))) return toFront();
    },{signInUrl:isCampus(path)||front?'/sign-in':'/groups/sign-in'})(req,event);
  }
  const res = NextResponse.next();
  const site = req.headers.get("sec-fetch-site");
  const isDocument = req.headers.get("sec-fetch-dest") === "document" || req.headers.get("accept")?.includes("text/html");
  const fromOutside = site !== "same-origin";
  const hasToken = req.nextUrl.searchParams.has("s");
  if ((isDocument && fromOutside) || hasToken || !req.cookies.get(ENTRY_COOKIE)) {
    res.cookies.set(ENTRY_COOKIE, entryFromUrl(req.nextUrl.searchParams), { httpOnly: true, sameSite: "lax", path: "/" });
  }
  return res;
}

export const config = {
  matcher: ["/", "/b/:path*", "/p/:path*", "/emba/:path*", "/groups/:path*", "/e/:path*", "/a/:path*","/api/emba/documents/:path*", "/c/:path*", "/o/:path*", "/places/:path*", "/sign-in/:path*", "/conga", "/conga/play", "/conga/score", "/seats", "/when/:path*", "/book/:path*", "/ext/connect", "/find/:path*", "/deal/:path*", "/if/:path*"],
};
