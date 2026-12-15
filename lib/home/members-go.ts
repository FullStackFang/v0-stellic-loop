import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { agentReady } from '../campus/agent';
import { knownTo } from '../campus/knows';
import { intentsReady } from '../campus/want-plans';
import { canAccessLoop, type Principal } from '../emba/access';
import { posts } from '../emba/team-core';
import { FLOOR, type Scope } from './home';
import { logged } from '@/lib/errors/logged';

// Where a group's members go (public/demo/mockups-organizer-optics.html, A): on the group's Home, for its owners and
// organizers only. The events in the next 30 days the group's members are going to or interested in, from Luma and the
// like (read by the extension after each member's consent), from Go with, and from outings in Loopd; then the topics
// and hosts across them. Counts only, never a name or a face, and no row that counts fewer than FLOOR members. An event
// that came only from someone's Luma is counted only when the organizer could see it themself (design D6): they are
// going, or they know someone who is.

export const DAYS = 30, MOST = { events: 12, topics: 8, hosts: 5 } as const;
export type GoEvent = { id: string; title: string; startsAt: string; tz: string; place: string | null; source: string; going: number; interested: number };
export type MembersGo = { members: number; reading: number; events: GoEvent[]; topics: { tag: string; members: number }[]; hosts: { name: string; source: string; events: number; members: number }[] };

const scopeSchema = z.strictObject({ orgId: z.uuid(), loopId: z.uuid() });
const SERVICE: Record<string, string> = { luma: 'Luma', posh: 'Posh', eventbrite: 'Eventbrite', campusgroups: 'CampusGroups' };

type Row = { id: string; title: string; startsAt: string; tz: string; place: string | null; origin: string; feedSource: string | null; service: string | null; host: string | null; tags: string[]; going: string[]; interested: string[] };

export async function membersGo(db: Db, principal: Principal, input: unknown, now: Date = new Date()): Promise<MembersGo | null> {
  const scope: Scope = scopeSchema.parse(input);
  return db.tx(async q => {
    if (principal.clientId !== null || !await canAccessLoop(q, principal, scope.orgId, scope.loopId, 'manage')) return null;
    const at = [scope.orgId, scope.loopId];
    const { rows: people } = await q.query<{ id: string }>(`select m.person_id::text as id from emba_membership m where m.org_id=$1 and m.revoked_at is null and ${posts('m.person_id')}`, at);
    const ids = people.map(row => row.id), agent = await agentReady(q);
    const reading = agent && ids.length ? (await q.query<{ n: number }>('select count(*)::int as n from campus_consent where person_id=any($1::uuid[]) and withdrawn_at is null', [ids])).rows[0].n : 0;
    const empty: MembersGo = { members: ids.length, reading, events: [], topics: [], hosts: [] };
    if (ids.length < FLOOR) return empty;
    const rows = await eventsOf(q, ids, now, agent, await intentsReady(q).catch(logged('lib/home/members-go: intentsReady', false)));
    // An event that came only from a service is the organizer's to see only as it is anyone's (design D6).
    const known = rows.some(row => row.origin === 'service') ? await knownTo(q, principal.personId) : new Map<string, string>();
    const visible = rows.filter(row => row.origin !== 'service' || row.going.some(id => id === principal.personId || known.has(id)));
    const shown = visible.map(row => ({ row, going: new Set(row.going), interested: new Set(row.interested.filter(id => !row.going.includes(id))) }))
      .filter(each => each.going.size + each.interested.size >= FLOOR);
    const events = shown.sort((a, b) => b.going.size + b.interested.size - (a.going.size + a.interested.size) || a.row.startsAt.localeCompare(b.row.startsAt)).slice(0, MOST.events)
      .map(({ row, going, interested }) => ({ id: row.id, title: row.title, startsAt: row.startsAt, tz: row.tz, place: row.place, source: sourceOf(row), going: going.size, interested: interested.size }));
    // Topics and hosts across every event members go to that the organizer could see, each counting distinct members.
    const byKey = (key: (row: Row) => string[]) => {
      const found = new Map<string, { people: Set<string>; events: Set<string>; source: string }>();
      for (const row of visible) for (const name of key(row)) {
        const entry = found.get(name) ?? { people: new Set(), events: new Set(), source: sourceOf(row) };
        for (const id of [...row.going, ...row.interested]) entry.people.add(id);
        entry.events.add(row.id); found.set(name, entry);
      }
      return [...found].filter(([, entry]) => entry.people.size >= FLOOR).sort(([a, x], [b, y]) => y.people.size - x.people.size || a.localeCompare(b));
    };
    const topics = byKey(row => [...new Set(row.tags)]).slice(0, MOST.topics).map(([tag, entry]) => ({ tag, members: entry.people.size }));
    const hosts = byKey(row => row.host ? [row.host] : []).slice(0, MOST.hosts).map(([name, entry]) => ({ name, source: entry.source, events: entry.events.size, members: entry.people.size }));
    return { ...empty, events, topics, hosts };
  });
}

