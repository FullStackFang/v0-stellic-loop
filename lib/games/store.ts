import type { Q } from '@/lib/db';

// The club games' three tables (openspec club-games-nyt, D1): questions, answers and the days each member played.
// Server-only reads and writes; nothing here decides who may answer, the callers check the club's gate first.

export type Club = { orgId: string; loopId: string };
export type Kind = 'this_or_that' | 'would_you_go';
export type Side = 'left' | 'right' | 'in' | 'maybe' | 'no' | 'skip';
export const SIDES: readonly Side[] = ['left', 'right', 'in', 'maybe', 'no', 'skip'];
/** The bits of `game_day.played`. */
export const BIT = { close: 1, tot: 2, go: 4 } as const;
export const ALL = BIT.close | BIT.tot | BIT.go;
export type Game = keyof typeof BIT;

/** What a question checks in the club's profile, and how sure the agent was before (`sure`) and after (`after`). */
export type Checks = { field?: string; guess?: string; sure?: number; after?: number; value?: string; n?: number };
export type Question = {
  id: string; orgId: string; loopId: string; kind: Kind; words: string; left: string | null; right: string | null;
  intentId: string | null; checks: Checks; madeBy: 'model' | 'starter' | 'want' | 'admin'; state: 'live' | 'settled' | 'stopped';
  madeAt: string; settledAt: string | null;
};
export const QUESTION = `g.id, g.org_id as "orgId", g.loop_id as "loopId", g.kind, g.words, g."left", g."right", g.intent_id as "intentId",
  g.checks, g.made_by as "madeBy", g.state, g.made_at as "madeAt", g.settled_at as "settledAt"`;

const missing = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === '42P01';

/** Whether the migration has run. Pages show "Games are getting ready" until it has. */
export async function gamesReady(q: Q): Promise<boolean> {
  const { rows: [row] } = await q.query<{ ok: boolean }>("select to_regclass('public.game_day') is not null and to_regclass('public.game_answer') is not null and to_regclass('public.game_question') is not null as ok");
  return row.ok;
}

/** Runs a read, and gives `empty` back when the tables are not there yet. */
export async function orEmpty<T>(read: () => Promise<T>, empty: T): Promise<T> {
  try { return await read(); } catch (error) { if (missing(error)) return empty; throw error; }
}

export async function questionById(q: Q, id: string): Promise<Question | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { rows: [row] } = await q.query<Question>(`select ${QUESTION} from game_question g where g.id = $1`, [id]);
  return row ?? null;
}

/** Adds a question. Returns its id, or null when the same want is already live in the club, or the same words were asked there before. */
export async function addQuestion(q: Q, club: Club, input: { kind: Kind; words: string; left?: string | null; right?: string | null; intentId?: string | null; checks?: Checks; madeBy: Question['madeBy'] }, now = new Date()): Promise<string | null> {
  const { rows: [row] } = await q.query<{ id: string }>(
    `insert into game_question (org_id, loop_id, kind, words, "left", "right", intent_id, checks, made_by, made_at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     on conflict do nothing returning id`,
    [club.orgId, club.loopId, input.kind, input.words.trim(), input.left?.trim() ?? null, input.right?.trim() ?? null, input.intentId ?? null, JSON.stringify(input.checks ?? {}), input.madeBy, now.toISOString()]);
  return row?.id ?? null;
}

/** Records one answer. Answering again replaces the earlier one, and its time. */
export async function recordAnswer(q: Q, questionId: string, personId: string, side: Side, now = new Date()): Promise<void> {
  await q.query(
    `insert into game_answer (question_id, person_id, side, at) values ($1, $2, $3, $4)
     on conflict (question_id, person_id) do update set side = excluded.side, at = excluded.at`, [questionId, personId, side, now.toISOString()]);
}

/** Marks a game finished on a day. Other games' bits on that day stay. */
export async function markPlayed(q: Q, personId: string, club: Club, day: string, bit: number): Promise<void> {
  await q.query(
    `insert into game_day (person_id, org_id, loop_id, day, played) values ($1, $2, $3, $4, $5)
     on conflict (person_id, org_id, loop_id, day) do update set played = game_day.played | excluded.played`, [personId, club.orgId, club.loopId, day, bit]);
}

/** Every day a person played in a club, oldest first. */
export async function playedDays(q: Q, personId: string, club: Club): Promise<{ day: string; played: number }[]> {
  const { rows } = await q.query<{ day: string; played: number }>(
    `select day::text as day, played from game_day where person_id = $1 and org_id = $2 and loop_id = $3 and played > 0 order by day`, [personId, club.orgId, club.loopId]);
  return rows;
}

/** A person's answers in a club since an instant, by kind, oldest first: what they answered today. */
export async function answersSince(q: Q, personId: string, club: Club, since: Date): Promise<{ questionId: string; kind: Kind; side: Side }[]> {
  const { rows } = await q.query<{ questionId: string; kind: Kind; side: Side }>(
    `select a.question_id as "questionId", g.kind, a.side from game_answer a join game_question g on g.id = a.question_id
      where a.person_id = $1 and g.org_id = $2 and g.loop_id = $3 and a.at >= $4 order by a.at`, [personId, club.orgId, club.loopId, since.toISOString()]);
  return rows;
}

/** Moves a question out of every queue. */
export async function stopQuestion(q: Q, id: string, now = new Date()): Promise<void> {
  await q.query(`update game_question set state = 'stopped', settled_at = $2 where id = $1 and state = 'live'`, [id, now.toISOString()]);
}
