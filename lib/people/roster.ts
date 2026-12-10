import type { Q } from '@/lib/db';

// Group rosters (openspec people-graph, design D3). The admin places contacts in groups; that is a fact for agents and
// grants nothing. Members who joined are read from emba_role. A roster is both, labelled, one row per person.

export type Group = { orgId: string; loopId: string; name: string; handle: string; parentLoopId: string | null; depth: number };
export type RosterRow = { contactId: string | null; personId: string | null; name: string; email: string | null; member: boolean; placed: boolean; role: 'member' | 'lead' | null };
export type Roster = { rows: RosterRow[]; total: number; cut: boolean };

/** A group's key in URLs and strata: org/loop. */
export const groupKey = (group: { orgId: string; loopId: string }) => `${group.orgId}/${group.loopId}`;
export const parseGroupKey = (key: string | undefined) => {
  const [orgId, loopId] = (key ?? '').split('/');
  return orgId && loopId && /^[0-9a-f-]{36}$/i.test(orgId) && /^[0-9a-f-]{36}$/i.test(loopId) ? { orgId, loopId } : null;
};

/** Every live group, parents before children. For the admin's picker. */
export async function allGroups(q: Q): Promise<Group[]> {
  const { rows } = await q.query<Group>(
    `select a.org_id as "orgId", a.loop_id as "loopId", coalesce(l.name, o.name) as name, '@' || a.namespace || '/' || a.slug as handle,
            l.parent_id as "parentLoopId", array_length(string_to_array(l.path, '/'), 1) - 1 as depth
       from emba_group_address a join emba_organization o on o.id = a.org_id join emba_loop l on l.org_id = a.org_id and l.id = a.loop_id
      where a.retired_at is null order by o.name, l.path`);
  return rows;
}

export async function place(q: Q, input: { orgId: string; loopId: string; contactId: string; role?: 'member' | 'lead'; by?: string | null }): Promise<void> {
  await q.query(
    `insert into group_contact (org_id, loop_id, contact_id, role, placed_by) values ($1, $2, $3, $4, $5)
     on conflict (org_id, loop_id, contact_id) do update set role = excluded.role`,
    [input.orgId, input.loopId, input.contactId, input.role ?? 'member', input.by ?? null]);
}

export async function unplace(q: Q, input: { orgId: string; loopId: string; contactId: string }): Promise<void> {
  await q.query('delete from group_contact where org_id = $1 and loop_id = $2 and contact_id = $3', [input.orgId, input.loopId, input.contactId]);
}

/** A group's roster: who joined and who the admin placed, each once, leads first, then A–Z. */
export async function roster(q: Q, orgId: string, loopId: string, limit = 200): Promise<Roster> {
  const { rows } = await q.query<RosterRow>(
    `with joined as (
       select r.person_id from emba_role r join emba_membership m on m.org_id = r.org_id and m.person_id = r.person_id
        where r.org_id = $1 and r.loop_id = $2 and r.revoked_at is null and m.revoked_at is null and r.role <> 'follower'),
     placed as (select contact_id, role from group_contact where org_id = $1 and loop_id = $2),
     everyone as (
       select c.id as contact_id, coalesce(c.person_id, j.person_id) as person_id, j.person_id is not null as member,
              p.contact_id is not null as placed, p.role
         from placed p join contact c on c.id = p.contact_id left join joined j on j.person_id = c.person_id
       union all
       select c.id, j.person_id, true, false, null
         from joined j left join contact c on c.person_id = j.person_id
        where c.id is null or c.id not in (select contact_id from placed))
     select e.contact_id as "contactId", e.person_id as "personId", coalesce(c.name, pe.name, c.email) as name, c.email,
            e.member, e.placed, e.role
       from everyone e left join contact c on c.id = e.contact_id left join person pe on pe.id = e.person_id
      order by (e.role = 'lead') desc nulls last, 3`, [orgId, loopId]);
  return { rows: rows.slice(0, limit), total: rows.length, cut: rows.length > limit };
}

/** The groups a contact is in: placed by the admin, or joined with their linked account. */
export async function groupsOf(q: Q, contactId: string): Promise<(Group & { placed: boolean; member: boolean; role: 'member' | 'lead' | null })[]> {
  const { rows } = await q.query<Group & { placed: boolean; member: boolean; role: 'member' | 'lead' | null }>(
    `with mine as (
       select org_id, loop_id, true as placed, false as member, role from group_contact where contact_id = $1
       union all
       select r.org_id, r.loop_id, false, true, null from emba_role r join contact c on c.person_id = r.person_id
        where c.id = $1 and r.revoked_at is null and r.role <> 'follower')
     select m.org_id as "orgId", m.loop_id as "loopId", coalesce(l.name, o.name) as name, '@' || a.namespace || '/' || a.slug as handle,
            l.parent_id as "parentLoopId", 0 as depth, bool_or(m.placed) as placed, bool_or(m.member) as member, min(m.role) as role
       from mine m join emba_loop l on l.org_id = m.org_id and l.id = m.loop_id join emba_organization o on o.id = m.org_id
       join emba_group_address a on a.org_id = m.org_id and a.loop_id = m.loop_id and a.retired_at is null
      group by m.org_id, m.loop_id, l.name, o.name, a.namespace, a.slug, l.parent_id order by 3`, [contactId]);
  return rows;
}
