import { db } from '@/lib/db';
import type { GroupRoute } from '@/lib/emba/group-path';
import { dailyCrossword } from '@/lib/games/crossword';
import { crosswordDoneAction } from '../actions';
import { DoneForToday, GettingReady, loadGames, resultsOf, splashOf } from '../load';
import { Splash } from '../splash';
import { XwGame } from '../xw-game';

export const dynamic = 'force-dynamic';

/**
 * The class crossword in one club: its splash, then the day's puzzle, the same for the whole class. Once it is filled
 * in, the results card when the whole day is done, else a note to come back tomorrow. For anyone on the club's list.
 */
export default async function CrosswordPage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params;
  const loaded = await loadGames(route, '/crossword');
  if ('stop' in loaded) return loaded.stop;
  const { head, today, games } = loaded;
  if (!today) return <div className="gt gt-people">{head}<GettingReady /></div>;
  const l = { ...loaded, today };
  const puzzle = today.games.xw.state === 'done' ? null : await dailyCrossword(db(), games.club, today.day);
  return <div className="gt gt-people">
    {head}
    <div className="kg">
      {puzzle
        ? <Splash info={splashOf(l, 'xw', {
          title: 'Class crossword', line: 'Classmates’ first names, clued by who they are.',
          how: ['Every answer is a classmate’s first name. Each clue is who they are: what they do and where they’re based.', 'Tap a square or a clue, then type. Tap the square you’re on again to turn.', 'A name you get shows their face. Stuck? Reveal fills the name you’re on.'],
        })}><XwGame puzzle={puzzle} done={crosswordDoneAction.bind(null, games.club.namespace)} /></Splash>
        : today.allDone ? await resultsOf(l) : <DoneForToday l={l} name="crossword" none={today.games.xw.state !== 'done'} />}
    </div>
  </div>;
}
