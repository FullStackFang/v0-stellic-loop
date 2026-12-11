import type { Db, Q } from '@/lib/db';
import { BIT, markPlayed, questionById, recordAnswer, type Club } from './store';

// This or that (openspec club-games-nyt, D5): a preference with two sides. Three a day, oldest live first, never one the
// member answered. After Submit the class split shows as totals only: from five picks up, and "a few" for a side under three.

export const TOT_PER_DAY = 3;
/** The fewest picks (skips not counted) before any split shows. */
export const SPLIT_FLOOR = 5;
/** A side with fewer picks than this reads "a few", so no one small answer can be worked out. */
export const FEW = 3;

export type TotCard = { id: string; words: string; left: string; right: string };
/** A side's share: a whole percentage, or 'few'. */
export type Share = number | 'few';
/** The class split, or null while there are too few answers. */
export type Split = { n: number; left: Share; right: Share } | null;

/** The split from the counts on each side. Pure, for tests. */
export function splitOf(left: number, right: number): Split {
  const n = left + right;
  if (n < SPLIT_FLOOR) return null;
  const share = (k: number): Share => k < FEW ? 'few' : Math.round(k / n * 100);
  return { n, left: share(left), right: share(right) };
}

/** How many This or that answers a member gave today, and the questions still theirs to answer today. */
export async function totQueue(q: Q, personId: string, club: Club, since: Date): Promise<{ answered: number; cards: TotCard[] }> {
  const { rows: [{ answered }] } = await q.query<{ answered: number }>(
    `select count(*)::int as answered from game_answer a join game_question g on g.id = a.question_id
      where a.person_id = $1 and g.org_id = $2 and g.loop_id = $3 and g.kind = 'this_or_that' and a.at >= $4`, [personId, club.orgId, club.loopId, since.toISOString()]);
  const room = Math.max(0, TOT_PER_DAY - answered);
  if (!room) return { answered, cards: [] };
  const { rows: cards } = await q.query<TotCard>(
    `select g.id, g.words, g."left", g."right" from game_question g
      where g.org_id = $1 and g.loop_id = $2 and g.kind = 'this_or_that' and g.state = 'live'
        and not exists (select 1 from game_answer a where a.question_id = g.id and a.person_id = $3)
      order by g.made_at, g.id limit $4`, [club.orgId, club.loopId, personId, room]);
  return { answered, cards };
}

/** A question's split now. */
export async function splitFor(q: Q, questionId: string): Promise<Split> {
  const { rows: [row] } = await q.query<{ l: number; r: number }>(
    `select count(*) filter (where side = 'left')::int as l, count(*) filter (where side = 'right')::int as r from game_answer where question_id = $1`, [questionId]);
  return splitOf(row?.l ?? 0, row?.r ?? 0);
}

/**
 * A member's pick or skip. Refused for a question that is not live in this club, or past the day's three. When it was
 * the last of the day's, This or that is marked played. Returns the split, and whether the day's questions are done.
 */
export async function answerTot(db: Db, personId: string, club: Club, input: { questionId: string; side: 'left' | 'right' | 'skip'; day: string; since: Date }, now = new Date()): Promise<{ split: Split; done: boolean }> {
  return db.tx(async q => {
    const question = await questionById(q, input.questionId);
    if (!question || question.kind !== 'this_or_that' || question.state !== 'live' || question.orgId !== club.orgId || question.loopId !== club.loopId) throw new Error('That question is not there any more.');
    const before = await totQueue(q, personId, club, input.since);
    if (!before.cards.some(card => card.id === question.id)) throw new Error('That is all for today.');
    await recordAnswer(q, question.id, personId, input.side, now);
    const after = await totQueue(q, personId, club, input.since);
    if (!after.cards.length) await markPlayed(q, personId, club, input.day, BIT.tot);
    return { split: await splitFor(q, question.id), done: !after.cards.length };
  });
}
