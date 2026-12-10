import type { Q } from '@/lib/db';
import { DEALS } from '@/lib/deal/pledge';
import { callName, contactById, PULL } from './contacts';
import { profile, type Derived, type Stated } from './group-profile';
import { groupsOf, roster } from './roster';
import { tiesOf, TIE } from './ties';

// What an agent reads to pair people, suggest groups and decide when a plan is on (openspec people-graph, design D5,
// D6). Server-side only: these hold the admin's private marks. Never import this from a member page or an assistant
// tool. Every fact says where it came from: stated (the admin), observed (going out), derived (worked out), member.

export type Source = 'stated' | 'observed' | 'derived' | 'member';
export type Condition = { planKey: string; contactId: string | null; personId: string | null; kind: 'at_least' | 'at_most_cents' | 'needs'; n: number | null; source: 'go_with' | 'deal' | 'pact' };

/** D6. Open conditions in one shape, for one contact or one plan. Reads only; nothing settles here. */
export async function openConditions(q: Q, by: { contactId?: string; planKey?: string }): Promise<Condition[]> {
  const { rows } = await q.query<Condition>(
    `select plan_key as "planKey", contact_id as "contactId", person_id as "personId", kind, n, source from open_condition_v
      where ($1::uuid is null or contact_id = $1) and ($2::text is null or plan_key = $2)`, [by.contactId ?? null, by.planKey ?? null]);
  // A deal's pledgers each hold "at least the first step" until the deal starts.
  const now = new Date().toISOString();
  for (const deal of Object.values(DEALS)) {
    const key = `deal:${deal.slug}`;
    if (deal.startsAt <= now || (by.planKey && by.planKey !== key)) continue;
    const { rows: pledgers } = await q.query<{ contactId: string; personId: string | null }>(
      `select c.id as "contactId", c.person_id as "personId" from deal_pledge d join contact c on c.email = d.email
        where d.slug = $1 and ($2::uuid is null or c.id = $2)`, [deal.slug, by.contactId ?? null]);
    for (const pledger of pledgers) rows.push({ planKey: key, contactId: pledger.contactId, personId: pledger.personId, kind: 'at_least', n: deal.steps[0]?.at ?? null, source: 'deal' });
  }
  return rows;
}

const LIMIT = { ties: 15, plans: 10, outings: 10, roster: 200 };

export type PersonContext = {
  contact: { id: string; name: string; employer: string | null; title: string | null; location: string | null; linkedin: string | null; cohort: string | null; hasAccount: boolean };
  pull: { value: number; label: string; source: 'stated' } | null;
  note: { value: string; source: 'stated' } | null;
  groups: { key: string; name: string; handle: string; role: string | null; source: Source[] }[];
  ties: { contactId: string; name: string; stated: string | null; eventsTogether: number | null; source: Source[] }[];
  interests: { word: string; source: 'member' }[];
  outings: { planKey: string; at: string; source: 'observed' }[];
  conditions: Condition[];
};

/** D5. Everything an agent should know about one person, bounded to fit in a prompt. Null for an unknown id. */
export async function personContext(q: Q, contactId: string): Promise<PersonContext | null> {
  const contact = await contactById(q, contactId);
  if (!contact) return null;
  const [groups, ties, conditions] = await Promise.all([groupsOf(q, contactId), tiesOf(q, contactId, LIMIT.ties), openConditions(q, { contactId })]);
  const names = new Map<string, string>();
  if (ties.length) {
    const { rows } = await q.query<{ id: string; name: string | null; preferred: string | null; email: string }>('select id, name, preferred, email from contact where id = any($1::uuid[])', [ties.map(tie => tie.other)]);
    for (const row of rows) names.set(row.id, callName(row));
  }
  const { rows: interests } = contact.personId ? await q.query<{ word: string }>(
    'select phrase as word from campus_person_interest where person_id = $1 order by kept_at desc limit 20', [contact.personId]) : { rows: [] };
  const { rows: outings } = await q.query<{ planKey: string; at: string }>(
    `select plan_key as "planKey", at from attendance_v where contact_id = $1 or ($2::uuid is not null and person_id = $2) order by at desc limit $3`,
    [contactId, contact.personId, LIMIT.outings]);
  return {
    contact: { id: contact.id, name: callName(contact), employer: contact.employer, title: contact.title, location: contact.location, linkedin: contact.linkedin, cohort: contact.cohort, hasAccount: !!contact.personId },
    pull: contact.pull ? { value: contact.pull, label: PULL[contact.pull], source: 'stated' } : null,
    note: contact.note ? { value: contact.note, source: 'stated' } : null,
    groups: groups.map(group => ({ key: `${group.orgId}/${group.loopId}`, name: group.name, handle: group.handle, role: group.role, source: [...(group.placed ? ['stated' as const] : []), ...(group.member ? ['member' as const] : [])] })),
    ties: ties.map(tie => ({ contactId: tie.other, name: names.get(tie.other) ?? 'Someone', stated: tie.stated ? TIE[tie.stated] : null, eventsTogether: tie.observedEvents, source: [...(tie.stated ? ['stated' as const] : []), ...(tie.observedEvents ? ['observed' as const] : [])] })),
    interests: interests.map(row => ({ word: row.word, source: 'member' })),
    outings: outings.map(row => ({ ...row, source: 'observed' })),
    conditions,
  };
}

