import type { Q } from '@/lib/db';
import { animal, animalOf } from '@/lib/campus/animals';
import { callName, contacts } from './contacts';
import { pairOf } from './pair-key';
import { setTie } from './ties';

// Who's close, the phone game (openspec people-graph D20), picked from public/demo/mockups-close-game.html: short rounds of
// random classmates, each round one of four ways to ask (pick the closest, swipe the pair, this or that, sort the crowd).
// Two versions of one game: the organizer guesses about anyone (their guess, both ways, as on the Who's close tab), or a
// classmate answers about themselves (what they said, from them to the other, which outranks the organizer's guess).

/** One classmate as the game shows them. `face` is the directory photo for the organizer, an animal for a classmate. */
export type GamePerson = { id: string; name: string; first: string; face: string; groups: number[] };
export type GameDeck = {
  mode: 'organizer' | 'member';
  /** The classmate playing, in member mode: every question is about them. */
  me: GamePerson | null;
  people: GamePerson[];
  groups: string[];
  /** Pairs already answered, as `a.b` with the smaller id first, so they are not asked again. */
  known: string[];
  /** Pairs there could be: the whole class's for the organizer, the classmate's own for a member. For "Map n%". */
  possible: number;
};
/** 3 Close, 2 Hang out, 0 takes an answer back. "Not close" and "Don't know" save nothing (yet). */
export type GameLevel = 0 | 2 | 3;

export { pairOf };

/** The class for one game. `asker` is the playing classmate's contact id in member mode, null for the organizer. */
export async function gameDeck(q: Q, cohort: string, asker: string | null): Promise<GameDeck> {
  const everyone = await contacts(q, cohort);
  const [{ rows: marks }, { rows: member }] = await Promise.all([
    asker
      ? q.query<{ a: string; b: string }>(`select from_id as a, to_id as b from contact_tie_mark where source = 'member' and from_id = $1`, [asker])
      : q.query<{ a: string; b: string }>(
        `select distinct m.from_id as a, m.to_id as b from contact_tie_mark m join contact c on c.id = m.from_id where m.source = 'organizer' and c.cohort = $1`, [cohort]),
    q.query<{ contact_id: string; key: string; name: string }>(
      `select gc.contact_id, gc.org_id || '/' || gc.loop_id as key, coalesce(l.name, o.name) as name
         from group_contact gc join contact c on c.id = gc.contact_id join emba_loop l on l.org_id = gc.org_id and l.id = gc.loop_id
         join emba_organization o on o.id = gc.org_id where c.cohort = $1`, [cohort]),
  ]);
  // Groups that hold some of the class but not all of it say something about who sits together.
  const byKey = new Map<string, { name: string; ids: Set<string> }>();
  for (const row of member) { const g = byKey.get(row.key) ?? { name: row.name, ids: new Set() }; g.ids.add(row.contact_id); byKey.set(row.key, g); }
  const kept = [...byKey.values()].filter(g => g.ids.size >= 2 && g.ids.size < everyone.length);
  const view = (person: typeof everyone[number]): GamePerson => {
    const name = callName(person);
    return {
      id: person.id, name, first: name.split(' ')[0],
      face: !asker && person.photo ? `/c/admin/directory/photo/${person.id}` : animal(animalOf(person.personId ?? person.id)),
      groups: kept.flatMap((g, i) => g.ids.has(person.id) ? [i] : []),
    };
  };
  const me = asker ? everyone.find(person => person.id === asker) : undefined;
  const n = everyone.length;
  return {
    mode: asker ? 'member' : 'organizer',
    me: me ? view(me) : null,
    people: everyone.filter(person => person.id !== asker).map(view),
    groups: kept.map(g => g.name),
    known: [...new Set(marks.map(row => pairOf(row.a, row.b)))],
    possible: asker ? Math.max(0, n - 1) : n * (n - 1) / 2,
  };
}

/** A classmate's own answer: how close they are to another, from them only. 0 takes it back. */
export async function sayTie(q: Q, me: string, other: string, level: GameLevel): Promise<void> {
  if (me === other) throw new Error('Nobody is tied to themselves');
  await q.query(`delete from contact_tie_mark where source = 'member' and from_id = $1 and to_id = $2`, [me, other]);
  if (level) await q.query(`insert into contact_tie_mark (from_id, to_id, source, level, by_person) select $1, $2, 'member', $3, person_id from contact where id = $1`, [me, other, level]);
}

/** The organizer's answer in the game: the same guess, both ways, as the Who's close tab. */
export const guessTie = (q: Q, a: string, b: string, level: GameLevel, by: string | null) => setTie(q, a, b, level, 'both', by);
