import 'server-only';
import type { Q } from '../db';
import { there } from './there';

// Which listings are plans on wants (openspec conditional-intents). Kept apart from intents.ts so the outing and screen
// code can ask without importing the whole of it.

/** Whether the conditional-intents migration (20261203100000) has been run. Until it has, nothing about wants is read or written. */
export const intentsReady = (q: Q) => there(q, 'conditional_intents',
  "select to_regclass('campus_intent_mail') is not null and exists(select 1 from information_schema.columns where table_name='campus_intent' and column_name='arm') as ok");

/** Of these listings, the ones that are plans on wants. */
export async function wantPlanListings(q: Q, listingIds: readonly string[]): Promise<Set<string>> {
  if (!listingIds.length || !await intentsReady(q)) return new Set();
  // An event's own plan (openspec events-across-cornell, design D5) stays on the list as its event.
  const events = await there(q, 'events_across_cornell_from_listing', "select exists(select 1 from information_schema.columns where table_name='campus_intent' and column_name='from_listing') as ok");
  const { rows } = await q.query<{ id: string }>(`select ip.listing_id as id from campus_intent_plan ip${events ? ' join campus_intent i on i.id=ip.intent_id and i.from_listing is null' : ''} where ip.listing_id=any($1::uuid[])`, [listingIds]);
  return new Set(rows.map(row => row.id));
}

/**
 * A plan on a want is on the campus list only for the people going: they check in from it as from any plan. Everyone
 * else finds it on its want, where the rule puts them in (design D11). `going` holds the listings the viewer is in.
 */
export async function withoutOthersWantPlans<T extends { id: string }>(q: Q, listings: T[], going: ReadonlySet<string>): Promise<T[]> {
  const plans = await wantPlanListings(q, listings.map(listing => listing.id));
  return plans.size ? listings.filter(listing => !plans.has(listing.id) || going.has(listing.id)) : listings;
}

/** Of these listings, the events someone pressed Go with on (openspec events-across-cornell, design D5): each has its own want. */
export async function eventWantListings(q: Q, listingIds: readonly string[]): Promise<Set<string>> {
  if (!listingIds.length || !await there(q, 'events_across_cornell_from_listing', "select exists(select 1 from information_schema.columns where table_name='campus_intent' and column_name='from_listing') as ok")) return new Set();
  const { rows } = await q.query<{ id: string }>('select from_listing as id from campus_intent where from_listing=any($1::uuid[])', [listingIds]);
  return new Set(rows.map(row => row.id));
}

/**
 * For one listing, the two questions above at once: whether it is a plan on a want (`plan`) and whether it is an event
 * someone pressed Go with on (`event`). One statement in place of two, for "I'm in", which asks both inside its transaction.
 */
export async function wantKinds(q: Q, listingId: string): Promise<{ plan: boolean; event: boolean }> {
  const intents = await intentsReady(q), events = await there(q, 'events_across_cornell_from_listing', "select exists(select 1 from information_schema.columns where table_name='campus_intent' and column_name='from_listing') as ok");
  if (!intents && !events) return { plan: false, event: false };
  const { rows: [row] } = await q.query<{ plan: boolean; event: boolean }>(`select ${intents ? `exists(select 1 from campus_intent_plan ip${events ? ' join campus_intent i on i.id=ip.intent_id and i.from_listing is null' : ''} where ip.listing_id=any($1::uuid[]))` : 'false'} as plan,
    ${events ? 'exists(select 1 from campus_intent where from_listing=any($1::uuid[]))' : 'false'} as event`, [[listingId]]);
  return { plan: !!row?.plan, event: !!row?.event };
}
