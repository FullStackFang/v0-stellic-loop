import 'server-only';
import { randomBytes } from 'node:crypto';
import type { Db, Q } from '../db';
import type { Principal } from '../emba/access';
import { joinListedGroup, type JoinOutcome } from '../emba/access-requests';
import { EmbaError } from '../emba/errors';
import { groupPath } from '../emba/group-path';
import { CampusError } from './errors';
import { findReady, keepPhrases } from './groups-found';
import { knownTo, timesOut } from './knows';
import { intentsReady, joinIntentIn, postIntentIn } from './intents';
import { imInWith, outingsOn, pickOuting } from './outings';
import { firstNames } from './people';

// The person's tap (openspec campus-assistant-tools, design D6). An assistant asking to join an event, or to close the
// loop on an outing, changes nothing: it makes a one-use tap that lasts ten minutes. Only the person's press uses it,
// and only for the person it was made for. A tap has two codes: the card's, which reaches only the card, and the
// link's (/c/tap/<code>), which the assistant sees and only that page accepts. So the assistant holds no code it can send.

export const TAP_MINUTES = 10;
/** The steps on an event. Find my groups adds two more that name no event: joining a listed group and keeping the phrases. */
export type TapAction = 'join' | 'close';
/** A want an assistant said, held for the person's press (openspec conditional-intents, design D12). */
export type WantTap = { campusId: string; title: string; tags: string[]; minPeople: number | null; maxCents: number | null };
export type Tap = { action: TapAction; listingId: string; outingId: string | null }
  | { action: 'group_join'; orgId: string; loopId: string }
  | { action: 'interest_keep'; phrases: string[] }
  | { action: 'want_post'; want: WantTap }
  | { action: 'want_join'; intentId: string; want: WantTap };
/** Where a press comes from: the in-chat card, or the page the link opens. Each accepts only its own code. */
export type TapFrom = 'card' | 'link';
/** Why a press did nothing. `refused` carries the app's own words (the event ended, it is no longer listed). */
export type TapRefusal = { done: false; reason: 'unknown' | 'not_yours' | 'used' | 'expired' } | { done: false; reason: 'refused'; message: string };
export type TapDone = { done: true; action: 'join'; listingId: string; token: string; joined: boolean } | { done: true; action: 'close'; listingId: string; checkedIn: number; of: number }
  | { done: true; action: 'group_join'; orgId: string; loopId: string; outcome: JoinOutcome['outcome']; href: string }
  | { done: true; action: 'interest_keep'; kept: string[] }
  | { done: true; action: 'want_post' | 'want_join'; intentId: string };

const CODE = /^[A-Za-z0-9_-]{16,64}$/;

async function insert(q: Q, personId: string, action: string, values: { listingId?: string; outingId?: string | null; orgId?: string; loopId?: string; phrases?: readonly string[]; intentId?: string; want?: WantTap }, now: Date): Promise<{ card: string; link: string }> {
  const card = randomBytes(18).toString('base64url'), link = randomBytes(18).toString('base64url');
  // The want columns come with the conditional-intents migration; a tap without a want does not name them.
  const wanted = values.want !== undefined;
  await q.query(`insert into campus_tap(code,link_code,person_id,action,listing_id,outing_id,org_id,loop_id,phrases,expires_at,created_at${wanted ? ',intent_id,want' : ''}) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11${wanted ? ',$12,$13' : ''})`,
    [card, link, personId, action, values.listingId ?? null, values.outingId ?? null, values.orgId ?? null, values.loopId ?? null, values.phrases ? [...values.phrases] : null,
      new Date(now.getTime() + TAP_MINUTES * 60000).toISOString(), now.toISOString(), ...wanted ? [values.intentId ?? null, JSON.stringify(values.want)] : []]);
  return { card, link };
}
/** A tap that posts the want an assistant said, or puts the person in a close one, with the conditions on the card. Needs the conditional-intents migration. */
export const makeWantTap = (q: Q, personId: string, want: WantTap, intentId: string | null, now: Date = new Date()) =>
  insert(q, personId, intentId ? 'want_join' : 'want_post', { want, ...intentId ? { intentId } : {} }, now);
/** A fresh tap for one person and one step on an event, with its card's code and its link's. */
export const makeTap = (q: Q, personId: string, action: TapAction, listingId: string, outingId: string | null, now: Date = new Date()) => insert(q, personId, action, { listingId, outingId }, now);
/** A tap that joins a listed group by its join link's mode (openspec campus-find-my-groups, D7). Needs that migration. */
export const makeGroupTap = (q: Q, personId: string, scope: { orgId: string; loopId: string }, now: Date = new Date()) => insert(q, personId, 'group_join', scope, now);
/** A tap that keeps these phrases for the person, replacing what was kept (D8). Needs that migration. */
export const makeKeepTap = (q: Q, personId: string, phrases: readonly string[], now: Date = new Date()) => insert(q, personId, 'interest_keep', { phrases }, now);

