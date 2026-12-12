import { db } from '@/lib/db';
import type { GroupRoute } from '@/lib/emba/group-path';
import { dailyWordGames } from '@/lib/games/word-games';
import { wordGameDoneAction } from '../word-actions';
import { DoneForToday, GettingReady, loadGames, resultsOf, splashOf } from '../load';
import { Splash } from '../splash';
import { FoursGame } from '../word-games';

export const dynamic = 'force-dynamic';

/**
 * Fours in one club (public/demo/mockups-games-ideas.html): its splash, then the day's puzzle from the class list,
 * the same for the whole class. Once done, the results card when the whole day is done, else a note to come back.
 */
export default async function FoursPage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params;
  const loaded = await loadGames(route, '/fours');
  if ('stop' in loaded) return loaded.stop;
  const { head, today, games } = loaded;
  if (!today) return <div className="gt gt-people">{head}<GettingReady /></div>;
  const l = { ...loaded, today };
  const words = today.games.fours.state === 'done' ? null : await dailyWordGames(db(), games.club, today.day);
  return <div className="gt gt-people">
    {head}
    <div className="kg">
      {words?.fours
        ? <Splash info={splashOf(l, 'fours', {
          title: 'Fours', line: 'Sixteen classmates. Four groups of four.',
          how: ["Find four classmates who share something: their work, or where they live.", "Pick four, then Submit. Each classmate is in one group only.", "Four mistakes and the groups show. A group found shows who’s in it."],
        })}><FoursGame fours={words.fours} done={wordGameDoneAction.bind(null, games.club.namespace, 'fours')} /></Splash>
        : today.allDone ? await resultsOf(l) : <DoneForToday l={l} name="Fours" none={today.games.fours.state !== 'done'} />}
    </div>
  </div>;
}
