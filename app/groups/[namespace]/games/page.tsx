import Link from 'next/link';
import { notFound } from 'next/navigation';
import { animal, animalOf } from '@/lib/campus/animals';
import { isAdmin } from '@/lib/campus/admin';
import { groupHandle, groupHref, groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { SuiteHead } from '@/app/groups/suite-nav';
import { JoinClub } from '@/app/groups/join-club';
import { clubGames, closeTicket } from './club-games';

export const dynamic = 'force-dynamic';

/**
 * An official club's Games (openspec official-club D7, public/demo/mockups-official-club.html): the Who's close ticket,
 * then the groups in the club. For a member, or a classmate on the club's list who has not joined, who sees "Join the
 * club" where Play would be. Not found for any group that is not a top-level official club.
 */
export default async function GamesPage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params, base = groupPath(route.namespace);
  const principal = await getPortalPrincipal();
  if (!principal) return <section className="lt-editor"><h1>Group unavailable</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent(`${base}/games`)}`}>Sign in</Link></section>;
  const games = await clubGames(principal, route);
  if (games === 'none') notFound();
  if (games === 'closed') return <section className="lt-editor"><h1>Group unavailable</h1><p role="alert">This private group is unavailable or your access changed.</p></section>;
  const { club, group, tile, manager, money, member, mine, inside, canStart } = games;
  const ticket = await closeTicket(club), admin = isAdmin(principal);
  // A member plays from their own contact on the list; the admin plays the organizer's version, with photos.
  const play = ticket.people < 2 ? null : mine ? `${base}/games/close` : admin ? `/c/admin/close?club=${club.namespace}` : null;
  return <div className="gt gt-people">
    <SuiteHead official group={group} base={base} here="games" manager={manager} money={money} tile={tile} />
    <div className="ck-lane">
      <section className="ck-ticket" aria-label="Who’s close">
        <div className="ck-ticket-pic">
          {/* eslint-disable-next-line @next/next/no-img-element -- icons from public/animals */}
          <div className="ck-faces" aria-hidden="true">{ticket.faces.map(id => <img key={id} src={animal(animalOf(id))} alt="" />)}</div>
          <span className="ck-splat">Who’s close</span>
        </div>
        <p className="ck-ticket-txt"><b>Who you hang out with in the club</b>Short rounds about classmates. What you answer is never shown to anyone in the club.</p>
        <div className="ck-ticket-stub">
          {ticket.people < 2 ? <span>Not enough classmates yet</span> : <span>2 min · {ticket.played} played</span>}
          {!member ? <JoinClub namespace={club.namespace} />
            : play ? <Link className="ck-go" href={play}>Play</Link>
            : ticket.people >= 2 && <small>Sign in with the email the club’s list has for you to play</small>}
        </div>
      </section>
    </div>
    {member && (inside.length > 0 || canStart) && <nav className="ck-subs" aria-label="Groups in this club">
      <span className="ck-tab">Groups in this club</span>
      {inside.map(each => <Link key={each.loopId} href={groupHref(each)}>{each.orgName}</Link>)}
      {canStart && <Link className="ck-start" href={`/groups/new?in=${encodeURIComponent(groupHandle(group))}`}>Start a group in the club</Link>}
    </nav>}
  </div>;
}
