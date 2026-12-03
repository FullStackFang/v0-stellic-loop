import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { canAccessLoop, type Principal } from '../emba/access';
import { CampusError } from './errors';
import { knownTo, timesOut } from './knows';
import type { Campus } from './listings';
import { campusOf, firstNames } from './people';
import { fit, meant, type Findable } from './search';
import { there } from './there';
import { dayLabel, timeLabel } from './time';
import { goodFor, tagRow } from './words';

// Find my groups (openspec campus-find-my-groups). A person's own assistant reads their calendar and mail and hands Loopd
// a few short phrases (design D1); Loopd matches them, with words and no model, against the groups listed on the
// person's campus (D3, D4). Only listed groups are ever returned, counted or hinted at. Ranking is silent: no score and
// no reason leaves this file.

export const PHRASES = { most: 15, length: 40 } as const;
export const MOST_GROUPS = 6;
export const MOST_WANTS = 2;

/** Whether the find-my-groups migration (20261130120000) has been run. Until it has, nothing here is read or written (D11). */
export const findReady = (q: Q) => there(q, 'campus_find_groups',
  "select to_regclass('campus_group_listing') is not null and to_regclass('campus_person_interest') is not null and exists(select 1 from information_schema.columns where table_name='campus_tap' and column_name='phrases') as ok");
/** Whether intents (openspec campus-intents) are there. Until they are, no "wants" row is returned. */
const intentsReady = (q: Q) => there(q, 'campus_intents', "select to_regclass('campus_intent') is not null and to_regclass('campus_intent_member') is not null as ok");

/** 1 to 15 phrases, each at most 40 letters, digits and spaces. Anything else is refused whole (the spec: "Only short phrases"). */
const phraseList = z.array(z.string().max(PHRASES.length).regex(/^[A-Za-z0-9 ]*$/).transform(each => each.trim().replace(/\s+/g, ' ')).refine(each => each.length > 0)).min(1).max(PHRASES.most);
/** The phrases as given, cleaned and each once, or null for anything outside the shape. */
export function readPhrases(raw: unknown): string[] | null {
  const read = phraseList.safeParse(raw);
  if (!read.success) return null;
  const seen = new Set<string>();
  return read.data.filter(each => { const key = each.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; });
}
/** What was pasted on /c/find, as phrases: split at commas, semicolons and new lines. Shape is checked by readPhrases. */
export const splitPasted = (text: string) => text.split(/[,;\n\r]+/).map(each => each.trim()).filter(Boolean);

/** A group's words: what its name and line give through the good-for table, the line's own words, and the same-word rows. */
export function groupWords(name: string, about: string): string[] {
  const own = meant(`${name} ${about}`);
  return [...new Set([...goodFor(name, about, null), ...meant(about), ...own.filter(word => tagRow(word).activity).map(word => tagRow(word).key)])];
}
/** A phrase with the same-word row of each of its words, so "climbing" also reads as "climb" (and finds "bouldering"). */
const widened = (phrase: string) => [...new Set([...meant(phrase), ...meant(phrase).filter(word => tagRow(word).activity).map(word => tagRow(word).key)])].join(' ');
/** How well something fits all the phrases together: `fit` summed over them. */
export const fitAll = (item: Findable, phrases: readonly string[]) => phrases.reduce((sum, phrase) => sum + fit(item, widened(phrase)), 0);
const findable = (id: string, name: string, words: string[]): Findable => ({ id, title: name, host: null, place: null, source: null, words, pull: 0 });

// ---- Listing (D3) ----

const lineSchema = z.string().trim().min(1).max(120).regex(/^[^\p{C}\p{Zl}\p{Zp}]+$/u);
const scopeSchema = z.strictObject({ orgId: z.uuid(), loopId: z.uuid() });
export type Listed = { campus: string; about: string } | null;
/** A group's name, or null when its address is retired. */
export const nameOf = async (q: Q, orgId: string, loopId: string) => (await q.query<{ name: string }>(`select coalesce(l.name,o.name) as name from emba_loop l join emba_organization o on o.id=l.org_id
  join emba_group_address a on a.org_id=l.org_id and a.loop_id=l.id and a.retired_at is null where l.org_id=$1 and l.id=$2`, [orgId, loopId])).rows[0]?.name ?? null;
