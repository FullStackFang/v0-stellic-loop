import { db } from '@/lib/db';
import type { GroupRoute } from '@/lib/emba/group-path';
import { dailyWordGames } from '@/lib/games/word-games';
import { wordGameDoneAction } from '../word-actions';
import { DoneForToday, GettingReady, loadGames, resultsOf, splashOf } from '../load';
import { Splash } from '../splash';
import { TeamGame } from '../word-games';

export const dynamic = 'force-dynamic';

/**
 * Team guesser in one club (public/demo/mockups-games-ideas.html): its splash, then the day's puzzle from the class list,
 * the same for the whole class. Once done, the results card when the whole day is done, else a note to come back.
 */
export default async function TeamPage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params;
  const loaded = await loadGames(route, '/teams');
  if ('stop' in loaded) return loaded.stop;
  const { head, today, games } = loaded;
  if (!today) return <div className="gt gt-people">{head}<GettingReady /></div>;
  const l = { ...loaded, today };
  const words = today.games.team.state === 'done' ? null : await dailyWordGames(db(), games.club, today.day);
  return <div className="gt gt-people">
    {head}
    <div className="kg">
      {words?.team
        ? <Splash info={splashOf(l, 'team', {
          title: 'Team guesser', line: 'Five classmates. Which team is each on?',
          how: ["Each classmate is on a team by their work: Money, Health, Builders, Advisers, Makers, Founders or Public.", "Tap the team you think they’re on. The answer shows who else is on it.", "Five classmates a day, the same five for the whole class."],
        })}><TeamGame rounds={words.team} done={wordGameDoneAction.bind(null, games.club.namespace, 'team')} /></Splash>
        : today.allDone ? await resultsOf(l) : <DoneForToday l={l} name="Team guesser" none={today.games.team.state !== 'done'} />}
    </div>
  </div>;
}
