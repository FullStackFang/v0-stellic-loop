import type { Db, Q } from '@/lib/db';
import type { Principal } from '@/lib/emba/access';
import { audit } from '@/lib/emba/consent';
import { giveDefaultHandle } from '@/lib/emba/member-name';
import { groupPictures } from '@/lib/emba/group-picture';
import { groupPictureSrc } from '@/lib/emba/group-picture-src';
import { createWorkspace } from '@/lib/emba/workspaces';
import { logged } from '@/lib/errors/logged';

// Official clubs (openspec official-club). A club is a top-level group with the admin's mark (group_official). It may
// carry a class list (cohort): everyone on it is placed in the club, and a placed classmate joins with one press.
// Placement alone never makes anyone a member (people-graph D3).

export type Scope = { orgId: string; loopId: string };
/** Who is asking: only the admin marks, unmarks and makes clubs. */
export type Marker = { personId: string; admin: boolean };
/** A club as the bar and the Games gate see it, for one person. */
export type Club = Scope & { namespace: string; name: string; picture: string | null; member: boolean };

export { CLUB_COOKIE } from './cookie';
/** The name the bar shows on a phone: with three or more words, the first is dropped ("EMBA NYC 2027" → "NYC 2027"). */
export const shortName = (name: string) => { const words = name.trim().split(/\s+/); return words.length >= 3 ? words.slice(1).join(' ') : name.trim(); };

const missing = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === '42P01';

async function topLevel(q: Q, scope: Scope): Promise<boolean> {
  const { rows: [loop] } = await q.query<{ top: boolean }>('select parent_id is null as top from emba_loop where org_id = $1 and id = $2', [scope.orgId, scope.loopId]);
  if (!loop) throw new Error('No such group.');
  return loop.top;
}

/** Marks a top-level group as an official club. The admin only; a group inside another group is refused. */
export async function markClub(q: Q, who: Marker, scope: Scope, cohort: string | null = null): Promise<void> {
  if (!who.admin) throw new Error('Only the admin can mark a club.');
  if (!await topLevel(q, scope)) throw new Error('Only a top-level group can be a club.');
  await q.query(
    `insert into group_official (org_id, loop_id, cohort, marked_by) values ($1, $2, $3, $4)
     on conflict (org_id, loop_id) do update set cohort = coalesce(excluded.cohort, group_official.cohort)`,
    [scope.orgId, scope.loopId, cohort, who.personId]);
}

/** Takes the mark back. The group, its members and its placements stay. */
export async function unmarkClub(q: Q, who: Marker, scope: Scope): Promise<void> {
  if (!who.admin) throw new Error('Only the admin can take the mark back.');
  await q.query('delete from group_official where org_id = $1 and loop_id = $2', [scope.orgId, scope.loopId]);
}

/** Whether a group is an official club: marked, and top-level. False when the table is not there yet. */
export async function isOfficial(q: Q, scope: Scope): Promise<boolean> {
  try {
    const { rows } = await q.query(
      `select 1 from group_official g join emba_loop l on l.org_id = g.org_id and l.id = g.loop_id
        where g.org_id = $1 and g.loop_id = $2 and l.parent_id is null`, [scope.orgId, scope.loopId]);
    return rows.length > 0;
  } catch (error) { if (missing(error)) return false; throw error; }
}

/** The official club at a namespace, or null: a plain group, an unknown address, or no table yet. */
export async function clubAt(q: Q, namespace: string): Promise<(Scope & { namespace: string; name: string; cohort: string | null }) | null> {
  return (await officialClubs(q)).find(club => club.namespace === namespace) ?? null;
}

/** The official clubs, with the cohort each was made from, for the admin's pages. Empty when the table is not there yet. */
export async function officialClubs(q: Q): Promise<(Scope & { cohort: string | null; namespace: string; name: string })[]> {
  try {
    const { rows } = await q.query<Scope & { cohort: string | null; namespace: string; name: string }>(
      `select g.org_id as "orgId", g.loop_id as "loopId", g.cohort, a.namespace, coalesce(l.name, o.name) as name
         from group_official g join emba_loop l on l.org_id = g.org_id and l.id = g.loop_id and l.parent_id is null
         join emba_organization o on o.id = g.org_id
         join emba_group_address a on a.org_id = g.org_id and a.loop_id = g.loop_id and a.retired_at is null
        order by g.marked_at, 5`);
    return rows;
  } catch (error) { if (missing(error)) return []; throw error; }
}

/**
 * Makes a class list an official club (design D2), in one transaction: starts the group (the admin owns it), places
 * every contact on the list in it, and marks it with the cohort. Pressed again, it makes no second club and places
 * only those added to the list since. A class group made before clubs existed (at @<namespace>/workspace) is reused.
 */
export async function makeClub(db: Db, who: Marker & { principal: Principal }, input: { cohort: string; name: string; namespace: string }): Promise<Scope & { made: boolean; placed: number }> {
  if (!who.admin) throw new Error('Only the admin can make a club.');
  const { rows: [had] } = await db.query<Scope>(
    `select org_id as "orgId", loop_id as "loopId" from group_official where cohort = $1
     union all
     select a.org_id, a.loop_id from emba_group_address a join emba_loop l on l.org_id = a.org_id and l.id = a.loop_id and l.parent_id is null
      where a.namespace = $2 and a.slug = 'workspace' and a.retired_at is null
     limit 1`, [input.cohort, input.namespace]);
  return db.tx(async q => {
    let scope = had, made = false;
    if (!scope) {
      // createWorkspace runs its writes in this transaction: its own tx is this one.
      const group = await createWorkspace({ ...q, tx: run => run(q) }, who.principal, { name: input.name, description: '', namespace: input.namespace });
      scope = { orgId: group.orgId, loopId: group.loopId }; made = true;
    }
    const { rows } = await q.query(
      `insert into group_contact (org_id, loop_id, contact_id, placed_by) select $1, $2, id, $3 from contact where cohort = $4
       on conflict (org_id, loop_id, contact_id) do nothing returning contact_id`, [scope.orgId, scope.loopId, who.personId, input.cohort]);
    await markClub(q, who, scope, input.cohort);
    return { ...scope, made, placed: rows.length };
  });
}

