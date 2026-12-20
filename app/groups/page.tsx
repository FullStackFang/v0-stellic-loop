import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ViewTransition } from 'react';
import { db } from '@/lib/db';
import { getPortalPrincipal, portalGroupTree } from '@/lib/emba/portal-session';
import { groupHandle, groupHref, treeOrder } from '@/lib/emba/group-path';
import { listArchivedGroups, type ArchivedGroup } from '@/lib/emba/group-tree';
import { listReceivedInvitations, type ReceivedInvitation } from '@/lib/emba/invitations';
import { ActionForm } from '@/components/emba/portal-forms';
import { acceptInvite, declineInvite } from './actions';
import { GroupList } from './group-list';
import { restoreGroupAction } from './organize-actions';
import { InvitationLink } from './invitation-link';
import { InvitationPaste } from './invitation-paste';
import { DOODLES_PAGE } from '@/lib/campus/doodles';
import { waitingFirst } from '@/lib/home/landing';
import { onYouRead } from '@/app/c/on-you';
import { Arrow, Rings } from '@/components/LoopGlyphs';
import { mayStartTopLevel } from '@/lib/emba/workspaces';
import { groupPictureMap } from '@/lib/emba/group-picture';
import { logged } from '@/lib/errors/logged';
import { joinPreview, type JoinPreview } from '@/lib/people/grants';
import { WhatTheyWillSee } from '@/components/people/what-they-see';

export const dynamic = 'force-dynamic';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
// An invitation and the group it becomes share a name, so accepting morphs the plate into its row.
const morph = (loopId: string) => `lp-group-${loopId}`;

// Accepting shows what the group will see, and records the member's choices (openspec member-control). The page reads each preview first.
function InviteActions({ invite, preview }: { invite: ReceivedInvitation; preview: JoinPreview | null | undefined }) {
  return <div className="lp-arrival-acts">
    <ActionForm action={acceptInvite} label="Accept"><input type="hidden" name="id" value={invite.id} />{preview && <><input type="hidden" name="choices" value="1" /><WhatTheyWillSee preview={preview} /></>}</ActionForm>
    <ActionForm action={declineInvite} label="Decline"><input type="hidden" name="id" value={invite.id} /></ActionForm>
  </div>;
}

