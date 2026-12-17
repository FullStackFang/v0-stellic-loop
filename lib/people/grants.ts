import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '@/lib/db';
import type { Principal } from '@/lib/emba/access';
import { canAccessPersonal } from '@/lib/emba/access';
import { clerkEmailsOf } from '@/lib/emba/clerk-identity';
import { COHORTS } from '@/lib/people/contacts';

// What a group may see of a member (openspec member-control, D1-D4). Name and email are required by every group.
// Picture, phone and LinkedIn are seen only where the member granted them; a grant on a group covers the groups
// inside it. Facts from a community's published class list are seen without a grant by the groups of that
// community (D3), and by any other group only when granted. Nothing else about a member crosses: their other
// groups, answers, conditions and history stay out of every organizer-facing read.

export const OPTIONAL = ['photo', 'phone', 'linkedin', 'directory'] as const;
export type Field = typeof OPTIONAL[number];
export type Group = { orgId: string; loopId: string };
export type Directory = { source: string; name: string | null; employer: string | null; title: string | null; cohort: string | null };
/** One member as someone running a group may see them. */
export type Visible = { personId: string; name: string; email: string | null; photo: boolean; phone: string | null; linkedin: string | null; directory: Directory | null };
type EmailsOf = (db: Q, personIds: string[]) => Promise<Record<string, string>>;

const groupSchema = z.strictObject({ orgId: z.uuid(), loopId: z.uuid() });
const ANCESTORS = `with recursive up as (select id,parent_id from emba_loop where org_id=$1 and id=$2
  union all select l.id,l.parent_id from emba_loop l join up on l.id=up.parent_id where l.org_id=$1)`;
/** A person still shown to groups: signed-in identity live, not deleted, not waiting out a deletion. */
export const SHOWN = (person: string) => `exists(select 1 from emba_identity i where i.person_id=${person} and i.revoked_at is null)
  and not exists(select 1 from emba_deletion_tombstone t where t.person_id=${person})
  and not exists(select 1 from deletion_request d where d.person_id=${person})`;
/** The class list's name as people read it, from the contact's cohort key. */
export const listName = (cohort: string) => `${COHORTS[cohort as keyof typeof COHORTS] ?? cohort} class list`;

/** The cohort whose class list is public inside this group's organization: the one its official club was made from. */
export async function communityOf(q: Q, orgId: string): Promise<string | null> {
  const { rows: [row] } = await q.query<{ cohort: string }>("select cohort from group_official where org_id=$1 and cohort is not null limit 1", [orgId]);
  return row?.cohort ?? null;
}

/** The role this person holds where they would be looking: owner or organizer of the group or a group it sits in, else null. */
export async function runsAs(q: Q, viewerId: string, group: Group): Promise<'owner' | 'organizer' | null> {
  const { rows } = await q.query<{ role: string }>(`${ANCESTORS} select r.role from up join emba_role r on r.org_id=$1 and r.loop_id=up.id and r.person_id=$3 and r.revoked_at is null
    join emba_membership m on m.org_id=r.org_id and m.person_id=r.person_id and m.revoked_at is null where r.role in ('owner','organizer')`, [group.orgId, group.loopId, viewerId]);
  return rows.some(row => row.role === 'owner') ? 'owner' : rows.length ? 'organizer' : null;
}

/** For each person, the optional fields they granted to this group or a group it sits in. */
export async function grantedFields(q: Q, group: Group, personIds: readonly string[]): Promise<Map<string, Set<Field>>> {
  const { rows } = await q.query<{ personId: string; field: Field }>(`${ANCESTORS} select distinct g.person_id as "personId",g.field from person_grant g join up on up.id=g.loop_id
    where g.org_id=$1 and g.revoked_at is null and g.person_id=any($3::uuid[])`, [group.orgId, group.loopId, [...personIds]]);
  const out = new Map<string, Set<Field>>();
  for (const row of rows) (out.get(row.personId) ?? out.set(row.personId, new Set()).get(row.personId)!).add(row.field);
  return out;
}

