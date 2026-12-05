import 'server-only';
import type { Db, Q } from '../db';
import { customFaces } from './custom-face';
import { CampusError } from './errors';
import { seePlace } from './event-reader';
import { photoReady, seePhoto } from './event-photo';
import { answer, baseOf, kitOf, lookUp, personOfToken, roomListing, NO_SCHOOL, type ExtFace, type ExtKit } from './ext';
import { schoolOf } from './schools';
import { familyOf, familyReady, type Family } from './family';
import { cantGoWith, goStates, goWith } from './intents';
import { accountPhotos, firstNames, pickedFaces, type Photos } from './people';
import { pickSignals, rankPicks, type Pick } from './picks';
import { campusPlaces, matchPlace } from './places';
import { facesOf } from './screen';
import { knownTo, timesOut } from './knows';
import { agentReady, consented, membersGoing, ownWeek, serviceEventsSeen, type Status } from './agent';

// The extension's side panel (openspec events-across-cornell, design D7, D9, D11, D12). The week across the person's
// campus family, who would go, their candidates for picks, and the presses: Go with, Can't, Not for me, a room seen on a
// CampusGroups page and rule-match ids. Nothing here takes calendar data or rule text: the extension never sends them.

export type WeekEvent = {
  id: string; school: { slug: string; name: string }; title: string; startsAt: string; endsAt: string | null; tz: string;
  host: string | null;
  /** Its place; `guess` when the model guessed it (design D4). */
  place: { name: string; guess: boolean } | null;
  /** The event's own picture (https), or null: the panel then shows the school's colour and the host. */
  photo: string | null;
  /** The event's own page at its source, and what to call it ("CampusGroups"). */
  link: { href: string; source: string } | null;
  tags: string[];
  /** How many pressed Go with, up to three faces, and one person the viewer went out with who did. Never anyone's number. */
  would: number; faces: ExtFace[]; known: string | null;
  /** The viewer's own number when they pressed, and whether they are going. */
  mine: number | null; going: boolean;
};
export type Week =
  | { state: 'out'; connect: string; say: string | null }
  | { state: 'week';
      /** The school whose week it is ("Cornell"), and its colours. */
      school: string; kit: ExtKit;
      schools: { slug: string; name: string }[]; tags: string[]; events: WeekEvent[]; picks: Pick[]; connect: string;
      /** What the person is in this week, from every source (openspec browser-agent-cross-service, design D11). */
      going: GoingEvent[];
      /** Whether they agreed to the words at Connect: without it the extension reads and sends nothing new (design D12). */
      consent: boolean };
/**
 * One row of "You're going": an event the person said they are going to on a service, an outing or plan they are in, or a
 * Go with that reached its number. `faces`: members they know who are going. `guests`: how many the service said are going.
 * `hide`: it came from a service, and "Hide from Loopd" can take it away. `ask`: it has started and they have not said they went.
 */
export type GoingEvent = { id: string; title: string; startsAt: string; tz: string; place: string | null; link: { href: string; source: string } | null;
  status: Status | 'in'; faces: ExtFace[]; guests: number | null; hide: boolean; ask: boolean; went: boolean };
const SERVICE: Record<string, string> = { luma: 'Luma', posh: 'Posh', eventbrite: 'Eventbrite', campusgroups: 'CampusGroups' };

const DAY = 86400000;
type Row = { id: string; campusId: string; title: string; startsAt: string; endsAt: string | null; host: string | null; source: string | null; sourceUrl: string | null;
  placeId: string | null; placeName: string | null; placeText: string | null; byHand: boolean; seenId: string | null; guessId: string | null; tags: string[]; photo: string | null };

