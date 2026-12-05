import 'server-only';
import { createHash, createHmac } from 'node:crypto';
import type { Db, Q } from '../db';
import { familyOf, familyReady } from './family';
import { normalPage, type PageKey } from './ext-page';
import { there } from './there';

// The extension as the person's agent across services (openspec browser-agent-cross-service). What is the person's own
// (their events and status on a service) is kept after their consent; other people reach the server only as codes that
// name no one (design D1, D2). Ties between people and codes come from going to the same events (design D8).

/** Whether the cross-service migration (20261205100000) has been run. Until it has, nothing here reads or keeps anything. */
export const agentReady = (q: Q) => there(q, 'cross_service', "select to_regclass('campus_tie') is not null and to_regclass('campus_consent') is not null as ok");

// ---- Consent (design D12) ----

/** The version of the words on /ext/connect. Raising it stops every reader until the person agrees to the new words. */
export const CONSENT_VERSION = 1;
export const CONSENT_WORDS = 'Loopd reads the events you’re signed up for and who is going, on the sites it works with, while you visit them. '
  + 'Your own plans are shared with your groups and the people who know you; you can hide any one. '
  + 'Other guests are kept as codes that name no one, until they join Loopd.';

/** Whether the person has agreed to the current words. */
export async function consented(q: Q, personId: string): Promise<boolean> {
  if (!await agentReady(q)) return false;
  const { rows: [row] } = await q.query<{ ok: boolean }>('select version>=$2 and withdrawn_at is null as ok from campus_consent where person_id=$1', [personId, CONSENT_VERSION]);
  return !!row?.ok;
}
export async function giveConsent(q: Q, personId: string, now: Date = new Date()): Promise<void> {
  await q.query(`insert into campus_consent(person_id,version,at) values($1,$2,$3)
    on conflict(person_id) do update set version=excluded.version,at=excluded.at,withdrawn_at=null`, [personId, CONSENT_VERSION, now.toISOString()]);
}
export async function withdrawConsent(q: Q, personId: string, now: Date = new Date()): Promise<void> {
  await q.query('update campus_consent set withdrawn_at=$2 where person_id=$1 and withdrawn_at is null', [personId, now.toISOString()]);
}

// ---- Guest codes (design D2) ----

const HASH = /^[0-9a-f]{64}$/;
/** The server's key for guest codes. Without one, no guest or own code is kept. */
const guestKey = () => { const key = process.env.LOOPD_GUEST_KEY ?? ''; return key.length >= 32 ? key : null; };
export const codesOn = () => guestKey() !== null;
/** The code kept for a hash the laptop sent: keyed with the server's secret, so it cannot be worked back without it. */
export function codeOf(hash: unknown): string | null {
  const key = guestKey();
  if (!key || typeof hash !== 'string' || !HASH.test(hash)) return null;
  return createHmac('sha256', key).update(hash).digest('hex');
}
/** The hash the laptop makes of a profile id on a service (extension/readers/hash.js does the same). */
export const laptopHash = (service: Service, profileId: string) => createHash('sha256').update(`${service}:${profileId}`).digest('hex');

// ---- A person's own events (design D5, D6, D7) ----

export type Service = PageKey['site'];
export type Status = 'going' | 'waitlist' | 'hosting' | 'interested' | 'cancelled';
const STATUSES = new Set<Status>(['going', 'waitlist', 'hosting', 'interested', 'cancelled']);
/** One of the person's own events, as the extension sends it (design D4). */
export type OwnEvent = { link: string; title: string; starts: string; ends?: string | null; place?: string | null; host?: string | null; status: Status; guests?: number | null };
export const MOST_EVENTS = 50, MOST_CODES = 500;

const words = (text: string) => new Set(text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(word => word.length > 1));
/** How alike two titles are: the share of their words in common (Jaccard), 0 to 1. */
export function titleLikeness(a: string, b: string): number {
  const x = words(a), y = words(b);
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const word of x) if (y.has(word)) both++;
  return both / (x.size + y.size - both);
}
export const SAME_TITLE = 0.6, SAME_START_MS = 15 * 60000;

