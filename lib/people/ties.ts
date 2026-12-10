import type { Q } from '@/lib/db';

// Ties (openspec people-graph, design D17): a level per direction, each with where it came from. The organizer's marks
// are a default and a source of information, kept as a guess; what people say ("I'm in if") and do (going out
// together, keeping a pact) overrides them in tie_level_v. Ties never leave the admin and the server.

/** What a level lets you expect, from one person toward another. 0 is no mark: a blank, never a negative. */
export const TIE = ['—', 'Name', 'Chat', 'Comes for'] as const;
/** The same, said in full for agents. */
export const TIE_MEANS = ['no mark', 'knows them by name', 'would chat at an event', 'would come because they are coming'] as const;
/** Which way a "comes for" runs: both, or only one of the two follows the other. */
export type Follows = 'both' | 'from' | 'to';

/**
 * The organizer's guess between two contacts. One press sets both directions; at level 3 `follows` says whether both
 * come for each other, only `from` comes for `to` ('from'), or only `to` comes for `from` ('to'). The other direction of
 * a one-way follow is "would chat". 0 takes the guess away both ways.
 */
export async function setTie(q: Q, from: string, to: string, level: number, follows: Follows = 'both', by: string | null = null): Promise<void> {
  if (!Number.isInteger(level) || level < 0 || level > 3) throw new Error('A tie is 0 to 3');
  if (from === to) throw new Error('Nobody is tied to themselves');
  await q.query(`delete from contact_tie_mark where source = 'organizer' and ((from_id = $1 and to_id = $2) or (from_id = $2 and to_id = $1))`, [from, to]);
  if (level === 0) return;
  const out = level === 3 && follows === 'to' ? 2 : level, back = level === 3 && follows === 'from' ? 2 : level;
  await q.query(
    `insert into contact_tie_mark (from_id, to_id, source, level, by_person) values ($1, $2, 'organizer', $3, $5), ($2, $1, 'organizer', $4, $5)`,
    [from, to, out, back, by]);
}

/** Both directions between one contact and each other, as guessed and as they stand now. */
export type Pair = {
  /** The organizer's guess: the stronger direction, and who follows whom at 3. */
  guess: number; follows: Follows | null;
  /** Where each direction stands now, and on what. */
  out: { level: number; tier: Tier } | null; back: { level: number; tier: Tier } | null;
  /** Events the two went to together, when that counts. */
  seen: number | null;
};
export type Tier = 'did' | 'said' | 'guess';

export async function pairsOf(q: Q, id: string): Promise<Map<string, Pair>> {
  const { rows } = await q.query<{ from_id: string; to_id: string; level: number; tier: Tier; guess: number | null; seen_n: number | null }>(
    'select from_id, to_id, level, tier, guess, seen_n from tie_level_v where from_id = $1 or to_id = $1', [id]);
  const pairs = new Map<string, Pair>(), guesses = new Map<string, { out: number; back: number }>();
  for (const row of rows) {
    const mine = row.from_id === id, other = mine ? row.to_id : row.from_id;
    const pair = pairs.get(other) ?? { guess: 0, follows: null, out: null, back: null, seen: null };
    const guess = guesses.get(other) ?? { out: 0, back: 0 };
    pair[mine ? 'out' : 'back'] = { level: row.level, tier: row.tier };
    guess[mine ? 'out' : 'back'] = row.guess ?? 0;
    pair.seen = row.seen_n ?? pair.seen;
    pairs.set(other, pair); guesses.set(other, guess);
  }
  for (const [other, pair] of pairs) {
    const { out, back } = guesses.get(other)!;
    pair.guess = Math.max(out, back);
    pair.follows = pair.guess === 3 ? (out === back ? 'both' : out === 3 ? 'from' : 'to') : null;
  }
  return pairs;
}

/** One row per direction, for agents. `alts` keeps the evidence that lost, so nothing is dropped. */
export type TieRow = {
  from: string; to: string; level: number; means: string; source: Tier;
  guess: number | null; seenTogether: number | null; updated: string;
};

/**
 * The slice of the graph among the given contacts (an event's invitees, a group's roster, a person and their people):
 * every direction at `minLevel` or more with both ends in `ids`, strongest first, what people did before what they said
 * before what the organizer guessed. Tell the agent: "guess" is the organizer's view, a default that behaviour overrides.
 */
export async function tieTable(q: Q, ids: string[], { minLevel = 1, cap = 600 }: { minLevel?: number; cap?: number } = {}): Promise<TieRow[]> {
  const some = [...new Set(ids)].filter(id => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 200);
  if (some.length < 2) return [];
  const { rows } = await q.query<TieRow>(
    `select from_id as "from", to_id as "to", level, tier as source, guess, seen_n as "seenTogether", last_at as updated
       from tie_level_v where from_id = any($1::uuid[]) and to_id = any($1::uuid[]) and level >= $2
      order by level desc, case tier when 'did' then 0 when 'said' then 1 else 2 end, last_at desc limit $3`, [some, minLevel, cap]);
  return rows.map(row => ({ ...row, means: TIE_MEANS[row.level] }));
}

/** A contact's ties toward and from others, strongest first, for one person's read. */
export async function tiesOf(q: Q, id: string, limit = 15): Promise<TieRow[]> {
  const { rows } = await q.query<{ other: string }>(
    `select case when from_id = $1 then to_id else from_id end as other, max(level) as level
       from tie_level_v where from_id = $1 or to_id = $1 group by 1 order by 2 desc limit $2`, [id, limit]);
  return (await tieTable(q, [id, ...rows.map(row => row.other)])).filter(row => row.from === id || row.to === id);
}

