import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { isValidDay, windowDays } from '../days';
import { notify } from './notify';
import { there } from '../campus/there';
import { DURATIONS, MAX_DAYS, MAX_SLOTS, bestSlots, needed, readiness, restep, sizeOf, isWeekend, slotsOf, stepOf, validZone, type Frame, type Threshold } from './slots';

// Loopd When: making a poll, answering it, and reading it (docs/superpowers/specs/2026-11-22-loopd-when-design.md).

export class WhenError extends Error {
  constructor(public readonly code: 'invalid' | 'not_found' | 'forbidden' | 'limit' | 'sent' | 'full' | 'long' | 'days') { super(code); }
}
/** Who is acting: a signed-in person (a Principal is one), or a guest who answered with only a name (lib/when/guests.ts). */
export type Who = { personId: string };
export type Person = { personId: string; name: string };
export type PollView = {
  id: string; seriesId: string; title: string; frame: Frame; threshold: Threshold; deadline: string; status: 'open' | 'sent';
  /** The organizer has been told that a time works, or that the deadline passed. */
  ready: boolean;
  organizer: Person; isOrganizer: boolean;
  /** The group's size, and how many of it a time needs. */
  size: number; needed: number;
  /** How long the meeting runs, in minutes. */
  minutes: number;
  /** Where it is, in the organizer's words; null when the poll does not say. */
  place: string | null;
  /** Everyone whose answer counts, in the order they answered. */
  answered: Person[];
  /** How many people can make each time; times nobody picked are absent. */
  counts: Record<string, number>;
  /** Who can make each time, in the order they answered. */
  free: Record<string, Person[]>;
  /** The viewer's own answer. A draft is last week's, carried over and not yet counted. */
  mine: { slots: string[]; draft: boolean } | null;
  best: { at: string; people: Person[] }[];
  /** The time that was set: its start, how many minutes it runs, and who can make the hour it starts in. */
  chosen: { at: string; minutes: number; note: string | null; in: Person[]; out: Person[] } | null;
};

