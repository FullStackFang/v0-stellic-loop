import Link from 'next/link';
import { db } from '@/lib/db';
import { ROOT_SLUG, groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { Crumbs } from '@/app/groups/group-nav';
import { SuiteHead } from '@/app/groups/suite-nav';
import { clubDoor } from '@/app/groups/club-door';
import { isOfficial } from '@/lib/clubs/official';
import { duesReady } from '@/lib/dues/dues';
import { getPortalPrincipal, openGroup } from '@/lib/emba/portal-session';
import { listInvitations } from '@/lib/emba/invitations';
import { listMembershipRequests } from '@/lib/emba/access-requests';
import { listOrganizationMembers, listScopedRoles } from '@/lib/emba/roles';
import { grantScopedRole, removeOrgMembership, revokeScopedRole } from '@/app/emba/role-actions';
import { cancelInvite, saveTagHandle } from '../actions';
import { getMemberHandle, listMemberHandles } from '@/lib/emba/tags';
import { keptEmailsOf } from '@/lib/emba/clerk-identity';
import { CUSTOM, animal, animalOf, customFace } from '@/lib/campus/animals';
import { customFaces } from '@/lib/campus/custom-face';
import { pickedFaces } from '@/lib/campus/people';
import { groupTile } from '@/lib/emba/group-picture';
import { Roster, type Invited, type RoleName, type RosterPerson } from './members-panel';
import { logged } from '@/lib/errors/logged';
import { grantedFields } from '@/lib/people/grants';

export const dynamic = 'force-dynamic';
// Drawing a group's picture, from the card on the group's tile, can take a minute.
export const maxDuration = 120;
const RANK: RoleName[] = ['owner', 'organizer', 'member', 'follower'];
async function loadGroup(principal: NonNullable<Awaited<ReturnType<typeof getPortalPrincipal>>>, route: GroupRoute) {
  const opened = await openGroup(principal, route, async scope => {
  // Reads that do not wait on each other start together. What only a manager sees waits for the roles, which say whether this person is one.
  // The group's tile waits on nothing, so it starts now and is collected at the end, not read alone after everything else.
  const tile = groupTile(db(), principal, scope); tile.catch(() => null);
  const official = isOfficial(db(), scope).catch(logged('groups/[namespace]: isOfficial', false));
  const [roles, tagHandle] = await Promise.all([listScopedRoles(db(), principal, scope.orgId, scope.loopId).catch(logged('groups/[namespace]: listScopedRoles', null)), getMemberHandle(db(), principal, scope.orgId)]);
  const owner = roles?.find(role => role.personId === principal.personId)?.effectiveRoles.includes('owner') ?? false;
  // Each person's face is the animal they picked on the campus screen, or the one their id gives them. Read beside the lists below.
  const picking = pickedFaces(db(), (roles ?? []).map(role => role.personId).concat(principal.personId)).catch(logged('groups/[namespace]: pickedFaces', new Map<string, number>()));
  // A custom face is read as soon as the picks say who wears one, beside the lists below too.
  const making = picking.then(picks => customFaces(db(), [...picks].filter(([, pick]) => pick === CUSTOM).map(([id]) => id)).catch(logged('groups/[namespace]: customFaces', new Map<string, { token: string | null }>())));
  const [invitations, requests, members, handles, emails, pictured] = roles ? await Promise.all([
    listInvitations(db(), principal, scope.orgId, scope.loopId), listMembershipRequests(db(), principal, scope),
    // Removing a person from the whole group is done on the top-level group only: an inner group's owner is not shown its members.
    owner && (route.slug ?? ROOT_SLUG) === ROOT_SLUG ? listOrganizationMembers(db(), principal, scope.orgId, scope.loopId) : null,
    listMemberHandles(db(), principal, scope.orgId, scope.loopId).catch(() => ({} as Record<string, string>)),
    // Listing the roles succeeded, so this person is an owner or organizer here: they see each person's sign-in address, to tell people apart.
    keptEmailsOf(db(), roles.map(role => role.personId)).catch(() => ({} as Record<string, string>)),
    // A member's own picture shows only where they granted it (openspec member-control); otherwise the animal their id gives them.
    grantedFields(db(), scope, roles.map(role => role.personId)).catch(logged('groups/[namespace]: grantedFields', new Map()))]) : [null, null, null, null, null, new Map()];
  const picks = await picking, made = await making;
  return { roles, invitations, requests, owner, members, tagHandle, handles, emails, picks, made, pictured, tile: await tile, official: await official };
  });
  return opened && { group: opened.group, scope: opened.scope, ...opened.data };
}

export default async function GroupPage({ params }: { params: Promise<GroupRoute> }) {
  const principal = await getPortalPrincipal();
  if (!principal) return <section className="lt-editor"><h1>Group unavailable</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent(`${groupPath((await params).namespace, (await params).slug)}`)}`}>Sign in</Link></section>;
  const route = await params, base = groupPath(route.namespace, route.slug);
  // Whether dues are open waits on nothing, so it is read beside the group and collected where the head is drawn.
  const money = duesReady(db()).catch(logged('groups/[namespace]: duesReady', false));
  const data = await loadGroup(principal, route).catch(logged('groups/[namespace]: loadGroup', null));
  if (!data) return await clubDoor(principal, route, 'members') ?? <section className="lt-editor"><h1>Group unavailable</h1><p role="alert">This private group is unavailable or your access changed.</p></section>;
  const { group, scope, roles, invitations, requests, owner, members, tagHandle, handles, emails, picks, made, pictured, tile, official } = data;
  const faceOf = (id: string) => { if (roles && id !== principal.personId && !pictured.get(id)?.has('photo')) return animal(animalOf(id)); const pick = picks.get(id), own = made.get(id)?.token; return pick === CUSTOM && own ? customFace(own) : animal(pick === undefined || pick < 0 ? animalOf(id) : pick); };
  const top = group.slug === ROOT_SLUG;
  const mayRemove = new Set(members?.map(member => member.personId));
  // A person who does not manage the group is shown their own row only: who else is in it stays with the owners and organizers.
  const people: RosterPerson[] = roles
    ? roles.map(role => {
        const shown = RANK.find(name => role.effectiveRoles.includes(name)) ?? 'member', isYou = role.personId === principal.personId;
        const high = shown === 'owner' || shown === 'organizer' || role.directRole === 'owner' || role.directRole === 'organizer';
        const canSetRole = owner || !high;
        return { personId: role.personId, face: faceOf(role.personId), name: role.name, profile: isYou ? undefined : `${base}/people/${role.personId}`, email: emails?.[role.personId] ?? null, role: shown, handle: isYou ? tagHandle : handles?.[role.personId] ?? null, isYou, canSetRole,
          remove: mayRemove.has(role.personId) ? 'group' as const : !top && role.directRole && canSetRole ? 'role' as const : null };
      }).sort((a, b) => Number(b.isYou) - Number(a.isYou) || a.name.localeCompare(b.name))
    : [{ personId: principal.personId, face: faceOf(principal.personId), name: 'You', email: null, role: 'member', handle: tagHandle, isYou: true, canSetRole: false, remove: null }];
  const invited: Invited[] = (invitations ?? []).filter(invite => !invite.accepted_at && !invite.revoked_at && new Date(invite.expires_at) > new Date())
    .map(invite => ({ id: invite.id, email: invite.recipient_email, name: invite.recipient_name, role: invite.role, until: new Date(invite.expires_at).toISOString() }))
    .sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email));
  return <div className="gt gt-people">
      {group.trail.length > 1 && <Crumbs trail={group.trail} here="Members" />}
      <SuiteHead official={official} group={group} base={base} here="members" manager={Boolean(roles)} money={await money} tile={tile} note={roles ? `${roles.length} ${roles.length === 1 ? 'person' : 'people'}` : null} asking={requests?.length ?? 0} />
      {roles && <nav className="gt-bar" aria-label="Members sections"><Link href={base} aria-current="page">Everyone<span>{roles.length}</span></Link>
        <Link href={`${base}/add`} aria-label={requests?.length ? `Add people, ${requests.length} asking to join` : 'Add people'}>Add people{requests && requests.length > 0 && <span>{requests.length}</span>}</Link></nav>}
      {/* The list is the page. Adding people, the join link and the people asking to join are on Add people. */}
      <div className="lp-mb-grid" data-solo={!roles || undefined} data-wide={Boolean(roles) || undefined}>
        <div>
          <Roster scope={scope} namespace={group.namespace} people={people} invited={invited} isOwner={owner} canLeave={top} actions={{ grant: grantScopedRole, revokeRole: revokeScopedRole, removeFromGroup: removeOrgMembership, saveTag: saveTagHandle, cancelInvite }} />
          {!roles && <p className="lp-mb-note">Owners and organizers manage membership. A tag lets teammates mention you in their assistant; it notifies no one and grants no access.{!top && ' To leave this group, ask one of its owners or organizers to remove you.'}</p>}
        </div>
      </div>
  </div>;
}
