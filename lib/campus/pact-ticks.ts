import 'server-only';
import type { Db, Q } from '../db';
import { dealKey, emailKey, log } from './pact';

// Who showed up, and the pilot's numbers (openspec im-in-if, design D12 as trimmed: counts split by whether the email
// named a sender). The organizer ticks people on the night; the export is counts only, no addresses.

export type TickRow = { email: string; name: string | null; answer: 'in' | 'maybe' | 'cant' | null; going: boolean; showed: boolean | null };

/** Everyone who committed on a deal: every pledge and every party with an address, with their last tick. */
export async function ticksOf(q: Q, slug: string): Promise<TickRow[]> {
  const { rows } = await q.query<TickRow>(
    `with people as (select email from deal_pledge where slug=$2 union select email from campus_pact_party where event_key=$1 and email is not null)
     select e.email, p.name,
            (select c.type from campus_pact_commit c where c.party=p.id order by c.at desc, c.id desc limit 1) as answer,
            exists(select 1 from deal_pledge d where d.slug=$2 and d.email=e.email) as going,
            (select a.showed from campus_pact_attendance a where a.event_key=$1 and a.email=e.email order by a.at desc, a.id desc limit 1) as showed
       from people e left join campus_pact_party p on p.event_key=$1 and p.email=e.email
      order by going desc, p.name nulls last, e.email`, [dealKey(slug), slug]);
  return rows;
}

/** A tick: came or did not. The last tick for an address is the one that counts. */
export async function tick(db: Db, o: { slug: string; email: string; showed: boolean; by: string | null; now?: Date }) {
  const eventKey = dealKey(o.slug), now = o.now ?? new Date(), email = o.email.trim().toLowerCase();
  const { rows: [party] } = await db.query<{ id: string }>('select id from campus_pact_party where event_key=$1 and email_key=$2', [eventKey, emailKey(email)]);
  await db.query(`insert into campus_pact_attendance(event_key,party,email,showed,how,by_person,at) values($1,$2,$3,$4,'tick',$5,$6)`,
    [eventKey, party?.id ?? null, email, o.showed, o.by, now.toISOString()]);
  if (party) await log(db, eventKey, 'tick', { party: party.id, detail: { showed: o.showed } }, now);
}

export type PactCount = { email: 'named' | 'not named'; invited: number; sent: number; opened: number; yes: number; confirmed: number; attended: number };

/**
 * One row per kind of invitation: those that named a sender (a close tie) and those that only counted. Confirmed: the
 * reader said yes and is in. Attended: their last tick says they came.
 */
export async function pactCounts(q: Q, slug: string): Promise<PactCount[]> {
  const { rows } = await q.query<{ named: boolean; invited: number; sent: number; opened: number; yes: number; confirmed: number; attended: number }>(
    `select cardinality(i.named) > 0 as named, count(*)::int as invited, count(i.sent_at)::int as sent, count(i.opened_at)::int as opened,
            count(*) filter (where i.answer='yes')::int as yes,
            count(*) filter (where i.answer='yes' and exists(select 1 from deal_pledge d where d.slug=$2 and d.email=r.email))::int as confirmed,
            count(*) filter (where (select a.showed from campus_pact_attendance a where a.event_key=$1 and a.email=r.email order by a.at desc, a.id desc limit 1))::int as attended
       from campus_pact_invite i join campus_pact_party r on r.id=i.reader
      where i.event_key=$1 group by 1`, [dealKey(slug), slug]);
  return ([true, false] as const).map(named => {
    const r = rows.find(x => x.named === named);
    return { email: named ? 'named' : 'not named', invited: r?.invited ?? 0, sent: r?.sent ?? 0, opened: r?.opened ?? 0, yes: r?.yes ?? 0, confirmed: r?.confirmed ?? 0, attended: r?.attended ?? 0 };
  });
}

export function pactCsv(rows: PactCount[]): string {
  const head: (keyof PactCount)[] = ['email', 'invited', 'sent', 'opened', 'yes', 'confirmed', 'attended'];
  return [head.join(','), ...rows.map(r => head.map(k => r[k]).join(','))].join('\n') + '\n';
}