export type GroupContext = {
  group: { key: string; name: string; handle: string; parent: string | null; children: string[] };
  /** The stated value is the one to use; the derived one is shown beside it so a disagreement is visible. */
  profile: { stated: Stated; derived: Derived | null; derivedAt: string | null };
  roster: { people: { contactId: string | null; name: string; role: string | null; source: Source[] }[]; total: number; cut: boolean };
  ties: { pairs: number; tiedPairs: number; strongest: { a: string; b: string; stated: string | null; eventsTogether: number | null }[] };
  plans: { planKey: string; startsAt: string; costCents: number; going: number; on: boolean; lapsed: boolean; source: 'observed' }[];
};

/** D5. Everything an agent should know about one group, bounded to fit in a prompt. Null for an unknown group. */
export async function groupContext(q: Q, orgId: string, loopId: string): Promise<GroupContext | null> {
  const { rows: [group] } = await q.query<{ name: string; handle: string; parent: string | null; children: string[] }>(
    `select coalesce(l.name, o.name) as name, '@' || a.namespace || '/' || a.slug as handle,
            (select coalesce(pl.name, o.name) from emba_loop pl where pl.org_id = l.org_id and pl.id = l.parent_id) as parent,
            coalesce(array(select coalesce(cl.name, cl.path) from emba_loop cl where cl.org_id = l.org_id and cl.parent_id = l.id order by cl.path), '{}') as children
       from emba_loop l join emba_organization o on o.id = l.org_id join emba_group_address a on a.org_id = l.org_id and a.loop_id = l.id
      where l.org_id = $1 and l.id = $2`, [orgId, loopId]);
  if (!group) return null;
  const [shape, people] = await Promise.all([profile(q, orgId, loopId), roster(q, orgId, loopId, LIMIT.roster)]);
  const ids = people.rows.map(row => row.contactId).filter((id): id is string => !!id);
  const { rows: pairs } = await q.query<{ a: string; b: string; stated: number | null; events: number | null }>(
    `select a, b, stated, observed_events as events from person_tie_v where a = any($1::uuid[]) and b = any($1::uuid[])
      order by coalesce(stated, 0) desc, coalesce(observed_weight, 0) desc`, [ids]);
  const nameOf = new Map(people.rows.filter(row => row.contactId).map(row => [row.contactId!, row.name]));
  const { rows: plans } = await q.query<{ planKey: string; startsAt: string; costCents: number; going: number; on: boolean; lapsed: boolean }>(
    `select 'plan:' || p.id as "planKey", l.starts_at as "startsAt", p.cost_cents as "costCents",
            (select count(*)::int from campus_outing_member m where m.outing_id = p.outing_id) as going, p.on_at is not null as on, p.lapsed_at is not null as lapsed
       from campus_intent i join campus_intent_plan p on p.intent_id = i.id join campus_listing l on l.id = p.listing_id
      where i.org_id = $1 and i.loop_id = $2 order by l.starts_at desc limit $3`, [orgId, loopId, LIMIT.plans]);
  return {
    group: { key: `${orgId}/${loopId}`, ...group },
    profile: shape,
    roster: { people: people.rows.map(row => ({ contactId: row.contactId, name: row.name, role: row.role, source: [...(row.placed ? ['stated' as const] : []), ...(row.member ? ['member' as const] : [])] })), total: people.total, cut: people.cut },
    ties: { pairs: ids.length * (ids.length - 1) / 2, tiedPairs: pairs.length, strongest: pairs.slice(0, LIMIT.ties).map(pair => ({ a: nameOf.get(pair.a) ?? 'Someone', b: nameOf.get(pair.b) ?? 'Someone', stated: pair.stated ? TIE[pair.stated] : null, eventsTogether: pair.events })) },
    plans: plans.map(plan => ({ ...plan, source: 'observed' })),
  };
}