/** The family's feed events of the next seven days that show, soonest first. */
async function familyEvents(q: Q, family: Family, now: Date, seen: readonly string[] = []): Promise<Row[]> {
  const photos = await photoReady(q);
  const { rows } = await q.query<Row>(`select ${photos ? 'l.photo_url' : 'null::text'} as photo,l.id,l.campus_id as "campusId",l.title,l.starts_at as "startsAt",l.ends_at as "endsAt",l.host_name as host,f.source,l.source_url as "sourceUrl",
      l.place_id as "placeId",p.name as "placeName",l.place_text as "placeText",l.place_by_hand as "byHand",l.place_seen_id as "seenId",r.place_id as "guessId",
      coalesce((select array_agg(distinct x.slug) from (select t.slug from campus_listing_tag lt join campus_tag t on t.id=lt.tag_id where lt.listing_id=l.id union select unnest(r.tags)) x),'{}') as tags
    from campus_listing l left join campus_feed f on f.id=l.feed_id left join campus_place p on p.id=l.place_id left join campus_listing_reading r on r.listing_id=l.id
    where l.campus_id=any($1::uuid[]) and (l.origin='feed' or l.id=any($4::uuid[])) and l.hidden_at is null and not l.waiting and l.cancelled_at is null and l.left_feed_at is null
      and coalesce(l.ends_at,l.starts_at+interval '2 hours')>$2::timestamptz and l.starts_at<$3::timestamptz
    order by l.starts_at,l.title,l.id limit 300`, [family.campuses.map(campus => campus.id), now.toISOString(), new Date(now.getTime() + 7 * DAY).toISOString(), seen]);
  return rows;
}

