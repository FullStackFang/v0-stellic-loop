import 'server-only';
import type { Q } from '../db';
import { addedSchools } from './linkedin';
import type { Campus } from './listings';
import { schoolOf } from './schools';
import { there } from './there';

// Campuses in one family share one week of events (openspec events-across-cornell, design D1). Each event keeps its own
// campus, which is its school pill; the family only widens which campuses' events a person sees and may go with.

/** Whether the events-across-cornell migration (20261204200000) has been run. Until it has, nothing here widens anything. */
export const familyReady = (q: Q) => there(q, 'events_across_cornell',
  "select exists(select 1 from information_schema.columns where table_name='campus' and column_name='family') and to_regclass('campus_rule_match') is not null as ok");

export type FamilyCampus = Pick<Campus, 'id' | 'slug' | 'name' | 'tz'>;
export type Family = {
  /** The person's own campus, where their picks fall back to (design D7). */
  home: FamilyCampus;
  /** Every campus whose events they see: the ones they may use, each with the rest of its family. Home first. */
  campuses: FamilyCampus[];
};

/**
 * The campuses a person sees events from. They may use their own campus, the other campuses of their school, and the
 * schools their LinkedIn profile added (as the campus screen allows); each of those brings its family. Null for a
 * person placed at no school: they get no events.
 */
export async function familyOf(q: Q, personId: string): Promise<Family | null> {
  const ready = await familyReady(q);
  const { rows: all } = await q.query<FamilyCampus & { family: string | null }>(`select id,slug,name,tz,${ready ? 'family' : 'null::text as family'} from campus order by created_at,name`);
  const homeId = (await q.query<{ id: string }>('select campus_id as id from campus_person where person_id=$1', [personId])).rows[0]?.id;
  const home = all.find(each => each.id === homeId);
  if (!home) return null;
  const schools = new Set([schoolOf(home.slug), ...(await addedSchools(q, personId)).added]);
  const usable = all.filter(each => each.id === home.id || schools.has(schoolOf(each.slug)));
  const families = new Set(usable.map(each => each.family).filter(Boolean));
  const seen = all.filter(each => usable.includes(each) || (each.family && families.has(each.family)));
  const shape = ({ id, slug, name, tz }: FamilyCampus): FamilyCampus => ({ id, slug, name, tz });
  return { home: shape(home), campuses: [home, ...seen.filter(each => each.id !== home.id)].map(shape) };
}
