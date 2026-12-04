import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { familyReady } from './family';
import type { ModelCall } from './intent-reader';
import { READER_MODEL } from './intent-reader';
import { reviewReady } from './listings';
import { campusPlaces, matchPlace, type PlaceName } from './places';
import { tagRow } from './words';

// Reading each new or changed feed event once (openspec events-across-cornell, design D3, D4, D11). A model fills in the
// kind, up to three tags, whether anyone may come and a place from the campus's own list, each with a confidence and a
// reason. Sure readings show without the founder; unsure ones wait in admin › Events with the guesses as pills. It is
// behind EVENT_READER_MODEL=on; with it off, when the model fails, or before the migration, events wait as they always did.

export const EVENT_KINDS = ['social', 'sport', 'talk', 'career', 'arts', 'food', 'meeting', 'other'] as const;
export type EventKind = typeof EVENT_KINDS[number];
export type Reading = {
  kind: EventKind | null; tags: string[];
  open: boolean; openConf: number; openWhy: string | null;
  placeId: string | null; placeConf: number | null; placeWhy: string | null;
  /** The model asked, or 'rules' for the fixed check that asks none. */
  model: string;
};
export type EventText = { title: string; about: string | null; host: string | null };

export const eventReaderOn = (env: Record<string, string | undefined> = process.env) => env.EVENT_READER_MODEL === 'on';
/** The bar both confidences must reach for an event to show without the founder (design D4). */
export function showAt(env: Record<string, string | undefined> = process.env): number {
  const bar = Number(env.EVENT_SHOW_AT);
  return Number.isFinite(bar) && bar > 0 && bar <= 1 ? bar : 0.85;
}
const LIMIT_MS = 6000;

/** A hash of the text a reading read: a new title or about text is read again; the same text is not. */
export const textHash = (event: Pick<EventText, 'title' | 'about'>) => createHash('sha256').update(`${event.title}\n${event.about ?? ''}`).digest('hex');

/** Titles for members, officers or a board are not open, and no model is asked (design D3). Board games are open. */
const CLOSED = /\b(members?(?:[- ]only)?|officers?|e-?board|exec(?:utive)? board|board(?! ?games?\b))\b/i;
export function fixedCheck(title: string): Reading | null {
  const found = CLOSED.exec(title);
  return found ? { kind: 'meeting', tags: [], open: false, openConf: 1, openWhy: `The title says "${found[0]}".`, placeId: null, placeConf: null, placeWhy: null, model: 'rules' } : null;
}

const INSTRUCTIONS = `You read one campus event and return JSON only, with these keys:
kind (one of ${EVENT_KINDS.join(', ')}), tags (up to 3 short lower-case words for what it is, like "running" or "games"),
open (true when any student may come, false when it is for members, officers, a team or by invitation only),
open_conf (0 to 1), open_why (one short sentence quoting the words that told you),
place (exactly one name from the list of places given, or null when the text names none of them), place_conf (0 to 1),
place_why (one short sentence quoting the words that name the place, or null).
Never guess a place that is not named or clearly meant in the text.`;

const Answer = z.object({
  kind: z.enum(EVENT_KINDS).nullable().catch(null),
  tags: z.array(z.string().max(40)).catch([]),
  open: z.boolean(),
  open_conf: z.number().min(0).max(1),
  open_why: z.string().max(300).nullable().catch(null),
  place: z.string().max(200).nullable().catch(null),
  place_conf: z.number().min(0).max(1).nullable().catch(null),
  place_why: z.string().max(300).nullable().catch(null),
});

/** The campus's tags as one word list: each tag's row key to the tag people use for it (its lead). */
export type TagList = { slug: string; lead: string }[];
export async function campusTagList(q: Q, campusId: string): Promise<TagList> {
  const { rows } = await q.query<{ slug: string; lead: string }>(`select t.slug,coalesce(l.slug,t.slug) as lead from campus_tag t left join campus_tag l on l.id=t.same_as
    where t.campus_id=$1 and coalesce(t.kind,'other')<>'place' order by t.slug`, [campusId]);
  return rows;
}
/** Words resolved to the campus's tags through the word list: "board games" and "boardgame" find @boardgames. Up to three. */
export function resolveTags(words: readonly string[], tags: TagList): string[] {
  const found: string[] = [];
  for (const word of words) {
    // The phrase as one word first ("boardgames"), then each of its words ("games").
    const plain = word.trim().replace(/^@/, '').toLowerCase(), parts = plain.split(/[^a-z0-9]+/).filter(Boolean);
    const tag = [plain.replace(/[^a-z0-9]+/g, ''), ...parts].map(each => tagRow(each).key).map(key => tags.find(each => tagRow(each.slug).key === key)).find(Boolean);
    if (tag && !found.includes(tag.lead)) found.push(tag.lead);
  }
  return found.slice(0, 3);
}

