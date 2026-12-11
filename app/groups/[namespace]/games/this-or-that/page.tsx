import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import type { GroupRoute } from '@/lib/emba/group-path';
import { dayStart } from '@/lib/games/clock';
import { totQueue } from '@/lib/games/this-or-that';
import { answerTotAction } from '../actions';
import { DoneForToday, GettingReady, loadGames, resultsOf, splashOf } from '../load';
import { Splash } from '../splash';
import { TotGame } from '../tot-game';

export const dynamic = 'force-dynamic';

/**
 * This or that in one club (openspec club-games-nyt D5): the splash, then today's questions on the board. Once they are
 * done, the results card when the whole day is, else a note to come back. For members; anyone else goes back to Games.
 */
export default async function ThisOrThatPage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params;
  const loaded = await loadGames(route, '/this-or-that');
  if ('stop' in loaded) return loaded.stop;
  if (!loaded.games.member) redirect(`${loaded.base}/games`);
  const { head, today } = loaded;
  if (!today) return <div className="gt gt-people">{head}<GettingReady /></div>;
  const l = { ...loaded, today };
  const queue = await totQueue(db(), loaded.principal.personId, loaded.games.club, dayStart(loaded.tz, new Date()));
  return <div className="gt gt-people">
    {head}
    <div className="kg">
      {queue.cards.length
        ? <Splash info={splashOf(l, 'tot', {
          title: 'This or that', line: 'Pick a side. See how the class splits.',
          how: ['Each question has two sides. Tap one, then Submit. Tap the other to change your mind first.', 'After you submit, see how the class split. Only totals, never who said what.', 'Three a day. Skip any you can’t call.'],
        })}><TotGame cards={queue.cards} answered={queue.answered} answer={answerTotAction.bind(null, loaded.games.club.namespace)} /></Splash>
        : today.allDone ? await resultsOf(l) : <DoneForToday l={l} name="This or that" none={today.games.tot.state === 'empty'} />}
    </div>
  </div>;
}
