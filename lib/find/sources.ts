import { z } from 'zod';
import type { Db, Q } from '../db';
import { there } from '../campus/there';
import { guardedFetch, type GuardDeps } from '../guarded-fetch';
import { CITIES, CITY_IDS, lumaFeed, type City } from './cities';
import { readIcs, readLuma, type FindItem } from './read';

// The sources of Loopd Find (openspec loopd-find, spec find-sources): feeds the admin added, each read into Find's own
// events. Nothing here touches a campus's feeds or events.

export const KINDS = { ics: 'Calendar file', tribe: 'Events plugin', localist: 'Cornell calendar system', luma: 'Luma, by city', campusgroups: 'CampusGroups feed', parks: 'NYC Parks file' } as const;
export const TIERS = { city: 'City', institution: 'Institution', organization: 'Organization' } as const;
export const BOROUGHS = ['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'] as const;
/** The kinds with a reader. The others are added with theirs. */
const READERS: Partial<Record<keyof typeof KINDS, { accept: string; read: (text: string, tz: string) => FindItem[] }>> = { ics: { accept: 'text/calendar', read: readIcs }, luma: { accept: 'text/calendar', read: readLuma } };
export const READABLE = (Object.keys(KINDS) as (keyof typeof KINDS)[]).filter(kind => READERS[kind]);
/** What Luma's terms said on 2026-12-23. */
const LUMA_TERMS = 'Luma offers this calendar file. Its terms ask for written permission before its events are shown publicly, and do not let its pictures be reused.';
/** Sites whose terms forbid automated collecting (design D2). */
const CLOSED = /(^|\.)(partiful\.com|eventbrite\.(com|co|net|[a-z]{2})(\.[a-z]{2})?)\.?$/i;
/** How far ahead an event is kept. */
const AHEAD = 60 * 86400000;

/** Whether the migration (20261229100000_find_sources.sql) has been run. */
export const findReady = (q: Q) => there(q, 'find_source', "select to_regclass('find_event_source') is not null as ok");

const input = z.preprocess(
  // Luma has one address per city, so only the city is asked for.
  given => { const it = given as { kind?: string; city?: string }; return it.kind === 'luma' && it.city && it.city in CITIES ? { ...it, url: lumaFeed(it.city as City), terms: LUMA_TERMS } : given; }, z.object({
  name: z.string().trim().min(1).max(80), kind: z.enum(READABLE as [keyof typeof KINDS, ...(keyof typeof KINDS)[]]),
  // webcal: is how calendar apps write the same https address.
  url: z.string().trim().transform(url => url.replace(/^webcal:/i, 'https:')).pipe(z.url({ protocol: /^https$/ }).max(2000)),
  city: z.enum(CITY_IDS as [City, ...City[]]), terms: z.string().trim().min(1).max(1000),
  audience: z.string().trim().regex(/^[a-z0-9-]{1,64}$/).default('public'), tier: z.enum(Object.keys(TIERS) as [keyof typeof TIERS, ...(keyof typeof TIERS)[]]), borough: z.enum(BOROUGHS).optional(),
}).refine(it => it.city !== 'new-york' || it.borough, { path: ['borough'] }));
export type SourceInput = { name: string; kind: keyof typeof KINDS; city: City; tier: keyof typeof TIERS; /** Not asked for with Luma. */ url?: string; terms?: string; audience?: string; /** New York only. */ borough?: string };
export type Source = { id: string; name: string; kind: keyof typeof KINDS; url: string; audience: string; tier: keyof typeof TIERS; city: City; borough: string | null; terms: string; /** Its site agreed in writing to public use. */ publicOk: boolean; on: boolean; lastReadAt: string | null; lastOk: boolean | null; lastResult: string | null; /** Events still to come, and how many of them have a picture. */ upcoming: number; pictures: number };

export async function addSource(q: Q, given: SourceInput): Promise<{ id: string }> {
  const parsed = input.safeParse(given);
  if (!parsed.success) throw new Error(`Check the ${String(parsed.error.issues[0]?.path[0] ?? 'form')}`);
  const { name, kind, url, city, terms, audience, tier } = parsed.data, borough = city === 'new-york' ? parsed.data.borough : null;
  if (CLOSED.test(new URL(url).hostname)) throw new Error('This site does not allow it. Add single events instead.');
  const { rows: [row] } = await q.query<{ id: string }>('insert into find_source(name,kind,url,audience,tier,borough,city,terms_note) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(url) do nothing returning id', [name, kind, url, audience, tier, borough, city, terms]);
  if (!row) throw new Error('That address is already a source');
  return row;
}
export async function setSourceOn(q: Q, id: string, on: boolean): Promise<void> {
  await q.query('update find_source set is_on=$2 where id=$1', [id, on]);
}

