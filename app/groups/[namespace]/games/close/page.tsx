import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { gameDeck } from '@/lib/people/close-game';
import { SuiteHead } from '@/app/groups/suite-nav';
import { sayAction } from '@/app/c/close/actions';
import { CloseGame } from '@/app/c/close/game';
import { clubGames } from '../club-games';

export const dynamic = 'force-dynamic';

/**
 * Who's close in one club (openspec official-club D7, D8), under the club's head: every round is about the person
 * playing and others placed in the same club, with animal faces only. What they answer is kept for the admin and the
 * agents, never shown to anyone in the club. A classmate who has not joined, or has no contact on the list, goes back to Games.
 */
export default async function ClubClosePage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params, base = groupPath(route.namespace);
  const principal = await getPortalPrincipal();
  if (!principal) return <section className="lt-editor"><h1>Group unavailable</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent(`${base}/games/close`)}`}>Sign in</Link></section>;
  const games = await clubGames(principal, route);
  if (games === 'none') notFound();
  if (games === 'closed') return <section className="lt-editor"><h1>Group unavailable</h1><p role="alert">This private group is unavailable or your access changed.</p></section>;
  if (!games.member || !games.mine) redirect(`${base}/games`);
  const { club, group, tile, manager, money, mine } = games;
  return <div className="gt gt-people">
    <SuiteHead official group={group} base={base} here="games" manager={manager} money={money} tile={tile} />
    <div className="cs-close"><CloseGame deck={await gameDeck(db(), club, mine)} save={sayAction.bind(null, club.namespace)} /></div>
  </div>;
}
