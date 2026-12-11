import { z } from 'zod';
import type { Q } from '@/lib/db';

// A group's profile for agents (openspec people-graph, design D4 and D14). Stated fields are typed by the admin;
// derived fields are worked out from what the group did (its wants → plans → outings), each with the count it rests
// on, and left empty below a floor so a thin record never reads as a habit.

export const CADENCES = ['weekly', 'biweekly', 'monthly', 'termly', 'adhoc'] as const;
export const DECIDES = ['lead_picks', 'poll', 'first_to_n', 'whoever_shows'] as const;
export const CADENCE_LABEL = { weekly: 'Weekly', biweekly: 'Every two weeks', monthly: 'Monthly', termly: 'Once a term', adhoc: 'When it comes up' } as const;
export const DECIDES_LABEL = { lead_picks: 'A lead picks', poll: 'A poll', first_to_n: 'First to N', whoever_shows: 'Whoever shows' } as const;
/** The least a derived habit rests on: three outings that happened. */
export const FLOOR = 3;
/** How far back derived fields look. */
export const WINDOW_DAYS = 120;

const when = z.strictObject({ dow: z.number().int().min(0).max(6), start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) });
export const statedSchema = z.strictObject({
  job: z.string().trim().min(1).max(160).optional(),
  does: z.array(z.string().trim().toLowerCase().min(1).max(30)).max(8).optional(),
  cadence: z.enum(CADENCES).optional(),
  size: z.strictObject({ low: z.number().int().min(1).max(500), high: z.number().int().min(1).max(500) }).refine(size => size.low <= size.high, 'Low is more than high').optional(),
  when: z.array(when).max(3).optional(),
  budget_cents: z.number().int().min(0).max(1_000_000).optional(),
  decides: z.enum(DECIDES).optional(),
  threshold: z.number().int().min(2).max(500).optional(),
});
export type Stated = z.infer<typeof statedSchema>;

/** A derived value with the count it rests on. */
export type Rested<T> = { value: T; n: number } | null;
export type Derived = {
  cadence: Rested<typeof CADENCES[number]>;
  size: Rested<{ low: number; high: number }>;
  when: Rested<{ dow: number; start: string; times: number }[]>;
  places: Rested<{ placeId: string; times: number }[]>;
  budget_cents: Rested<number>;
  threshold: Rested<number>;
  leads: Rested<{ personId: string; started: number }[]>;
  /** The field-test measures (design D14). */
  health: {
    lastOn: string | null;
    /** Plans that went on ÷ plans decided, lapsed included. */
    formation: Rested<number>;
    /** Check-ins ÷ everyone who showed interest, formed or not. */
    attendancePerInterested: Rested<number>;
    /** Meetings followed within 30 days by another with at least half the same people. */
    secondMeeting: Rested<number>;
  };
};

/** One plan of the group, as derive reads it. */
export type PlanFact = {
  startsAt: string; dow: number; hour: string; placeId: string | null; costCents: number;
  on: boolean; lapsed: boolean; checkedIn: string[]; interested: number; startedBy: string | null;
};

const median = (values: number[]) => { const s = [...values].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const quantile = (values: number[], at: number) => { const s = [...values].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.round(at * (s.length - 1))))]; };
const top = <T,>(items: T[], key: (item: T) => string, n: number) => {
  const counts = new Map<string, { item: T; times: number }>();
  for (const item of items) { const k = key(item), seen = counts.get(k); if (seen) seen.times++; else counts.set(k, { item, times: 1 }); }
  return [...counts.values()].sort((a, b) => b.times - a.times).slice(0, n);
};
const DAY = 86_400_000;

export function cadenceOf(gapDays: number): typeof CADENCES[number] {
  return gapDays <= 10 ? 'weekly' : gapDays <= 18 ? 'biweekly' : gapDays <= 45 ? 'monthly' : gapDays <= 120 ? 'termly' : 'adhoc';
}

