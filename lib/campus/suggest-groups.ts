import 'server-only';
import type { Db, Q } from '../db';
import { agentReady } from './agent';

// Groups suggested from going out together (openspec browser-agent-cross-service, design D10). Found nightly among
// members only; shown only to the members in each; never made without two of them accepting (that is task 6.2).

export const MOST = 12, LEAST = 3, PER_PERSON = 3, SHARED = 3, RECENT_DAYS = 120;

/**
 * Sets of 3 to 12 members in which every two have gone to at least three events together, the last within 120 days,
 * largest first, each person in at most three. Plain greedy: from the best-tied member, add whoever is tied to everyone so far.
 */
export function findSets(edges: { a: string; b: string }[]): string[][] {
  const near = new Map<string, Set<string>>();
  for (const { a, b } of edges) { (near.get(a) ?? near.set(a, new Set()).get(a)!).add(b); (near.get(b) ?? near.set(b, new Set()).get(b)!).add(a); }
  const degree = (id: string) => near.get(id)?.size ?? 0, used = new Map<string, number>(), sets: string[][] = [], seen = new Set<string>();
  for (const seed of [...near.keys()].sort((x, y) => degree(y) - degree(x) || x.localeCompare(y))) {
    if ((used.get(seed) ?? 0) >= PER_PERSON) continue;
    const set = [seed];
    for (const next of [...near.get(seed)!].sort((x, y) => degree(y) - degree(x) || x.localeCompare(y))) {
      if (set.length >= MOST || (used.get(next) ?? 0) >= PER_PERSON) continue;
      if (set.every(id => near.get(next)!.has(id))) set.push(next);
    }
    const key = [...set].sort().join(',');
    if (set.length < LEAST || seen.has(key)) continue;
    seen.add(key); sets.push(set.sort());
    for (const id of set) used.set(id, (used.get(id) ?? 0) + 1);
  }
  return sets.sort((x, y) => y.length - x.length);
}

/** Finds the sets and keeps each new one as a suggestion, named from its most common host, joined to that host's group if one exists. */
export async function suggestGroups(db: Db, now: Date = new Date()): Promise<number> {
  if (!await agentReady(db)) return 0;
  const { rows: edges } = await db.query<{ a: string; b: string }>(`select a,b from campus_tie where a_person and b_person and events>=$1 and last_at>=$2::timestamptz`,
    [SHARED, new Date(now.getTime() - RECENT_DAYS * 86400000).toISOString()]);
  let made = 0;
  for (const set of findSets(edges)) {
    const key = set.join(',');
    if ((await db.query('select 1 from campus_group_suggestion where members_key=$1', [key])).rows.length) continue;
    const host = await commonHost(db, set);
    const { rows: [campus] } = await db.query<{ id: string }>('select campus_id as id from campus_person where person_id=any($1::uuid[]) group by campus_id order by count(*) desc limit 1', [set]);
    if (!campus) continue;
    const { rows: [anchor] } = host ? await db.query<{ id: string }>(`select o.id from emba_organization o where lower(o.name)=lower($1)
      and exists(select 1 from emba_membership m where m.org_id=o.id and m.person_id=any($2::uuid[]) and m.revoked_at is null) limit 1`, [host, set]) : { rows: [] };
    await db.tx(async q => {
      const { rows: [made] } = await q.query<{ id: string }>(`insert into campus_group_suggestion(campus_id,name,anchor_org_id,members_key,at) values($1,$2,$3,$4,$5)
        on conflict(members_key) do nothing returning id`, [campus.id, host ?? 'Your crew', anchor?.id ?? null, key, now.toISOString()]);
      if (made) await q.query('insert into campus_group_suggestion_member(suggestion_id,person_id) select $1,unnest($2::uuid[])', [made.id, set]);
    });
    made++;
  }
  return made;
}

/** The host most of the set's shared events had (two or more of them going), or null. */
async function commonHost(q: Q, set: string[]): Promise<string | null> {
  const { rows: [row] } = await q.query<{ host: string }>(`select l.host_name as host from campus_attendance a join campus_listing l on l.id=a.listing_id
    where a.person_id=any($1::uuid[]) and a.hidden_at is null and a.status in ('going','hosting') and l.host_name is not null
    group by l.id,l.host_name having count(distinct a.person_id)>=2 order by count(*) over (partition by l.host_name) desc, l.host_name limit 1`, [set]);
  return row?.host ?? null;
}

/** The suggestions shown to this person: each with only the members they know (design D10). */
export async function suggestionsFor(q: Q, personId: string, known: ReadonlySet<string>): Promise<{ id: string; name: string; anchor: string | null; members: string[] }[]> {
  if (!await agentReady(q)) return [];
  const { rows } = await q.query<{ id: string; name: string; anchor: string | null; members: string[] }>(`select s.id,s.name,s.anchor_org_id as anchor,array_agg(o.person_id::text) as members
    from campus_group_suggestion_member me join campus_group_suggestion s on s.id=me.suggestion_id join campus_group_suggestion_member o on o.suggestion_id=s.id and o.person_id<>$1
    where me.person_id=$1 and me.answer is null and s.made_org_id is null group by s.id,s.name,s.anchor_org_id order by s.at`, [personId]);
  return rows.map(row => ({ ...row, members: row.members.filter(id => known.has(id)) }));
}