/**
 * The model's reading of one event: the fixed check first, then the model, with its place limited to the campus's list
 * and its tags to the campus's tags. Null when the call fails, is late or answers something that is not the shape.
 */
export async function readEvent(event: EventText, places: readonly PlaceName[], tags: TagList, call: ModelCall): Promise<Reading | null> {
  const fixed = fixedCheck(event.title);
  if (fixed) return fixed;
  const prompt = `Places here: ${places.slice(0, 120).map(place => place.name).join('; ') || 'none listed'}.\nTitle: ${event.title}\nHost: ${event.host ?? '-'}\nAbout: ${(event.about ?? '-').slice(0, 1000)}`;
  let text: string, timer: ReturnType<typeof setTimeout> | undefined;
  try {
    text = await Promise.race([call({ instructions: INSTRUCTIONS, prompt, model: READER_MODEL }), new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('late')), LIMIT_MS); })]);
  } catch { return null; } finally { clearTimeout(timer); }
  let raw: unknown;
  try { raw = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { return null; }
  const got = Answer.safeParse(raw);
  if (!got.success) return null;
  const answer = got.data;
  // Only a name on the campus's list counts as a place.
  const place = answer.place ? places.find(each => each.name.toLowerCase() === answer.place!.trim().toLowerCase()) ?? matchPlace(places, answer.place) : null;
  return {
    kind: answer.kind, tags: resolveTags(answer.tags, tags),
    open: answer.open, openConf: answer.open_conf, openWhy: answer.open_why,
    placeId: place?.id ?? null, placeConf: place ? answer.place_conf ?? 0 : null, placeWhy: place ? answer.place_why : null,
    model: READER_MODEL,
  };
}

/**
 * After a feed's hourly read: reads each of its events that has no reading, or whose text changed since, and stores
 * the reading; then settles places and what shows (settlePlaces). The model is asked outside any transaction. Nothing
 * is read with the switch off or without `call`; places still settle, so a room seen on a page outlives the hourly read.
 */
export async function readFeedEvents(db: Db, feedId: string, now: Date, call?: ModelCall): Promise<{ read: number; failed: number }> {
  if (!await familyReady(db) || !await reviewReady(db)) return { read: 0, failed: 0 };
  let read = 0, failed = 0;
  if (call && eventReaderOn()) {
    const { rows } = await db.query<EventText & { id: string; campusId: string; hash: string | null }>(`select l.id,l.campus_id as "campusId",l.title,l.about,l.host_name as host,r.text_hash as hash
      from campus_listing l left join campus_listing_reading r on r.listing_id=l.id
      where l.feed_id=$1 and l.cancelled_at is null and l.left_feed_at is null and coalesce(l.ends_at,l.starts_at+interval '2 hours')>$2::timestamptz
      order by l.starts_at limit 200`, [feedId, now.toISOString()]);
    const lists = new Map<string, { places: PlaceName[]; tags: TagList }>();
    for (const row of rows) {
      const hash = textHash(row);
      if (row.hash === hash) continue;
      if (!lists.has(row.campusId)) lists.set(row.campusId, { places: await campusPlaces(db, row.campusId), tags: await campusTagList(db, row.campusId) });
      const { places, tags } = lists.get(row.campusId)!;
      const reading = await readEvent(row, places, tags, call);
      // A failed reading leaves the event as it was; the next hourly read tries again.
      if (!reading) { failed++; continue; }
      await saveReading(db, row.id, hash, reading, now);
      read++;
    }
  }
  await settlePlaces(db, { feedId });
  return { read, failed };
}

export async function saveReading(q: Q, listingId: string, hash: string, reading: Reading, now: Date): Promise<void> {
  await q.query(`insert into campus_listing_reading(listing_id,text_hash,kind,tags,open,open_conf,open_why,place_id,place_conf,place_why,model,read_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    on conflict(listing_id) do update set text_hash=excluded.text_hash,kind=excluded.kind,tags=excluded.tags,open=excluded.open,open_conf=excluded.open_conf,open_why=excluded.open_why,
      place_id=excluded.place_id,place_conf=excluded.place_conf,place_why=excluded.place_why,model=excluded.model,read_at=excluded.read_at`,
    [listingId, hash, reading.kind, reading.tags, reading.open, reading.openConf, reading.openWhy?.slice(0, 300) ?? null, reading.placeId, reading.placeConf, reading.placeWhy?.slice(0, 300) ?? null, reading.model, now.toISOString()]);
}

