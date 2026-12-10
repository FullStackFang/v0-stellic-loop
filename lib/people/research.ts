import { randomBytes, randomInt } from 'node:crypto';
import { z } from 'zod';
import type { Q } from '@/lib/db';
import { DEALS } from '@/lib/deal/pledge';

// The records the spring field tests read (openspec people-graph, design D9–D15). Each is written once and never
// rewritten, so a result cannot be fitted after the fact. Everything keys by contact and by plan key.

/** D9. One text key for a plan anywhere in Loopd. */
export const planKey = {
  plan: (id: string) => `plan:${id}`, deal: (slug: string) => `deal:${slug}`, listing: (id: string) => `listing:${id}`,
  want: (id: string) => `want:${id}`, pact: (key: string) => `pact:${key}`,
};

/** The four kinds a condition is parsed into: a people count, a named person, a price, a time. */
export const termSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('at_least'), n: z.number().int().min(1).max(500) }),
  z.strictObject({ kind: z.literal('needs'), contact: z.uuid().optional(), name: z.string().max(120).optional() }),
  z.strictObject({ kind: z.literal('at_most_cents'), n: z.number().int().min(0).max(1_000_000) }),
  z.strictObject({ kind: z.literal('time'), dow: z.array(z.number().int().min(0).max(6)).max(7).optional(), from: z.string().regex(/^\d\d:\d\d$/).optional(), to: z.string().regex(/^\d\d:\d\d$/).optional() }),
]);
export type Term = z.infer<typeof termSchema>;
const terms = z.array(termSchema).max(12);

/** D10. Keeps a condition as the person said it and as the agent parsed it, at the moment it is shown back. */
export async function recordCondition(q: Q, input: { contactId: string; planKey?: string | null; words: string; terms: Term[]; parsedBy: string }): Promise<string> {
  const { rows: [row] } = await q.query<{ id: string }>(
    `insert into stated_condition (contact_id, plan_key, words, terms, parsed_by) values ($1, $2, $3, $4, $5) returning id`,
    [input.contactId, input.planKey ?? null, input.words.trim().slice(0, 500), JSON.stringify(terms.parse(input.terms)), input.parsedBy]);
  return row.id;
}

/** The person's one answer to the parse. A second answer is refused: the first is the data. */
export async function answerCondition(q: Q, id: string, answer: 'confirmed' | 'corrected' | 'dropped', corrected?: Term[]): Promise<boolean> {
  if ((answer === 'corrected') !== !!corrected) throw new Error('A correction carries the corrected terms, and only a correction does');
  const { rows } = await q.query(
    `update stated_condition set answer = $2, corrected = $3, answered_at = now() where id = $1 and answer is null returning id`,
    [id, answer, corrected ? JSON.stringify(terms.parse(corrected)) : null]);
  return rows.length === 1;
}

/** Which kinds a correction changed: the field-test 1 measure. */
export function correctedKinds(parsed: Term[], corrected: Term[]): Term['kind'][] {
  const kinds = new Set([...parsed, ...corrected].map(term => term.kind));
  const of = (list: Term[], kind: string) => JSON.stringify(list.filter(term => term.kind === kind));
  return [...kinds].filter(kind => of(parsed, kind) !== of(corrected, kind)).sort();
}

/** Whether arms may be drawn: off until the founder switches research on (the pilot may need Cornell IRB review). */
export const researchOn = () => process.env.RESEARCH_ON === '1';

/**
 * D11. The unit's arm in an experiment: drawn once, at random, within its stratum (the group), then the same on
 * every call. Null while research is off: the unit runs as it does today.
 */
export async function assign(q: Q, experiment: string, unitKey: string, arms: readonly string[], stratum: string | null = null): Promise<string | null> {
  const { rows: [kept] } = await q.query<{ arm: string }>('select arm from assignment where experiment = $1 and unit_key = $2', [experiment, unitKey]);
  if (kept) return kept.arm;
  if (!researchOn() || arms.length === 0) return null;
  const arm = arms[randomInt(arms.length)], seed = randomBytes(8).toString('hex');
  await q.query(
    `insert into assignment (experiment, unit_key, arm, stratum, seed) values ($1, $2, $3, $4, $5) on conflict (experiment, unit_key) do nothing`,
    [experiment, unitKey, arm, stratum, seed]);
  const { rows: [row] } = await q.query<{ arm: string }>('select arm from assignment where experiment = $1 and unit_key = $2', [experiment, unitKey]);
  return row.arm;
}