const text = (value: unknown, most: number) => typeof value === 'string' && value.trim() ? value.trim().slice(0, most) : null;
/** An event as sent, checked field by field; null when anything it needs is missing or wrong. */
export function ownEventOf(value: unknown): (OwnEvent & { page: PageKey; startsAt: Date; endsAt: Date | null }) | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>, page = normalPage(v.link), title = text(v.title, 200), startsAt = typeof v.starts === 'string' ? new Date(v.starts) : null;
  if (!page || !title || !startsAt || Number.isNaN(startsAt.getTime()) || !STATUSES.has(v.status as Status)) return null;
  const endsAt = typeof v.ends === 'string' ? new Date(v.ends) : null, ends = endsAt && !Number.isNaN(endsAt.getTime()) && endsAt > startsAt ? endsAt : null;
  const guests = typeof v.guests === 'number' && Number.isInteger(v.guests) && v.guests >= 0 && v.guests <= 100000 ? v.guests : null;
  return { link: page.key, page, title, starts: startsAt.toISOString(), startsAt, endsAt: ends, place: text(v.place, 300), host: text(v.host, 200), status: v.status as Status, guests };
}

/**
 * The Loopd event this one is (design D5): the event already known by this page, else one on the person's campuses whose
 * own page this is, else the same event under another link (start within 15 minutes, a like title, the same place when
 * both name one), else a new event of the person's own campus that only the people going and those who know them see.
 */
async function eventFor(q: Q, personId: string, event: NonNullable<ReturnType<typeof ownEventOf>>): Promise<string | null> {
  const { rows: [known] } = await q.query<{ id: string }>('select listing_id as id from campus_event_link where link=$1', [event.page.key]);
  if (known) return known.id;
  const family = await familyReady(q) ? await familyOf(q, personId) : null;
  const home = family?.home.id ?? (await q.query<{ id: string }>('select campus_id as id from campus_person where person_id=$1', [personId])).rows[0]?.id;
  if (!home) return null;
  const campusIds = family ? family.campuses.map(campus => campus.id) : [home];
  const link = async (listingId: string, by: 'link' | 'match' | 'new') => {
    await q.query('insert into campus_event_link(link,listing_id,service,matched_by) values($1,$2,$3,$4) on conflict(link) do nothing', [event.page.key, listingId, event.page.site, by]);
    return (await q.query<{ id: string }>('select listing_id as id from campus_event_link where link=$1', [event.page.key])).rows[0].id;
  };
  const { rows: [own] } = await q.query<{ id: string }>(`select id from campus_listing where campus_id=any($1::uuid[]) and (link=any($2::text[]) or source_url=any($2::text[]))
    and cancelled_at is null order by starts_at limit 1`, [campusIds, event.page.forms]);
  if (own) return link(own.id, 'link');
  const { rows: near } = await q.query<{ id: string; title: string; place: string | null }>(`select l.id,l.title,coalesce(p.name,l.place_text) as place from campus_listing l left join campus_place p on p.id=l.place_id
    where l.campus_id=any($1::uuid[]) and l.cancelled_at is null and l.starts_at between $2::timestamptz-interval '15 minutes' and $2::timestamptz+interval '15 minutes' limit 50`, [campusIds, event.starts]);
  const samePlace = (place: string | null) => !place || !event.place || titleLikeness(place, event.place) >= 0.5 || place.toLowerCase().includes(event.place.toLowerCase()) || event.place.toLowerCase().includes(place.toLowerCase());
  const match = near.map(row => ({ row, like: titleLikeness(row.title, event.title) })).filter(each => each.like >= SAME_TITLE && samePlace(each.row.place)).sort((a, b) => b.like - a.like)[0];
  if (match) return link(match.row.id, 'match');
  const { rows: [made] } = await q.query<{ id: string }>(`insert into campus_listing(campus_id,origin,title,host_name,place_text,starts_at,ends_at,guest_count)
    values($1,'service',$2,$3,$4,$5,$6,$7) returning id`, [home, event.title, event.host, event.place, event.starts, event.endsAt?.toISOString() ?? null, event.guests]);
  return link(made.id, 'new');
}

/**
 * The person's own events from a service (design D7): each becomes their status on one Loopd event, with each change kept.
 * An event they hid stays hidden and is not changed. Nothing is kept without the consent. Answers how many were kept.
 */