/**
 * What the viewer may see of these people in this group (D1). Every organizer-facing read of a member goes through
 * here. Empty when the viewer does not run the group; a person not in it, or hidden by a deletion, is left out.
 */
export async function visibleFields(q: Q, viewerId: string, group: Group, personIds: readonly string[], emailsOf: EmailsOf = clerkEmailsOf as unknown as EmailsOf): Promise<Map<string, Visible>> {
  groupSchema.parse(group);
  const out = new Map<string, Visible>();
  if (!personIds.length || !await runsAs(q, viewerId, group)) return out;
  // In the group: a live role in it or a group it sits in, as the Members page lists people.
  const { rows: people } = await q.query<{ personId: string; name: string; phone: string | null }>(`${ANCESTORS} select distinct p.id as "personId",p.name,p.phone from up
    join emba_role r on r.org_id=$1 and r.loop_id=up.id and r.revoked_at is null
    join emba_membership m on m.org_id=r.org_id and m.person_id=r.person_id and m.revoked_at is null
    join person p on p.id=r.person_id where p.id=any($3::uuid[]) and ${SHOWN('p.id')}`, [group.orgId, group.loopId, [...personIds]]);
  if (!people.length) return out;
  const ids = people.map(person => person.personId);
  const [grants, community, emails] = await Promise.all([grantedFields(q, group, ids), communityOf(q, group.orgId), emailsOf(q, ids).catch(() => ({} as Record<string, string>))]);
  const linkedin = new Map((await q.query<{ personId: string; profile: string }>('select person_id as "personId",profile from campus_linkedin where person_id=any($1::uuid[]) and profile is not null', [ids])).rows.map(row => [row.personId, row.profile]));
  // A class list entry belongs to a person only through a verified-email link (people-graph).
  const listed = new Map((await q.query<{ personId: string } & Omit<Directory, 'source'>>('select person_id as "personId",name,employer,title,cohort from contact where person_id=any($1::uuid[]) and cohort is not null', [ids])).rows.map(row => [row.personId, row]));
  for (const person of people) {
    const has = grants.get(person.personId) ?? new Set<Field>(), entry = listed.get(person.personId);
    const directory = entry && (entry.cohort === community || has.has('directory')) ? { source: listName(entry.cohort!), name: entry.name, employer: entry.employer, title: entry.title, cohort: entry.cohort } : null;
    out.set(person.personId, { personId: person.personId, name: person.name, email: emails[person.personId] ?? null, photo: has.has('photo'),
      phone: has.has('phone') ? person.phone : null, linkedin: has.has('linkedin') ? linkedin.get(person.personId) ?? null : null, directory });
  }
  return out;
}

/** The grants a member gives on joining a group: the optional fields they left ticked on "What this group will see". */
export async function grantOnJoin(q: Q, personId: string, group: Group, fields: readonly Field[]): Promise<void> {
  for (const field of new Set(fields)) {
    if (!OPTIONAL.includes(field)) continue;
    await q.query(`insert into person_grant(person_id,org_id,loop_id,field) values($1,$2,$3,$4)
      on conflict(person_id,org_id,loop_id,field) do update set revoked_at=null,granted_at=case when person_grant.revoked_at is null then person_grant.granted_at else clock_timestamp() end`, [personId, group.orgId, group.loopId, field]);
  }
}

const setSchema = groupSchema.extend({ field: z.enum(OPTIONAL), on: z.boolean() });
/** A member turns one field on or off for one group they are in, on the site only. Takes effect from that moment. */
export async function setGrant(db: Db, principal: Principal, input: unknown): Promise<void> {
  const data = setSchema.parse(input);
  await db.tx(async q => {
    if (principal.clientId !== null || !await canAccessPersonal(q, principal, principal.personId)) throw new Error('Only you can change this, signed in on the site.');
    const { rows } = await q.query('select 1 from emba_role r join emba_membership m on m.org_id=r.org_id and m.person_id=r.person_id and m.revoked_at is null where r.org_id=$1 and r.loop_id=$2 and r.person_id=$3 and r.revoked_at is null', [data.orgId, data.loopId, principal.personId]);
    if (!rows.length) throw new Error('You are not in that group.');
    if (data.on) await grantOnJoin(q, principal.personId, data, [data.field]);
    else await q.query('update person_grant set revoked_at=clock_timestamp() where person_id=$1 and org_id=$2 and loop_id=$3 and field=$4 and revoked_at is null', [principal.personId, data.orgId, data.loopId, data.field]);
  });
}