export const POLL_ID = /^[A-Za-z0-9_-]{12}$/;
const PER_DAY = 10, DAY_MS = 86_400_000;
export const iso = (column: string) => `to_char(${column} at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;
const instant = z.string().max(40).refine(value => !Number.isNaN(Date.parse(value))).transform(value => new Date(value).toISOString());
const whole = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
const NewPoll = z.object({
  title: z.string().transform(value => value.replace(/\s+/g, ' ').trim()).pipe(z.string().min(1).max(80)),
  startDate: z.string().refine(isValidDay), endDate: z.string().refine(isValidDay),
  hourStart: whole(0, 23), hourEnd: whole(1, 24), timezone: z.string().max(64).refine(validZone),
  expectedSize: whole(2, 200), deadline: instant, threshold: z.enum(['majority', 'two_thirds', 'everyone']),
  weekends: z.union([z.boolean(), z.enum(['0', '1']).transform(value => value === '1')]).default(true),
  duration: z.coerce.number().refine(value => DURATIONS.includes(value)).default(60),
  // The days picked one by one, as a list or as the form sends them: with commas between.
  days: z.preprocess(value => typeof value === 'string' ? value.split(',').filter(Boolean) : value ?? undefined, z.array(z.string().refine(isValidDay)).max(MAX_DAYS).optional()),
  place: z.string().max(400).nullish().transform(value => (value ?? '').replace(/\s+/g, ' ').trim()).pipe(z.string().max(120)).transform(value => value || null),
});
/** A change to a poll. Its clock stays the one it was made on. */
const EditPoll = NewPoll.omit({ timezone: true }).extend({ pollId: z.string().regex(/^[A-Za-z0-9_-]{12}$/) });
/** A plan with its picked days in order, each once: then its first and last day are theirs, and weekends are whatever was picked. */
function picked<T extends { startDate: string; endDate: string; weekends: boolean; days?: string[] }>(plan: T): T {
  const days = [...new Set(plan.days ?? [])].sort();
  return days.length ? { ...plan, days, startDate: days[0], endDate: days[days.length - 1], weekends: true } : { ...plan, days: undefined };
}
/** Whether polls can have days picked one by one yet: the column is added by a migration run by hand (20261222100000_when_picked_days.sql). */
export const pickedDays = (q: Q) => there(q, 'when_poll.days', `select exists(select 1 from information_schema.columns where table_schema='public' and table_name='when_poll' and column_name='days') as ok`);
/**
 * How a plan's days are kept. Every day of a run needs no list, so it is kept as polls always were. Days with gaps are
 * kept as a list. Until the list's column is there, a run of weekdays is kept as a run without weekends, and any other
 * gap is refused in words that say so.
 */
async function kept(q: Q, plan: { startDate: string; endDate: string; weekends: boolean; days?: string[] }): Promise<{ weekends: boolean; days: string[] | null }> {
  const run = windowDays(plan.startDate, plan.endDate);
  if (!plan.days) return { weekends: plan.weekends, days: null };
  if (plan.days.length === run.length) return { weekends: true, days: null };
  if (await pickedDays(q)) return { weekends: true, days: plan.days };
  if (plan.days.join() === run.filter(day => !isWeekend(day)).join()) return { weekends: false, days: null };
  throw new WhenError('days');
}
/** Whether a plan makes sense: at most three months of days, hours in order, a deadline within a year, and at least one hour to offer. */
function sound(plan: Frame & { deadline: string }, now: Date): boolean {
  const days = (Date.parse(plan.endDate) - Date.parse(plan.startDate)) / DAY_MS, until = Date.parse(plan.deadline) - now.getTime();
  return days >= 0 && days < MAX_DAYS && plan.hourEnd > plan.hourStart && until > 0 && until <= 366 * DAY_MS && slotsOf(plan).length > 0;
}
const NewAnswer = z.object({ pollId: z.string().regex(POLL_ID), slots: z.array(instant).max(MAX_SLOTS) });
export function read<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new WhenError('invalid');
  return parsed.data;
}

export async function logEvent(q: Q, kind: string, poll: { id: string; seriesId: string }, o: { personId?: string; visitor?: string } = {}): Promise<void> {
  await q.query('insert into when_event(kind,poll_id,series_id,person_id,visitor) values($1,$2,$3,$4,$5)', [kind, poll.id, poll.seriesId, o.personId ?? null, o.visitor ?? null]);
}

/**
 * Makes a poll and returns its id, which is its address. A person makes at most ten a day.
 * `group` is the group it is for; the caller has checked that its maker may post there.
 */
export async function createPoll(db: Db, who: Who, input: unknown, now = new Date(), group?: { orgId: string; loopId: string }): Promise<{ id: string }> {
  const poll = picked(read(NewPoll, input));
  if (!sound(poll, now)) throw new WhenError('invalid');
  if (slotsOf({ ...poll, step: stepOf(poll.duration) }).length > MAX_SLOTS) throw new WhenError('long');
  return db.tx(async q => {
    const { rows: [made] } = await q.query<{ n: number }>('select count(*)::int as n from when_poll where organizer_id=$1 and created_at>$2', [who.personId, new Date(now.getTime() - DAY_MS).toISOString()]);
    if (made.n >= PER_DAY) throw new WhenError('limit');
    const id = randomBytes(9).toString('base64url'), days = await kept(q, poll);
    await q.query(`insert into when_poll(id,series_id,organizer_id,title,start_date,end_date,hour_start,hour_end,timezone,expected_size,deadline,threshold,created_at,weekends,duration_min) values($1,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [id, who.personId, poll.title, poll.startDate, poll.endDate, poll.hourStart, poll.hourEnd, poll.timezone, poll.expectedSize, poll.deadline, poll.threshold, now.toISOString(), days.weekends, poll.duration]);
    if (await steps(q)) await q.query('update when_poll set step_min=$2 where id=$1', [id, stepOf(poll.duration)]);
    if (poll.place && await places(q)) await q.query('update when_poll set place=$2 where id=$1', [id, poll.place]);
    if (days.days) await q.query('update when_poll set days=$2::date[] where id=$1', [id, days.days]);
    if (group) await q.query('insert into when_poll_group(poll_id,org_id,loop_id) values($1,$2,$3)', [id, group.orgId, group.loopId]);
    await logEvent(q, 'poll_created', { id, seriesId: id }, { personId: who.personId });
    return { id };
  });
}

