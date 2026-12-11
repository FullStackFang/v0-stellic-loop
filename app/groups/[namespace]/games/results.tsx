'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { Grid } from '@/lib/games/today';

// Today's done (openspec club-games-nyt D9), in the Puzzle box look: the stats, a grid of squares in each game's colour
// for what was played (never which side, which want or whom), the small class map, Share with the class, and the time to
// new questions. Shown on Today and at the end of a game once every game of the day is done.

export type Results = { days: number; streak: number; best: number; map: number; grid: Grid; nextIn: string; share: string };

const ROWS = [['close', 'Who’s close'], ['tot', 'This or that'], ['go', 'Would you go']] as const;

/** One press: the phone's share sheet, or the link copied where there is none. */
function Share({ path }: { path: string }) {
  const [said, setSaid] = useState<string | null>(null);
  const share = async () => {
    const url = new URL(path, window.location.origin).toString();
    try {
      if (navigator.share) { await navigator.share({ title: 'Today’s games', url }); return; }
      await navigator.clipboard.writeText(url); setSaid('Link copied');
    } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setSaid('Copy this link: ' + url); }
  };
  return <><button type="button" className="kg-btn" onClick={share}>Share with the class</button>{said && <p className="kg-said" role="status">{said}</p>}</>;
}

export function ResultsCard({ results, mini, map }: { results: Results; mini: ReactNode; map: string }) {
  const { days, streak, best, grid } = results;
  return <section className="kg-res" aria-label="Today’s done">
    <h1 className="kg-disp">Today’s done.</h1>
    <p className="kg-sub">You played everything there was today.</p>
    <div className="kg-stats">
      <div><b>{days}</b><small>Played</small></div><div><b>{streak}</b><small>Day streak</small></div>
      <div><b>{best}</b><small>Best streak</small></div><div><b>{results.map}%</b><small>Map filled</small></div>
    </div>
    <div className="kg-grid" role="img" aria-label="Your games today, without the answers">
      {ROWS.filter(([game]) => grid[game].length > 0).map(([game, name]) =>
        <div key={game} className="kg-gr"><span>{name}</span>{grid[game].map((full, i) => <i key={i} style={{ background: `var(--i-${game})` }} data-light={full ? undefined : true} />)}</div>)}
    </div>
    <Link className="kg-mini" href={map}><span className="kg-mm">{mini}</span><span><b>Class map</b><small>Map {results.map}% filled</small></span></Link>
    <div className="kg-bts"><Share path={results.share} /></div>
    <p className="kg-nx">New questions in {results.nextIn}</p>
  </section>;
}