/** The week as the panel shows it to this person (design D9), with their candidates for picks (design D7). */
export async function weekFor(db: Db, personId: string, now: Date, options: { base: string; photos?: Photos }): Promise<Week> {
  const connect = `${options.base}/ext/connect`;
  const family = await familyReady(db) ? await familyOf(db, personId) : null;
  if (!family) return { state: 'out', connect, say: NO_SCHOOL };
  const campusIds = family.campuses.map(campus => campus.id), agent = await agentReady(db);
  const known = agent ? await knownTo(db, personId) : new Map<string, string>(), knownIds = new Set(known.keys());
  const seen = agent ? await serviceEventsSeen(db, personId, campusIds, knownIds, now) : [];
  const rows = await familyEvents(db, family, now, seen), ids = rows.map(row => row.id);
  const own = agent ? await ownWeek(db, personId, now) : [];
  // The outings and plans the person is in this week (an outing is how "I'm in" and a Go with that reached its number land).
  const { rows: inRows } = await db.query<{ id: string; title: string; startsAt: string; campusId: string; place: string | null; link: string | null; source: string | null; started: boolean; people: string[] }>(`select l.id,l.title,l.starts_at as "startsAt",l.campus_id as "campusId",
      coalesce(p.name,l.place_text) as place,coalesce(l.link,l.source_url) as link,f.source,l.starts_at<=$3::timestamptz as started,
      coalesce((select array_agg(o.person_id::text) from campus_outing_member o where o.outing_id=m.outing_id and o.person_id<>$1),'{}') as people
    from campus_outing_member m join campus_listing l on l.id=m.listing_id left join campus_place p on p.id=l.place_id left join campus_feed f on f.id=l.feed_id
    where m.person_id=$1 and l.campus_id=any($2::uuid[]) and l.cancelled_at is null and l.hidden_at is null
      and coalesce(l.ends_at,l.starts_at+interval '2 hours')>$3::timestamptz and l.starts_at<$4::timestamptz order by l.starts_at limit 50`,
    [personId, campusIds, now.toISOString(), new Date(now.getTime() + 7 * DAY).toISOString()]);
  // Members going from a service (their own status or their joined code), on every event here: a friend's Luma RSVP to a
  // campus event shows as their face there and counts toward picks, as a Go with does.
  const serviceGoing = await membersGoing(db, [...new Set([...ids, ...own.map(row => row.id), ...seen])]);
  const [goes, times, hidden, { rows: tagRows }] = await Promise.all([goStates(db, personId, ids), timesOut(db, personId),
    db.query<{ id: string }>('select listing_id as id from campus_pick_hidden where person_id=$1', [personId]).then(result => new Set(result.rows.map(row => row.id))),
    db.query<{ slug: string }>(`select distinct coalesce(l.slug,t.slug) as slug from campus_tag t left join campus_tag l on l.id=t.same_as where t.campus_id=any($1::uuid[]) and coalesce(t.kind,'other')<>'place' order by 1 limit 400`, [family.campuses.map(campus => campus.id)])]);
  // Faces: the people the viewer went out with first, the most often first, then the others in the order they pressed.
  const byTimes = (a: string, b: string) => (times.get(b) ?? 0) - (times.get(a) ?? 0);
  const faceIds = new Map(rows.map(row => [row.id, [...(goes.get(row.id)?.would ?? []), ...(serviceGoing.get(row.id) ?? []).filter(id => knownIds.has(id))].filter((id, at, all) => id !== personId && all.indexOf(id) === at).sort(byTimes).slice(0, 3)]));
  const knownGoing = (people: readonly string[]) => people.filter(id => id !== personId && knownIds.has(id)).sort(byTimes).slice(0, 3);
  const goingFaces = new Map<string, string[]>([...own.map(row => [row.id, knownGoing(serviceGoing.get(row.id) ?? [])] as const), ...inRows.map(row => [row.id, knownGoing(row.people)] as const)]);
  const everyone = [...new Set([...faceIds.values(), ...goingFaces.values()].flat())];
  const [names, picks, pictures, made] = await Promise.all([firstNames(db, everyone), pickedFaces(db, everyone), (options.photos ?? accountPhotos)(db, everyone), customFaces(db, everyone)]);
  const { picture } = facesOf({ picks, photos: pictures, made }), at = (path: string) => path.startsWith('/') ? `${options.base}${path}` : path;
  const wentWith = new Map([...times.keys()].map(id => [id, names.get(id)?.first ?? 'Someone']));
  const places = new Map(await Promise.all(family.campuses.map(async campus => [campus.id, await campusPlaces(db, campus.id)] as const)));
  const events = rows.map((row): WeekEvent => {
    const campus = family.campuses.find(each => each.id === row.campusId)!, go = goes.get(row.id), shown = faceIds.get(row.id) ?? [];
    // A place is a best guess when it is the model's, not the founder's, not seen on a page and not the feed's own words.
    const guess = !!row.placeId && !row.byHand && row.placeId === row.guessId && row.placeId !== row.seenId && matchPlace(places.get(row.campusId) ?? [], row.placeText)?.id !== row.placeId;
    const friend = shown.find(id => times.has(id));
    return {
      id: row.id, school: { slug: campus.slug, name: campus.name }, title: row.title, startsAt: row.startsAt, endsAt: row.endsAt, tz: campus.tz, host: row.host,
      place: row.placeName ? { name: row.placeName, guess } : row.placeText ? { name: row.placeText, guess: false } : null,
      photo: row.photo, link: row.sourceUrl ? { href: row.sourceUrl, source: row.source || 'its page' } : null, tags: row.tags,
      would: go?.would.length ?? 0, faces: shown.map(id => ({ first: names.get(id)?.first ?? 'Someone', photo: at(picture(id)) })),
      known: friend ? names.get(friend)?.first ?? null : null, mine: go?.mine ?? null, going: go?.going ?? false,
    };
  });
  // Candidates: events they can see, have not pressed and have not hidden.
  const signals = await pickSignals(db, personId, now, wentWith);
  const open = rows.filter(row => !hidden.has(row.id) && goes.get(row.id)?.mine == null && !goes.get(row.id)?.going)
    .map(row => ({ id: row.id, campusId: row.campusId, startsAt: row.startsAt, tags: row.tags,
      would: [...new Set([...goes.get(row.id)?.would ?? [], ...(serviceGoing.get(row.id) ?? []).filter(id => knownIds.has(id) && id !== personId)])] }));
  return {
    state: 'week', school: (family.campuses.find(each => each.slug === schoolOf(family.home.slug)) ?? family.home).name, kit: kitOf(family.home), schools: family.campuses.map(({ slug, name }) => ({ slug, name })), tags: tagRows.map(row => row.slug),
    events, picks: rankPicks(open, signals, family.home.id), connect,
    going: goingOf(), consent: await consented(db, personId),
  };
  function goingOf(): GoingEvent[] {
    const tzOf = (campusId: string) => family!.campuses.find(each => each.id === campusId)?.tz ?? family!.home.tz;
    const faces = (id: string) => (goingFaces.get(id) ?? []).map(who => ({ first: names.get(who)?.first ?? 'Someone', photo: at(picture(who)) }));
    const rows: GoingEvent[] = own.map(row => ({ id: row.id, title: row.title, startsAt: row.startsAt, tz: tzOf(row.campusId), place: row.place,
      link: row.link ? { href: row.link, source: SERVICE[row.source ?? ''] ?? 'its page' } : null, status: row.status, faces: faces(row.id), guests: row.guests, hide: true,
      ask: !row.checkedIn && row.status !== 'waitlist' && Date.parse(row.startsAt) <= now.getTime(), went: row.checkedIn }));
    for (const row of inRows) if (!rows.some(each => each.id === row.id)) rows.push({ id: row.id, title: row.title, startsAt: row.startsAt, tz: tzOf(row.campusId), place: row.place,
      link: row.link ? { href: row.link, source: row.source || 'its page' } : null, status: 'in', faces: faces(row.id), guests: null, hide: false, ask: false, went: false });
    return rows.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  }
}