/** Works out the derived half from the group's plans and the minimums its members hold. Pure, for tests. */
export function derive(plans: PlanFact[], minimums: number[], now: Date): Derived {
  const decided = plans.filter(plan => plan.on || plan.lapsed);
  const met = plans.filter(plan => plan.on && new Date(plan.startsAt) <= now).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const gaps = met.slice(1).map((plan, i) => (Date.parse(plan.startsAt) - Date.parse(met[i].startsAt)) / DAY);
  const counted = met.filter(plan => plan.checkedIn.length > 0).map(plan => plan.checkedIn.length);
  const placed = decided.filter(plan => plan.placeId);
  const priced = plans.filter(plan => plan.on);
  const starters = plans.filter(plan => plan.startedBy);
  // A meeting counts toward the second-meeting rate once 30 days have passed or another has followed it.
  const followed = met.map((plan, i) => {
    const at = Date.parse(plan.startsAt), people = new Set(plan.checkedIn);
    const next = met.slice(i + 1).find(later => Date.parse(later.startsAt) - at <= 30 * DAY && people.size > 0 && later.checkedIn.filter(id => people.has(id)).length * 2 >= people.size);
    return { settled: !!next || now.getTime() - at > 30 * DAY, again: !!next };
  }).filter(meeting => meeting.settled);
  const interested = decided.reduce((sum, plan) => sum + plan.interested, 0);
  return {
    cadence: met.length >= FLOOR ? { value: cadenceOf(median(gaps)), n: met.length } : null,
    size: counted.length >= FLOOR ? { value: { low: quantile(counted, 0.25), high: quantile(counted, 0.75) }, n: counted.length } : null,
    when: met.length >= FLOOR ? { value: top(met, plan => `${plan.dow} ${plan.hour}`, 3).filter(each => each.times >= 2).map(each => ({ dow: each.item.dow, start: each.item.hour, times: each.times })), n: met.length } : null,
    places: placed.length >= FLOOR ? { value: top(placed, plan => plan.placeId!, 3).map(each => ({ placeId: each.item.placeId!, times: each.times })), n: placed.length } : null,
    budget_cents: priced.length >= FLOOR ? { value: Math.round(median(priced.map(plan => plan.costCents))), n: priced.length } : null,
    threshold: minimums.length >= FLOOR ? { value: Math.round(median(minimums)), n: minimums.length } : null,
    leads: starters.length >= FLOOR ? { value: top(starters, plan => plan.startedBy!, 3).map(each => ({ personId: each.item.startedBy!, started: each.times })), n: starters.length } : null,
    health: {
      lastOn: met.at(-1)?.startsAt ?? null,
      formation: decided.length ? { value: decided.filter(plan => plan.on).length / decided.length, n: decided.length } : null,
      attendancePerInterested: interested ? { value: decided.reduce((sum, plan) => sum + plan.checkedIn.length, 0) / interested, n: interested } : null,
      secondMeeting: followed.length ? { value: followed.filter(meeting => meeting.again).length / followed.length, n: followed.length } : null,
    },
  };
}

/** The group's plans in the window, as derive reads them, in the campus's own time zone. */
export async function planFacts(q: Q, orgId: string, loopId: string, now: Date): Promise<{ plans: PlanFact[]; minimums: number[] }> {
  const since = new Date(now.getTime() - WINDOW_DAYS * DAY).toISOString();
  const { rows: plans } = await q.query<PlanFact>(
    `select l.starts_at as "startsAt", extract(dow from l.starts_at at time zone c.tz)::int as dow,
            to_char(date_trunc('hour', l.starts_at at time zone c.tz), 'HH24:MI') as hour, l.place_id as "placeId",
            p.cost_cents as "costCents", p.on_at is not null as on, p.lapsed_at is not null as lapsed,
            coalesce(array(select m.person_id::text from campus_outing_member m where m.outing_id = p.outing_id and m.checked_in_at is not null), '{}') as "checkedIn",
            (select count(distinct s.person_id)::int from campus_plan_step s where s.plan_id = p.id) as interested,
            coalesce(p.added_by, i.created_by)::text as "startedBy"
       from campus_intent i join campus_intent_plan p on p.intent_id = i.id join campus_listing l on l.id = p.listing_id
       join campus c on c.id = i.campus_id
      where i.org_id = $1 and i.loop_id = $2 and l.starts_at >= $3 and i.trial
      order by l.starts_at`, [orgId, loopId, since]);
  const { rows: mins } = await q.query<{ min: number }>(
    `select m.min_people as min from campus_intent_member m join campus_intent i on i.id = m.intent_id
      where i.org_id = $1 and i.loop_id = $2 and i.created_at >= $3`, [orgId, loopId, since]);
  return { plans, minimums: mins.map(row => row.min) };
}

