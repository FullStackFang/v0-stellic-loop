import type { Metadata } from 'next';
import { GAMES } from '@/lib/games/store';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { sharedDay } from '@/lib/games/share';
import { logged } from '@/lib/errors/logged';
import '@/app/groups/[namespace]/games/games.css';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ club: string; token: string }> };
const ROWS = GAMES;
const dateOf = (day: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${day}T12:00:00Z`));

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { club, token } = await params;
  const shared = await sharedDay(db(), club, token).catch(logged('c/played/[club]/[token]: sharedDay', null));
  return shared ? { title: `Today’s games · ${shared.name}`, description: `${dateOf(shared.day)}: a classmate played the ${shared.name} games.`, robots: { index: false } } : { robots: { index: false } };
}

/**
 * A shared day of a club's games (openspec club-games-nyt D9): the squares a member played that day and the date, and
 * nothing else: no answer, side, name or face. Its picture is the link's preview. Opening the club's games keeps the
 * club's own gate: someone outside it gets the usual unavailable page there.
 */
export default async function PlayedPage({ params }: Params) {
  const { club, token } = await params;
  const shared = await sharedDay(db(), club, token);
  if (!shared) notFound();
  return <div className="kg"><section className="kg-res" aria-label="A classmate’s games">
    <h1 className="kg-disp">Today’s games</h1>
    <p className="kg-sub">{dateOf(shared.day)} · {shared.name}</p>
    <div className="kg-grid" role="img" aria-label="Games played that day, without the answers" style={{ marginTop: 20 }}>
      {ROWS.filter(([game]) => shared.grid[game].length > 0).map(([game, name]) =>
        <div key={game} className="kg-gr"><span>{name}</span>{shared.grid[game].map((full, i) => <i key={i} style={{ background: `var(--i-${game})` }} data-light={full ? undefined : true} />)}</div>)}
    </div>
    <div className="kg-bts"><Link className="kg-btn" href={`/groups/${shared.club}/games`}>Play today’s games</Link></div>
  </section></div>;
}
