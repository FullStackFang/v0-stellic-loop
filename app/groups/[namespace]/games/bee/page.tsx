import { db } from '@/lib/db';
import type { GroupRoute } from '@/lib/emba/group-path';
import { dailyWordGames } from '@/lib/games/word-games';
import { wordGameDoneAction } from '../word-actions';
import { DoneForToday, GettingReady, loadGames, resultsOf, splashOf } from '../load';
import { Splash } from '../splash';
import { BeeGame } from '../word-games';

export const dynamic = 'force-dynamic';

/**
 * Class Bee in one club (public/demo/mockups-games-ideas.html): its splash, then the day's puzzle from the class list,
 * the same for the whole class. Once done, the results card when the whole day is done, else a note to come back.
 */
export default async function BeePage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params;
  const loaded = await loadGames(route, '/bee');
  if ('stop' in loaded) return loaded.stop;
  const { head, today, games } = loaded;
  if (!today) return <div className="gt gt-people">{head}<GettingReady /></div>;
  const l = { ...loaded, today };
  const words = today.games.bee.state === 'done' ? null : await dailyWordGames(db(), games.club, today.day);
  return <div className="gt gt-people">
    {head}
    <div className="kg">
      {words?.bee
        ? <Splash info={splashOf(l, 'bee', {
          title: 'Class Bee', line: 'Seven letters. Find every classmate you can spell.',
          how: ["Make classmates’ first names from the seven letters. Every name uses the middle one; letters can repeat.", "Tap the letters or type, then Enter. Each name you find shows who they are.", "Find them all, or show the rest when you’re done. The same letters for the whole class today."],
        })}><BeeGame bee={words.bee} done={wordGameDoneAction.bind(null, games.club.namespace, 'bee')} /></Splash>
        : today.allDone ? await resultsOf(l) : <DoneForToday l={l} name="Class Bee" none={today.games.bee.state !== 'done'} />}
    </div>
  </div>;
}
