import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { there } from '../campus/there';
import { intentsReady } from '../campus/want-plans';
import { dollars, duesList, duesReady } from '../dues/dues';
import { canAccessLoop, type Principal } from '../emba/access';
import { FLOOR as SHARED_FLOOR, floorRows } from '../people/floor';
import { listAsks } from '../emba/team-asks';
import { posts } from '../emba/team-core';
import { openIdea } from '../emba/team-events';

// A group's Home (openspec organizer-home): the one page its owners and organizers open. Four numbers, the short list
// of what only they can do now, what members want, and the setup steps. Every number is counted from the group's own
// rows. Everything here is for an owner or organizer through their own sign-in: anyone else, and any assistant, gets
// null. A part whose table is not there yet (dues, kept phrases, the campus listing, tools) is left out, never an error.

export type Scope = { orgId: string; loopId: string };
const scopeSchema = z.strictObject({ orgId: z.uuid(), loopId: z.uuid() });

/** A count about what members chose to keep is shown only at this many members, so no row describes one person (design D4). */
export const FLOOR = SHARED_FLOOR;
export const MOST = { needs: 5, wants: 5 } as const;
/** An event this near is looked at for being short of its number, and an ask this near to closing for being half answered (design D3). */
const NEAR = { eventDays: 7, askHours: 48, remindDays: 3 } as const;
/** The group's usual number is the average of who was in on its last events, once it has had this many. */
const USUAL = { events: 8, least: 3 } as const;

const phrasesReady = (q: Q) => there(q, 'campus_person_interest', "select to_regclass('campus_person_interest') is not null as ok");
const listingReady = (q: Q) => there(q, 'campus_group_listing', "select to_regclass('campus_group_listing') is not null as ok");
const toolsReady = (q: Q) => there(q, 'group_tool', "select to_regclass('group_tool') is not null as ok");

/** Owners and organizers only, through their own sign-in. */
const runs = async (q: Q, principal: Principal, scope: Scope) => principal.clientId === null && await canAccessLoop(q, principal, scope.orgId, scope.loopId, 'manage');
/** The group's dues as its organizers see them, or null when it has none, the tables are not there, or the caller is not an organizer. */
export async function duesNow(db: Db, principal: Principal, scope: Scope) {
  if (!await duesReady(db)) return null;
  const list = await duesList(db, principal, scope);
  return list?.dues ? { ...list, dues: list.dues } : null;
}
const TIMEZONE = "coalesce((select s.timezone from emba_team_state s where s.org_id=$1 and s.loop_id=$2),'UTC')";
/** SQL: how many current members are in on event `e`. */
const going = `(select count(*) from emba_event_interest i where i.event_id=e.id and ${posts('i.person_id')})::int`;

// ---- The four numbers (design D2) ----

export type HomeNumbers = {
  /** The next event with a start ahead of now, and how many members are in on it. Null when none is planned. */
  next: { title: string; going: number; /** "Tuesday" within six days, else "Dec 12". */ day: string; time: string } | null;
  /** Members (followers are not counted), and how many joined in the last 30 days. */
  members: { count: number; joined: number };
  /** Null when the group has no dues, or the dues tables are not there. */
  dues: { round: string; total: string; paid: number; of: number } | null;
  /** Calendar weeks in a row, ending with this week or last, with an event two or more members were in on; and how many of last week's people had also come the week before. */
  weeks: { running: number; lastWeek: number; cameBack: number };
};

/** How many weeks in a row the group met, given how many weeks ago each meeting was (0 is this week). The run ends with this week or last. */
export function streak(weeksAgo: readonly number[]): number {
  const metIn = new Set(weeksAgo);
  let running = 0;
  for (let week = metIn.has(0) ? 0 : 1; metIn.has(week); week++) running++;
  return running;
}