// ---- The routes ----

type Act = 'week' | 'go' | 'place' | 'hide' | 'rule-match';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idOf = (value: unknown) => typeof value === 'string' && UUID.test(value) ? value : null;

/**
 * GET /api/ext/week; POST /api/ext/go `{ listing, min?, cant?, url? }`, /api/ext/place `{ url, place?, photo? }`,
 * /api/ext/hide `{ listing }` and /api/ext/rule-match `{ listing, tapped? }`. As for the card's routes, only the extension
 * may call them, with its own token. Without a connected token the week is the signed-out line, and a press is refused.
 */
export async function handlePanel(db: Db, request: Request, act: Act, now: Date = new Date(), more: { photos?: Photos } = {}): Promise<Response> {
  const origin = request.headers.get('origin');
  if (origin && !origin.startsWith('chrome-extension://')) return answer({ state: 'refused', message: 'Only the Loopd extension can ask this.' }, 403);
  const base = baseOf(request), bearer = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  const personId = await personOfToken(db, bearer, now);
  if (act === 'week') return answer(personId ? await weekFor(db, personId, now, { base, ...more }) : { state: 'out', connect: `${base}/ext/connect`, say: null });
  if (!personId) return answer({ state: 'refused', message: 'Connect the extension to Loopd first.' }, 401);
  if (!await familyReady(db)) return answer({ state: 'refused', message: 'This is not open yet.' }, 409);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null ?? {};
  try {
    if (act === 'place') {
      // Only a room or picture for an event open to everyone is taken (design D11); anything else is dropped unread.
      // The room only while the event's place is unsettled, the picture only while it has none.
      const listing = await roomListing(db, personId, body.url, now), text = typeof body.place === 'string' ? body.place : '';
      if (listing?.photo && body.photo !== undefined) await seePhoto(db, listing.id, body.photo, now);
      return answer({ state: 'ok', result: listing?.room && text.trim() ? await seePlace(db, personId, listing.id, text, now) : 'kept' });
    }
    const listing = idOf(body.listing);
    if (!listing) return answer({ state: 'refused', message: 'That event is not there any more.' }, 400);
    if (act === 'hide') {
      await db.query('insert into campus_pick_hidden(person_id,listing_id,at) values($1,$2,$3) on conflict do nothing', [personId, listing, now.toISOString()]);
      return answer({ state: 'ok' });
    }
    if (act === 'rule-match') {
      await db.query(`insert into campus_rule_match(person_id,listing_id,at,tapped_at) values($1,$2,$3,case when $4 then $3::timestamptz end)
        on conflict(person_id,listing_id) do update set tapped_at=coalesce(campus_rule_match.tapped_at,excluded.tapped_at)`, [personId, listing, now.toISOString(), body.tapped === true]);
      return answer({ state: 'ok' });
    }
    if (body.cant === true) await cantGoWith(db, personId, listing, now);
    else {
      const min = body.min === undefined || body.min === null ? null : Number(body.min);
      await goWith(db, personId, listing, min, now);
    }
    // From the card: its new state. From the panel: the event's new count and the person's own number.
    if (typeof body.url === 'string') return answer(await lookUp(db, personId, body.url, now, { base, ...more }));
    const go = (await goStates(db, personId, [listing])).get(listing);
    return answer({ state: 'ok', would: go?.would.length ?? 0, mine: go?.mine ?? null, going: go?.going ?? false });
  } catch (error) {
    if (error instanceof CampusError) return answer({ state: 'refused', message: error.message });
    // A listing that is not there (a foreign key refused it).
    if ((error as { code?: string }).code === '23503') return answer({ state: 'refused', message: 'That event is not there any more.' }, 400);
    throw error;
  }
}
