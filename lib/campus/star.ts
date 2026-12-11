import 'server-only';
import type { Q } from '../db';
import { CampusError } from './errors';

// The admin's starred plans at a campus (supabase/migrations/20261214100000_campus_star.sql, then
// 20261216100000_campus_star_many.sql for more than one). They sit at the top of Best for you and People, each with a
// star. Until the first migration is run nothing is starred and starring is refused.

let starMigrated = false;
async function starReady(q: Q): Promise<boolean> {
  if (!starMigrated) starMigrated = !!(await q.query<{ ok: boolean }>("select to_regclass('campus_star') is not null as ok")).rows[0]?.ok;
  return starMigrated;
}

/** The plans starred at a campus, the latest starred first. */
export async function starredAt(q: Q, campusId: string): Promise<string[]> {
  if (!(await starReady(q))) return [];
  return (await q.query<{ id: string }>('select listing_id as id from campus_star where campus_id=$1 order by starred_at desc', [campusId])).rows.map(row => row.id);
}

/** Stars a plan at its campus, beside any others starred there; starring a starred plan again takes its star off. Returns whether it is starred now. */
export async function toggleStar(q: Q, campusId: string, listingId: string): Promise<boolean> {
  if (!(await starReady(q))) throw new CampusError('Run supabase/migrations/20261214100000_campus_star.sql first.');
  const gone = await q.query('delete from campus_star where campus_id=$1 and listing_id=$2 returning campus_id', [campusId, listingId]);
  if (gone.rows.length) return false;
  try {
    await q.query('insert into campus_star(campus_id,listing_id) values($1,$2)', [campusId, listingId]);
  } catch (error) {
    // Still keyed by campus alone: one star per campus until the second migration is run.
    if ((error as { code?: string }).code === '23505') throw new CampusError('Run supabase/migrations/20261216100000_campus_star_many.sql to star more than one plan.');
    throw error;
  }
  return true;
}