/**
 * The official clubs a person is in (design D4): a live role on the club, or a contact linked to their account and
 * placed in it. The club opened last (`last`, a namespace from the loopd-club cookie) comes first, then A–Z.
 * Empty when the table is not there yet.
 */
export async function myClubs(q: Q, personId: string, last: string | null = null): Promise<Club[]> {
  let rows: (Club & { picture: string | null })[];
  try {
    ({ rows } = await q.query<Club>(
      `with mine as (
         select r.org_id, r.loop_id, true as member from emba_role r
           join emba_membership m on m.org_id = r.org_id and m.person_id = r.person_id and m.revoked_at is null
          where r.person_id = $1 and r.revoked_at is null and r.role <> 'follower'
         union all
         select gc.org_id, gc.loop_id, false from group_contact gc join contact c on c.id = gc.contact_id where c.person_id = $1)
       select g.org_id as "orgId", g.loop_id as "loopId", a.namespace, coalesce(l.name, o.name) as name, bool_or(m.member) as member
         from group_official g join mine m on m.org_id = g.org_id and m.loop_id = g.loop_id
         join emba_loop l on l.org_id = g.org_id and l.id = g.loop_id and l.parent_id is null
         join emba_organization o on o.id = g.org_id
         join emba_group_address a on a.org_id = g.org_id and a.loop_id = g.loop_id and a.retired_at is null
        group by g.org_id, g.loop_id, a.namespace, l.name, o.name`, [personId]));
  } catch (error) { if (missing(error)) return []; throw error; }
  const pictures = await groupPictures(q, rows.map(row => row.loopId)).catch(logged('lib/clubs/official: groupPictures', new Map<string, string>()));
  return rows.map(row => { const token = pictures.get(row.loopId); return { ...row, picture: token ? groupPictureSrc(token) : null }; })
    .sort((a, b) => Number(b.namespace === last) - Number(a.namespace === last) || a.name.localeCompare(b.name));
}

/** Whether a person is placed in a club through a contact linked to their account. */
export async function placedIn(q: Q, personId: string, scope: Scope): Promise<boolean> {
  const { rows } = await q.query(
    'select 1 from group_contact gc join contact c on c.id = gc.contact_id where gc.org_id = $1 and gc.loop_id = $2 and c.person_id = $3',
    [scope.orgId, scope.loopId, personId]);
  return rows.length > 0;
}

/**
 * The official club whose class list holds an email address, by name and address, or null: on a deal page, where a
 * classmate is known only by the email they said I'm in with (public/demo/mockups-classmate-games-only.html, 1).
 */
export async function clubOfEmail(q: Q, email: string): Promise<{ namespace: string; name: string } | null> {
  const { rows: [row] } = await q.query<{ namespace: string; name: string }>(
    `select a.namespace, coalesce(l.name, o.name) as name from contact c
       join group_contact gc on gc.contact_id = c.id
       join group_official g on g.org_id = gc.org_id and g.loop_id = gc.loop_id
       join emba_loop l on l.org_id = g.org_id and l.id = g.loop_id and l.parent_id is null
       join emba_organization o on o.id = g.org_id
       join emba_group_address a on a.org_id = g.org_id and a.loop_id = g.loop_id and a.retired_at is null
      where c.email = $1 order by a.namespace limit 1`, [email.trim().toLowerCase()]);
  return row ?? null;
}

/**
 * One press to join (design D3): only for an official club, only for a person placed in it who holds no role there.
 * Someone the club's organizers removed is refused, as when they ask to join again. Already a member: nothing changes.
 */
export async function joinClub(db: Db, principal: Principal, scope: Scope): Promise<'joined' | 'already'> {
  return db.tx(async q => {
    if (!await isOfficial(q, scope)) throw new Error('This group is not an official club.');
    const { rows: [role] } = await q.query<{ live: boolean; role: string }>(
      'select revoked_at is null as live, role from emba_role where org_id = $1 and loop_id = $2 and person_id = $3', [scope.orgId, scope.loopId, principal.personId]);
    if (role?.live && role.role !== 'follower') return 'already';
    if (!await placedIn(q, principal.personId, scope)) throw new Error('Only classmates on the club’s list can join with one press.');
    const { rows: [membership] } = await q.query<{ revoked: boolean }>(
      'select revoked_at is not null as revoked from emba_membership where org_id = $1 and person_id = $2', [scope.orgId, principal.personId]);
    if (membership?.revoked) throw new Error('Ask the club’s organizers to let you back in.');
    if (!membership) await q.query('insert into emba_membership(org_id, person_id) values ($1, $2)', [scope.orgId, principal.personId]);
    await q.query(
      `insert into emba_role(org_id, loop_id, person_id, role) values ($1, $2, $3, 'member')
       on conflict (org_id, loop_id, person_id) do update set role = 'member', revoked_at = null`, [scope.orgId, scope.loopId, principal.personId]);
    await giveDefaultHandle(q, scope.orgId, principal.personId);
    await audit(q, principal, 'activity:write', scope.loopId);
    return 'joined';
  });
}
