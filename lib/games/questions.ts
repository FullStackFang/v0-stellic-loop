import { z } from 'zod';
import type { Q } from '@/lib/db';
import type { ModelCall } from '@/lib/campus/intent-reader';
import { READER_MODEL } from '@/lib/campus/intent-reader';
import { officialClubs } from '@/lib/clubs/official';
import { addProfileEvidence, FLOOR, profile, type Profile } from '@/lib/people/group-profile';
import { addQuestion, QUESTION, type Checks, type Club, type Question } from './store';

// Where the club games' questions come from (openspec club-games-nyt, D7), run nightly after the profiles are derived.
// This or that asks about what the coordination agent is unsure of in the club's profile, from a fixed starter set, and,
// behind GAME_QUESTION_MODEL=on, from the small gateway model too. Would you go takes the club's open wants with the
// fewest people in. Questions settle once the class has answered, and their answer goes into the profile as evidence.

import { FIELDS, type Field } from './fields';
export { FIELDS, FIELD_LABEL, type Field } from './fields';
/** The most live This or that questions a club has at once. */
export const LIVE_TOT = 6;
/** Wants added to Would you go a night. */
export const GO_PICKS = 5;
export const MODEL_MOST = 3;
/** A question settles when one side has 70% with 12 answers, or after 14 days. */
export const SETTLE_SHARE = 0.7, SETTLE_N = 12, SETTLE_DAYS = 14;

type Starter = { words: string; left: string; right: string };
/** The starter set: each unsure field asks these, in order. Fixed in code. */
export const STARTER: Record<Field, Starter[]> = {
  when: [{ words: 'Weeknight or weekend?', left: 'Weeknight', right: 'Weekend' }, { words: 'Early or late?', left: 'Early', right: 'Late' }],
  budget_cents: [{ words: 'Under $25 or treat yourself?', left: 'Under $25', right: 'Treat yourself' }],
  does: [{ words: 'Dinner or drinks?', left: 'Dinner', right: 'Drinks' }],
  size: [{ words: 'A few of us or a big table?', left: 'A few of us', right: 'A big table' }],
};

export type Unsure = { field: Field; guess: string | null; sure: number };
export type Candidate = Starter & { field: Field; madeBy: 'model' | 'starter' };

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The profile fields the agent is unsure of: a derived value resting on fewer than FLOOR outings (or none), or a stated
 * value the derived one disagrees with. `sure` is how much the derived value rests on, halved when the two disagree. Pure.
 */
export function unsureFields(p: Pick<Profile, 'stated' | 'derived'>): Unsure[] {
  const d = p.derived, s = p.stated, out: Unsure[] = [];
  const restOn = (n: number | undefined) => Math.min(1, (n ?? 0) / (2 * FLOOR));
  const add = (field: Field, n: number | undefined, disagree: boolean, guess: string | null) => {
    if ((n ?? 0) >= FLOOR && !disagree) return;
    out.push({ field, guess, sure: round2(restOn(n) * (disagree ? 0.5 : 1)) });
  };
  const when = d?.when?.value ?? [];
  add('when', d?.when?.n, !!s.when?.length && when.length > 0 && !s.when.some(said => when.some(seen => seen.dow === said.dow)),
    when[0] ? `${DAYS[when[0].dow]} ${when[0].start}` : s.when?.[0] ? `${DAYS[s.when[0].dow]} ${s.when[0].start}` : null);
  const budget = d?.budget_cents?.value;
  add('budget_cents', d?.budget_cents?.n, s.budget_cents !== undefined && budget !== undefined && Math.abs(budget - s.budget_cents) > Math.max(500, s.budget_cents * 0.25),
    budget !== undefined ? `$${Math.round(budget / 100)}` : s.budget_cents !== undefined ? `$${Math.round(s.budget_cents / 100)}` : null);
  // Nothing derives what a group does: it is unsure until the class answers.
  add('does', 0, false, s.does?.join(', ') || null);
  const size = d?.size?.value;
  add('size', d?.size?.n, !!s.size && !!size && (size.high < s.size.low || size.low > s.size.high),
    size ? `${size.low}–${size.high}` : s.size ? `${s.size.low}–${s.size.high}` : null);
  return out;
}

const key = (words: string) => words.trim().toLowerCase().replace(/\s+/g, ' ');

/** The starter questions for the unsure fields, skipping any the club was asked before. Pure. */
export function starterQuestions(unsure: readonly Unsure[], asked: ReadonlySet<string>): Candidate[] {
  return unsure.flatMap(each => STARTER[each.field].filter(q => !asked.has(key(q.words))).slice(0, 1).map(q => ({ ...q, field: each.field, madeBy: 'starter' as const })));
}

export const questionModelOn = (env: Record<string, string | undefined> = process.env) => env.GAME_QUESTION_MODEL === 'on';

