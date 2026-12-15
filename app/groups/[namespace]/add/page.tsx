import Link from 'next/link';
import { db } from '@/lib/db';
import { groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { Crumbs } from '@/app/groups/group-nav';
import { SuiteHead } from '@/app/groups/suite-nav';
import { isOfficial } from '@/lib/clubs/official';
import { duesReady } from '@/lib/dues/dues';
import { getPortalPrincipal, openGroup } from '@/lib/emba/portal-session';
import { joinLinkMode, listMembershipRequests } from '@/lib/emba/access-requests';
import { listScopedRoles } from '@/lib/emba/roles';
import { groupTile } from '@/lib/emba/group-picture';
import { addMember } from '../../actions';
import { replaceRequestLink, reviewRequest, setJoinLink } from '../../request-actions';
import { findReady, groupListing } from '@/lib/campus/groups-found';
import { campusOf } from '@/lib/campus/people';
import { listOnCampus, unlistFromCampus } from '../../listing-actions';
import { AddPerson, CampusListing, JoinLink, WaitingList, type Waiting } from '../members-panel';
import { logged } from '@/lib/errors/logged';

export const dynamic = 'force-dynamic';
// Drawing a group's picture, from the card on the group's tile, can take a minute.
export const maxDuration = 120;

/** How people come into a group: added by an owner or organizer, through the join link, or by asking. For owners and organizers only. */
export default async function AddPeoplePage({ params }: { params: Promise<GroupRoute> }) {
  const principal = await getPortalPrincipal(), route = await params, base = groupPath(route.namespace, route.slug);
  if (!principal) return <section className="lt-editor"><h1>Group unavailable</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent(`${base}/add`)}`}>Sign in</Link></section>;
  const opened = await openGroup(principal, route, async scope => {
    // Listing the roles is refused to anyone who does not manage the group, and so is this page.
    const roles = await listScopedRoles(db(), principal, scope.orgId, scope.loopId);
    const [requests, joinMode, campus] = await Promise.all([listMembershipRequests(db(), principal, scope), joinLinkMode(db(), principal, scope).catch(logged('groups/[namespace]/add: joinLinkMode', null)),
      // Listing on a campus (openspec campus-find-my-groups): shown once its tables exist, to someone with a campus.
      findReady(db()).then(ready => ready ? campusOf(db(), principal) : null)]);
    const listed = campus ? await groupListing(db(), scope) : null;
    return { roles, requests, joinMode, campus, listed, tile: await groupTile(db(), principal, scope) };
  }).catch(logged('groups/[namespace]/add: openGroup', null));
  if (!opened) return <section className="lt-editor"><h1>Group unavailable</h1><p role="alert">This page is for the owners and organizers of the group.</p><Link href={base}>Back to members</Link></section>;
  const { group, scope, data: { roles, requests, joinMode, campus, listed, tile } } = opened;
  const owner = roles.find(role => role.personId === principal.personId)?.effectiveRoles.includes('owner') ?? false;
  const waiting: Waiting[] = requests.map(request => ({ key: `r-${request.personId}`, personId: request.personId, name: request.name, at: new Date(request.requestedAt).toISOString() }));
  return <div className="gt gt-people">
    {group.trail.length > 1 && <Crumbs trail={group.trail} here="Add people" />}
    <SuiteHead official={await isOfficial(db(), scope).catch(logged('groups/[namespace]/add: isOfficial', false))} group={group} base={base} here="members" manager money={await duesReady(db()).catch(logged('groups/[namespace]/add: duesReady', false))} tile={tile} note={`${roles.length} ${roles.length === 1 ? 'person' : 'people'}`} asking={waiting.length} />
    <nav className="gt-bar" aria-label="Members sections"><Link href={base}>Everyone<span>{roles.length}</span></Link>
      <Link href={`${base}/add`} aria-current="page" aria-label={waiting.length ? `Add people, ${waiting.length} asking to join` : 'Add people'}>Add people{waiting.length > 0 && <span>{waiting.length}</span>}</Link></nav>
    <div className="lp-mb-add">
      <AddPerson scope={scope} isOwner={owner} actions={{ add: addMember }} />
      {owner && <JoinLink scope={scope} mode={joinMode ?? 'off'} actions={{ setLink: setJoinLink, replaceLink: replaceRequestLink }} />}
      {campus && <CampusListing scope={scope} campus={listed?.campus ?? campus.name} about={listed?.about ?? null} joinOff={joinMode === null} actions={{ list: listOnCampus, unlist: unlistFromCampus }} />}
      <WaitingList scope={scope} waiting={waiting} actions={{ review: reviewRequest }} />
    </div>
  </div>;
}
