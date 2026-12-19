import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { there } from '../campus/there';
import { canAccessLoop, type Principal } from '../emba/access';
import { listAsks } from '../emba/team-asks';
import { bottleneck, type Bottleneck } from './bottleneck';
import { countedByAsk } from '../emba/team-conditions';
import { HEADACHES, isHeadache, keyJob, NEXT, type Headache, type Job, type JobKey } from '../tools/jobs';

// The organizer hub (openspec organizer-hub): Open now, the key tool pinned on Home (design D5) and the one next job offered
// for a day after an ask is met or closes. Owners and organizers through their own sign-in only; anyone else, and
// any assistant, gets null. Before the organizer-hub migration has run, all three are quiet.

const scopeSchema = z.strictObject({ orgId: z.uuid(), loopId: z.uuid() });
const runs = async (q: Q, principal: Principal, scope: { orgId: string; loopId: string }) => principal.clientId === null && await canAccessLoop(q, principal, scope.orgId, scope.loopId, 'manage');
const keyReady = (q: Q) => there(q, 'emba_team_key_tool', "select to_regclass('emba_team_key_tool') is not null as ok");
const logReady = (q: Q) => there(q, 'emba_ask_event', "select to_regclass('emba_ask_event') is not null as ok");

export type KeyTool = { headache: Headache | null; job: Job };

/** The job pinned large on Home: from the organizer's headache answer, Get a headcount until one is given. */
export async function keyTool(db: Db, principal: Principal, input: unknown): Promise<KeyTool | null> {
  const scope = scopeSchema.parse(input);
  return db.tx(async q => {
    if (!await runs(q, principal, scope)) return null;
    if (!await keyReady(q)) return { headache: null, job: keyJob(null) };
    const { rows: [row] } = await q.query<{ headache: string }>('select headache from emba_team_key_tool where org_id=$1 and loop_id=$2', [scope.orgId, scope.loopId]);
    const headache = row && isHeadache(row.headache) ? row.headache : null;
    return { headache, job: keyJob(headache) };
  });
}

/** Saves the answer to "What is your biggest headache?". False when the caller does not run the group or the table is not there. */
export async function chooseHeadache(db: Db, principal: Principal, input: unknown): Promise<boolean> {
  const data = scopeSchema.extend({ headache: z.enum(HEADACHES.map(each => each.key) as [Headache, ...Headache[]]) }).parse(input);
  return db.tx(async q => {
    if (!await runs(q, principal, data) || !await keyReady(q)) return false;
    await q.query(`insert into emba_team_key_tool(org_id,loop_id,headache,chosen_by) values($1,$2,$3,$4)
      on conflict(org_id,loop_id) do update set headache=excluded.headache,chosen_by=excluded.chosen_by,chosen_at=clock_timestamp()`, [data.orgId, data.loopId, data.headache, principal.personId]);
    return true;
  });
}

export type NextJob = { question: string; line: string; job: JobKey };

/** The newest ask met or ended in the last day whose job has a next one, as that next job's line. */
export async function nextJob(db: Db, principal: Principal, input: unknown): Promise<NextJob | null> {
  const scope = scopeSchema.parse(input), jobs = Object.keys(NEXT);
  return db.tx(async q => {
    if (!await runs(q, principal, scope) || !await logReady(q)) return null;
    const { rows: [row] } = await q.query<{ question: string; job: JobKey }>(`select k.question,k.job from emba_ask_event v join emba_ask k on k.id=v.ask_id
      where v.org_id=$1 and v.loop_id=$2 and v.type in ('ask.met','ask.closed','ask.lapsed') and v.at>clock_timestamp()-interval '1 day' and k.job=any($3::text[])
      order by v.at desc,v.id desc limit 1`, [scope.orgId, scope.loopId, jobs]);
    const next = row && NEXT[row.job];
    return next ? { question: row.question, line: next.line, job: next.job } : null;
  });
}

// ---- Open now (openspec organizer-hub, design D2, D3) ----

/** One open ask: its progress, when it closes, the one thing holding it up, and where it is opened. Counts only. */
export type OpenAsk = { number: number; question: string; count: number; of: number; closes: string; closesAt: string; bottleneck: Bottleneck; path: string;
  /** What members' conditions add up to (tool-members, design D4): totals such as "3 people need at least 8", never whose or their words. */
  conditions: string[] };
const hubReady = (q: Q) => there(q, 'emba_ask.min_count', "select exists(select 1 from information_schema.columns where table_name='emba_ask' and column_name='min_count') as ok");
const DAY_MS = 86_400_000;

/**
 * Every open ask of the group, soonest closing first, each with one bottleneck. Null for anyone but an owner or
 * organizer, and before the organizer-hub migration has run (Home then shows as it did).
 */
export async function openNow(db: Db, principal: Principal, input: unknown): Promise<OpenAsk[] | null> {
  const scope = scopeSchema.parse(input);
  const counts = await db.tx(async q => {
    if (!await runs(q, principal, scope) || !await hubReady(q)) return null;
    // A headcount's yes is its first option and its maybe its second (HEADCOUNT_OPTIONS in lib/tools/jobs.ts).
    const { rows } = await q.query<{ id: string; number: number; least: number | null; headcount: boolean; yes: number; maybe: number }>(`select k.id,k.number,k.min_count as least,k.job is not distinct from 'headcount' as headcount,
        count(a.person_id) filter(where 1=any(a.choices))::int as yes,count(a.person_id) filter(where 2=any(a.choices))::int as maybe
      from emba_ask k left join emba_ask_answer a on a.ask_id=k.id
      where k.org_id=$1 and k.loop_id=$2 and k.closed_at is null and k.closes_at>clock_timestamp() group by k.id`, [scope.orgId, scope.loopId]);
    // tool-members (design D3): a yes with conditions is counted only while they hold, after drop and repeat.
    const counted = await countedByAsk(q, rows.filter(row => row.headcount || row.least !== null));
    return new Map(rows.map(row => [row.number, { ...row, yes: counted.get(row.number)?.counted ?? row.yes, conditions: counted.get(row.number)?.totals ?? [], needsHost: counted.get(row.number)?.needsHost ?? false, hasHost: counted.get(row.number)?.hasHost ?? false }]));
  });
  if (!counts) return null;
  // Read as the group's own pages read them, so "answered of expected" is the same number everywhere.
  const open = (await listAsks(db, principal, scope)).open.items.toSorted((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt) || a.number - b.number);
  return open.map(ask => {
    const own = counts.get(ask.number), least = own?.least ?? null, yes = own?.yes ?? 0;
    const lapsing = (own?.headcount || least !== null) && Date.parse(ask.closesAt) - Date.now() <= DAY_MS ? own?.maybe ?? 0 : 0;
    return {
      number: ask.number, question: ask.question, closes: ask.closes, closesAt: ask.closesAt, path: new URL(ask.shareUrl).pathname, conditions: own?.conditions ?? [],
      ...(least === null ? { count: ask.answered, of: ask.expected } : { count: yes, of: least }),
      bottleneck: bottleneck({ needsHost: own?.needsHost ?? false, hasHost: own?.hasHost ?? false, threshold: least, yes, maybesLapsingSoon: lapsing, waiting: Math.max(0, ask.expected - ask.answered) }),
    };
  });
}

/** True once the organizer-hub migration has run: jobs and the key tool are offered only then. */
export const hubOn = (db: Db) => db.tx(hubReady);