/**
 * D12. Freezes, for every plan starting in the next 24 hours, the RSVP count and the count whose conditions hold.
 * Each forecast is written once; later runs leave it. Returns how many were written.
 */
export async function freezeForecasts(q: Q, now = new Date()): Promise<number> {
  const until = new Date(now.getTime() + 86_400_000).toISOString(), from = now.toISOString();
  // A want's plan: RSVP = people whose latest answer is "I can"; conditions = people the rule has going.
  const { rows: plans } = await q.query<{ key: string; startsAt: string; rsvp: number; going: number }>(
    `select 'plan:' || p.id as key, l.starts_at as "startsAt",
            (select count(*)::int from (select distinct on (s.person_id) s.answer from campus_plan_step s where s.plan_id = p.id order by s.person_id, s.at desc, s.id desc) last where last.answer = 'can') as rsvp,
            (select count(*)::int from campus_outing_member m where m.outing_id = p.outing_id) as going
       from campus_intent_plan p join campus_listing l on l.id = p.listing_id
      where l.starts_at > $1 and l.starts_at <= $2 and p.lapsed_at is null`, [from, until]);
  const rows: { key: string; startsAt: string; method: 'rsvp' | 'conditions'; predicted: number; inputs: object }[] = [];
  for (const plan of plans) {
    rows.push({ key: plan.key, startsAt: plan.startsAt, method: 'rsvp', predicted: plan.rsvp, inputs: { said_can: plan.rsvp } });
    rows.push({ key: plan.key, startsAt: plan.startsAt, method: 'conditions', predicted: plan.going, inputs: { going: plan.going } });
  }
  // A deal: RSVP = I'm in pledges; conditions = the same people when the first step is reached, else nobody.
  for (const deal of Object.values(DEALS)) {
    if (!(deal.startsAt > from && deal.startsAt <= until)) continue;
    const { rows: [{ n }] } = await q.query<{ n: number }>('select count(*)::int as n from deal_pledge where slug = $1', [deal.slug]);
    const first = deal.steps[0]?.at ?? 0;
    rows.push({ key: planKey.deal(deal.slug), startsAt: deal.startsAt, method: 'rsvp', predicted: n, inputs: { pledged: n } });
    rows.push({ key: planKey.deal(deal.slug), startsAt: deal.startsAt, method: 'conditions', predicted: n >= first ? n : 0, inputs: { pledged: n, first_step: first } });
  }
  let made = 0;
  for (const row of rows) {
    const { rows: done } = await q.query(
      `insert into turnout_forecast (plan_key, method, predicted, inputs, starts_at, made_at) values ($1, $2, $3, $4, $5, $6)
       on conflict (plan_key, method) do nothing returning plan_key`,
      [row.key, row.method, row.predicted, JSON.stringify(row.inputs), row.startsAt, now.toISOString()]);
    made += done.length;
  }
  return made;
}

/** D13. The organizer's tap at the door of a deal; the first check-in stands. */
export async function checkIn(q: Q, slug: string, email: string, how: 'qr' | 'tap', by: string | null): Promise<void> {
  await q.query(
    `insert into deal_checkin (slug, email, how, by_person) values ($1, lower(btrim($2)), $3, $4) on conflict (slug, email) do nothing`,
    [slug, email, how, by]);
}
export async function uncheck(q: Q, slug: string, email: string): Promise<void> {
  await q.query('delete from deal_checkin where slug = $1 and email = lower(btrim($2))', [slug, email]);
}

/** Everyone who said I'm in to a deal, in order, with whether they came through the door. */
export async function doorList(q: Q, slug: string): Promise<{ email: string; name: string | null; at: string; checkedIn: string | null }[]> {
  const { rows } = await q.query<{ email: string; name: string | null; at: string; checkedIn: string | null }>(
    `select p.email, coalesce(c.preferred || ' ' || split_part(c.name, ' ', array_length(string_to_array(c.name, ' '), 1)), c.name) as name,
            p.created_at as at, d.at as "checkedIn"
       from deal_pledge p left join contact c on c.email = p.email left join deal_checkin d on d.slug = p.slug and d.email = p.email
      where p.slug = $1 order by p.created_at`, [slug]);
  return rows;
}