export type PollRow = { id: string; seriesId: string; organizerId: string; organizerName: string; title: string; startDate: string; endDate: string; hourStart: number; hourEnd: number; timezone: string;
  expectedSize: number; deadline: string; threshold: Threshold; status: 'open' | 'sent'; readyAt: string | null; chosenSlot: string | null; note: string | null; weekends: boolean; durationMin: number; /** How many minutes one square is. */ stepMin: number; place: string | null; /** The days picked one by one; none for a poll that is every day of its run. */ days: string[] };
/** Whether polls can have squares smaller than an hour yet: the column is added by a migration run by hand (20261123020000_when_step.sql). */
export const steps = (q: Q) => there(q, 'when_poll.step_min', `select exists(select 1 from information_schema.columns where table_schema='public' and table_name='when_poll' and column_name='step_min') as ok`);
/** Whether a poll can say where it is yet: the column is added by a migration run by hand (20261123030000_when_place.sql). */
export const places = (q: Q) => there(q, 'when_poll.place', `select exists(select 1 from information_schema.columns where table_schema='public' and table_name='when_poll' and column_name='place') as ok`);
const POLL = `select w.id,w.series_id as "seriesId",w.organizer_id as "organizerId",o.name as "organizerName",w.title,w.start_date as "startDate",w.end_date as "endDate",w.hour_start as "hourStart",w.hour_end as "hourEnd",w.timezone,
  w.expected_size as "expectedSize",${iso('w.deadline')} as deadline,w.threshold,w.status,${iso('w.ready_at')} as "readyAt",${iso('w.chosen_slot')} as "chosenSlot",w.note,w.weekends,w.duration_min as "durationMin" from when_poll w join person o on o.id=w.organizer_id where w.id=$1`;
/** The poll's row; `lock` holds it for the rest of the transaction, so two writers take turns. */
export async function pollRow(q: Q, id: string, lock = false): Promise<PollRow | null> {
  const sql = POLL.replace(' from when_poll w', `,${await steps(q) ? 'w.step_min' : '60'}::int as "stepMin",${await places(q) ? 'w.place' : 'null::text'} as place,${await pickedDays(q) ? `coalesce(w.days,'{}')` : `'{}'`}::date[] as days from when_poll w`);
  return (await q.query<PollRow>(sql + (lock ? ' for update of w' : ''), [id])).rows[0] ?? null;
}
export const frameOf = (poll: PollRow): Frame => ({ startDate: poll.startDate, endDate: poll.endDate, hourStart: poll.hourStart, hourEnd: poll.hourEnd, timezone: poll.timezone, weekends: poll.weekends, ...(poll.days.length ? { days: poll.days } : {}), ...(poll.stepMin === 60 ? {} : { step: poll.stepMin }) });

export type AnswerRow = Person & { slots: string[]; draft: boolean };
/** Every answer to a poll, drafts too, in the order they were last saved. */
export async function answersOf(q: Q, pollId: string): Promise<AnswerRow[]> {
  return (await q.query<AnswerRow>(`select a.person_id as "personId",p.name,a.draft,array(select ${iso('s')} from unnest(a.slots) s order by s) as slots
    from when_answer a join person p on p.id=a.person_id where a.poll_id=$1 order by a.updated_at,a.person_id`, [pollId])).rows;
}

/**
 * Tells the organizer, once, that the poll is ready for them: enough people can make one time, or the deadline has
 * passed with an answer in. The caller holds the poll's row. Returns whether this call was the one that did it.
 */