type Row = { action: Tap['action']; listingId: string | null; outingId: string | null; orgId: string | null; loopId: string | null; phrases: string[] | null; intentId: string | null; want: WantTap | null; code: string; personId: string; expired: boolean; used: boolean };
async function find(q: Q, code: string, from: TapFrom, now: Date, lock: boolean): Promise<Row | null> {
  if (!CODE.test(code)) return null;
  // Before the find-my-groups migration the table has no group or phrase columns: the event taps read as before.
  const more = await findReady(q) ? 'org_id as "orgId",loop_id as "loopId",phrases' : 'null::uuid as "orgId",null::uuid as "loopId",null::text[] as phrases';
  const wants = await intentsReady(q) ? 'intent_id as "intentId",want' : 'null::uuid as "intentId",null::jsonb as want';
  const { rows: [row] } = await q.query<Row>(`select code,person_id as "personId",action,listing_id as "listingId",outing_id as "outingId",${more},${wants},expires_at<=$2::timestamptz as expired,used_at is not null as used
    from campus_tap where ${from === 'card' ? 'code' : 'link_code'}=$1${lock ? ' for update' : ''}`, [code, now.toISOString()]);
  return row ?? null;
}
const refusalOf = (row: Row | null, personId: string): TapRefusal | null =>
  !row ? { done: false, reason: 'unknown' } : row.personId !== personId ? { done: false, reason: 'not_yours' } : row.used ? { done: false, reason: 'used' } : row.expired ? { done: false, reason: 'expired' } : null;
const tapOf = (row: Row): Tap => row.action === 'group_join' ? { action: 'group_join', orgId: row.orgId!, loopId: row.loopId! }
  : row.action === 'interest_keep' ? { action: 'interest_keep', phrases: row.phrases ?? [] }
  : row.action === 'want_post' ? { action: 'want_post', want: row.want! }
  : row.action === 'want_join' ? { action: 'want_join', intentId: row.intentId!, want: row.want! }
  : { action: row.action, listingId: row.listingId!, outingId: row.outingId };

/** What a code is for, read without using it: what the confirm page shows. Opening the page uses nothing. */
export async function readTap(q: Q, personId: string, code: string, from: TapFrom, now: Date = new Date()): Promise<Tap | TapRefusal> {
  const row = await find(q, code, from, now, false), refused = refusalOf(row, personId);
  return refused ?? tapOf(row!);
}

/**
 * Whether the person may close the loop on their outing of this event (design D8): they are in it, it has started, and
 * they have checked in. Returns the outing, or why not.
 */
export async function closable(q: Q, personId: string, listingId: string, now: Date = new Date()): Promise<{ outingId: string } | { reason: 'not_in' | 'not_started' | 'not_here' | 'closed' }> {
  const { rows: [row] } = await q.query<{ outingId: string; started: boolean; here: boolean; closed: boolean }>(`select m.outing_id as "outingId",l.starts_at<=$3::timestamptz and not l.time_open as started,
    m.checked_in_at is not null as here,m.closed_at is not null as closed from campus_outing_member m join campus_listing l on l.id=m.listing_id where m.listing_id=$1 and m.person_id=$2`, [listingId, personId, now.toISOString()]);
  if (!row) return { reason: 'not_in' };
  if (row.closed) return { reason: 'closed' };
  if (!row.here) return { reason: 'not_here' };
  if (!row.started) return { reason: 'not_started' };
  return { outingId: row.outingId };
}

/**
 * Joining a listed group goes through the group's own join step, which runs its own transaction. So the code is used
 * first, in a transaction of its own (a second press finds it used), and given back if the group refuses.
 * `principal` is the person's: the step is their press, so it acts as their own sign-in even when the press came
 * through their assistant's card (the code was made for them alone and reached only the card).
 */
async function pressGroupTap(db: Db, principal: Principal, code: string, from: TapFrom, now: Date): Promise<TapDone | TapRefusal> {
  const claimed = await db.tx(async (q): Promise<Row | TapRefusal> => {
    const row = await find(q, code, from, now, true), refused = refusalOf(row, principal.personId);
    if (refused) return refused;
    await q.query('update campus_tap set used_at=$2 where code=$1', [row!.code, now.toISOString()]);
    return row!;
  });
  if ('done' in claimed) return claimed;
  try {
    const { outcome, namespace, slug } = await joinListedGroup(db, { ...principal, clientId: null }, { orgId: claimed.orgId, loopId: claimed.loopId });
    return { done: true, action: 'group_join', orgId: claimed.orgId!, loopId: claimed.loopId!, outcome, href: groupPath(namespace, slug) };
  } catch (error) {
    await db.query('update campus_tap set used_at=null where code=$1', [claimed.code]);
    if (!(error instanceof EmbaError)) throw error;
    return { done: false, reason: 'refused', message: error.code === 'conflict' ? 'You are already in this group, or have already asked to join.' : 'This group cannot be joined from here any more.' };
  }
}

