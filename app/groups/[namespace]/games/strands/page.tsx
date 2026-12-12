import { db } from '@/lib/db';
import type { GroupRoute } from '@/lib/emba/group-path';
import { dailyWordGames, themeLine } from '@/lib/games/word-games';
import { wordGameDoneAction } from '../word-actions';
import { DoneForToday, GettingReady, loadGames, resultsOf, splashOf } from '../load';
import { Splash } from '../splash';
import { StrandsGame } from '../word-games';

export const dynamic = 'force-dynamic';

/**
 * Class Strands in one club (public/demo/mockups-games-ideas.html): its splash, then the day's puzzle from the class list,
 * the same for the whole class. Once done, the results card when the whole day is done, else a note to come back.
 */
export default async function StrandsPage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params;
  const loaded = await loadGames(route, '/strands');
  if ('stop' in loaded) return loaded.stop;
  const { head, today, games } = loaded;
  if (!today) return <div className="gt gt-people">{head}<GettingReady /></div>;
  const l = { ...loaded, today };
  const words = today.games.strands.state === 'done' ? null : await dailyWordGames(db(), games.club, today.day);
  return <div className="gt gt-people">
    {head}
    <div className="kg">
      {words?.strands
        ? <Splash info={splashOf(l, 'strands', {
          title: 'Class Strands', line: 'A board of letters hiding classmates who share something.',
          how: ["The board hides classmates’ first names, and one word that names what they share. Every letter is in one.", "Tap touching letters in order, side by side or corner to corner, then Enter. Tap a letter again to go back to it.", "The hint says what they share. Each name you find shows who they are."],
        })}><StrandsGame strands={words.strands} line={themeLine(words.strands.theme)} done={wordGameDoneAction.bind(null, games.club.namespace, 'strands')} /></Splash>
        : today.allDone ? await resultsOf(l) : <DoneForToday l={l} name="Class Strands" none={today.games.strands.state !== 'done'} />}
    </div>
  </div>;
}
