import 'server-only';
import type { Q } from '../db';
import { keptPhrases } from './groups-found';
import { tagRow } from './words';

// Picks (openspec events-across-cornell, design D7): a fixed score, the same for everyone, that can be read and tested.
// The extension checks the candidates against the student's calendar on the laptop and shows the top three. No model
// chooses picks, and no score, rank or number about the person is sent or shown: only one line of why.

export const MOST_CANDIDATES = 10;

/** One event as the score reads it. `would` are the people who pressed Go with on it. */
export type PickEvent = { id: string; campusId: string; startsAt: string; tags: string[]; would: string[] };
/** What the score knows about the person. Tags are compared through the word list, so "@jogging" counts as "@running". */
export type PickSignals = {
  /** Words of the interests they keep. */
  interests: string[];
  /** Tags of things they checked in to in the last 90 days. */
  checkedIn: string[];
  /** People they have gone out with, by id, to their first name. */
  wentWith: Map<string, string>;
  /** Tags of the wants they are in. */
  wants: string[];
};
export type Pick = { id: string; why: string };

const keys = (tags: readonly string[]) => new Set(tags.map(tag => tagRow(tag.toLowerCase()).key));
const list = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

type Part = { points: number; why: string };
/** The parts of an event's score (design D7), each with its line of why. */
export function scoreParts(event: PickEvent, signals: PickSignals): Part[] {
  const interests = keys(signals.interests), checked = keys(signals.checkedIn), wants = keys(signals.wants);
  const tagIn = (set: Set<string>) => event.tags.filter(tag => set.has(tagRow(tag).key));
  const kept = tagIn(interests), went = tagIn(checked), wanted = tagIn(wants);
  const friends = event.would.filter(id => signals.wentWith.has(id)).map(id => signals.wentWith.get(id)!);
  // On a tie the earlier part's line is used: interests, then what they went to, then friends, then wants.
  return [
    { points: 3 * kept.length, why: `You keep @${kept[0]}` },
    { points: 2 * went.length, why: `Like what you went to: @${went[0]}` },
    { points: 2 * Math.min(2, friends.length), why: `${list(friends.slice(0, 2))} ${friends.length === 1 ? 'is' : 'are'} in` },
    { points: wanted.length ? 1 : 0, why: `Shares @${wanted[0]} with a want you’re in` },
  ];
}

/**
 * Up to ten candidates, best first. Ties go to more people in, then the earlier start. When nothing scores, the
 * candidates are the events at the person's own campus that the most people would go to.
 */
export function rankPicks(events: readonly PickEvent[], signals: PickSignals, homeCampusId: string): Pick[] {
  const scored = events.map(event => {
    const parts = scoreParts(event, signals), best = parts.reduce((top, part) => part.points > top.points ? part : top, parts[0]);
    return { event, score: parts.reduce((sum, part) => sum + part.points, 0), why: best.why };
  });
  const order = (a: { event: PickEvent }, b: { event: PickEvent }) => b.event.would.length - a.event.would.length || a.event.startsAt.localeCompare(b.event.startsAt);
  if (scored.every(each => each.score === 0))
    return scored.filter(each => each.event.campusId === homeCampusId).sort(order).slice(0, MOST_CANDIDATES)
      .map(({ event }) => ({ id: event.id, why: event.would.length ? 'Most people here would go' : 'Coming up here this week' }));
  return scored.filter(each => each.score > 0).sort((a, b) => b.score - a.score || order(a, b)).slice(0, MOST_CANDIDATES).map(({ event, why }) => ({ id: event.id, why }));
}

/** What the score reads about the person, besides who they went out with. */
export async function pickSignals(q: Q, personId: string, now: Date, wentWith: Map<string, string>): Promise<PickSignals> {
  const words = (phrases: string[]) => phrases.flatMap(phrase => [phrase.replace(/\s+/g, ''), ...phrase.split(/[^a-z0-9]+/i)]).map(word => word.toLowerCase().replace(/^@/, '')).filter(word => word.length > 1);
  const [interests, { rows: checked }, { rows: wants }] = await Promise.all([
    keptPhrases(q, personId).catch(() => [] as string[]),
    q.query<{ slug: string }>(`select distinct t.slug from campus_outing_member m join campus_listing_tag lt on lt.listing_id=m.listing_id join campus_tag t on t.id=lt.tag_id
      where m.person_id=$1 and m.checked_in_at>$2::timestamptz-interval '90 days'
      union select distinct unnest(r.tags) from campus_outing_member m join campus_listing_reading r on r.listing_id=m.listing_id
      where m.person_id=$1 and m.checked_in_at>$2::timestamptz-interval '90 days'`, [personId, now.toISOString()]),
    q.query<{ slug: string }>(`select distinct t.slug from campus_intent_member m join campus_intent i on i.id=m.intent_id and i.closed_at is null
      join campus_intent_tag it on it.intent_id=i.id join campus_tag t on t.id=it.tag_id where m.person_id=$1 and m.left_at is null`, [personId]),
  ]);
  return { interests: words(interests), checkedIn: checked.map(row => row.slug), wentWith, wants: wants.map(row => row.slug) };
}