/**
 * D15. One row per person × plan for the research export, by id only: never a name or an email. Covers wants' plans
 * (from the step log) and deals (from pledges).
 */
export type ResearchRow = {
  plan_key: string; group_key: string | null; who: string; arms: string; rsvp: string | null; min_people: number | null; max_cents: number | null;
  stated_words: number; stated_corrected: number; formed: boolean | null; forecast_rsvp: number | null; forecast_conditions: number | null;
  showed: boolean; came_back: boolean | null;
};
export async function researchRows(q: Q): Promise<ResearchRow[]> {
  const { rows } = await q.query<ResearchRow>(
    `with plan_people as (
       select 'plan:' || s.plan_id as plan_key, s.person_id, coalesce(i.org_id || '/' || i.loop_id, null) as group_key, i.id as want_id,
              (array_agg(s.answer order by s.at desc, s.id desc) filter (where s.answer is not null))[1] as rsvp,
              (array_agg(s.min_people order by s.at desc, s.id desc))[1] as min_people, (array_agg(s.max_cents order by s.at desc, s.id desc))[1] as max_cents,
              bool_or(p.on_at is not null) as formed, min(l.starts_at) as starts_at
         from campus_plan_step s join campus_intent i on i.id = s.intent_id join campus_intent_plan p on p.id = s.plan_id join campus_listing l on l.id = p.listing_id
        where s.plan_id is not null and i.trial group by s.plan_id, s.person_id, i.org_id, i.loop_id, i.id),
     people as (
       select pp.plan_key, pp.group_key, coalesce(c.id::text, 'person:' || pp.person_id) as who, c.id as contact_id, pp.person_id,
              'want:' || pp.want_id as unit2, pp.rsvp, pp.min_people, pp.max_cents, pp.formed, pp.starts_at
         from plan_people pp left join contact c on c.person_id = pp.person_id
       union all
       select 'deal:' || d.slug, null, c.id::text, c.id, c.person_id, null, 'can', null, null, null, null
         from deal_pledge d join contact c on c.email = d.email),
     seen as (select plan_key, contact_id, person_id, min(at) as at from attendance_v group by 1, 2, 3)
     select pe.plan_key, pe.group_key, pe.who,
            coalesce((select string_agg(a.experiment || '=' || a.arm, ';' order by a.experiment) from assignment_v a where a.unit_key in (pe.plan_key, pe.unit2)), '') as arms,
            pe.rsvp, pe.min_people, pe.max_cents,
            (select count(*)::int from stated_condition sc where sc.contact_id = pe.contact_id and sc.plan_key = pe.plan_key) as stated_words,
            (select count(*)::int from stated_condition sc where sc.contact_id = pe.contact_id and sc.plan_key = pe.plan_key and sc.answer = 'corrected') as stated_corrected,
            pe.formed,
            (select predicted from turnout_forecast f where f.plan_key = pe.plan_key and f.method = 'rsvp') as forecast_rsvp,
            (select predicted from turnout_forecast f where f.plan_key = pe.plan_key and f.method = 'conditions') as forecast_conditions,
            exists (select 1 from seen where seen.plan_key = pe.plan_key and (seen.contact_id = pe.contact_id or seen.person_id = pe.person_id)) as showed,
            case when pe.group_key is null or pe.starts_at is null then null else exists (
              select 1 from plan_people later join attendance_v av on av.plan_key = later.plan_key and av.person_id = later.person_id
               where later.group_key = pe.group_key and later.person_id = pe.person_id and later.starts_at > pe.starts_at
                 and later.starts_at <= pe.starts_at + interval '30 days') end as came_back
       from people pe order by pe.plan_key, pe.who`);
  return rows;
}

/** The rows as CSV, ready to download. */
export function toCsv(rows: ResearchRow[]): string {
  const head: (keyof ResearchRow)[] = ['plan_key', 'group_key', 'who', 'arms', 'rsvp', 'min_people', 'max_cents', 'stated_words', 'stated_corrected', 'formed', 'forecast_rsvp', 'forecast_conditions', 'showed', 'came_back'];
  const cell = (value: unknown) => { const text = value === null || value === undefined ? '' : String(value); return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };
  return [head.join(','), ...rows.map(row => head.map(key => cell(row[key])).join(','))].join('\n') + '\n';
}
