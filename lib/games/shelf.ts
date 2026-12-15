import type { Db } from '@/lib/db';
import { myClubs } from '@/lib/clubs/official';
import { clubTz } from './clock';
import { GAMES, gamesReady, type Game } from './store';
import { today, type GameState } from './today';

// A club's games on the Games page (/c/doodles; public/demo/mockups-games-one-place.html, A): a shelf per official club
// the person is in or on the list of, under the games anyone plays.

/**
 * The fewest people on a club's list for its games to open. The games are about knowing a class: with a handful of
 * people there is nothing to guess. Under it the Games page shows the club's games greyed with what opens them, and the
 * club's own Games pages say the same.
 */
export const GAMES_FEWEST = 8;

/** Where each game is played, under a club's `/games`. Keyed by any name, so a game being added elsewhere can be listed here before it lands. */
export const GAME_PATH: Record<string, string> = { close: 'close', xw: 'crossword', bee: 'bee', strands: 'strands', fours: 'fours', team: 'teams', hill: 'hill' };

export type ClubShelf = {
  namespace: string; name: string; member: boolean;
  /** How many people are on the club's list. */
  placed: number;
  /** Big enough, and the games' tables are there. */
  open: boolean;
  /** Every game in Today's order; `state` is null while the shelf is shut. */
  games: { game: Game; name: string; state: GameState | null }[];
};

/** The shelves of one person: their clubs, the one opened last first. */
export async function clubShelves(db: Db, personId: string, last: string | null = null): Promise<ClubShelf[]> {
  const [clubs, ready] = await Promise.all([myClubs(db, personId, last), gamesReady(db)]);
  return Promise.all(clubs.map(async club => {
    const [{ rows: [{ placed }] }, { rows: [own] }, tz] = await Promise.all([
      db.query<{ placed: number }>('select count(*)::int as placed from group_contact where org_id = $1 and loop_id = $2', [club.orgId, club.loopId]),
      db.query<{ id: string }>('select c.id from contact c join group_contact gc on gc.contact_id = c.id and gc.org_id = $1 and gc.loop_id = $2 where c.person_id = $3 limit 1', [club.orgId, club.loopId, personId]),
      clubTz(db, club),
    ]);
    const open = ready && placed >= GAMES_FEWEST;
    const now = open ? await today(db, { personId, contactId: own?.id ?? null, club, tz, placed }) : null;
    return { namespace: club.namespace, name: club.name, member: club.member, placed, open, games: GAMES.map(([game, name]) => ({ game, name, state: now?.games[game].state ?? null })) };
  }));
}