const MODEL_QUESTION = z.strictObject({
  words: z.string().trim().min(1).max(80),
  left: z.string().trim().min(1).max(24),
  right: z.string().trim().min(1).max(24),
  field: z.enum(FIELDS),
});
const INSTRUCTIONS = `You help a group of classmates plan outings. You write short "this or that" questions that tell the group's
planner what the class prefers. Return JSON only: an array of up to ${MODEL_MOST} objects with keys
words (the question, at most 80 characters, ending in "?"), left and right (the two answers, at most 24 characters each),
field (which of the planner's unsure fields the question tests: one of the fields listed). Ask only about the fields listed.
Never ask about a person, and never name anyone.`;
const LIMIT_MS = 8000;

/**
 * The model's questions for one club: only the unsure fields and the open wants' words go in, nothing about any person.
 * Each question is checked on its own and dropped when it is over length, off the unsure fields, or a repeat. Null when
 * the call fails, is late or is not JSON: the caller falls back to the starter set.
 */
export async function writeByModel(unsure: readonly Unsure[], wants: readonly string[], asked: ReadonlySet<string>, call: ModelCall): Promise<Candidate[] | null> {
  if (!unsure.length) return [];
  const prompt = `Unsure fields:\n${unsure.map(each => `- ${each.field}${each.guess ? ` (current guess: ${each.guess})` : ''}`).join('\n')}\n` +
    `What classmates have asked to do lately:\n${wants.slice(0, 20).map(want => `- ${want}`).join('\n') || '- nothing yet'}`;
  let text: string;
  try {
    text = await Promise.race([call({ instructions: INSTRUCTIONS, prompt, model: READER_MODEL }), new Promise<never>((_, no) => setTimeout(() => no(new Error('late')), LIMIT_MS))]);
  } catch { return null; }
  let raw: unknown;
  try { raw = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { return null; }
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { questions?: unknown }).questions) ? (raw as { questions: unknown[] }).questions : null;
  if (!list) return null;
  const fields = new Set(unsure.map(each => each.field)), seen = new Set(asked), kept: Candidate[] = [];
  for (const item of list) {
    const got = MODEL_QUESTION.safeParse(item);
    if (!got.success || !fields.has(got.data.field) || seen.has(key(got.data.words)) || key(got.data.left) === key(got.data.right)) continue;
    seen.add(key(got.data.words));
    kept.push({ ...got.data, madeBy: 'model' });
    if (kept.length === MODEL_MOST) break;
  }
  return kept;
}

/** Whether a question settles now, and on which side: 70% with 12 answers, or 14 days live. Pure. */
export function settles(left: number, right: number, ageDays: number): { side: 'left' | 'right' | null; share: number } | null {
  const n = left + right, lead = left >= right ? 'left' : 'right', share = n ? Math.max(left, right) / n : 0;
  if (n >= SETTLE_N && share >= SETTLE_SHARE) return { side: lead, share: round2(share) };
  if (ageDays >= SETTLE_DAYS) return { side: n && left !== right ? lead : null, share: round2(share) };
  return null;
}

/** Settles a club's live questions that are ready. A This or that result goes into the profile; a closed want leaves Would you go. */
export async function settleQuestions(q: Q, club: Club, now = new Date()): Promise<number> {
  const { rows } = await q.query<Question & { l: number; r: number; closed: boolean | null }>(
    `select ${QUESTION}, (select count(*) from game_answer a where a.question_id = g.id and a.side = 'left')::int as l,
            (select count(*) from game_answer a where a.question_id = g.id and a.side = 'right')::int as r,
            (select i.closed_at is not null from campus_intent i where i.id = g.intent_id) as closed
       from game_question g where g.org_id = $1 and g.loop_id = $2 and g.state = 'live'`, [club.orgId, club.loopId]);
  let settled = 0;
  for (const row of rows) {
    if (row.kind === 'would_you_go') {
      if (row.closed) { await q.query(`update game_question set state = 'settled', settled_at = $2 where id = $1`, [row.id, now.toISOString()]); settled++; }
      continue;
    }
    const result = settles(row.l, row.r, (now.getTime() - Date.parse(row.madeAt)) / 86_400_000);
    if (!result) continue;
    const value = result.side ? (result.side === 'left' ? row.left! : row.right!).toLowerCase() : undefined, n = row.l + row.r;
    const checks: Checks = { ...row.checks, after: result.share, n, ...value ? { value } : {} };
    await q.query(`update game_question set state = 'settled', settled_at = $2, checks = $3 where id = $1`, [row.id, now.toISOString(), JSON.stringify(checks)]);
    if (value && row.checks.field) await addProfileEvidence(q, club.orgId, club.loopId, row.checks.field, value, n, 'answered', { before: row.checks.sure ?? null, after: result.share }, now);
    settled++;
  }
  return settled;
}

