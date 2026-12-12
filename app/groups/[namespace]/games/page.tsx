import Link from 'next/link';
import type { ReactNode } from 'react';
import { isAdmin } from '@/lib/campus/admin';
import { groupHandle, groupHref, type GroupRoute } from '@/lib/emba/group-path';
import type { GameRow } from '@/lib/games/today';
import { GameIcon } from '@/components/campus/game-icons';
import { ClassMap } from '@/components/campus/class-map';
import { db } from '@/lib/db';
import { classMap } from '@/lib/games/class-map';
import { GettingReady, loadGames, resultsOf } from './load';

export const dynamic = 'force-dynamic';

/**
 * An official club's Games, as Today (openspec club-games-nyt D2, public/demo/mockups-know-your-class-nyt.html look C):
 * the date and the streak, one ruled row per game (Who's close, the class crossword, Class Bee, Class Strands, Fours, Team guesser), the class map to look at below them with its mark, a line, faces of classmates who played today (animals
 * only) and one pill, then the class map and when new questions come; the results card on top once the day is done,
 * and the groups in the club below. A classmate on the club's list who has not joined plays too; only the head shows them
 * the rest of the club locked.
 * Not found for any group that is not a top-level official club.
 */
export default async function GamesPage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params;
  const loaded = await loadGames(route, '');
  if ('stop' in loaded) return loaded.stop;
  const { games, base, head, today, ready, principal, placed } = loaded;
  const { club, group, member, mine, inside, canStart } = games;
  const subs = member && (inside.length > 0 || canStart) && <nav className="ck-subs kg-subs" aria-label="Groups in this club">
    <span className="ck-tab">Groups in this club</span>
    {inside.map(each => <Link key={each.loopId} href={groupHref(each)}>{each.orgName}</Link>)}
    {canStart && <Link className="ck-start" href={`/groups/new?in=${encodeURIComponent(groupHandle(group))}`}>Start a group in the club</Link>}
  </nav>;
  if (!ready) return <div className="gt gt-people">{head}<GettingReady /><div className="kg">{subs}</div></div>;

  // A member plays Who's close from their own contact on the list; the admin plays the organizer's version, with photos.
  const closeHref = mine ? `${base}/games/close` : isAdmin(principal) ? `/c/admin/close?club=${club.namespace}` : null;
  // Done for the day is never the end of Who's close: it always has another round, free (it fills the class map).
  const pill = (row: GameRow | null, href: string | null, more: ReactNode = null): ReactNode => {
    if (!row || row.state === 'empty' || !href) return null;
    if (row.state === 'done') return <span className="kg-end"><span className="kg-done">Done</span>{more}</span>;
    return <Link className={`kg-btn kg-sm${row.state === 'part' ? ' kg-out' : ''}`} href={href}>{row.state === 'part' ? 'Finish' : 'Play'}</Link>;
  };
  const foot = (row: GameRow | null, empty: string) => {
    if (!row) return <small>{empty}</small>;
    if (row.state === 'empty') return <small>{empty}</small>;
    return <><span className="kg-who" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- animal icons from public/animals */}
      {row.faces.map((src, i) => <img key={i} className="kg-face" src={src} alt="" />)}
    </span><small>{row.state === 'part' ? `${row.done} of ${row.of} done` : `${row.played} played`}</small></>;
  };
  const games2 = today?.games ?? null;
  const rows = [
    { key: 'close', name: 'Who’s close', line: 'Pick who’s closest. Eight quick ones.', row: games2?.close ?? null,
      href: closeHref, more: closeHref && <Link className="kg-btn kg-sm kg-out" href={closeHref}>Play more</Link>, empty: placed < 2 ? 'Not enough classmates yet' : member && !closeHref ? 'Sign in with the email the club’s list has for you to play' : '' },
    { key: 'xw', name: 'Class crossword', line: 'Classmates’ first names, clued by who they are.', row: games2?.xw ?? null,
      href: `${base}/games/crossword`, more: null, empty: 'Not enough classmates yet' },
    { key: 'bee', name: 'Class Bee', line: 'Seven letters. Find every classmate you can spell.', row: games2?.bee ?? null,
      href: `${base}/games/bee`, more: null, empty: 'Not enough classmates yet' },
    { key: 'strands', name: 'Class Strands', line: 'A board of letters hiding classmates who share something.', row: games2?.strands ?? null,
      href: `${base}/games/strands`, more: null, empty: 'Not enough classmates yet' },
    { key: 'fours', name: 'Fours', line: 'Sixteen classmates. Four groups of four.', row: games2?.fours ?? null,
      href: `${base}/games/fours`, more: null, empty: 'Not enough classmates yet' },
    { key: 'team', name: 'Team guesser', line: 'Five classmates. Which team is each on?', row: games2?.team ?? null,
      href: `${base}/games/teams`, more: null, empty: 'Not enough classmates yet' },
  ] as const;

  return <div className="gt gt-people">
    {head}
    <div className="kg">
      <div className="kg-today">
        {today?.allDone && await resultsOf({ ...loaded, today })}
        <header className="kg-hd">
          <div><h1 className="kg-disp">Know your class</h1>{today && <p className="kg-dt">{today.date}</p>}</div>
          {today && <div className="kg-streak" aria-label={`${today.streak}-day streak`}>
            {[0, 1, 2, 3, 4].map(i => <i key={i} data-on={i < today.streak || undefined} />)}<b>{today.streak} {today.streak === 1 ? 'day' : 'days'}</b>
          </div>}
        </header>
        <div className="kg-rows">
          {rows.map(each => <section key={each.key} className="kg-row" aria-label={each.name}>
            <GameIcon game={each.key} className="kg-ic" />
            <div><h2 className="kg-nm kg-disp">{each.name}</h2><p className="kg-ds">{each.line}</p></div>
            <div className="kg-ft">{foot(each.row, each.empty)}{pill(each.row, each.href, each.more)}</div>
          </section>)}
        </div>
        {/* The class map is to look at, not a game: a small picture of it under the games (the results card has its own). */}
        {today && !today.allDone && <Link className="kg-mini kg-map-view" href={`${base}/games/map`}>
          <span className="kg-mm"><ClassMap mini data={await classMap(db(), club, mine, today.day)} /></span>
          <span><b>Class map</b><small>What everyone’s answers built · {today.map}% filled in</small></span>
          <span className="kg-btn kg-sm kg-out">View</span>
        </Link>}
        {today && !today.allDone && <span className="kg-note">New questions in {today.nextIn}</span>}
        {subs}
      </div>
    </div>
  </div>;
}
