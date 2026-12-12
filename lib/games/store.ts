import type { Q } from '@/lib/db';

// The club games' days (openspec club-games-nyt, D1): which games each member finished on each day of the club's clock.
// Server-only reads and writes; nothing here decides who may play, the callers check the club's gate first.

export type Club = { orgId: string; loopId: string };
/**
 * The bits of `game_day.played`. 2 was This or that and 4 Would you go until 2026-12-12; none was ever saved with
 * either, so the crossword took 2 and Class Bee 4. 8 and up need migration 20261220100000_club_games_word (the check
 * allowed 0 to 7 before it).
 */
export const BIT = { close: 1, xw: 2, bee: 4, strands: 8, fours: 16, team: 32 } as const;
export const ALL = Object.values(BIT).reduce((all, bit) => all | bit, 0);
export type Game = keyof typeof BIT;
/** Every game in Today's order, with its name: Today's rows, the results card and the shared card. */
export const GAMES: [Game, string][] = [['close', 'Who’s close'], ['xw', 'Class crossword'], ['bee', 'Class Bee'], ['strands', 'Class Strands'], ['fours', 'Fours'], ['team', 'Team guesser']];

const missing = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === '42P01';

/** Whether the migration has run. Pages show "Games are getting ready" until it has. */
export async function gamesReady(q: Q): Promise<boolean> {
  const { rows: [row] } = await q.query<{ ok: boolean }>("select to_regclass('public.game_day') is not null as ok");
  return row.ok;
}

/** Runs a read, and gives `empty` back when the tables are not there yet. */
export async function orEmpty<T>(read: () => Promise<T>, empty: T): Promise<T> {
  try { return await read(); } catch (error) { if (missing(error)) return empty; throw error; }
}

/** Marks a game finished on a day. Other games' bits on that day stay. */
export async function markPlayed(q: Q, personId: string, club: Club, day: string, bit: number): Promise<void> {
  await q.query(
    `insert into game_day (person_id, org_id, loop_id, day, played) values ($1, $2, $3, $4, $5)
     on conflict (person_id, org_id, loop_id, day) do update set played = game_day.played | excluded.played`, [personId, club.orgId, club.loopId, day, bit]);
}

/** Every day a person played in a club, oldest first. */
export async function playedDays(q: Q, personId: string, club: Club): Promise<{ day: string; played: number }[]> {
  const { rows } = await q.query<{ day: string; played: number }>(
    `select day::text as day, played from game_day where person_id = $1 and org_id = $2 and loop_id = $3 and played > 0 order by day`, [personId, club.orgId, club.loopId]);
  return rows;
}
