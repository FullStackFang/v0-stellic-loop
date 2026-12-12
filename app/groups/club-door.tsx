import type { ReactNode } from 'react';
import { db } from '@/lib/db';
import type { Principal } from '@/lib/emba/access';
import { ROOT_SLUG, groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { groupPictures } from '@/lib/emba/group-picture';
import { clubAt, myClubs } from '@/lib/clubs/official';
import { SuiteHead, type SuitePage } from './suite-nav';
import { JoinClub } from './join-club';

/**
 * For a page of a group the person cannot open (openspec official-club D3): when it is an official club and its list
 * holds them, the club's head and "Join the club" in place of the page. Otherwise null, and the page says what it
 * always said. Being on the list shows this door; only the press makes them a member.
 */
export async function clubDoor(principal: Principal, route: GroupRoute, here: SuitePage): Promise<ReactNode | null> {
  if ((route.slug ?? ROOT_SLUG) !== ROOT_SLUG) return null;
  try {
    const club = await clubAt(db(), route.namespace);
    const mine = club && (await myClubs(db(), principal.personId)).find(each => each.namespace === club.namespace);
    if (!club || !mine || mine.member) return null;
    const scope = { orgId: club.orgId, loopId: club.loopId }, picture = (await groupPictures(db(), [club.loopId])).get(club.loopId) ?? null;
    return <div className="gt gt-people">
      <SuiteHead official locked group={{ namespace: club.namespace, slug: ROOT_SLUG, orgName: club.name }} base={groupPath(club.namespace)} here={here} manager={false} money={false} tile={{ scope, picture, pane: null }} />
      <section className="ck-door" aria-label="Join the club">
        <p><b>You’re on the {club.name} list</b>The games are open to you now. Join to see the club’s plans and its groups.</p>
        <JoinClub namespace={club.namespace} />
      </section>
    </div>;
  } catch { return null; }
}
