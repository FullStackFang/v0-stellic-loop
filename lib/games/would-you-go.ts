import type { Db, Q } from '@/lib/db';
import { joinIntentIn } from '@/lib/campus/intents';
import { BIT, markPlayed, questionById, recordAnswer, type Club } from './store';

// Would you go (openspec club-games-nyt, D6): an open want from the club or a group inside it, in its own words, never
// with who posted it. I'm in joins the want as I'm in does anywhere, counted as coming from the game; Maybe and Not for
// me are only kept. Two a day; never a want the member posted, is in, or may not see.

export const GO_PER_DAY = 2;
export type GoReply = 'in' | 'maybe' | 'no';

/** The card. Nothing in it names or shows the person who posted the want. */
export type GoCard = {
  id: string; intentId: string; title: string; tags: string[];
  /** The next plan's start and place, when the want has one. */
  startsAt: string | null; place: string | null;
  /** How many are in. */
  count: number;
};

// The want is open, the member may see it (a group's want: its members only), did not post it and is not in it.
const OFFERED = `i.closed_at is null and (i.created_by is null or i.created_by <> $3)
  and exists (select 1 from emba_role r where r.org_id = i.org_id and r.loop_id = i.loop_id and r.person_id = $3 and r.revoked_at is null)
  and not exists (select 1 from campus_intent_member m where m.intent_id = i.id and m.person_id = $3 and m.left_at is null)`;

/** How many Would you go answers a member gave today, and the wants still theirs to answer today. */
export async function goQueue(q: Q, personId: string, club: Club, since: Date, now = new Date()): Promise<{ answered: number; cards: GoCard[] }> {
  const { rows: [{ answered }] } = await q.query<{ answered: number }>(
    `select count(*)::int as answered from game_answer a join game_question g on g.id = a.question_id
      where a.person_id = $1 and g.org_id = $2 and g.loop_id = $3 and g.kind = 'would_you_go' and a.at >= $4`, [personId, club.orgId, club.loopId, since.toISOString()]);
  const room = Math.max(0, GO_PER_DAY - answered);
  if (!room) return { answered, cards: [] };
  const { rows: cards } = await q.query<GoCard>(
    `select g.id, i.id as "intentId", i.title,
            coalesce((select array_agg(t.slug order by it.position) from campus_intent_tag it join campus_tag t on t.id = it.tag_id where it.intent_id = i.id), '{}') as tags,
            n.starts_at as "startsAt", n.place,
            (select count(*)::int from campus_intent_member m where m.intent_id = i.id and m.left_at is null) as count
       from game_question g join campus_intent i on i.id = g.intent_id
       left join lateral (select l.starts_at, coalesce(p.name, l.place_text) as place from campus_intent_plan ip join campus_listing l on l.id = ip.listing_id
                            left join campus_place p on p.id = l.place_id
                           where ip.intent_id = i.id and l.cancelled_at is null and l.starts_at > $5 order by l.starts_at limit 1) n on true
      where g.org_id = $1 and g.loop_id = $2 and g.kind = 'would_you_go' and g.state = 'live' and ${OFFERED}
        and not exists (select 1 from game_answer a where a.question_id = g.id and a.person_id = $3)
      order by g.made_at, g.id limit $4`, [club.orgId, club.loopId, personId, room, now.toISOString()]);
  return { answered, cards };
}

/**
 * A member's reply. I'm in joins the want with no conditions of their own, via 'game'. Refused for a want no longer
 * theirs to answer today. When it was the last of the day's, Would you go is marked played. Returns how many are in now.
 */
export async function answerGo(db: Db, personId: string, club: Club, input: { questionId: string; reply: GoReply; day: string; since: Date }, now = new Date()): Promise<{ count: number; done: boolean }> {
  return db.tx(async q => {
    const question = await questionById(q, input.questionId);
    if (!question?.intentId || question.kind !== 'would_you_go' || question.orgId !== club.orgId || question.loopId !== club.loopId) throw new Error('That plan is not there any more.');
    const before = await goQueue(q, personId, club, input.since, now);
    if (!before.cards.some(card => card.id === question.id)) throw new Error('That plan is not there any more.');
    if (input.reply === 'in') await joinIntentIn(q, personId, question.intentId, {}, 'game', now);
    await recordAnswer(q, question.id, personId, input.reply, now);
    const after = await goQueue(q, personId, club, input.since, now);
    if (!after.cards.length) await markPlayed(q, personId, club, input.day, BIT.go);
    const { rows: [{ count }] } = await q.query<{ count: number }>('select count(*)::int as count from campus_intent_member where intent_id = $1 and left_at is null', [question.intentId]);
    return { count, done: !after.cards.length };
  });
}