/** `read` is the group's dues already being read (duesNow), for a page that asks for the numbers and the needs together; left out, they are read here. */
export async function homeNumbers(db: Db, principal: Principal, input: unknown, read?: ReturnType<typeof duesNow>): Promise<HomeNumbers | null> {
  const scope = scopeSchema.parse(input), dues = await (read ?? duesNow(db, principal, scope));
  return db.tx(async q => {
    if (!await runs(q, principal, scope)) return null;
    const at = [scope.orgId, scope.loopId];
    const { rows: [next] } = await q.query<{ title: string; going: number; day: string; time: string }>(`select e.name as title,${going} as going,to_char(z.loc,'FMHH12:MI AM') as time,
        case when z.loc::date-z.today<=6 then to_char(z.loc,'FMDay') else to_char(z.loc,'FMMon FMDD') end as day
      from emba_team_event e cross join lateral (select e.starts_at at time zone ${TIMEZONE} as loc,(clock_timestamp() at time zone ${TIMEZONE})::date as today) z
      where e.org_id=$1 and e.loop_id=$2 and e.archived_at is null and e.state in ('fixed','planned') and e.starts_at>clock_timestamp() order by e.starts_at,e.slug limit 1`, at);
    const { rows: [members] } = await q.query<{ count: number; joined: number }>(`select count(*)::int as count,count(*) filter(where m.joined_at>clock_timestamp()-interval '30 days')::int as joined
      from emba_membership m where m.org_id=$1 and m.revoked_at is null and ${posts('m.person_id')}`, at);
    // Each event the group has had with two or more members in on it: how many calendar weeks ago, and who.
    const { rows: met } = await q.query<{ ago: number; people: string[] }>(`select ((date_trunc('week',clock_timestamp() at time zone ${TIMEZONE})::date-date_trunc('week',e.starts_at at time zone ${TIMEZONE})::date)/7)::int as ago,array_agg(i.person_id::text) as people
      from emba_team_event e join emba_event_interest i on i.event_id=e.id and ${posts('i.person_id')}
      where e.org_id=$1 and e.loop_id=$2 and e.archived_at is null and e.state in ('fixed','planned') and e.starts_at<=clock_timestamp() and e.starts_at>clock_timestamp()-interval '2 years'
      group by e.id having count(*)>=2`, at);
    const cameIn = (week: number) => new Set(met.filter(event => event.ago === week).flatMap(event => event.people));
    const last = cameIn(1), before = cameIn(2);
    return { next: next ?? null, members, dues: dues && { round: dues.dues.round, total: dollars(dues.totalCents), paid: dues.paid, of: dues.of },
      weeks: { running: streak(met.map(event => event.ago)), lastWeek: last.size, cameBack: [...last].filter(id => before.has(id)).length } };
  });
}

// ---- Needs you (design D3) ----

export type Need =
  /** Members who say they sent the dues on Venmo. `name` is the first of them, by name. */
  | { kind: 'confirm'; count: number; personId: string; name: string; amount: string }
  /** Members who have not paid, when nobody was reminded in the last three days. `askedDaysAgo` is null when nobody ever was. */
  | { kind: 'remind'; count: number; askedDaysAgo: number | null }
  | { kind: 'join'; count: number }
  /** The soonest event within seven days with fewer in than it needs (an idea) or than the group usually gets. */
  | { kind: 'short'; title: string; day: string; going: number; of: number }
  /** The first open ask to close within 48 hours with under half answered. `path` is its page. */
  | { kind: 'ask'; question: string; answered: number; expected: number; path: string };

/** What only an owner or organizer can do now: one row a check at most, in a fixed order. `read` as for homeNumbers. */
export async function needsYou(db: Db, principal: Principal, input: unknown, read?: ReturnType<typeof duesNow>): Promise<Need[] | null> {
  const scope = scopeSchema.parse(input), dues = await (read ?? duesNow(db, principal, scope));
  const rest = await db.tx(async q => {
    if (!await runs(q, principal, scope)) return null;
    const at = [scope.orgId, scope.loopId], needs: Need[] = [];
    if (dues) {
      const said = dues.people.filter(person => person.state === 'said'), unpaid = dues.people.filter(person => person.state === 'none').length;
      if (said.length) needs.push({ kind: 'confirm', count: said.length, personId: said[0].personId, name: said[0].name, amount: dollars(dues.dues.cents) });
      const { rows: [asked] } = await q.query<{ days: number | null }>(`select floor(extract(epoch from clock_timestamp()-max(r.reminded_at))/86400)::int as days
        from group_dues_reminder r join group_dues d on d.id=r.dues_id where d.org_id=$1 and d.loop_id=$2 and d.ended_at is null`, at);
      if (unpaid && (asked.days === null || asked.days >= NEAR.remindDays)) needs.push({ kind: 'remind', count: unpaid, askedDaysAgo: asked.days });
    }
    const { rows: [asking] } = await q.query<{ n: number }>("select count(*)::int as n from emba_group_membership_request where org_id=$1 and loop_id=$2 and state='pending'", at);
    if (asking.n) needs.push({ kind: 'join', count: asking.n });
    // An idea is short of the number it needs. Any other event is short of what the group's last events drew, once there have been a few.
    const { rows: [short] } = await q.query<{ title: string; day: string; going: number; of: number }>(`with usual as (select round(avg(p.n))::int as n,count(*)::int as events from (
          select ${going} as n from emba_team_event e where e.org_id=$1 and e.loop_id=$2 and e.archived_at is null and e.state in ('fixed','planned') and e.starts_at<=clock_timestamp()
          order by e.starts_at desc limit ${USUAL.events}) p where p.n>0),
        ahead as (select e.name,e.slug,${going} as going,coalesce(e.starts_at,e.day::timestamp at time zone ${TIMEZONE}) as starts,e.starts_at is not null as dated,
            case when e.state='idea' then e.needed::int else (select u.n from usual u where u.events>=${USUAL.least}) end as of
          from emba_team_event e where e.org_id=$1 and e.loop_id=$2 and (${openIdea()} or (e.archived_at is null and e.state in ('fixed','planned'))) and (e.starts_at is not null or e.day is not null))
      select a.name as title,to_char(a.starts at time zone ${TIMEZONE},'FMDay') as day,a.going,a.of from ahead a
      where a.going<a.of and a.starts<=clock_timestamp()+interval '${NEAR.eventDays} days' and (case when a.dated then a.starts else a.starts+interval '1 day' end)>clock_timestamp()
      order by a.starts,a.slug limit 1`, at);
    if (short) needs.push({ kind: 'short', ...short });
    return needs;
  });
  if (!rest) return null;
  // Asks are read as the group's own pages read them, so "answered of expected" is the same number everywhere.
  const soon = Date.now() + NEAR.askHours * 3_600_000;
  const ask = (await listAsks(db, principal, scope)).open.items.find(each => Date.parse(each.closesAt) <= soon && each.answered * 2 < each.expected);
  if (ask) rest.push({ kind: 'ask', question: ask.question, answered: ask.answered, expected: ask.expected, path: new URL(ask.shareUrl).pathname });
  return rest.slice(0, MOST.needs);
}

