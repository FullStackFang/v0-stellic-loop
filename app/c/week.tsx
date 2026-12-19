import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { CampusScreen } from '@/components/campus/screen';
import { SiteFoot } from '@/components/campus/foot';
import { LookingAt } from '@/components/campus/looking-at';
import { SignOut } from '@/components/campus/sign-out';
import { db } from '@/lib/db';
import { clerkPortalConfigured } from '@/lib/emba/clerk-identity';
import { listCampuses, weekListings, type Campus } from '@/lib/campus/listings';
import { FRONT_DOOR, schoolOf, SWAP_TICKET } from '@/lib/campus/schools';
import { campusScreen, type ShareLink } from '@/lib/campus/screen';
import { campusViewer, mayUse, signInHref } from '@/lib/campus/session';
import { barGroups } from '@/lib/campus/bar-groups';
import { asksFor, intentsOn, intentsReady } from '@/lib/campus/intents';
import { OnYou, startOnYou } from './on-you';
import { barDoor } from './site-bar';
import { BarCodePill } from './bar-code';
import { passesOf } from '@/lib/deal/account';
import { OnYouWait } from '@/components/campus/on-you';
import { logged } from '@/lib/errors/logged';

/**
 * "This week" for one campus, as the person looking may see it. A signed-in person belongs to one school: another
 * school's address sends them to their own, and someone at no school goes to the games (Doodles). The admin opens any.
 * `back` is where sign-in returns to. `link` is the share link the page was opened from, if any. `post` opens the
 * posting panel with an event page's link in it.
 */
export async function Week({ campus, back, link, post }: { campus: Campus; back: string; link?: ShareLink; /** A link to start a plan from (?post=). */ post?: string }) {
  const viewer = await campusViewer();
  if (viewer && !mayUse(viewer, campus)) {
    if (viewer.campus) redirect(`/c/${viewer.campus.slug}`);
    // At no school: the door knows where they go (their club's games, else Doodles), and is not sent back here.
    redirect(FRONT_DOOR);
  }
  if (viewer) startOnYou();
  // The list of campuses, the sign-in card and the wants wait on nothing the screen reads: all are read beside it. Read one
  // after the other, as they were, each cost the page a trip to the database of its own.
  const wantsOf = async () => { if (!await intentsReady(db())) return null; const [rows, asks] = await Promise.all([intentsOn(db(), campus.id, viewer?.personId ?? null), viewer ? asksFor(db(), campus.id, viewer.personId) : []]); return { slug: campus.slug, campus: campus.name, rows, asks }; };
  // The campuses of this school, when it has more than one: what the swap on the map offers. The other campuses' weeks are counted here, beside the screen.
  const partsOf = async () => {
    const parts = (await listCampuses(db())).filter(each => schoolOf(each.slug) === schoolOf(campus.slug) && SWAP_TICKET[each.slug]);
    return parts.length < 2 ? [] as { each: Campus; count: number | null }[] : Promise.all(parts.map(async each => ({ each, count: each.id === campus.id ? null : (await weekListings(db(), each)).length })));
  };
  const [screen, groups, parts, door, wants, passes] = await Promise.all([campusScreen(db(), campus, viewer && { personId: viewer.personId, admin: viewer.admin, groups: [] }, { link }), viewer ? barGroups(viewer.principal) : [], partsOf(), viewer ? undefined : barDoor(back),
    // Wants and what the viewer is asked on them (openspec conditional-intents). Nothing until that migration has run.
    wantsOf(),
    // The bar codes of deals this account said I'm in to, under any of its addresses, until each deal is over.
    viewer ? passesOf(db(), viewer.personId, viewer.principal.verifiedEmail).catch(logged('c/week: passesOf', [])) : []]);
  // This campus's own count is the screen's, which read its week after its first read of the day made the deals' listings.
  const swap = await Promise.all(parts.map(async ({ each, count }) => ({ slug: each.slug, ...SWAP_TICKET[each.slug], count: count ?? screen.week ?? (await weekListings(db(), each)).length, home: !!viewer && !viewer.admin && viewer.campus?.id === each.id, here: each.id === campus.id })));
  return <><LookingAt slug={campus.slug} /><CampusScreen screen={screen} groups={groups} swap={swap} signInHref={signInHref(back)} door={door} openId={link?.listingId ?? null} postLink={post ?? null} wants={wants} signOut={viewer && clerkPortalConfigured() ? <SignOut /> : null} code={passes.length > 0 ? <BarCodePill passes={passes} /> : null} onYou={viewer ? <Suspense key="on-you" fallback={<OnYouWait groups={groups} />}><OnYou going={screen.tickets.filter(ticket => ticket.mine).map(ticket => ({ id: ticket.id, title: ticket.title, when: `${ticket.day} ${ticket.time}`, href: `/o/${ticket.mine!.token}`, place: ticket.place, people: ticket.going, faces: ticket.mine!.members.flatMap(member => member.photo ? [member.photo] : []).slice(0, 4) }))} /></Suspense> : null} /><SiteFoot home={`/c/${campus.slug}`} /></>;
}
