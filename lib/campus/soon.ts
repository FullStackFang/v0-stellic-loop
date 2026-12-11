import 'server-only';
import { z } from 'zod';
import type { Q } from '../db';
import { CampusError } from './errors';
import { there } from './there';

// Coming soon (supabase/migrations/20261218100000_coming_soon.sql; public/demo/mockups-coming-soon.html): one list of
// features with two faces. People see what is Next, Building or Just shipped and say which they want; the admin sees
// every line, the private ones too, and moves each between the four states. Until the migration is run the list is empty.

export const SOON_PAGE = '/c/soon';
export const SOON_STATES = ['private', 'soon', 'building', 'shipped'] as const;
export type SoonState = typeof SOON_STATES[number];
export type SoonRow = { id: string; name: string; line: string; state: SoonState; /** Where a shipped feature is tried. */ link: string | null; wants: number; /** Whether the viewer wants it. */ mine: boolean };

export const soonReady = (q: Q) => there(q, 'soon_feature', "select to_regclass('soon_feature') is not null as ok");
const notYet = 'Run supabase/migrations/20261218100000_coming_soon.sql first.';
const adminOnly = (admin: boolean) => { if (!admin) throw new CampusError('Only the admin can do that.'); };

/** The list: what is being built first, then what is next, then what shipped, the most wanted first in each. The admin's also ends with the private lines. */
export async function soonList(q: Q, viewer: { personId: string | null; admin: boolean }): Promise<SoonRow[]> {
  if (!await soonReady(q)) return [];
  return (await q.query<SoonRow>(`select f.id,f.name,f.line,f.state,f.link,
      (select count(*)::int from soon_want w where w.feature_id=f.id) as wants,
      exists(select 1 from soon_want w where w.feature_id=f.id and w.person_id=$1) as mine
    from soon_feature f where ($2 or f.state<>'private')
    order by array_position(array['building','soon','shipped','private'], f.state), wants desc, f.created_at`, [viewer.personId, viewer.admin])).rows;
}

const addSchema = z.strictObject({ name: z.string().trim().min(2, 'Give it a name.').max(60, 'Keep the name under 60 letters.'), line: z.string().trim().max(140, 'Keep the line under 140 letters.') });
/** The admin adds a line. It starts private: nobody else sees it until it is moved. */
export async function addSoon(q: Q, admin: boolean, input: unknown): Promise<void> {
  adminOnly(admin);
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) throw new CampusError(parsed.error.issues[0].message);
  if (!await soonReady(q)) throw new CampusError(notYet);
  const made = await q.query('insert into soon_feature(name,line) values($1,$2) on conflict (name) do nothing returning id', [parsed.data.name, parsed.data.line]);
  if (!made.rows.length) throw new CampusError('That one is on the list already.');
}

const setSchema = z.strictObject({ id: z.uuid(), state: z.enum(SOON_STATES) });
/** The admin moves a line: kept to them, next, being built, or shipped. */
export async function setSoon(q: Q, admin: boolean, input: unknown): Promise<void> {
  adminOnly(admin);
  const { id, state } = setSchema.parse(input);
  if (!await soonReady(q)) throw new CampusError(notYet);
  await q.query('update soon_feature set state=$2,changed_at=now() where id=$1', [id, state]);
}

/** The admin takes a line off the list, with whoever wanted it. */
export async function removeSoon(q: Q, admin: boolean, id: string): Promise<void> {
  adminOnly(admin);
  if (!await soonReady(q)) throw new CampusError(notYet);
  await q.query('delete from soon_feature where id=$1', [z.uuid().parse(id)]);
}

/** A signed-in person says they want a feature, or takes it back. Only what is next or being built can be wanted. Returns whether they want it now. */
export async function toggleWant(q: Q, personId: string, id: string): Promise<boolean> {
  if (!await soonReady(q)) throw new CampusError('Coming soon is not open yet.');
  const feature = z.uuid().parse(id);
  const gone = await q.query('delete from soon_want where feature_id=$1 and person_id=$2 returning feature_id', [feature, personId]);
  if (gone.rows.length) return false;
  const made = await q.query(`insert into soon_want(feature_id,person_id) select id,$2 from soon_feature where id=$1 and state in ('soon','building') returning feature_id`, [feature, personId]);
  if (!made.rows.length) throw new CampusError('That one is not on the list.');
  return true;
}