// ---- What members want (design D4) ----

export type Want = { title: string; count: number };

/**
 * Up to five things the group's members want, most wanted first: its open ideas with how many are in, and the phrases
 * three or more of its members kept in Loopd. Counts only: no name, and nothing about a phrase fewer than three kept.
 */
export async function membersWant(db: Db, principal: Principal, input: unknown): Promise<Want[] | null> {
  const scope = scopeSchema.parse(input);
  return db.tx(async q => {
    if (!await runs(q, principal, scope)) return null;
    const at = [scope.orgId, scope.loopId];
    const { rows: ideas } = await q.query<Want>(`select e.name as title,${going} as count from emba_team_event e where e.org_id=$1 and e.loop_id=$2 and ${openIdea()}`, at);
    const { rows: kept } = await phrasesReady(q) ? await q.query<Want>(`select min(i.phrase) as title,count(distinct i.person_id)::int as count
      from campus_person_interest i join emba_membership m on m.org_id=$1 and m.person_id=i.person_id and m.revoked_at is null
      where ${posts('m.person_id')} group by lower(i.phrase) having count(distinct i.person_id)>=${FLOOR}`, at) : { rows: [] };
    // The group's own wants (openspec conditional-intents, D11): each open one with how many are in.
    const { rows: posted } = await intentsReady(q) ? await q.query<Want>(`select i.title,(select count(*)::int from campus_intent_member m where m.intent_id=i.id and m.left_at is null) as count
      from campus_intent i where i.org_id=$1 and i.loop_id=$2 and i.closed_at is null`, at) : { rows: [] };
    // An idea, a want and a phrase with the same words are one want: the larger count stands.
    const wants = new Map<string, Want>();
    for (const want of [...ideas, ...posted, ...kept]) { const key = want.title.trim().toLowerCase(), had = wants.get(key); if (!had || want.count > had.count) wants.set(key, want); }
    return [...wants.values()].sort((a, b) => b.count - a.count || a.title.localeCompare(b.title)).slice(0, MOST.wants);
  });
}

/** A condition members share, as a count over them ("3 people need at least 5"). Never the words anyone typed. */
export type ConditionTotal = { people: number; line: string };
/**
 * The conditions the group's members set on its open wants (openspec member-control D5), each shown only when at least
 * FLOOR members share it. A count under the floor is left out, and so is how many were left out.
 */