/** One club's night: settle what is ready, then fill This or that up to six live and add the open wants to Would you go. */
export async function writeClubQuestions(q: Q, club: Club, now = new Date(), call?: ModelCall): Promise<{ tot: number; go: number; settled: number }> {
  const settled = await settleQuestions(q, club, now);
  const [shape, { rows: had }, { rows: wants }] = await Promise.all([
    profile(q, club.orgId, club.loopId),
    q.query<{ words: string; state: string }>(`select words, state from game_question where org_id = $1 and loop_id = $2 and kind = 'this_or_that'`, [club.orgId, club.loopId]),
    q.query<{ id: string; title: string; live: boolean }>(
      `select i.id, i.title, exists(select 1 from game_question g where g.intent_id = i.id and g.org_id = $1 and g.loop_id = $2 and g.state = 'live') as live
         from campus_intent i where i.org_id = $1 and i.closed_at is null
        order by (select count(*) from campus_intent_member m where m.intent_id = i.id and m.left_at is null), i.created_at desc, i.id`, [club.orgId, club.loopId]),
  ]);
  const unsure = unsureFields(shape), asked = new Set(had.map(row => key(row.words)));
  const room = Math.max(0, LIVE_TOT - had.filter(row => row.state === 'live').length);
  let tot = 0;
  if (room) {
    const model = call && questionModelOn() ? await writeByModel(unsure, wants.map(want => want.title), asked, call) : null;
    const candidates = [...model ?? [], ...starterQuestions(unsure, new Set([...asked, ...(model ?? []).map(each => key(each.words))]))];
    const byField = new Map(unsure.map(each => [each.field, each]));
    for (const each of candidates.slice(0, room)) {
      const sure = byField.get(each.field)!;
      if (await addQuestion(q, club, { kind: 'this_or_that', words: each.words, left: each.left, right: each.right, madeBy: each.madeBy, checks: { field: each.field, guess: sure.guess ?? undefined, sure: sure.sure } }, now)) tot++;
    }
  }
  let go = 0;
  for (const want of wants.filter(each => !each.live).slice(0, GO_PICKS))
    if (await addQuestion(q, club, { kind: 'would_you_go', words: want.title.slice(0, 80), intentId: want.id, madeBy: 'want' }, now)) go++;
  return { tot, go, settled };
}

/** The nightly step, for every official club. A club whose step fails is skipped; the others still run. */
export async function writeQuestions(q: Q, now = new Date(), call?: ModelCall): Promise<number> {
  let clubs = 0;
  for (const club of await officialClubs(q)) {
    try { await writeClubQuestions(q, club, now, call); clubs++; } catch { /* the next night tries again */ }
  }
  return clubs;
}

/** One question as the admin's page lists it: what it checks, who made it, its answers per side and its state. */
export type AdminQuestion = Question & { answers: Record<string, number>; want: string | null };

/** Every question of a club, live first, newest first. The admin's page only. */
export async function adminQuestions(q: Q, club: Club): Promise<AdminQuestion[]> {
  const { rows } = await q.query<AdminQuestion>(
    `select ${QUESTION}, (select title from campus_intent i where i.id = g.intent_id) as want,
            coalesce((select jsonb_object_agg(side, n) from (select side, count(*)::int as n from game_answer a where a.question_id = g.id group by side) s), '{}'::jsonb) as answers
       from game_question g where g.org_id = $1 and g.loop_id = $2
      order by g.state = 'live' desc, g.made_at desc, g.id`, [club.orgId, club.loopId]);
  return rows;
}

const TYPED = z.strictObject({ words: z.string().trim().min(1).max(80), left: z.string().trim().min(1).max(24), right: z.string().trim().min(1).max(24), field: z.enum(FIELDS) });

/** A This or that question the admin typed: two sides and the field it checks. Refused with the reason when it does not fit. */
export async function addTypedQuestion(q: Q, club: Club, input: unknown, now = new Date()): Promise<string> {
  const got = TYPED.safeParse(input);
  if (!got.success) throw new Error(`Not added: ${got.error.issues.map(issue => issue.path.join('.')).join(', ')} ${got.error.issues[0].message.toLowerCase()}`);
  if (key(got.data.left) === key(got.data.right)) throw new Error('Not added: the two sides are the same.');
  const sure = unsureFields(await profile(q, club.orgId, club.loopId)).find(each => each.field === got.data.field);
  const id = await addQuestion(q, club, { kind: 'this_or_that', words: got.data.words, left: got.data.left, right: got.data.right, madeBy: 'admin', checks: { field: got.data.field, guess: sure?.guess ?? undefined, sure: sure?.sure ?? 1 } }, now);
  if (!id) throw new Error('Not added: the club was asked that before.');
  return id;
}
