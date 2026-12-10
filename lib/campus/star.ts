import 'server-only';
import type { Q } from '../db';
import { CampusError } from './errors';

// The admin's one starred plan per campus (supabase/migrations/20261214100000_campus_star.sql). It sits at the top of
// Best for you and People, with a star. Until that migration is run nothing is starred and starring is refused.

let starMigrated = false;
async function starReady(q: Q): Promise<boolean> {
  if (!starMigrated) starMigrated = !!(await q.query<{ ok: boolean }>("select to_regclass('campus_star') is not null as ok")).rows[0]?.ok;
  return starMigrated;
}

/** The plan starred at a campus, or null. */
export async function starredAt(q: Q, campusId: string): Promise<string | null> {
  if (!(await starReady(q))) return null;
  return (await q.query<{ id: string | null }>('select listing_id as id from campus_star where campus_id=$1', [campusId])).rows[0]?.id ?? null;
}

/** Stars a plan at its campus, taking the star off any other; starring the starred plan again takes it off. Returns whether it is starred now. */
export async function toggleStar(q: Q, campusId: string, listingId: string): Promise<boolean> {
  if (!(await starReady(q))) throw new CampusError('Run supabase/migrations/20261214100000_campus_star.sql first.');
  const gone = await q.query('delete from campus_star where campus_id=$1 and listing_id=$2 returning campus_id', [campusId, listingId]);
  if (gone.rows.length) return false;
  await q.query('insert into campus_star(campus_id,listing_id) values($1,$2) on conflict (campus_id) do update set listing_id=excluded.listing_id,starred_at=now()', [campusId, listingId]);
  return true;
}
