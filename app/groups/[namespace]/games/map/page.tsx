import Link from 'next/link';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import type { GroupRoute } from '@/lib/emba/group-path';
import { classMap } from '@/lib/games/class-map';
import { dayOf } from '@/lib/games/clock';
import { ClassMap } from '@/components/campus/class-map';
import { loadGames } from '../load';

export const dynamic = 'force-dynamic';

/**
 * The class map of one club (openspec club-games-nyt D10): every placed classmate an unnamed ink dot, crowds by the
 * club's inner groups, and only the member's own said ties named, in red. For members; anyone else goes back to Games.
 */
export default async function ClassMapPage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params;
  const loaded = await loadGames(route, '/map');
  if ('stop' in loaded) return loaded.stop;
  const { games, head, base, tz } = loaded;
  if (!games.member) redirect(`${base}/games`);
  const data = await classMap(db(), games.club, games.mine, dayOf(tz, new Date()));
  return <div className="gt gt-people">
    {head}
    <div className="kg">
      <div className="kg-play" style={{ maxWidth: 1100 }}>
        <div className="kg-top">
          <Link className="kg-ib" href={`${base}/games`} aria-label="Back to Today"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg></Link>
          <h1 className="kg-ttl kg-disp">Class map</h1>
        </div>
      </div>
      <div className="kg-mapwrap"><ClassMap data={data} close={games.mine ? `${base}/games/close` : null} /></div>
    </div>
  </div>;
}
