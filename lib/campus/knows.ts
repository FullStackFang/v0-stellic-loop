import 'server-only';
import type { Q } from '../db';
import { agentReady, KNOWN_TIE } from './agent';

/**
 * The people a person knows (design D6), each with how: they share a group in the groups data, or they have checked in
 * on an outing together. It decides three things only: whose face and first name a person sees, which outing "I'm in"
 * joins, and who is suggested in "Invite people".
 */
export async function knownTo(q: Q, personId: string): Promise<Map<string, string>> {
  const known = new Map<string, string>();
  // The three ways of knowing someone are read in one statement, in the order they are weighed below (`way`): it is one
  // trip to the database, and inside a transaction, where reads cannot run side by side, one in place of three.
  const agent = await agentReady(q);
  const { rows } = await q.query<{ way: number; id: string; name: string | null }>(`select way,id,name from (
      select distinct 0 as way,b.person_id::text as id,null::text as name,null::real as weight from campus_outing_member a
        join campus_outing_member b on b.outing_id=a.outing_id and b.person_id<>a.person_id and b.checked_in_at is not null
        where a.person_id=$1::uuid and a.checked_in_at is not null
      ${agent ? `union all select 1,case when a=$1::text then b else a end,null,weight from campus_tie
        where ((a=$1::text and b_person) or (b=$1::text and a_person)) and weight>=$2` : ''}
      union all select 2,m2.person_id::text,min(o.name),null from emba_membership m1
        join emba_membership m2 on m2.org_id=m1.org_id and m2.person_id<>m1.person_id and m2.revoked_at is null
        join emba_organization o on o.id=m1.org_id
        where m1.person_id=$1::uuid and m1.revoked_at is null group by m2.person_id
    ) x order by way,weight desc nulls last`, agent ? [personId, KNOWN_TIE] : [personId]);
  for (const row of rows) {
    if (row.way === 0) known.set(row.id, 'Went out with you');
    // Going to things together on other services, above the bar (openspec browser-agent-cross-service, design D8).
    else if (row.way === 1) { if (!known.has(row.id)) known.set(row.id, 'Went to things with you'); }
    // The group says more than "went out", so it wins where both are true.
    else known.set(row.id, `In ${row.name}`);
  }
  return known;
}

/**
 * How many times a person has been out with each other person: the outings both checked in on (openspec
 * campus-going-together). It only orders things; it is never shown.
 */
export async function timesOut(q: Q, personId: string): Promise<Map<string, number>> {
  // An outing both checked in on, or an event on another service both said "Did you go?" yes to (going-together):
  // a person is in one outing per event, so the event counts each once.
  const agent = await agentReady(q);
  const { rows } = await q.query<{ id: string; times: number }>(`select id,count(distinct listing)::int as times from (
      select b.person_id as id,a.listing_id as listing from campus_outing_member a
        join campus_outing_member b on b.outing_id=a.outing_id and b.person_id<>a.person_id and b.checked_in_at is not null
        where a.person_id=$1 and a.checked_in_at is not null
      ${agent ? `union all select b.person_id,a.listing_id from campus_attendance a join campus_attendance b on b.listing_id=a.listing_id and b.person_id<>a.person_id
        and b.checked_in_at is not null and b.hidden_at is null where a.person_id=$1 and a.checked_in_at is not null and a.hidden_at is null` : ''}
    ) x group by id`, [personId]);
  return new Map(rows.map(row => [row.id, row.times]));
}