export async function findSources(q: Q, now = new Date()): Promise<Source[]> {
  const { rows } = await q.query<Source>(`select s.id,s.name,s.kind,s.url,s.audience,s.tier,s.city,s.borough,s.terms_note as terms,s.public_ok_at is not null as "publicOk",s.is_on as "on",s.last_read_at as "lastReadAt",s.last_ok as "lastOk",s.last_result as "lastResult",
      count(e.id)::int as upcoming,count(e.picture_url)::int as pictures
    from find_source s left join find_event_source f on f.source_id=s.id
      left join find_event e on e.id=f.event_id and e.cancelled_at is null and e.gone_at is null and coalesce(e.ends_at,e.starts_at)>=$1::timestamptz
    group by s.id order by s.created_at,s.id`, [now.toISOString()]);
  return rows;
}

/** Who is asking: Loopd, and where to write when CONTACT_EMAIL names an address. */
const agent = () => `Mozilla/5.0 (compatible; LoopdFind/1.0${process.env.CONTACT_EMAIL ? `; ${process.env.CONTACT_EMAIL}` : ''})`;

/**
 * Reads every source that is on, or the one named. One that fails keeps its events, has the failure recorded on it, and
 * does not stop the others.
 */
export async function readSources(db: Db, options: GuardDeps & { now?: Date; sourceId?: string } = {}): Promise<{ sources: number; failed: number }> {
  const { now = new Date(), sourceId, ...deps } = options;
  const { rows } = await db.query<{ id: string; kind: keyof typeof KINDS; url: string; city: City }>(`select id,kind,url,city from find_source where ${sourceId ? 'id=$1' : 'is_on'} order by created_at,id`, sourceId ? [sourceId] : []);
  let failed = 0;
  for (const source of rows) {
    let ok = false, result = 'The source could not be read';
    try {
      const reader = READERS[source.kind], got = reader ? await guardedFetch(source.url, { mode: 'feed' }, { ...deps, accept: reader.accept, agent: agent() }) : null;
      if (got && !got.ok) result = got.reason === 'gone' ? 'Nothing is at that address any more' : got.reason === 'refused' ? 'That address cannot be read' : 'The site did not answer properly';
      if (reader && got?.ok) {
        const items = parsed(text => reader.read(text, CITIES[source.city].tz), got.text);
        if (!items) result = 'What came back is not this kind of feed';
        else { const kept = await db.tx(q => keep(q, source, items, now)); ok = true; result = `Read ${items.length}, kept ${kept}`; }
      }
    } catch (error) { console.error('find source', source.id, error); }
    if (!ok) failed++;
    await db.query('update find_source set last_read_at=$2,last_ok=$3,last_result=$4 where id=$1', [source.id, now.toISOString(), ok, result]);
  }
  return { sources: rows.length, failed };
}
const parsed = (read: (text: string) => FindItem[], text: string) => { try { return read(text); } catch { return null; } };

/** Stores what a read brought: a known item updates its event, a new one is taken when it is still to come and inside the window. */
async function keep(q: Q, { id: sourceId, city }: { id: string; city: City }, items: FindItem[], now: Date): Promise<number> {
  // The daily read and "Read now" on the same source go one after the other.
  await q.query('select id from find_source where id=$1 for update', [sourceId]);
  const { rows } = await q.query<{ item: string; event: string }>('select item_id as item,event_id as event from find_event_source where source_id=$1', [sourceId]);
  const known = new Map(rows.map(row => [row.item, row.event])), seen = new Set<string>(), at = now.toISOString();
  for (const item of items) {
    if (seen.has(item.id) || Date.parse(item.endsAt ?? item.startsAt) < now.getTime() || Date.parse(item.startsAt) > now.getTime() + AHEAD) continue;
    seen.add(item.id);
    const values = [item.title, item.startsAt, item.endsAt, item.allDay, item.place, item.address, item.lat, item.lon, item.about, item.host, item.url, item.picture, item.cancelled ? at : null, at], id = known.get(item.id);
    if (id) await q.query(`update find_event set title=$1,starts_at=$2,ends_at=$3,all_day=$4,place=$5,address=$6,lat=$7,lon=$8,about=$9,host_name=$10,url=$11,picture_url=$12,
      cancelled_at=case when $13::timestamptz is null then null else coalesce(cancelled_at,$13::timestamptz) end,last_seen_at=$14,gone_at=null where id=$15`, [...values, id]);
    else await q.query(`with made as (insert into find_event(title,starts_at,ends_at,all_day,place,address,lat,lon,about,host_name,url,picture_url,cancelled_at,first_seen_at,last_seen_at,city)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14,$17) returning id) insert into find_event_source(source_id,item_id,event_id,url) select $15,$16,id,$11 from made`, [...values, sourceId, item.id, city]);
  }
  return seen.size;
}