export async function conditionTotals(db: Db, principal: Principal, input: unknown): Promise<ConditionTotal[] | null> {
  const scope = scopeSchema.parse(input);
  return db.tx(async q => {
    if (!await runs(q, principal, scope)) return null;
    if (!await intentsReady(q)) return [];
    const { rows } = await q.query<{ kind: 'min' | 'max'; value: number; people: number }>(`select kind,value,count(distinct person_id)::int as people from (
        select 'min' as kind,m.min_people as value,m.person_id from campus_intent_member m join campus_intent i on i.id=m.intent_id
         where i.org_id=$1 and i.loop_id=$2 and i.closed_at is null and m.left_at is null and m.min_people>2
        union all
        select 'max',m.max_cents,m.person_id from campus_intent_member m join campus_intent i on i.id=m.intent_id
         where i.org_id=$1 and i.loop_id=$2 and i.closed_at is null and m.left_at is null and m.max_cents is not null) c
      group by kind,value order by people desc,kind,value`, [scope.orgId, scope.loopId]);
    return floorRows(rows, row => row.people).slice(0, MOST.wants)
      .map(row => ({ people: row.people, line: row.kind === 'min' ? `need at least ${row.value} people going` : `can spend at most ${dollars(row.value)}` }));
  });
}

// ---- Setup in five steps (design D5) ----

export type StepKey = 'claim' | 'members' | 'money' | 'tools' | 'live';
export type Step = { key: StepKey; done: boolean };

/**
 * Claim, Members, Money, Tools, Go live, each done or not from the group's own state. Claim: the caller is an owner of
 * the group (they started it, or were made one), or someone who runs it holds an approved club claim. Members: three
 * or more. Money: dues were set. Tools: a tool on the shelf was connected or copied. Go live: listed on a campus, or
 * the join link admits on sign-in. Money and Tools are left out until their tables exist.
 */
export async function setupSteps(db: Db, principal: Principal, input: unknown): Promise<Step[] | null> {
  const scope = scopeSchema.parse(input), money = await duesReady(db);
  return db.tx(async q => {
    if (!await runs(q, principal, scope)) return null;
    const at = [scope.orgId, scope.loopId], tools = await toolsReady(q), listing = await listingReady(q);
    const is = async (sql: string, values: unknown[] = at) => (await q.query<{ ok: boolean }>(`select ${sql} as ok`, values)).rows[0].ok;
    const steps: (Step | false)[] = [
      { key: 'claim', done: await is(`${posts('$3::uuid', '$1', '$2', "'owner'")} or exists(select 1 from campus_club_claim c where c.state='approved' and ${posts('c.person_id', '$1', '$2', "'owner','organizer'")})`, [...at, principal.personId]) },
      { key: 'members', done: await is(`(select count(*) from emba_membership m where m.org_id=$1 and m.revoked_at is null and ${posts('m.person_id')})>=3`) },
      money && { key: 'money', done: await is('exists(select 1 from group_dues where org_id=$1 and loop_id=$2)') },
      // Done once a tool is connected, or the organizer answered the headache question that pins their key tool (openspec organizer-hub, D5).
      tools && { key: 'tools', done: await is('exists(select 1 from group_tool where org_id=$1 and loop_id=$2)')
        || (await there(q, 'emba_team_key_tool', "select to_regclass('emba_team_key_tool') is not null as ok") && await is('exists(select 1 from emba_team_key_tool where org_id=$1 and loop_id=$2)')) },
      { key: 'live', done: await is("exists(select 1 from emba_group_request_link where org_id=$1 and loop_id=$2 and disabled_at is null and join_mode='admit')")
        || (listing && await is('exists(select 1 from campus_group_listing where org_id=$1 and loop_id=$2)')) },
    ];
    return steps.filter((step): step is Step => step !== false);
  });
}

// ---- The week's note (design D6) ----

const are = (count: number) => count === 1 ? 'is' : 'are';

/**
 * The note for every group, written by rule: up to four plain sentences on what filled, what stalled and one thing to
 * try. It restates what it is given and nothing else, and names no member.
 */
export function weekNote({ numbers, needs, wants }: { numbers: HomeNumbers; needs: readonly Need[]; wants: readonly Want[] }): string[] {
  const { next, weeks } = numbers, note: string[] = [];
  note.push(!next ? 'No event is planned.' : next.going ? `${next.going} ${are(next.going)} going to ${next.title} on ${next.day}.` : `Nobody is in for ${next.title} on ${next.day} yet.`);
  if (weeks.running >= 2) note.push(`The group has met ${weeks.running} weeks in a row.`);
  const short = needs.find(need => need.kind === 'short'), unpaid = needs.find(need => need.kind === 'remind');
  if (short) note.push(`${short.title} has ${short.going} of ${short.of}.`);
  else if (unpaid) note.push(`${unpaid.count} ${unpaid.count === 1 ? 'has' : 'have'} not paid dues.`);
  const want = wants[0];
  if (want) note.push(want.count === 1 ? `One member wants "${want.title}".` : `${want.count} want "${want.title}": plan it next.`);
  else if (!next) note.push('Plan one and see who is in.');
  return note;
}