const sourceOf = (row: Row) => row.service ? SERVICE[row.service] ?? 'Luma' : row.feedSource || 'Loopd';

/** Every event in the next DAYS days with members of the group going or interested, and which members, by how. */
async function eventsOf(q: Q, ids: string[], now: Date, agent: boolean, intents: boolean): Promise<Row[]> {
  const parts = [
    // In an outing for it: going.
    `select o.listing_id as id,o.person_id::text as person,'going' as how from campus_outing_member o where o.person_id=any($1::uuid[])`,
  ];
  if (agent) parts.push(`select a.listing_id,a.person_id::text,case when a.status in ('going','hosting') then 'going' else 'interested' end from campus_attendance a
    join campus_consent c on c.person_id=a.person_id and c.withdrawn_at is null
    where a.person_id=any($1::uuid[]) and a.hidden_at is null and a.status in ('going','hosting','interested','waitlist')`);
  // Pressed Go with on it (would go once enough do): interested.
  if (intents) parts.push(`select i.from_listing,a.person_id::text,'interested' from campus_intent i join campus_intent_plan ip on ip.intent_id=i.id and ip.listing_id=i.from_listing
    join campus_plan_answer a on a.plan_id=ip.id and a.answer='can' join campus_intent_member m on m.intent_id=i.id and m.person_id=a.person_id and m.left_at is null
    where a.person_id=any($1::uuid[])`);
  const { rows } = await q.query<Row>(`with who as (${parts.join(' union ')})
    select l.id,l.title,l.starts_at as "startsAt",c.tz,coalesce(p.name,l.place_text) as place,l.origin,f.source as "feedSource",
      (select e.service from campus_event_link e where e.listing_id=l.id order by e.at limit 1) as service,l.host_name as host,
      -- Its tags: those typed on it, and those its reading gave a feed event.
      coalesce((select array_agg(distinct tag) from (select coalesce(sl.slug,t.slug) as tag from campus_listing_tag lt join campus_tag t on t.id=lt.tag_id left join campus_tag sl on sl.id=t.same_as
        where lt.listing_id=l.id and coalesce(t.kind,'other')<>'place' union select unnest(r.tags) from campus_listing_reading r where r.listing_id=l.id) x),'{}') as tags,
      coalesce(array_agg(distinct w.person) filter (where w.how='going'),'{}') as going,
      coalesce(array_agg(distinct w.person) filter (where w.how='interested'),'{}') as interested
    from who w join campus_listing l on l.id=w.id join campus c on c.id=l.campus_id left join campus_place p on p.id=l.place_id left join campus_feed f on f.id=l.feed_id
    where l.cancelled_at is null and l.hidden_at is null and l.starts_at>=$2::timestamptz and l.starts_at<$3::timestamptz
    group by l.id,c.tz,p.name,f.source limit 500`, [ids, now.toISOString(), new Date(now.getTime() + DAYS * 86400000).toISOString()]);
  return rows;
}
