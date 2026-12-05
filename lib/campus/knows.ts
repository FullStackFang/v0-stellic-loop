import 'server-only';
import type { Q } from '../db';
import { agentReady, knownByTies } from './agent';

/**
 * The people a person knows (design D6), each with how: they share a group in the groups data, or they have checked in
 * on an outing together. It decides three things only: whose face and first name a person sees, which outing "I'm in"
 * joins, and who is suggested in "Invite people".
 */
export async function knownTo(q: Q, personId: string): Promise<Map<string, string>> {
  const known = new Map<string, string>();
  const { rows: out } = await q.query<{ id: string }>(`select distinct b.person_id as id from campus_outing_member a
    join campus_outing_member b on b.outing_id=a.outing_id and b.person_id<>a.person_id and b.checked_in_at is not null
    where a.person_id=$1 and a.checked_in_at is not null`, [personId]);
  for (const row of out) known.set(row.id, 'Went out with you');
  // Going to things together on other services, above the bar (openspec browser-agent-cross-service, design D8).
  for (const id of (await knownByTies(q, personId)).keys()) if (!known.has(id)) known.set(id, 'Went to things with you');
  // The group says more than "went out", so it wins where both are true.
  const { rows: groups } = await q.query<{ id: string; name: string }>(`select m2.person_id as id,min(o.name) as name from emba_membership m1
    join emba_membership m2 on m2.org_id=m1.org_id and m2.person_id<>m1.person_id and m2.revoked_at is null
    join emba_organization o on o.id=m1.org_id
    where m1.person_id=$1 and m1.revoked_at is null group by m2.person_id`, [personId]);
  for (const row of groups) known.set(row.id, `In ${row.name}`);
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