export default async function GroupsPage() {
  const principal = await getPortalPrincipal();
  if (!principal) redirect('/groups/sign-in');
  let groups, invitations;
  try {
    [groups, invitations] = await Promise.all([portalGroupTree(principal).then(treeOrder), listReceivedInvitations(db(), principal)]);
  } catch {
    return <section className="lt-editor"><h1>Groups unavailable</h1><p role="alert">Your access may have changed. Reload to try again.</p></section>;
  }
  const ownerAllowed = mayStartTopLevel(principal), listed = groups;
  // What waits on the person in each group, from the bar's own read (shared within the page view): those groups come first.
  // The pictures, the invitations' previews and the archived groups need only the groups and invitations, not what waits,
  // so they are read beside it and not after it. Putting the waiting groups first changes only their order, never which they are.
  const [onYou, pictures, previewed, archived] = await Promise.all([onYouRead().catch(logged('groups: onYouRead', null)),
    groupPictureMap(db(), listed.map(group => group.loopId)),
    Promise.all(invitations.map(async each => [each.id, await joinPreview(db(), principal, each).catch(logged('groups: joinPreview', null))] as const)),
    // The archived groups this person may restore. Read only for someone who runs a group; a failure leaves the page without the list.
    ownerAllowed || listed.some(group => group.canStart) ? listArchivedGroups(db(), principal).catch(logged('groups: listArchivedGroups', [] as ArchivedGroup[])) : [] as ArchivedGroup[]]);
  const waits = new Map((onYou?.mine ?? []).map(group => [group.id, group.on] as const));
  groups = waitingFirst(groups, waits);
  const [invite, ...moreInvites] = invitations;
  const previews = new Map(previewed);
  // One way to start a group, for anyone with a verified email or an owner or organizer of any group: the start page.
  const create = (ownerAllowed || groups.some(group => group.canStart)) && <Link className="lp-btn lp-create" href="/groups/new">Start a group<Arrow /></Link>;
  // Someone who may start a group and has none yet: starting one is the page, not a link at the bottom of it.
  // Only a pilot owner is expected to arrive with nothing: anyone else with no group is more likely waiting for an invitation.
  const first = (process.env.LOOP_PILOT_OWNER_SUBJECTS ?? '').split(',').some(subject => subject.trim() === principal.subject) && ownerAllowed && !invite && groups.length === 0;

  return <>
    <p className="lp-crumbs"><b>Groups</b></p>

    {invite ? <ViewTransition name={morph(invite.loopId)} share="lp-morph" default="none">
      <section className="lp-arrival" aria-labelledby="invite-title">
        <div>
          <p className="lp-signin-kick">An invitation for you</p>
          <h1 id="invite-title">Join <em>{invite.groupName}.</em></h1>
          <p className="lp-arrival-meta">As {invite.role === 'organizer' || invite.role === 'owner' ? 'an' : 'a'} {invite.role} · Expires {day(invite.expiresAt)} · Only your verified email can accept</p>
          <InviteActions invite={invite} preview={previews.get(invite.id)} />
        </div>
        <div className="lp-arrival-art"><Rings inline /></div>
      </section>
    </ViewTransition>
    : groups.length === 0 ? <section className="lp-arrival" aria-labelledby="wait-title">
      <div>
        <p className="lp-signin-kick">Signed in</p>
        {/* Not in a group yet (openspec after-sign-in): start one, or open the invitation; the games one row down. */}
        <h1 id="wait-title">{first ? <>Start <em>your group.</em></> : <>You’re not in a group <em>yet.</em></>}</h1>
        <p className="lp-arrival-meta">{first ? 'Name it, drop in what the group needs, and invite people. Invited to someone else’s group? Paste the link here.' : ownerAllowed ? 'Start your own, or wait for an invitation: when someone invites your email, it shows up right here. Got the link already? Paste it.' : 'Groups are invite-only. When someone invites your email, it shows up right here. Got the link already? Paste it.'}</p>
        {ownerAllowed && <p><Link className="lp-ng-create" href="/groups/new">Start your group</Link></p>}
        <InvitationPaste />
        {!first && <p className="lp-arrival-meta">While you wait: <Link className="lp-btn" href={DOODLES_PAGE}>Play the games</Link></p>}
      </div>
      <div className="lp-arrival-art"><Rings inline /></div>
    </section>
    : <section className="lp-plate" aria-labelledby="groups-title">
      <Rings inline />
      <div><h1 id="groups-title">Your groups</h1><p>Ask your assistant about any of them. It answers from what each group has saved.</p></div>
    </section>}

    {moreInvites.length > 0 && <section className="lp-section" aria-labelledby="more-title">
      <div className="lp-sechead"><h2 id="more-title">More invitations <span>{moreInvites.length}</span></h2></div>
      <ul className="lp-list">{moreInvites.map(more => <li key={more.id} className="lp-grouprow">
        <ViewTransition name={morph(more.loopId)} share="lp-morph" default="none"><span className="lp-grouptile"><Rings /></span></ViewTransition>
        <div><b>{more.groupName}</b><span className="emba-meta">As {more.role} · Expires {day(more.expiresAt)}</span></div>
        <InviteActions invite={more} preview={previews.get(more.id)} />
      </li>)}</ul>
    </section>}

    {groups.length > 0 ? <section className="lp-section" aria-labelledby="list-title">
      <div className="lp-sechead"><h2 id="list-title">{invite ? 'Your groups' : 'Groups'} <span>{groups.length}</span></h2>{create}</div>
      <GroupList groups={groups.map(group => ({ id: group.loopId, parent: group.parentLoopId, orgId: group.orgId, depth: group.depth, name: group.orgName, handle: groupHandle(group), href: groupHref(group), canRename: group.canStart, canArchive: group.canArchive, picture: pictures[group.loopId], waits: waits.get(group.loopId) ?? 0 }))} />
      <InvitationLink />
    </section>
    : <section className="lp-help" aria-label="If your invitation hasn't arrived">
      <div><b>Invited at another email?</b><p>Sign out from your account menu and sign in with that one. An invitation only opens for the address it went to.</p></div>
      <div><b>Connect your assistant now</b><p>It can reach each group once you join and grant it access.</p><Link href="/groups/connections">Assistants</Link></div>
      {/* Starting a group is on the plate above; here only who sends invitations. */}
      <div><b>Who sends invitations?</b><p>The person who runs your group, from the group’s Members page.</p></div>
      {invite && <InvitationLink />}
    </section>}

    {archived.length > 0 && <section className="lp-section" aria-labelledby="archived-title">
      <div className="lp-sechead"><h2 id="archived-title">Archived <span>{archived.length}</span></h2></div>
      <ul className="lp-list">{archived.map(group => <li key={group.loopId} className="lp-archived">
        <div><b>{group.name}</b><span className="lp-handle">{group.handle}</span><span className="emba-meta">Archived {day(new Date(group.archivedAt).toISOString())}{group.inside > 0 && ` · with ${group.inside} ${group.inside === 1 ? 'group' : 'groups'} inside`}</span></div>
        <ActionForm action={restoreGroupAction} label="Restore"><input type="hidden" name="orgId" value={group.orgId} /><input type="hidden" name="loopId" value={group.loopId} /></ActionForm>
      </li>)}</ul>
    </section>}
  </>;
}
