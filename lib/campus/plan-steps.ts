import 'server-only';
import type { Q } from '../db';
import { there } from './there';

// The plan step log (openspec plan-event-log). One row per thing a person does, or the rule does for them, on a plan of
// a want, with the group as it stood just before it (design D3). Only inserted, in the transaction of the change it
// describes; never read by a page. Called from:
//   intents.ts  postIntentIn and joinIntentIn (joined), setConditions (terms), leaveIntent (left, dropped),
//               addPlanIn and answerPlan (can, cant, dropped), stayOnPlan (stay), resettle (going, by the rule),
//               answerAgain (again_yes, again_no, and can on next week's plan)
//   outings.ts  joinByToken (dropped, going), leave (dropped), checkIn (checked_in)
// A new write path that adds or removes a person on a want's plan, or changes an answer or terms, must call it too.

export type StepKind = 'joined' | 'left' | 'terms' | 'can' | 'cant' | 'stay' | 'going' | 'dropped' | 'again_yes' | 'again_no' | 'checked_in';
export type StepBy = 'person' | 'assistant' | 'rule';
/** A plan by its id; any listing (nothing is written unless it is a plan on a want); or a want and its plans ahead (D4). */
export type StepOn = { planId: string } | { listingId: string } | { intentId: string; ahead: readonly string[] };
export type Step = StepOn & { personId: string; kind: StepKind; by: StepBy };

/** Whether the log's migration (20261204100000) has been run. Until it has, nothing is written (D6). */
const ready = (q: Q) => there(q, 'plan_steps', "select to_regclass('campus_plan_step') is not null as ok");

const COLUMNS = 'intent_id,plan_id,person_id,kind,"by",at,can_count,going_count,in_want,min_people,max_cents,answer';
/** The snapshot of one plan for person $2, selected from `ip` (a campus_intent_plan row). */
const PLAN_ROW = `select ip.intent_id,ip.id,$2::uuid,$3,$4,$5::timestamptz,
    (select count(*)::int from campus_plan_answer a join campus_intent_member m on m.intent_id=ip.intent_id and m.person_id=a.person_id and m.left_at is null
      where a.plan_id=ip.id and a.answer='can'),
    (select count(*)::int from campus_outing_member o where o.outing_id=ip.outing_id),
    (select count(*)::int from campus_intent_member m where m.intent_id=ip.intent_id and m.left_at is null),
    me.min_people,me.max_cents,
    (select a.answer from campus_plan_answer a where a.plan_id=ip.id and a.person_id=$2)
  from campus_intent_plan ip left join campus_intent_member me on me.intent_id=ip.intent_id and me.person_id=$2`;

/** Writes one step, and its snapshot as of now (call it before the change it describes). */
export async function logStep(q: Q, step: Step, now: Date = new Date()): Promise<void> {
  if (!await ready(q)) return;
  const params = [step.personId, step.kind, step.by, now.toISOString()];
  if ('planId' in step) return void await q.query(`insert into campus_plan_step(${COLUMNS}) ${PLAN_ROW} where ip.id=$1`, [step.planId, ...params]);
  if ('listingId' in step) return void await q.query(`insert into campus_plan_step(${COLUMNS}) ${PLAN_ROW} where ip.listing_id=$1`, [step.listingId, ...params]);
  if (step.ahead.length) return void await q.query(`insert into campus_plan_step(${COLUMNS}) ${PLAN_ROW} where ip.id=any($1::uuid[]) and ip.intent_id=$6`, [step.ahead, ...params, step.intentId]);
  await q.query(`insert into campus_plan_step(${COLUMNS}) select $1::uuid,null,$2::uuid,$3,$4,$5::timestamptz,null,null,
      (select count(*)::int from campus_intent_member m where m.intent_id=$1 and m.left_at is null),
      (select min_people from campus_intent_member where intent_id=$1 and person_id=$2),
      (select max_cents from campus_intent_member where intent_id=$1 and person_id=$2),null`, [step.intentId, ...params]);
}