export async function recordAttendance(db: Db, personId: string, sent: unknown, now: Date = new Date()): Promise<number> {
  if (!Array.isArray(sent) || !await consented(db, personId)) return 0;
  let kept = 0;
  for (const raw of sent.slice(0, MOST_EVENTS)) {
    const event = ownEventOf(raw);
    if (!event) continue;
    await db.tx(async q => {
      const listingId = await eventFor(q, personId, event);
      if (!listingId) return;
      if (event.guests !== null) await q.query('update campus_listing set guest_count=$2 where id=$1', [listingId, event.guests]);
      const { rows: [was] } = await q.query<{ status: Status; hidden: boolean }>('select status,hidden_at is not null as hidden from campus_attendance where person_id=$1 and listing_id=$2 for update', [personId, listingId]);
      if (was?.hidden) return;
      await q.query(`insert into campus_attendance(person_id,listing_id,service,status,first_seen,last_seen) values($1,$2,$3,$4,$5,$5)
        on conflict(person_id,listing_id) do update set status=excluded.status,service=excluded.service,last_seen=excluded.last_seen`, [personId, listingId, event.page.site, event.status, now.toISOString()]);
      if (was?.status !== event.status) await q.query('insert into campus_attendance_change(person_id,listing_id,from_status,to_status,at) values($1,$2,$3,$4,$5)', [personId, listingId, was?.status ?? null, event.status, now.toISOString()]);
      kept++;
    });
  }
  // Going to the same events ties people (design D8): what was sent counts from now, not from tonight.
  if (kept) await rebuildTies(db, now);
  return kept;
}

/** "Hide from Loopd" (design D6): nobody sees the person on it, and an event only they brought is seen by no one. */
export async function hideAttendance(db: Db, personId: string, listingId: string, now: Date = new Date()): Promise<void> {
  await db.tx(async q => {
    await q.query(`insert into campus_attendance(person_id,listing_id,service,status,first_seen,last_seen,hidden_at)
      select $1,$2,coalesce((select service from campus_event_link where listing_id=$2 limit 1),'luma'),'going',$3,$3,$3 where exists(select 1 from campus_listing where id=$2)
      on conflict(person_id,listing_id) do update set hidden_at=excluded.hidden_at`, [personId, listingId, now.toISOString()]);
    await q.query(`update campus_listing l set hidden_at=$2 where l.id=$1 and l.origin='service' and l.hidden_at is null
      and not exists(select 1 from campus_attendance a where a.listing_id=l.id and a.hidden_at is null and a.status in ('going','hosting','waitlist','interested'))`, [listingId, now.toISOString()]);
  });
  await rebuildTies(db, now);
}

/** "Did you go?" yes, for an event the person was going to (design D7). */
export async function checkIn(db: Db, personId: string, listingId: string, now: Date = new Date()): Promise<boolean> {
  const { rows } = await db.query(`update campus_attendance a set checked_in_at=coalesce(a.checked_in_at,$3) from campus_listing l
    where l.id=a.listing_id and a.person_id=$1 and a.listing_id=$2 and a.hidden_at is null and a.status in ('going','hosting') and l.starts_at<=$3::timestamptz returning a.listing_id`, [personId, listingId, now.toISOString()]);
  if (rows.length) await rebuildTies(db, now);
  return rows.length > 0;
}

// ---- Guests and the person's own code (design D2, D9) ----

/** The guests a page showed for one of the person's own events, as codes. Refused codes are dropped. Answers how many were kept. */
export async function recordGuests(db: Db, personId: string, link: unknown, hashes: unknown, now: Date = new Date()): Promise<number> {
  const page = normalPage(link);
  if (!page || !Array.isArray(hashes) || !codesOn() || !await consented(db, personId)) return 0;
  const { rows: [mine] } = await db.query<{ id: string }>(`select e.listing_id as id from campus_event_link e join campus_attendance a on a.listing_id=e.listing_id and a.person_id=$2 and a.hidden_at is null
    where e.link=$1`, [page.key, personId]);
  if (!mine) return 0;
  const codes = [...new Set(hashes.slice(0, MOST_CODES).map(codeOf).filter((code): code is string => !!code))];
  if (!codes.length) return 0;
  const { rows } = await db.query(`insert into campus_guest_code(listing_id,code,seen_at) select $1,c,$3 from unnest($2::text[]) c
    where not exists(select 1 from campus_guest_refused r where r.code=c) on conflict do nothing returning code`, [mine.id, codes, now.toISOString()]);
  await rebuildTies(db, now);
  return rows.length;
}

