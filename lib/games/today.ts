import type { Q } from '@/lib/db';
import { animal, animalOf } from '@/lib/campus/animals';
import { zoned } from '@/lib/campus/time';
import { addDays, dayOf, dayStart, daysBetween, hoursLeft, longDate, untilMidnight } from './clock';
import { ALL, BIT, playedDays, type Club, type Game, type Kind, type Side } from './store';
import { streaks } from './streak';
import { totQueue } from './this-or-that';
import { goQueue } from './would-you-go';

// What a club's Today page draws for one member (openspec club-games-nyt, D2): each game's state, faces of classmates
// who played today (animals only, never photos), the streak, the time to new questions, the map filled and the round.

/** new: untouched today; part: some answered; done: finished today; empty: nothing to play today. */
export type GameState = 'new' | 'part' | 'done' | 'empty';
export type GameRow = { state: GameState; done: number; of: number; faces: string[]; played: number };
export type Today = {
  day: string; date: string; tz: string;
  streak: number; best: number; days: number;
  games: Record<Game, GameRow>;
  /** Whether the person has ever finished each game: the How to play sheet opens by itself the first time. */
  seen: Record<Game, boolean>;
  /** "Map n%": the share of the member's possible pairs they have answered. */
  map: number;
  nextIn: string; round: number;
  /** Every game is finished or has nothing today, and one at least was played: the results card shows. */
  allDone: boolean;
  /** The results grid: one square per answer today, false where it was a skip or Not sure. No sides, no names. */
  grid: Grid;
  /** The first This or that question still to answer today, for its row's line. */
  next: { tot: string | null };
};

/** How much of the map is filled, to a tenth while it is under 10%, so the first answers show (as Who's close shows it). */
export const mapPct = (n: number, of: number) => { const v = of ? Math.min(100, n / of * 100) : 100; return v < 10 ? Math.round(v * 10) / 10 : Math.round(v); };

/** The member's own said ties in the club, and how many they could have: for "Map n%". */
export async function mapFilled(q: Q, club: Club, contactId: string | null): Promise<number> {
  const { rows: [row] } = await q.query<{ placed: number; said: number }>(
    `select (select count(*)::int from group_contact where org_id = $1 and loop_id = $2) as placed,
            (select count(distinct m.to_id)::int from contact_tie_mark m join group_contact gc on gc.contact_id = m.to_id and gc.org_id = $1 and gc.loop_id = $2
              where m.source = 'member' and m.from_id = $3) as said`, [club.orgId, club.loopId, contactId]);
  return contactId ? mapPct(row.said, Math.max(0, row.placed - 1)) : 0;
}

/** Classmates who finished a game today, as animal faces (up to four), and how many. */
async function whoPlayed(q: Q, club: Club, personId: string, day: string): Promise<Record<Game, { faces: string[]; played: number }>> {
  const { rows } = await q.query<{ personId: string; played: number }>(
    `select person_id as "personId", played from game_day where org_id = $1 and loop_id = $2 and day = $3 and person_id <> $4 and played > 0 order by person_id`, [club.orgId, club.loopId, day, personId]);
  const of = (bit: number) => { const people = rows.filter(row => row.played & bit); return { faces: people.slice(0, 4).map(row => animal(animalOf(row.personId))), played: people.length }; };
  return { close: of(BIT.close), tot: of(BIT.tot), go: of(BIT.go) };
}

export type Grid = Record<Game, boolean[]>;

/**
 * One member's squares for one day on the club's clock: one per answer, false where it was a skip; for Who's close one
 * per tie said that day once a round was played. Never which side, which want or whom. Also the day's played bits.
 */
export async function gridOn(q: Q, input: { personId: string; contactId: string | null; club: Club; tz: string }, day: string): Promise<{ played: number; grid: Grid }> {
  const { personId, contactId, club, tz } = input;
  const from = zoned(tz, `${day}T00:00`).toISOString(), to = zoned(tz, `${addDays(day, 1)}T00:00`).toISOString();
  const [{ rows: [bits] }, { rows: answers }, { rows: [marks] }] = await Promise.all([
    q.query<{ played: number }>('select played from game_day where person_id = $1 and org_id = $2 and loop_id = $3 and day = $4', [personId, club.orgId, club.loopId, day]),
    q.query<{ kind: Kind; side: Side }>(
      `select g.kind, a.side from game_answer a join game_question g on g.id = a.question_id
        where a.person_id = $1 and g.org_id = $2 and g.loop_id = $3 and a.at >= $4 and a.at < $5 order by a.at`, [personId, club.orgId, club.loopId, from, to]),
    q.query<{ n: number }>(
      `select count(*)::int as n from contact_tie_mark m join group_contact gc on gc.contact_id = m.to_id and gc.org_id = $2 and gc.loop_id = $3
        where m.source = 'member' and m.from_id = $1 and m.updated_at >= $4 and m.updated_at < $5`, [contactId, club.orgId, club.loopId, from, to]),
  ]);
  const played = bits?.played ?? 0;
  const squares = (kind: Kind) => answers.filter(answer => answer.kind === kind).map(answer => answer.side !== 'skip');
  return {
    played,
    grid: {
      close: played & BIT.close ? Array.from({ length: Math.max(1, Math.min(8, marks?.n ?? 0)) }, () => true) : [],
      tot: squares('this_or_that'),
      go: squares('would_you_go'),
    },
  };
}

export async function today(q: Q, input: { personId: string; contactId: string | null; club: Club; tz: string; placed: number }, now = new Date()): Promise<Today> {
  const { personId, contactId, club, tz } = input;
  const day = dayOf(tz, now), since = dayStart(tz, now);
  const [days, tot, go, played, { played: bits, grid }, map, { rows: [first] }] = await Promise.all([
    playedDays(q, personId, club), totQueue(q, personId, club, since), goQueue(q, personId, club, since, now),
    whoPlayed(q, club, personId, day), gridOn(q, input, day), mapFilled(q, club, contactId),
    q.query<{ at: string | null }>('select min(made_at) as at from game_question where org_id = $1 and loop_id = $2', [club.orgId, club.loopId]),
  ]);
  const { streak, best } = streaks(days.map(each => each.day), day);
  const queued = (answered: number, left: number, bit: number): Pick<GameRow, 'state' | 'done' | 'of'> => {
    const of = answered + left;
    return { done: answered, of, state: bits & bit ? 'done' : !of ? 'empty' : answered ? 'part' : 'new' };
  };
  const games: Record<Game, GameRow> = {
    close: { done: 0, of: 0, state: bits & BIT.close ? 'done' : contactId && input.placed >= 2 ? 'new' : 'empty', ...played.close },
    tot: { ...queued(tot.answered, tot.cards.length, BIT.tot), ...played.tot },
    go: { ...queued(go.answered, go.cards.length, BIT.go), ...played.go },
  };
  const states = Object.values(games).map(game => game.state);
  const ever = days.reduce((all, each) => all | each.played, 0);
  return {
    day, date: longDate(tz, now), tz, streak, best, days: days.length, games,
    seen: { close: !!(ever & BIT.close), tot: !!(ever & BIT.tot), go: !!(ever & BIT.go) },
    map, nextIn: hoursLeft(untilMidnight(tz, now)),
    round: first?.at ? daysBetween(dayOf(tz, new Date(first.at)), day) + 1 : 1,
    allDone: (bits & ALL) !== 0 && states.every(state => state === 'done' || state === 'empty'),
    grid, next: { tot: tot.cards[0]?.words ?? null },
  };
}
