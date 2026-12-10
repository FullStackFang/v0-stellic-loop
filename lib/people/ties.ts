import type { Q } from '@/lib/db';

// Ties (openspec people-graph, design D2): the admin states them between contacts; going out together is observed in
// campus_tie by the nightly job. person_tie_v reads both. Stated ties never leave the admin and the server.

/** How close two people are, as the admin says. 0 is no tie. */
export const TIE = ['—', 'Know', 'Friends', 'Close'] as const;

export type TieRow = { other: string; stated: number | null; observedEvents: number | null; observedWeight: number | null; lastAt: string | null };

const pair = (x: string, y: string) => x < y ? [x, y] : [y, x];

/** Sets how close two contacts are; 0 takes the tie away. One row per pair whichever side it is set from. */
export async function setTie(q: Q, x: string, y: string, strength: number): Promise<void> {
  if (!Number.isInteger(strength) || strength < 0 || strength > 3) throw new Error('A tie is 0 to 3');
  if (x === y) throw new Error('Nobody is tied to themselves');
  const [a, b] = pair(x, y);
  if (strength === 0) { await q.query('delete from contact_tie where a = $1 and b = $2', [a, b]); return; }
  await q.query(
    `insert into contact_tie (a, b, strength) values ($1, $2, $3)
     on conflict (a, b) do update set strength = excluded.strength, updated_at = now()`, [a, b, strength]);
}

/** A contact's stated ties: the other contact and how close. */
export async function statedTies(q: Q, id: string): Promise<Map<string, number>> {
  const { rows } = await q.query<{ other: string; strength: number }>(
    'select case when a = $1 then b else a end as other, strength from contact_tie where a = $1 or b = $1', [id]);
  return new Map(rows.map(row => [row.other, row.strength]));
}

/** A contact's ties of both kinds, strongest first: stated, then events together. */
export async function tiesOf(q: Q, id: string, limit = 15): Promise<TieRow[]> {
  const { rows } = await q.query<TieRow>(
    `select case when a = $1 then b else a end as other, stated, observed_events as "observedEvents",
            observed_weight as "observedWeight", last_at as "lastAt"
       from person_tie_v where a = $1 or b = $1
      order by coalesce(stated, 0) desc, coalesce(observed_weight, 0) desc limit $2`, [id, limit]);
  return rows;
}