export type MyGroup = Group & { name: string; handle: string; community: string | null; role: string; granted: Field[] };
/** The groups a person holds a role in, each with its class-list community and what they granted it. For My information. */
export async function myGroups(q: Q, personId: string): Promise<MyGroup[]> {
  const { rows } = await q.query<Group & { name: string; namespace: string; slug: string; role: string }>(
    `select r.org_id as "orgId",r.loop_id as "loopId",coalesce(l.name,o.name) as name,a.namespace,a.slug,r.role
       from emba_role r join emba_membership m on m.org_id=r.org_id and m.person_id=r.person_id and m.revoked_at is null
       join emba_loop l on l.org_id=r.org_id and l.id=r.loop_id join emba_organization o on o.id=r.org_id
       join emba_group_address a on a.org_id=r.org_id and a.loop_id=r.loop_id and a.retired_at is null
      where r.person_id=$1 and r.revoked_at is null and r.role<>'follower' order by l.path`, [personId]);
  const out: MyGroup[] = [];
  for (const row of rows) {
    const { rows: granted } = await q.query<{ field: Field }>('select field from person_grant where person_id=$1 and org_id=$2 and loop_id=$3 and revoked_at is null order by field', [personId, row.orgId, row.loopId]);
    out.push({ orgId: row.orgId, loopId: row.loopId, name: row.name, handle: row.slug === 'workspace' ? `@${row.namespace}` : `@${row.namespace}/${row.slug}`,
      community: await communityOf(q, row.orgId), role: row.role, granted: granted.map(each => each.field) });
  }
  return out;
}

/** Sets exactly the optional fields a member left on when joining: those ticked are granted, the rest withdrawn. */
export async function applyJoinChoices(q: Q, personId: string, group: Group, on: readonly Field[]): Promise<void> {
  await grantOnJoin(q, personId, group, on);
  const off = OPTIONAL.filter(field => !on.includes(field));
  await q.query('update person_grant set revoked_at=clock_timestamp() where person_id=$1 and org_id=$2 and loop_id=$3 and field=any($4::text[]) and revoked_at is null', [personId, group.orgId, group.loopId, off]);
}
/** Reads the fields a join form sent ("grant" once per ticked field). */
export const joinFields = (data: FormData): Field[] => data.getAll('grant').map(String).filter((field): field is Field => (OPTIONAL as readonly string[]).includes(field));

/** "What this group will see", before joining (spec: Joining shows what the group will see). Only the person's own values. */
export type JoinPreview = { group: string; name: string; email: string | null; phone: string | null; linkedin: string | null;
  /** The person's class-list facts this group sees without a grant, because it is in that list's community. */
  directory: Directory | null; pilot: boolean };
export async function joinPreview(q: Q, who: { personId: string; verifiedEmail: string | null }, group: Group): Promise<JoinPreview> {
  const { rows: [row] } = await q.query<{ group: string; name: string; phone: string | null; linkedin: string | null }>(
    `select coalesce(l.name,o.name) as "group",p.name,p.phone,(select profile from campus_linkedin where person_id=p.id) as linkedin
       from person p,emba_loop l join emba_organization o on o.id=l.org_id where p.id=$1 and l.org_id=$2 and l.id=$3`, [who.personId, group.orgId, group.loopId]);
  if (!row) throw new Error('No such group.');
  const community = await communityOf(q, group.orgId);
  const { rows: [entry] } = community ? await q.query<Omit<Directory, 'source'>>('select name,employer,title,cohort from contact where person_id=$1 and cohort=$2', [who.personId, community]) : { rows: [] };
  return { group: row.group, name: row.name, email: who.verifiedEmail, phone: row.phone, linkedin: row.linkedin,
    directory: entry ? { source: listName(entry.cohort!), ...entry } : null, pilot: community !== null };
}