/** Owners and organizers only, through their own sign-in, and only someone with a campus: the group is listed there. */
async function lister(db: Db, principal: Principal, scope: { orgId: string; loopId: string }): Promise<Campus> {
  if (principal.clientId !== null || !await canAccessLoop(db, principal, scope.orgId, scope.loopId, 'manage')) throw new CampusError('Only an owner or organizer of this group can list it.');
  const campus = await campusOf(db, principal);
  if (!campus) throw new CampusError('Listing a group needs a school email.');
  return campus;
}
/** Lists the group on the lister's own campus with one line of what it is for, or changes the line. */
export async function listGroup(db: Db, principal: Principal, input: unknown): Promise<void> {
  const { about, ...scope } = scopeSchema.extend({ about: lineSchema }).parse(input);
  const campus = await lister(db, principal, scope), name = await nameOf(db, scope.orgId, scope.loopId);
  if (!name) throw new CampusError('That group is not there any more.');
  await db.query(`insert into campus_group_listing(org_id,loop_id,campus_id,about,words,listed_by) values($1,$2,$3,$4,$5,$6)
    on conflict(org_id,loop_id) do update set campus_id=excluded.campus_id,about=excluded.about,words=excluded.words,listed_by=excluded.listed_by,listed_at=now()`,
  [scope.orgId, scope.loopId, campus.id, about, groupWords(name, about), principal.personId]);
}
export async function unlistGroup(db: Db, principal: Principal, input: unknown): Promise<void> {
  const scope = scopeSchema.parse(input);
  if (principal.clientId !== null || !await canAccessLoop(db, principal, scope.orgId, scope.loopId, 'manage')) throw new CampusError('Only an owner or organizer of this group can unlist it.');
  await db.query('delete from campus_group_listing where org_id=$1 and loop_id=$2', [scope.orgId, scope.loopId]);
}
/** Where the group is listed and with what line, or null. */
export async function groupListing(q: Q, scope: { orgId: string; loopId: string }): Promise<Listed> {
  const { rows: [row] } = await q.query<{ campus: string; about: string }>('select c.name as campus,g.about from campus_group_listing g join campus c on c.id=g.campus_id where g.org_id=$1 and g.loop_id=$2', [scope.orgId, scope.loopId]);
  return row ?? null;
}

// ---- Matching (D4, D5) ----

export type GroupFound = {
  orgId: string; loopId: string; name: string; members: number;
  next: { title: string; day: string; time: string; place: string | null } | null;
  /** First names of members the person knows, those they have been out with most first. Never anyone else. */
  known: string[];
  /** join: admits on sign-in; ask: asks first; in: already a member. */
  join: 'join' | 'ask' | 'in';
};
type Candidate = { orgId: string; loopId: string; name: string; words: string[]; mode: 'admit' | 'ask_first' | null; isIn: boolean; memberIds: string[] };

/**
 * Up to six listed groups on the campus that fit the phrases, best first, and the phrases no listed group fits (for the
 * wants row). A group whose join link is off is shown only to its members: nobody else has a step to take.
 */
