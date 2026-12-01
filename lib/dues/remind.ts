import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { canAccessLoop, type Principal } from '../emba/access';
import { duesReach, sendingOn } from '../emba/reach-send';
import { posts } from '../emba/team-core';
import { CampusError } from '../campus/errors';
import { duesReady } from './dues';

// Reminders Loopd sends itself (openspec group-dues, design D5). An owner or organizer presses Remind; each member
// who has not paid, and has not said they sent it, gets one message the way they chose for the group. It goes through
// the same outbox as every other message (lib/emba/reach-send.ts), so the member's choice, the quiet hours, the day's
// limits and the stop link all hold, and whether it is still owed is read again at the moment of sending.

/** A member is reminded about one round at most once in this many days. */
export const REMIND_DAYS = 3;
const scopeSchema = z.strictObject({ orgId: z.uuid(), loopId: z.uuid() });

/** Whether Remind can be offered: sending is switched on, and the dues tables and the outbox's column are there. */
export const remindReady = async (q: Q) => sendingOn() && await duesReady(q) && await duesReach(q);

/** Queues a reminder for everyone in the group who has not paid the live round. Says how many. */
export async function remindUnpaid(db: Db, principal: Principal, input: unknown): Promise<{ reminded: number }> {
  const scope = scopeSchema.parse(input);
  return db.tx(async q => {
    if (principal.clientId !== null || !await canAccessLoop(q, principal, scope.orgId, scope.loopId, 'manage')) throw new CampusError('Only an owner or organizer of this group can do that.');
    if (!await remindReady(q)) throw new CampusError('Loopd is not sending messages yet. Copy the reminder instead.');
    const { rows: [round] } = await q.query<{ id: string }>('select id from group_dues where org_id=$1 and loop_id=$2 and ended_at is null', [scope.orgId, scope.loopId]);
    if (!round) throw new CampusError('This group has no dues.');
    const { rows } = await q.query(`insert into emba_reach_message(org_id,loop_id,person_id,kind,dues_id)
      select $1,$2,m.person_id,'dues_reminder',$3::uuid from emba_membership m where m.org_id=$1 and m.revoked_at is null and m.person_id<>$4::uuid and ${posts('m.person_id')}
        and not exists(select 1 from group_dues_payment y where y.dues_id=$3::uuid and y.person_id=m.person_id)
      on conflict(person_id,dues_id) where dues_id is not null do update set state='queued',way=null,sent_at=null,claimed_at=null,attempts=0,provider_id=null,created_at=clock_timestamp()
        where emba_reach_message.state<>'queued' and emba_reach_message.created_at<clock_timestamp()-interval '${REMIND_DAYS} days'
      returning 1`, [scope.orgId, scope.loopId, round.id, principal.personId]);
    if (!rows.length) throw new CampusError('Everyone who has not paid was reminded in the last three days.');
    return { reminded: rows.length };
  });
}
