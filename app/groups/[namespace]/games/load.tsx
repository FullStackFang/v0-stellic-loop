import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { db } from '@/lib/db';
import type { Principal } from '@/lib/emba/access';
import { groupPath, type GroupRoute } from '@/lib/emba/group-path';
import { getPortalPrincipal } from '@/lib/emba/portal-session';
import { SuiteHead } from '@/app/groups/suite-nav';
import { clubTz } from '@/lib/games/clock';
import { gamesReady } from '@/lib/games/store';
import { today, type Today } from '@/lib/games/today';
import { classMap } from '@/lib/games/class-map';
import { sharePath } from '@/lib/games/share';
import { GAMES_FEWEST } from '@/lib/games/shelf';
import type { Game } from '@/lib/games/store';
import { ClassMap } from '@/components/campus/class-map';
import { ResultsCard } from './results';
import type { SplashInfo } from './splash';
import { clubGames, type ClubGames } from './club-games';

export type Loaded = { principal: Principal; games: ClubGames; base: string; tz: string; placed: number; ready: boolean; today: Today | null; head: ReactNode };

/**
 * What every page of a club's games starts with (openspec official-club D7, club-games-nyt D2): sign-in, the club's gate
 * (not found for anything but a top-level official club; the usual "unavailable" for anyone not on it), its head, and the
 * player's Today (a member's, or a listed classmate's who has not joined). `today` is null until the games' tables exist: the pages then say the games are getting ready.
 * Returns the page to draw instead when the person may not go on.
 */
export async function loadGames(route: GroupRoute, here: string): Promise<Loaded | { stop: ReactNode }> {
  const base = groupPath(route.namespace);
  const principal = await getPortalPrincipal();
  if (!principal) return { stop: <section className="lt-editor"><h1>Group unavailable</h1><Link href={`/groups/sign-in?redirect_url=${encodeURIComponent(`${base}/games${here}`)}`}>Sign in</Link></section> };
  const games = await clubGames(principal, route);
  if (games === 'none') notFound();
  if (games === 'closed') return { stop: <section className="lt-editor"><h1>Group unavailable</h1><p role="alert">This private group is unavailable or your access changed.</p></section> };
  const { group, tile, manager, money, club } = games;
  const [tz, ready, { rows: [{ placed }] }] = await Promise.all([
    clubTz(db(), club), gamesReady(db()),
    db().query<{ placed: number }>('select count(*)::int as placed from group_contact where org_id = $1 and loop_id = $2', [club.orgId, club.loopId]),
  ]);
  // A classmate on the club's list who has not joined plays too; the head shows them the rest of the club locked.
  const head = <SuiteHead official group={group} base={base} here="games" manager={manager} money={money} tile={tile} locked={!games.member} />;
  // A club with a handful of people has nothing to guess (lib/games/shelf.ts): its games open at a number.
  if (placed < GAMES_FEWEST) return { stop: <>{head}<div className="kg"><div className="kg-today"><p className="kg-note" role="status">Games open at {GAMES_FEWEST} people. This club has {placed}.</p>
    {games.member && <Link className="kg-btn" href={`${base}/add`}>Add {GAMES_FEWEST - placed} more</Link>}</div></div></> };
  const now = ready ? await today(db(), { personId: principal.personId, contactId: games.mine, club, tz, placed }) : null;
  return { principal, games, base, tz, placed, ready, today: now, head };
}

/** Said in place of a game while the club games' migration has not run. */
export const GettingReady = () => <div className="kg"><div className="kg-today"><p className="kg-note" role="status">Games are getting ready. Check back soon.</p></div></div>;

/** A game's splash, from the member's Today: the date, the round, who played, and whether they have played it before. */
export function splashOf(l: Loaded & { today: Today }, game: Game, text: Pick<SplashInfo, 'title' | 'line' | 'how'>): SplashInfo {
  const row = l.today.games[game];
  return { ...text, game, date: l.today.date, round: l.today.round, club: l.games.club.name, faces: row.faces, played: row.played, first: !l.today.seen[game], back: `${l.base}/games` };
}

/** The end of every game once the whole day is done: Today's results card. */
export async function resultsOf(l: Loaded & { today: Today }): Promise<ReactNode> {
  const t = l.today;
  return <ResultsCard map={`${l.base}/games/map`}
    results={{ days: t.days, streak: t.streak, best: t.best, map: t.map, grid: t.grid, nextIn: t.nextIn, share: sharePath(l.games.club.namespace, t.day, l.principal.personId) }}
    mini={<ClassMap mini data={await classMap(db(), l.games.club, l.games.mine, t.day)} />} />;
}

/** One game done for today while others are not, or with nothing to ask today (`none`). */
export const DoneForToday = ({ l, name, none = false, all = false }: { l: Loaded & { today: Today }; name: string; none?: boolean; /** Played past the day's, and nothing is left at all. */ all?: boolean }) => <section className="kg-res" aria-label={`${name} done`}>
  <h1 className="kg-disp">{all ? `That’s every ${name} for now.` : none ? `No ${name} today.` : `That’s today’s ${name}.`}</h1>
  <p className="kg-sub">New questions in {l.today.nextIn}.</p>
  <div className="kg-bts"><Link className="kg-btn" href={`${l.base}/games`}>Back to Today</Link></div>
</section>;