export async function markReady(q: Q, poll: PollRow, now: Date): Promise<boolean> {
  if (poll.status !== 'open' || poll.readyAt) return false;
  const answers = (await answersOf(q, poll.id)).filter(answer => !answer.draft);
  const { ready, met } = readiness({ threshold: poll.threshold, expectedSize: poll.expectedSize, answers, deadline: new Date(poll.deadline), now });
  if (!ready) return false;
  await q.query('update when_poll set ready_at=$2,ready_met=$3 where id=$1', [poll.id, now.toISOString(), met]);
  await notify(q, poll.id, poll.organizerId, 'ready', now);
  await logEvent(q, 'poll_ready', poll);
  return true;
}

/**
 * Keeps a person's hours for a poll, in place of what they said before. Every hour must be one the poll has. It is
 * taken after the invite has gone too: that moves the person between who is in and who is not, never the time.
 */
export async function saveAnswer(db: Db, who: Who, input: unknown, now = new Date()): Promise<{ ready: boolean }> {
  const answer = read(NewAnswer, input);
  return db.tx(async q => {
    const poll = await pollRow(q, answer.pollId, true);
    if (!poll) throw new WhenError('not_found');
    const has = new Set(slotsOf(frameOf(poll)).map(slot => slot.at));
    if (new Set(answer.slots).size !== answer.slots.length || answer.slots.some(at => !has.has(at))) throw new WhenError('invalid');
    await q.query(`insert into when_answer(poll_id,person_id,slots,draft,updated_at) values($1,$2,$3::timestamptz[],false,$4)
      on conflict(poll_id,person_id) do update set slots=excluded.slots,draft=false,updated_at=excluded.updated_at`, [poll.id, who.personId, answer.slots, now.toISOString()]);
    await logEvent(q, 'response_saved', poll, { personId: who.personId });
    return { ready: await markReady(q, poll, now) };
  });
}

/**
 * Changes an open poll's plan. Only its organizer may, and only until the time is set. Its address stays the same.
 * Hours people painted that the new plan no longer has are dropped from their answers; the rest are kept. When the
 * length changes the size of the squares, what people painted is carried to the new ones (`restep`).
 */
export async function updatePoll(db: Db, who: Who, input: unknown, now = new Date()): Promise<void> {
  const next = picked(read(EditPoll, input));
  await db.tx(async q => {
    const poll = await pollRow(q, next.pollId, true);
    if (!poll) throw new WhenError('not_found');
    if (poll.organizerId !== who.personId) throw new WhenError('forbidden');
    if (poll.status !== 'open') throw new WhenError('sent');
    const fine = await steps(q), step = fine ? stepOf(next.duration) : 60, plan = { ...next, timezone: poll.timezone, step };
    if (!sound(plan, now)) throw new WhenError('invalid');
    if (slotsOf(plan).length > MAX_SLOTS) throw new WhenError('long');
    const days = await kept(q, next);
    await q.query('update when_poll set title=$2,start_date=$3,end_date=$4,hour_start=$5,hour_end=$6,expected_size=$7,deadline=$8,threshold=$9,weekends=$10,duration_min=$11 where id=$1',
      [poll.id, next.title, next.startDate, next.endDate, next.hourStart, next.hourEnd, next.expectedSize, next.deadline, next.threshold, days.weekends, next.duration]);
    if (fine) await q.query('update when_poll set step_min=$2 where id=$1', [poll.id, step]);
    if (await places(q)) await q.query('update when_poll set place=$2 where id=$1', [poll.id, next.place]);
    if (await pickedDays(q)) await q.query('update when_poll set days=$2::date[] where id=$1', [poll.id, days.days]);
    const has = slotsOf(plan).map(slot => slot.at);
    for (const answer of await answersOf(q, poll.id)) {
      const kept = restep(answer.slots, has, poll.stepMin, step);
      if (kept.length !== answer.slots.length || kept.some((at, n) => at !== answer.slots[n])) await q.query('update when_answer set slots=$3::timestamptz[] where poll_id=$1 and person_id=$2', [poll.id, answer.personId, kept]);
    }
    await markReady(q, (await pollRow(q, poll.id))!, now);
  });
}

/** A poll as its line in "Your polls" shows it. */
export type PollLine = { id: string; title: string; status: 'open' | 'sent'; ready: boolean; isOrganizer: boolean; organizerName: string; startDate: string; endDate: string; timezone: string;
  deadline: string; chosenSlot: string | null; durationMin: number; /** How many have answered, and the group's size. */ answered: number; size: number; /** The viewer's own answer counts. */ mine: boolean };
