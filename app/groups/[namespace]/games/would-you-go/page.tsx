import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import type { GroupRoute } from '@/lib/emba/group-path';
import { dayLabel, timeLabel } from '@/lib/campus/time';
import { dayStart } from '@/lib/games/clock';
import { goQueue } from '@/lib/games/would-you-go';
import { answerGoAction } from '../actions';
import { GoGame, type GoView } from '../go-game';
import { DoneForToday, GettingReady, loadGames, resultsOf, splashOf } from '../load';
import { Splash } from '../splash';

export const dynamic = 'force-dynamic';

/**
 * Would you go in one club (openspec club-games-nyt D6): the splash, then today's two wants from classmates, each in its
 * own words and never with who posted it. For members; anyone else goes back to Games.
 */
export default async function WouldYouGoPage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params;
  const loaded = await loadGames(route, '/would-you-go');
  if ('stop' in loaded) return loaded.stop;
  if (!loaded.games.member) redirect(`${loaded.base}/games`);
  const { head, today, tz } = loaded;
  if (!today) return <div className="gt gt-people">{head}<GettingReady /></div>;
  const l = { ...loaded, today }, now = new Date();
  const queue = await goQueue(db(), loaded.principal.personId, loaded.games.club, dayStart(tz, now), now);
  const cards: GoView[] = queue.cards.map(card => ({
    id: card.id, title: card.title, tags: card.tags, place: card.place, count: card.count,
    when: card.startsAt ? `${dayLabel(tz, card.startsAt, now)} ${timeLabel(tz, card.startsAt)}` : null,
  }));
  return <div className="gt gt-people">
    {head}
    <div className="kg">
      {cards.length
        ? <Splash info={splashOf(l, 'go', {
          title: 'Would you go', line: 'Plans classmates want to make. Say if you’re in.',
          how: ['Each card is something a classmate wants to do, in their words. Who posted it stays hidden.', 'I’m in puts you in it, as I’m in does anywhere. Maybe and Not for me are only kept for you.', 'Two a day.'],
        })}><GoGame cards={cards} answered={queue.answered} answer={answerGoAction.bind(null, loaded.games.club.namespace)} /></Splash>
        : today.allDone ? await resultsOf(l) : <DoneForToday l={l} name="Would you go" none={today.games.go.state === 'empty'} />}
    </div>
  </div>;
}