/** What the group's members said when asked (openspec club-games-nyt D7): by field, the settled side and how many answered. */
export type Answered = Record<string, { value: string; n: number; source: 'answered'; sure: { before: number | null; after: number }; at: string }>;
export type Profile = { stated: Stated; derived: Derived | null; derivedAt: string | null; answered: Answered };

export async function profile(q: Q, orgId: string, loopId: string): Promise<Profile> {
  // `answered` is read through to_jsonb so the profile still reads before the club-games migration has run.
  const { rows: [row] } = await q.query<{ stated: Stated; derived: Derived | null; derivedAt: string | null; answered: Answered | null }>(
    `select stated, nullif(derived, '{}'::jsonb) as derived, derived_at as "derivedAt", to_jsonb(p) -> 'answered' as answered
       from group_profile p where org_id = $1 and loop_id = $2`, [orgId, loopId]);
  return row ? { stated: statedSchema.parse(row.stated), derived: row.derived, derivedAt: row.derivedAt, answered: row.answered ?? {} } : { stated: {}, derived: null, derivedAt: null, answered: {} };
}

/**
 * Adds what a group answered as evidence on one field (openspec club-games-nyt D7): a settled This or that question.
 * Kept beside the stated and derived halves, never over them, labelled 'answered' with how sure the agent was before and after.
 */
export async function addProfileEvidence(q: Q, orgId: string, loopId: string, field: string, value: string, n: number, source: 'answered', sure: { before: number | null; after: number }, now = new Date()): Promise<void> {
  const entry = { [field]: { value, n, source, sure, at: now.toISOString() } };
  await q.query(
    `insert into group_profile (org_id, loop_id, answered) values ($1, $2, $3)
     on conflict (org_id, loop_id) do update set answered = group_profile.answered || excluded.answered`, [orgId, loopId, JSON.stringify(entry)]);
}

/** Saves the stated half; values outside the shapes are refused with the field named. */
export async function saveStated(q: Q, orgId: string, loopId: string, input: unknown, by: string | null): Promise<Stated> {
  const parsed = statedSchema.safeParse(input);
  if (!parsed.success) throw new Error(`Not saved: ${parsed.error.issues.map(issue => issue.path.join('.') || 'profile').join(', ')}`);
  await q.query(
    `insert into group_profile (org_id, loop_id, stated, edited_by, edited_at) values ($1, $2, $3, $4, now())
     on conflict (org_id, loop_id) do update set stated = excluded.stated, edited_by = excluded.edited_by, edited_at = now()`,
    [orgId, loopId, JSON.stringify(parsed.data), by]);
  return parsed.data;
}

/** Works out one group's derived half and keeps it. */
export async function deriveProfile(q: Q, orgId: string, loopId: string, now = new Date()): Promise<Derived> {
  const { plans, minimums } = await planFacts(q, orgId, loopId, now);
  const derived = derive(plans, minimums, now);
  await q.query(
    `insert into group_profile (org_id, loop_id, derived, derived_at) values ($1, $2, $3, $4)
     on conflict (org_id, loop_id) do update set derived = excluded.derived, derived_at = excluded.derived_at`,
    [orgId, loopId, JSON.stringify(derived), now.toISOString()]);
  return derived;
}

/** The nightly step: every group with a want, a placement or a profile. Returns how many were worked out. */
export async function deriveAll(q: Q, now = new Date()): Promise<number> {
  const { rows } = await q.query<{ orgId: string; loopId: string }>(
    `select org_id as "orgId", loop_id as "loopId" from campus_intent where org_id is not null
     union select org_id, loop_id from group_contact union select org_id, loop_id from group_profile`);
  for (const group of rows) await deriveProfile(q, group.orgId, group.loopId, now);
  return rows.length;
}