/** The polls a person made or has an answer in, the newest first. */
export async function myPolls(q: Q, who: Who): Promise<PollLine[]> {
  return (await q.query<PollLine>(`select w.id,w.title,w.status,w.ready_at is not null as ready,w.organizer_id=$1 as "isOrganizer",o.name as "organizerName",w.start_date as "startDate",w.end_date as "endDate",w.timezone,
    ${iso('w.deadline')} as deadline,${iso('w.chosen_slot')} as "chosenSlot",w.duration_min as "durationMin",n.answered,greatest(w.expected_size,n.answered) as size,
    exists(select 1 from when_answer a where a.poll_id=w.id and a.person_id=$1 and not a.draft) as mine
    from when_poll w join person o on o.id=w.organizer_id, lateral (select count(*)::int as answered from when_answer a where a.poll_id=w.id and not a.draft) n
    where w.organizer_id=$1 or exists(select 1 from when_answer a where a.poll_id=w.id and a.person_id=$1) order by w.created_at desc,w.id limit 40`, [who.personId])).rows;
}

/** A poll as one viewer sees it, or null when there is no such poll. Anyone with the address may read it. */
export async function pollView(db: Db, who: Who | null, id: string): Promise<PollView | null> {
  if (!POLL_ID.test(id)) return null;
  // The poll and its answers wait on nothing but the address: read together.
  const [poll, all] = await Promise.all([pollRow(db, id), answersOf(db, id)]);
  if (!poll) return null;
  const counted = all.filter(answer => !answer.draft), own = who && all.find(answer => answer.personId === who.personId);
  const person = (each: Person): Person => ({ personId: each.personId, name: each.name }), named = new Map(counted.map(each => [each.personId, person(each)]));
  const counts: Record<string, number> = {};
  const free: Record<string, Person[]> = {};
  for (const answer of counted) for (const at of answer.slots) { counts[at] = (counts[at] ?? 0) + 1; (free[at] ??= []).push(person(answer)); }
  const size = sizeOf(poll.expectedSize, counted.length);
  // A meeting may start a quarter of an hour or more into its hour; the people who can make it are those who painted that hour.
  const set = poll.chosenSlot ? Date.parse(poll.chosenSlot) : null, hour = set === null ? null : slotsOf(frameOf(poll)).map(slot => slot.at).filter(at => Date.parse(at) <= set).pop() ?? poll.chosenSlot!;
  return {
    id: poll.id, seriesId: poll.seriesId, title: poll.title, frame: frameOf(poll), threshold: poll.threshold, deadline: poll.deadline, status: poll.status, ready: poll.readyAt !== null,
    organizer: { personId: poll.organizerId, name: poll.organizerName }, isOrganizer: who?.personId === poll.organizerId,
    size, needed: needed(poll.threshold, size), minutes: poll.durationMin, place: poll.place, answered: counted.map(person), counts, free,
    mine: own ? { slots: own.slots, draft: own.draft } : null,
    best: bestSlots(counted).map(slot => ({ at: slot.at, people: slot.people.map(id => named.get(id)!) })),
    chosen: poll.chosenSlot ? { at: poll.chosenSlot, minutes: poll.durationMin, note: poll.note, in: counted.filter(each => each.slots.includes(hour!)).map(person), out: counted.filter(each => !each.slots.includes(hour!)).map(person) } : null,
  };
}

/** Notes that a browser opened a poll: once per poll and browser, however often it comes back. */
export async function recordOpen(db: Db, pollId: string, visitor: string): Promise<void> {
  if (!POLL_ID.test(pollId) || !/^[0-9a-f]{32}$/.test(visitor)) return;
  await db.query(`insert into when_event(kind,poll_id,series_id,visitor) select 'poll_opened',id,series_id,$2 from when_poll where id=$1 on conflict(poll_id,visitor) where kind='poll_opened' do nothing`, [pollId, visitor]);
}