/**
 * Places and showing (design D4). A place set by hand is kept. Otherwise, where the feed's own text matched no place,
 * the place is the one seen on a logged-in page, else the model's sure guess. A waiting event shows without the founder
 * when it reads as open and has a seen place, or a guessed place, both at or above the bar. An event read as not open,
 * or an unsure one, keeps waiting.
 */
export async function settlePlaces(q: Q, where: { feedId?: string; listingId?: string }): Promise<void> {
  const scope = where.listingId ? 'l.id=$2' : 'l.feed_id=$2', params = [showAt(), where.listingId ?? where.feedId];
  const sure = 'r.open and r.open_conf>=$1 and r.place_id is not null and r.place_conf>=$1';
  const guess = `(select r.place_id from campus_listing_reading r where r.listing_id=l.id and ${sure})`;
  await q.query(`update campus_listing l set place_id=coalesce(l.place_seen_id,${guess})
    where ${scope} and not l.place_by_hand and l.place_id is null and coalesce(l.place_seen_id,${guess}) is not null`, params);
  await q.query(`update campus_listing l set waiting=false,hidden_at=null
    from campus_listing_reading r where r.listing_id=l.id and ${scope} and l.waiting and not l.place_by_hand and l.cancelled_at is null
      and ((l.place_seen_id is not null and r.open) or (${sure}))`, params);
}

// ---- Rooms seen on logged-in CampusGroups pages (design D11) ----

export type SeenResult = 'placed' | 'kept' | 'seen' | 'refused';
/**
 * A room the extension read on a logged-in CampusGroups page, for an event open to everyone. The text is matched to the
 * campus's places with the matcher the reader uses: the first match is kept, later reports are ignored until the
 * founder clears it, and a place set by hand is never changed. Text that matches no place waits as "seen" text.
 */
export async function seePlace(db: Db, personId: string, listingId: string, text: string, now: Date = new Date()): Promise<SeenResult> {
  const room = text.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!room) return 'refused';
  return db.tx(async q => {
    const { rows: [row] } = await q.query<{ campusId: string; byHand: boolean; seenId: string | null }>(
      'select campus_id as "campusId",place_by_hand as "byHand",place_seen_id as "seenId" from campus_listing where id=$1 for update', [listingId]);
    if (!row) return 'refused';
    if (row.byHand || row.seenId) return 'kept';
    const place = matchPlace(await campusPlaces(q, row.campusId), room);
    if (!place) {
      await q.query('update campus_listing set place_seen_text=$2,place_seen_at=$3,place_seen_by=$4 where id=$1 and place_seen_id is null', [listingId, room, now.toISOString(), personId]);
      return 'seen';
    }
    await q.query('update campus_listing set place_seen_id=$2,place_seen_text=$3,place_seen_at=$4,place_seen_by=$5 where id=$1', [listingId, place.id, room, now.toISOString(), personId]);
    await settlePlaces(q, { listingId });
    return 'placed';
  });
}

/** The founder's "Clear seen": the next report counts again. */
export async function clearSeen(q: Q, listingId: string): Promise<void> {
  await q.query(`update campus_listing set place_id=case when not place_by_hand and place_id=place_seen_id then null else place_id end,
    place_seen_id=null,place_seen_text=null,place_seen_at=null,place_seen_by=null where id=$1`, [listingId]);
}

// ---- What admin › Events shows (task 2.5) ----

export type ReadingView = { kind: string | null; tags: string[]; open: boolean; openConf: number; openWhy: string | null; place: string | null; placeId: string | null; placeConf: number | null; placeWhy: string | null; model: string; seen: string | null };
/** The readings and seen text of these events, by event, for the founder's pills. Empty before the migration. */
export async function readingsOf(q: Q, listingIds: readonly string[]): Promise<Map<string, ReadingView>> {
  if (!listingIds.length || !await familyReady(q)) return new Map();
  const { rows } = await q.query<ReadingView & { id: string }>(`select l.id,r.kind,coalesce(r.tags,'{}') as tags,coalesce(r.open,true) as open,coalesce(r.open_conf,0) as "openConf",r.open_why as "openWhy",
      p.name as place,r.place_id as "placeId",r.place_conf as "placeConf",r.place_why as "placeWhy",coalesce(r.model,'') as model,l.place_seen_text as seen
    from campus_listing l left join campus_listing_reading r on r.listing_id=l.id left join campus_place p on p.id=r.place_id
    where l.id=any($1::uuid[]) and (r.listing_id is not null or l.place_seen_text is not null)`, [listingIds]);
  return new Map(rows.map(({ id, ...view }) => [id, view]));
}