/** The press. It does the step and marks the code used in one transaction, so a step is done once or not at all. */
export async function pressTap(db: Db, personId: string, code: string, from: TapFrom, now: Date = new Date(), principal?: Principal): Promise<TapDone | TapRefusal> {
  if (principal && principal.personId === personId) {
    const peek = await find(db, code, from, now, false);
    if (peek?.action === 'group_join') return pressGroupTap(db, principal, code, from, now);
  }
  try {
    return await db.tx(async (q): Promise<TapDone | TapRefusal> => {
      const row = await find(q, code, from, now, true), refused = refusalOf(row, personId);
      if (refused) return refused;
      const tap = row!;
      let done: TapDone;
      // Joining a group needs the person's sign-in, which this caller did not give.
      if (tap.action === 'group_join') return { done: false, reason: 'unknown' };
      if (tap.action === 'interest_keep') { await keepPhrases(q, personId, tap.phrases ?? []); done = { done: true, action: 'interest_keep', kept: tap.phrases ?? [] }; }
      else if (tap.action === 'want_post' || tap.action === 'want_join') {
        const want = tap.want!, terms = { minPeople: want.minPeople, maxCents: want.maxCents };
        if (tap.action === 'want_join') { await joinIntentIn(q, personId, tap.intentId!, terms, 'assistant', now); done = { done: true, action: 'want_join', intentId: tap.intentId! }; }
        else {
          const { rows: [campus] } = await q.query<{ id: string; tz: string; slug: string }>('select id,tz,slug from campus where id=$1', [want.campusId]);
          if (!campus) throw new CampusError('That campus is not on Loopd.');
          done = { done: true, action: 'want_post', intentId: (await postIntentIn(q, personId, campus, { title: want.title, tags: want.tags, conditions: terms, via: 'assistant' }, now)).id };
        }
      }
      else if (tap.action === 'join') done = { done: true, action: 'join', listingId: tap.listingId!, ...await imInWith(q, personId, tap.listingId!, now) };
      else {
        const can = await closable(q, personId, tap.listingId!, now);
        if ('reason' in can) throw new CampusError(can.reason === 'not_here' ? 'Check in on your phone first.' : can.reason === 'closed' ? 'You have already closed the loop on this.' : can.reason === 'not_in' ? 'You are not in a group for this event.' : 'This has not started yet.');
        await q.query('update campus_outing_member set closed_at=coalesce(closed_at,$3) where outing_id=$1 and person_id=$2', [can.outingId, personId, now.toISOString()]);
        done = { done: true, action: 'close', listingId: tap.listingId!, ...await checkedInOf(q, can.outingId) };
      }
      await q.query('update campus_tap set used_at=$2 where code=$1', [tap.code, now.toISOString()]);
      return done;
    });
  } catch (error) {
    if (error instanceof CampusError) return { done: false, reason: 'refused', message: error.message };
    throw error;
  }
}

/** Who the person would be with if they joined now: the outing "I'm in" would pick, named only where they know someone. */
export async function wouldBeWith(q: Q, personId: string, listingId: string): Promise<{ known: string[]; others: number }> {
  const outings = await outingsOn(q, [listingId]), known = await knownTo(q, personId), times = await timesOut(q, personId);
  const { rows } = await q.query<{ id: string }>('select outing_id as id from campus_invite where invitee_id=$1 and outing_id=any($2::uuid[])', [personId, outings.map(outing => outing.id)]);
  const picked = pickOuting(outings, personId, known, new Set(rows.map(row => row.id)), times).outing;
  if (!picked) return { known: [], others: 0 };
  const members = picked.members.filter(member => member.personId !== personId), knownIds = members.filter(member => known.has(member.personId)).map(member => member.personId)
    .sort((a, b) => (times.get(b) ?? 0) - (times.get(a) ?? 0));
  const names = await firstNames(q, knownIds);
  return { known: knownIds.map(id => names.get(id)?.first ?? 'Someone'), others: members.length - knownIds.length };
}


/** How many of the person's outing have checked in, of how many are in it. */
export async function checkedInOf(q: Q, outingId: string): Promise<{ checkedIn: number; of: number }> {
  const { rows: [count] } = await q.query<{ here: number; of: number }>('select count(*) filter (where checked_in_at is not null)::int as here,count(*)::int as of from campus_outing_member where outing_id=$1', [outingId]);
  return { checkedIn: count.here, of: count.of };
}
