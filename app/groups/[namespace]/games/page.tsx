import Link from 'next/link';
import type { ReactNode } from 'react';
import { isAdmin } from '@/lib/campus/admin';
import { groupHandle, groupHref, type GroupRoute } from '@/lib/emba/group-path';
import type { GameRow } from '@/lib/games/today';
import { GameIcon } from '@/components/campus/game-icons';
import { JoinClub } from '@/app/groups/join-club';
import { GettingReady, loadGames, resultsOf } from './load';

export const dynamic = 'force-dynamic';

/**
 * An official club's Games, as Today (openspec club-games-nyt D2, public/demo/mockups-know-your-class-nyt.html look C):
 * the date and the streak, one ruled row per game with its mark, a line, faces of classmates who played today (animals
 * only) and one pill, then the class map and when new questions come; the results card on top once the day is done,
 * and the groups in the club below. A classmate on the club's list who has not joined sees "Join the club" on every row.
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
  const pill = (row: GameRow | null, href: string | null): ReactNode => {
    if (!member) return <JoinClub namespace={club.namespace} />;
    if (!row || row.state === 'empty' || !href) return null;
    if (row.state === 'done') return <span className="kg-done">Done</span>;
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
  const games3 = today?.games ?? null;
  const tot = games3?.tot ?? null, go = games3?.go ?? null;
  const rows = [
    { key: 'close', name: 'Who’s close', line: 'Pick who’s closest. Eight quick ones.', row: games3?.close ?? null,
      href: closeHref, empty: placed < 2 ? 'Not enough classmates yet' : member && !closeHref ? 'Sign in with the email the club’s list has for you to play' : '' },
    { key: 'tot', name: 'This or that', row: tot, href: `${base}/games/this-or-that`, empty: 'No questions today',
      line: today?.next.tot ? `${today.next.tot}${tot && tot.of - tot.done > 1 ? ` And ${tot.of - tot.done - 1} more.` : ''}` : tot?.state === 'done' ? 'That’s today’s. More at midnight.' : 'What the class likes, two sides at a time.' },
    { key: 'go', name: 'Would you go', row: go, href: `${base}/games/would-you-go`, empty: 'No plans to ask about today',
      line: go && go.of ? `${go.of === 1 ? 'One plan' : `${go.of} plans`} from classmates.` : 'Plans from classmates.' },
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
            <div className="kg-ft">{member ? foot(each.row, each.empty) : null}{pill(each.row, each.href)}</div>
          </section>)}
          <section className="kg-row" aria-label="Class map">
            <GameIcon game="map" className="kg-ic" />
            <div><h2 className="kg-nm kg-disp">Class map</h2><p className="kg-ds">What everyone’s answers built.</p></div>
            <div className="kg-ft">{today && <small>{today.map}% filled in</small>}
              {member ? <Link className="kg-btn kg-sm kg-out" href={`${base}/games/map`}>Open</Link> : <JoinClub namespace={club.namespace} />}</div>
          </section>
        </div>
        {today && !today.allDone && <span className="kg-note">New questions in {today.nextIn}</span>}
        {subs}
      </div>
    </div>
  </div>;
}
