import 'server-only';
import type { Db } from '../db';
import { posts } from '../emba/team-core';
import { chaseReady } from '../emba/ask-chase';

// Get a vote (openspec tool-gladys, tool-vote): who may be chosen to vote. The caller has already checked that the
// signed-in person runs the group (lib/tools/core.ts runsGroup); this only reads the group's current members.

export type Voter = { personId: string; name: string };
export const VOTERS = 500;

/** The group's current members who may post, A to Z, as the people a vote can be put to. */
export async function groupVoters(db: Db, scope: { orgId: string; loopId: string }): Promise<Voter[]> {
  const { rows } = await db.query<Voter>(`select m.person_id as "personId",coalesce(nullif(split_part(p.name,' ',1),''),'A member') as name
    from emba_membership m join person p on p.id=m.person_id where m.org_id=$1 and m.revoked_at is null and ${posts('m.person_id')} order by 2,1 limit ${VOTERS}`, [scope.orgId, scope.loopId]);
  return rows;
}
/** Get a vote is open once tool-gladys's migration has run. */
export const voteReady = (db: Db) => chaseReady(db);
