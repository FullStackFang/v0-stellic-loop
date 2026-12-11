import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import type { GroupRoute } from '@/lib/emba/group-path';
import { gameDeck } from '@/lib/people/close-game';
import { sayAction } from '@/app/c/close/actions';
import { CloseGame } from '@/app/c/close/game';
import { closeRoundAction } from '../actions';
import { GettingReady, loadGames, splashOf } from '../load';
import { Splash } from '../splash';

export const dynamic = 'force-dynamic';

/**
 * Who's close in one club (openspec official-club D7, D8; club-games-nyt D4), under the club's head: its splash, then the
 * board. Every round is about the person playing and others placed in the same club, with animal faces only. What they
 * answer is kept for the admin and the agents, never shown to anyone in the club; a round played through counts as
 * Who's close played today. A classmate who has not joined, or has no contact on the list, goes back to Games.
 */
export default async function ClubClosePage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params;
  const loaded = await loadGames(route, '/close');
  if ('stop' in loaded) return loaded.stop;
  const { games, head, base, today } = loaded;
  if (!games.member || !games.mine) redirect(`${base}/games`);
  const game = <div className="cs-close"><CloseGame deck={await gameDeck(db(), games.club, games.mine)} save={sayAction.bind(null, games.club.namespace)}
    onRound={today ? closeRoundAction.bind(null, games.club.namespace) : undefined} back={`${base}/games`} /></div>;
  return <div className="gt gt-people">
    {head}
    {today ? <div className="kg"><Splash info={splashOf({ ...loaded, today }, 'close', {
      title: 'Who’s close', line: 'Pick who’s closest to each classmate. Eight quick ones.',
      how: ['Each question asks about you and classmates in the club. Tap who you’re closest to, then Submit.', 'Not sure skips it. Swipe, pick or sort, as each round asks.', 'What you answer is never shown to anyone in the club.'],
    })}>{game}</Splash></div> : <>{loaded.ready ? null : <GettingReady />}{game}</>}
  </div>;
}
