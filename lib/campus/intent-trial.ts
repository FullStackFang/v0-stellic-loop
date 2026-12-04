import 'server-only';
import type { Q } from '../db';
import { familyReady } from './family';
import { readingCounts } from './intent-reader';
import { intentsReady } from './intents';
import type { Arm } from './settle';

// The founder's counts for the trial (openspec conditional-intents, design D9): by arm, counts only, no names. Wants
// marked as test (trial = false) are left out.

export type ArmCounts = { arm: Arm; wants: number; withPlan: number; plansOn: number; going: number; checkedIn: number; metAgain: number; actsDone: number; actsRefused: number };
/**
 * `arms` counts typed wants; `eventArms` counts the wants of events people pressed Go with on (openspec events-across-cornell,
 * task 3.3), apart, so they do not crowd the typed ones. `ruleMatches`: rule matches shown in the extension and how many
 * were pressed, how often an automatic commit would have been taken. Both null before that migration.
 */
export type TrialCounts = { arms: ArmCounts[]; eventArms: ArmCounts[] | null; ruleMatches: { shown: number; tapped: number } | null; readings: { reader: 'model' | 'rules'; arm: string | null; readings: number; corrected: number; abandoned: number }[]; leftOut: number };

async function armCounts(q: Q, which: 'all' | 'typed' | 'events'): Promise<ArmCounts[]> {
  const only = which === 'typed' ? ' and from_listing is null' : which === 'events' ? ' and from_listing is not null' : '';
  const { rows } = await q.query<ArmCounts>(`with w as (select * from campus_intent where trial${only}),
      p as (select ip.*,w.arm from campus_intent_plan ip join w on w.id=ip.intent_id join campus_listing l on l.id=ip.listing_id and l.cancelled_at is null),
      m as (select p.arm,p.intent_id,p.id as plan_id,om.person_id,om.checked_in_at from p join campus_outing_member om on om.outing_id=p.outing_id),
      again as (select p.arm,p.intent_id from p where p.on_at is not null
        and (p.repeat_of is not null or exists(select 1 from campus_intent_plan f join campus_listing fl on fl.id=f.listing_id join campus_listing pl on pl.id=p.listing_id where f.intent_id=p.intent_id and f.id<>p.id and fl.starts_at<pl.starts_at))
        and (select count(*) from campus_outing_member x where x.outing_id=p.outing_id and x.checked_in_at is not null)>=2)
    select a.arm,
      (select count(*)::int from w where w.arm=a.arm) as wants,
      (select count(distinct p.intent_id)::int from p where p.arm=a.arm) as "withPlan",
      (select count(*)::int from p where p.arm=a.arm and p.on_at is not null) as "plansOn",
      (select count(*)::int from m where m.arm=a.arm) as going,
      (select count(*)::int from m where m.arm=a.arm and m.checked_in_at is not null) as "checkedIn",
      (select count(distinct intent_id)::int from again where again.arm=a.arm) as "metAgain",
      (select count(*)::int from campus_agent_act x join w on w.id=x.intent_id where w.arm=a.arm and x.outcome='done') as "actsDone",
      (select count(*)::int from campus_agent_act x join w on w.id=x.intent_id where w.arm=a.arm and x.outcome='refused') as "actsRefused"
    from (values ('threshold'),('open')) a(arm)`);
  return rows;
}

export async function trialCounts(q: Q): Promise<TrialCounts | null> {
  if (!await intentsReady(q)) return null;
  const events = await familyReady(q);
  const [rows, eventArms] = await Promise.all([armCounts(q, events ? 'typed' : 'all'), events ? armCounts(q, 'events') : null]);
  const ruleMatches = events ? (await q.query<{ shown: number; tapped: number }>('select count(*)::int as shown,count(tapped_at)::int as tapped from campus_rule_match')).rows[0] : null;
  const { rows: [{ leftOut }] } = await q.query<{ leftOut: number }>('select count(*)::int as "leftOut" from campus_intent where not trial');
  return { arms: rows, eventArms, ruleMatches, readings: await readingCounts(q), leftOut };
}

/** Marks a want as test (left out of the counts) or back in. Returns false when there is no such want. */
export async function setTrial(q: Q, intentId: string, trial: boolean): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(intentId)) return false;
  return (await q.query('update campus_intent set trial=$2 where id=$1 returning id', [intentId, trial])).rows.length > 0;
}