export async function groupsFound(q: Q, personId: string, campus: Pick<Campus, 'id' | 'tz'>, phrases: readonly string[], now: Date = new Date()): Promise<{ groups: GroupFound[]; unmatched: string[] }> {
  const { rows } = await q.query<Candidate>(`select g.org_id as "orgId",g.loop_id as "loopId",coalesce(l.name,o.name) as name,g.words,k.join_mode as mode,
      exists(with recursive up as (select id,parent_id from emba_loop where org_id=g.org_id and id=g.loop_id
        union all select x.id,x.parent_id from emba_loop x join up on x.id=up.parent_id where x.org_id=g.org_id)
        select 1 from up join emba_role r on r.org_id=g.org_id and r.loop_id=up.id and r.person_id=$2 and r.revoked_at is null) as "isIn",
      coalesce((select array_agg(r.person_id) from emba_role r join emba_membership m on m.org_id=r.org_id and m.person_id=r.person_id and m.revoked_at is null
        where r.org_id=g.org_id and r.loop_id=g.loop_id and r.revoked_at is null and r.role<>'follower'),'{}') as "memberIds"
    from campus_group_listing g join emba_loop l on l.org_id=g.org_id and l.id=g.loop_id join emba_organization o on o.id=g.org_id
    join emba_group_address a on a.org_id=g.org_id and a.loop_id=g.loop_id and a.retired_at is null
    left join emba_group_request_link k on k.org_id=g.org_id and k.loop_id=g.loop_id and k.disabled_at is null
    where g.campus_id=$1`, [campus.id, personId]);
  const known = await knownTo(q, personId), times = await timesOut(q, personId), open = rows.filter(row => row.isIn || row.mode);
  const unmatched = phrases.filter(phrase => !open.some(row => fitAll(findable(row.loopId, row.name, row.words), [phrase]) > 0));
  const scored = open.map(row => {
    const fits = fitAll(findable(row.loopId, row.name, row.words), phrases), friends = row.memberIds.filter(id => id !== personId && known.has(id));
    return { row, fits, friends, score: fits + friends.length };
  }).filter(each => each.fits > 0).sort((a, b) => b.score - a.score || a.row.name.localeCompare(b.row.name)).slice(0, MOST_GROUPS);
  if (!scored.length) return { groups: [], unmatched };
  const names = await firstNames(q, scored.flatMap(each => each.friends));
  const { rows: events } = await q.query<{ loopId: string; title: string; startsAt: string; place: string | null }>(`select distinct on (loop_id) loop_id as "loopId",name as title,starts_at as "startsAt",place
    from emba_team_event where loop_id=any($1::uuid[]) and archived_at is null and starts_at>$2::timestamptz order by loop_id,starts_at`, [scored.map(each => each.row.loopId), now.toISOString()]);
  return { unmatched, groups: scored.map(({ row, friends }): GroupFound => {
    const next = events.find(event => event.loopId === row.loopId);
    return { orgId: row.orgId, loopId: row.loopId, name: row.name, members: row.memberIds.length,
      next: next ? { title: next.title, day: dayLabel(campus.tz, next.startsAt, now), time: timeLabel(campus.tz, next.startsAt), place: next.place } : null,
      known: [...friends].sort((a, b) => (times.get(b) ?? 0) - (times.get(a) ?? 0)).map(id => names.get(id)?.first ?? 'Someone'),
      join: row.isIn ? 'in' : row.mode === 'admit' ? 'join' : 'ask' };
  }) };
}

/** The one event that fits the phrases best (D6a), or null when none fits at all. */
export function bestEvent<T extends Findable>(items: readonly T[], phrases: readonly string[]): T | null {
  let best: T | null = null, top = 0;
  for (const item of items) { const score = fitAll(item, phrases); if (score > top) { best = item; top = score; } }
  return best;
}

export type Want = { title: string; count: number };
/**
 * Wants nobody has started (D6b): up to two open intents on the campus that fit a phrase no group fitted, with how many
 * want each. Before intents exist, none.
 */
export async function wantsFound(q: Q, campusId: string, left: readonly string[]): Promise<Want[]> {
  if (!left.length || !await intentsReady(q)) return [];
  const { rows } = await q.query<{ id: string; title: string; words: string[]; count: number }>(`select i.id,i.title,coalesce(i.words,'{}') as words,(select count(*)::int from campus_intent_member m where m.intent_id=i.id and m.left_at is null) as count
    from campus_intent i where i.campus_id=$1 and i.closed_at is null and i.org_id is null`, [campusId]);
  return rows.map(row => ({ row, fits: fitAll(findable(row.id, row.title, row.words), left) })).filter(each => each.fits > 0)
    .sort((a, b) => b.fits - a.fits || b.row.count - a.row.count).slice(0, MOST_WANTS).map(({ row }) => ({ title: row.title, count: row.count }));
}

// ---- Keeping (D8) ----

/** Replaces what the person kept with these phrases. Only the person's press of Keep calls this. */
export async function keepPhrases(q: Q, personId: string, phrases: readonly string[]): Promise<void> {
  await q.query('delete from campus_person_interest where person_id=$1', [personId]);
  if (phrases.length) await q.query('insert into campus_person_interest(person_id,phrase) select $1,unnest($2::text[]) on conflict do nothing', [personId, phrases]);
}
export async function keptPhrases(q: Q, personId: string): Promise<string[]> {
  if (!await findReady(q)) return [];
  return (await q.query<{ phrase: string }>('select phrase from campus_person_interest where person_id=$1 order by kept_at,phrase', [personId])).rows.map(row => row.phrase);
}
export const clearPhrases = (q: Q, personId: string) => q.query('delete from campus_person_interest where person_id=$1', [personId]).then(() => undefined);
