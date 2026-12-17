import 'server-only';
import type { Db, Q } from '@/lib/db';
import type { Principal } from '@/lib/emba/access';
import { requireFirstParty } from '@/lib/emba/consent';
import { listName, myGroups, type Group, type MyGroup } from '@/lib/people/grants';

// My information (openspec member-control): everything Loopd holds about one person, by where it came from, read
// only for that person on the site. Also who looked (D6) and the rows that say so.

export type Given = { name: string; email: string | null; phone: string | null; linkedin: string | null; picked: boolean };
export type Listed = { source: string; name: string | null; employer: string | null; title: string | null; cohort: string | null; location: string | null };
export type Did = { groups: number; checkIns: number; wentWith: number; assistants: number; answers: number };
export type Standing = { words: string | null; at: string };
export type Look = { group: string; role: 'owner' | 'organizer'; kind: 'profile' | 'roster_export' | 'sheet'; at: string };
export type MyInformation = { given: Given; listed: Listed[]; did: Did; groups: MyGroup[]; standing: Standing[]; looks: Look[]; deleting: { purgeAt: string } | null };

/** Everything held about the signed-in person. First party only: never an assistant. */
export async function myInformation(db: Db, principal: Principal): Promise<MyInformation> {
  return db.tx(async q => {
    await requireFirstParty(q, principal);
    const id = principal.personId, one = async <T>(sql: string) => (await q.query<T>(sql, [id])).rows;
    const [person] = await one<{ name: string; phone: string | null; linkedin: string | null; picked: boolean }>(
      'select p.name,p.phone,(select profile from campus_linkedin where person_id=p.id) as linkedin,exists(select 1 from campus_face where person_id=p.id) as picked from person p where p.id=$1');
    const listed = (await one<Omit<Listed, 'source'>>('select name,employer,title,cohort,location from contact where person_id=$1 and cohort is not null'))
      .map(entry => ({ source: listName(entry.cohort!), ...entry }));
    const [did] = await one<Did>(`select
      (select count(*)::int from emba_role r join emba_membership m on m.org_id=r.org_id and m.person_id=r.person_id and m.revoked_at is null where r.person_id=$1 and r.revoked_at is null and r.role<>'follower') as groups,
      (select count(*)::int from campus_outing_member where person_id=$1 and checked_in_at is not null) as "checkIns",
      (select count(distinct o2.person_id)::int from campus_outing_member o1 join campus_outing_member o2 on o2.outing_id=o1.outing_id and o2.person_id<>o1.person_id where o1.person_id=$1) as "wentWith",
      (select count(distinct client_id)::int from emba_lease where person_id=$1 and revoked_at is null and expires_at>clock_timestamp()) as assistants,
      (select count(*)::int from emba_ask_answer where person_id=$1) as answers`);
    // Standing conditions: said once, for every ask. Only their author ever sees the words.
    const standing = await one<Standing>(`select s.words,to_char(s.shown_at,'YYYY-MM-DD') as at from stated_condition s join contact c on c.id=s.contact_id
      where c.person_id=$1 and s.plan_key is null and s.answer is distinct from 'dropped' order by s.shown_at desc limit 20`);
    const [deleting] = await one<{ purgeAt: string }>('select purge_at as "purgeAt" from deletion_request where person_id=$1');
    return { given: { name: person.name, email: principal.verifiedEmail, phone: person.phone, linkedin: person.linkedin, picked: person.picked }, listed, did,
      groups: await myGroups(q, id), standing, looks: await whoLooked(q, id), deleting: deleting ?? null };
  });
}

/** The last 12 months of profile openings and roster exports that included this person: group and role, never who (D6). */
export async function whoLooked(q: Q, personId: string): Promise<Look[]> {
  const { rows } = await q.query<Look>(`select coalesce((select coalesce(l.name,o.name) from emba_loop l join emba_organization o on o.id=l.org_id where l.org_id=v.org_id and l.id=v.loop_id),'A group that is gone') as "group",
    v.viewer_role as role,v.kind,v.at from profile_view v where v.person_id=$1 and v.at>clock_timestamp()-interval '12 months' order by v.at desc limit 200`, [personId]);
  return rows;
}

/**
 * Writes who looked: one row per person shown. A sheet is read by Google about every hour, so it is written at most
 * once a day per person and group.
 */
export async function recordViews(q: Q, group: Group, role: 'owner' | 'organizer', kind: Look['kind'], personIds: readonly string[]): Promise<void> {
  if (!personIds.length) return;
  await q.query(`insert into profile_view(person_id,org_id,loop_id,viewer_role,kind)
    select p,$1,$2,$3,$4 from unnest($5::uuid[]) p
    where $4<>'sheet' or not exists(select 1 from profile_view v where v.person_id=p and v.org_id=$1 and v.loop_id=$2 and v.kind='sheet' and v.at>clock_timestamp()-interval '1 day')`,
  [group.orgId, group.loopId, role, kind, [...new Set(personIds)]]);
}

const csvCell = (value: unknown) => { const text = value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`; };
/** The download as one spreadsheet: a line per value, named by its section, row and column. Text a sheet would run as a formula is quoted. */
export function personalCsv(data: Record<string, unknown>): string {
  const lines = [['section', 'row', 'field', 'value']];
  for (const [section, value] of Object.entries(data)) {
    if (!Array.isArray(value)) { lines.push([section, '', '', value as string]); continue; }
    value.forEach((row: Record<string, unknown>, index) => { for (const [field, cell] of Object.entries(row)) lines.push([section, String(index + 1), field, cell as string]); });
  }
  return lines.map(line => line.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