/** The person's own code on a service: joined to them once; another account sending it is refused and noted. */
export async function claimOwnCode(db: Db, personId: string, service: unknown, hash: unknown, now: Date = new Date()): Promise<'joined' | 'kept' | 'refused'> {
  const site = typeof service === 'string' && ['luma', 'posh', 'eventbrite', 'campusgroups'].includes(service) ? service : null, code = codeOf(hash);
  if (!site || !code || !await consented(db, personId)) return 'refused';
  const { rows: [held] } = await db.query<{ personId: string }>('select person_id as "personId" from campus_code_claim where code=$1', [code]);
  if (held?.personId === personId) return 'kept';
  if (held) { await db.query('insert into campus_code_claim_refused(person_id,service,at) values($1,$2,$3)', [personId, site, now.toISOString()]); return 'refused'; }
  const { rows } = await db.query(`insert into campus_code_claim(code,person_id,service,at) select $1,$2,$3,$4
    where not exists(select 1 from campus_guest_refused where code=$1) on conflict do nothing returning code`, [code, personId, site, now.toISOString()]);
  if (rows.length) await rebuildTies(db, now);
  return rows.length ? 'joined' : 'refused';
}

/** Remove me (design D13): a guest who never joined gives their own profile link; their code is deleted and refused for good. */
export async function removeMe(db: Db, profile: unknown, now: Date = new Date()): Promise<void> {
  const id = lumaProfileId(profile), code = id ? codeOf(laptopHash('luma', id)) : null;
  if (!code) return;
  await db.tx(async q => {
    await q.query('delete from campus_guest_code where code=$1', [code]);
    await q.query('insert into campus_guest_refused(code,at) values($1,$2) on conflict do nothing', [code, now.toISOString()]);
  });
  await rebuildTies(db, now);
}
/** The `usr-…` id in a Luma profile link (luma.com/user/usr-…), or null. */
export function lumaProfileId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const found = /^(?:https?:\/\/)?(?:www\.)?(?:lu\.ma|luma\.com)\/(?:user|u)\/(usr-[A-Za-z0-9]{6,40})\/?(?:[?#].*)?$/.exec(value.trim()) ?? /^(usr-[A-Za-z0-9]{6,40})$/.exec(value.trim());
  return found?.[1] ?? null;
}

// ---- Ties (design D8) ----

/** A shared event's weight: smaller events count more, both checked in counts double, half every 180 days. */
export const tieWeight = (size: number, bothChecked: boolean, ageDays: number) => (1 / Math.log2(2 + Math.max(2, size))) * (bothChecked ? 2 : 1) * Math.pow(0.5, Math.max(0, ageDays) / 180);
/** The weight above which a member is someone the person knows ("Went to things with you"): about three small events. */
export const KNOWN_TIE = 0.75;

/**
 * Every tie, rebuilt from who was at which event that has started: members going or hosting (not hidden), and the codes
 * on guest lists, a code joined to a person standing for that person. A code removed on /remove-me is never counted.
 */
export async function rebuildTies(db: Db, now: Date = new Date()): Promise<void> {
  if (!await agentReady(db)) return;
  await db.tx(async q => {
    await q.query('delete from campus_tie');
    await q.query(`insert into campus_tie(a,b,a_person,b_person,events,weight,last_at)
      with p as (
        select a.listing_id,a.person_id::text as node,true as person,a.checked_in_at is not null as checked from campus_attendance a
          where a.hidden_at is null and a.status in ('going','hosting')
        union all
        select g.listing_id,coalesce(c.person_id::text,g.code),c.person_id is not null,false from campus_guest_code g left join campus_code_claim c on c.code=g.code
          where not exists(select 1 from campus_guest_refused r where r.code=g.code)
            and not exists(select 1 from campus_attendance h where h.listing_id=g.listing_id and h.person_id=c.person_id and h.hidden_at is not null)
      ),
      n as (select listing_id,node,bool_or(person) as person,bool_or(checked) as checked from p group by listing_id,node),
      s as (select n.listing_id,greatest(count(*),coalesce(max(l.guest_count),0),2) as size,max(l.starts_at) as starts_at
        from n join campus_listing l on l.id=n.listing_id where l.starts_at<=$1::timestamptz and l.cancelled_at is null group by n.listing_id)
      select x.node,y.node,bool_or(x.person),bool_or(y.person),count(*)::int,
        sum((1/log(2::numeric,(2+s.size)::numeric)) * (case when x.checked and y.checked then 2 else 1 end) * power(0.5::numeric,(greatest(0,extract(epoch from ($1::timestamptz-s.starts_at)))/86400/180)::numeric))::real,
        max(s.starts_at)
      from n x join n y on y.listing_id=x.listing_id and x.node<y.node join s on s.listing_id=x.listing_id
      group by x.node,y.node`, [now.toISOString()]);
  });
}

/** The members a person is tied to above the bar, strongest first. Ties with codes are never returned. */
export async function knownByTies(q: Q, personId: string): Promise<Map<string, number>> {
  if (!await agentReady(q)) return new Map();
  const { rows } = await q.query<{ id: string; weight: number }>(`select case when a=$1 then b else a end as id,weight from campus_tie
    where ((a=$1 and b_person) or (b=$1 and a_person)) and weight>=$2 order by weight desc`, [personId, KNOWN_TIE]);
  return new Map(rows.map(row => [row.id, row.weight]));
}

// ---- What the panel shows (design D11) ----

export type GoingRow = { id: string; title: string; startsAt: string; endsAt: string | null; host: string | null; place: string | null; link: string | null; source: string | null;
  campusId: string; status: Status; checkedIn: boolean; guests: number | null };
/** The person's own events from services this week: going, hosting or waitlisted, not hidden. */
export async function ownWeek(q: Q, personId: string, now: Date, days = 7): Promise<GoingRow[]> {
  if (!await agentReady(q)) return [];
  const { rows } = await q.query<GoingRow>(`select l.id,l.title,l.starts_at as "startsAt",l.ends_at as "endsAt",l.host_name as host,coalesce(p.name,l.place_text) as place,
      (select e.link from campus_event_link e where e.listing_id=l.id order by e.at limit 1) as link,a.service as source,l.campus_id as "campusId",a.status,a.checked_in_at is not null as "checkedIn",l.guest_count as guests
    from campus_attendance a join campus_listing l on l.id=a.listing_id left join campus_place p on p.id=l.place_id
    where a.person_id=$1 and a.hidden_at is null and a.status in ('going','hosting','waitlist') and l.cancelled_at is null
      and coalesce(l.ends_at,l.starts_at+interval '2 hours')>$2::timestamptz-interval '1 day' and l.starts_at<$3::timestamptz
    order by l.starts_at,l.title limit 100`, [personId, now.toISOString(), new Date(now.getTime() + days * 86400000).toISOString()]);
  return rows;
}
/** The members going to these events from services (not hidden), by event: their own status, or their joined code on a guest list. */
export async function membersGoing(q: Q, listingIds: readonly string[]): Promise<Map<string, string[]>> {
  if (!listingIds.length || !await agentReady(q)) return new Map();
  const { rows } = await q.query<{ listing: string; people: string[] }>(`select listing,array_agg(distinct person) as people from (
      select a.listing_id as listing,a.person_id::text as person from campus_attendance a where a.listing_id=any($1::uuid[]) and a.hidden_at is null and a.status in ('going','hosting')
      union select g.listing_id,c.person_id::text from campus_guest_code g join campus_code_claim c on c.code=g.code where g.listing_id=any($1::uuid[])
        and not exists(select 1 from campus_attendance h where h.listing_id=g.listing_id and h.person_id=c.person_id and h.hidden_at is not null)
    ) x group by listing`, [listingIds]);
  return new Map(rows.map(row => [row.listing, row.people]));
}
/**
 * Events from services this person may see (design D6): this week, on their campuses, not hidden, with a member going whom
 * they know (`known`), or that they are going to themselves.
 */
export async function serviceEventsSeen(q: Q, personId: string, campusIds: readonly string[], known: ReadonlySet<string>, now: Date): Promise<string[]> {
  if (!await agentReady(q) || !campusIds.length) return [];
  const { rows } = await q.query<{ id: string }>(`select l.id from campus_listing l where l.origin='service' and l.campus_id=any($1::uuid[]) and l.hidden_at is null and l.cancelled_at is null
      and coalesce(l.ends_at,l.starts_at+interval '2 hours')>$2::timestamptz and l.starts_at<$3::timestamptz limit 300`, [campusIds, now.toISOString(), new Date(now.getTime() + 7 * 86400000).toISOString()]);
  const going = await membersGoing(q, rows.map(row => row.id));
  return rows.filter(row => (going.get(row.id) ?? []).some(id => id === personId || known.has(id))).map(row => row.id);
}
