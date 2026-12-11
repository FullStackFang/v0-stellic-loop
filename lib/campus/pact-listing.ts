import 'server-only';
import type { Db, Q } from '../db';
import { CampusError } from './errors';
import { readSigned, signed } from './intent-mail';
import { resettle } from './intents';
import { knownTo, timesOut } from './knows';
import { imInWith } from './outings';
import { firstNames } from './people';
import { logStep } from './plan-steps';
import { commit, confirmed, isGoing, listingOf, lock, log, MOST, PARTY, partyOf, queue, releaseAll, sendAfterFrom, startOf, type Party } from './pact';

// "I'd go with…" on any event Loopd lists (openspec im-in-if, phase 2: design D2, D5, D9, D10 as built). The same engine
// as the deal page, keyed `listing:<uuid>`. A party is a person with an account (they pressed on the card, signed in, so
// they are proven at once) or a friend's name and email typed on the card. Going is being in an outing on the event, or
// for a typed friend, having been confirmed. Confirmed people with accounts are put in an outing; a Go with number held
// from the side panel must hold too, and the event's plan is resettled in the same loop.

export const listingKey = (id: string) => `listing:${id}`;
/** Addresses a person may type on the card in a day, across events (design D4, against cold email). */
export const MOST_TYPED = 10;
/** People the card offers, most-seen first (design D10). */
export const MOST_OFFERED = 8;
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]+\.[^\s@<>".]{2,}$/;

// ---- Handles: a person in the card's list, only for this person and this event ----

export const pickHandle = (me: string, listingId: string, personId: string) => signed('pact-pick:', [me, listingId, personId]);
export function readHandle(me: string, listingId: string, handle: unknown): string | null {
  if (typeof handle !== 'string') return null;
  const [who, listing, person] = readSigned('pact-pick:', handle) ?? [];
  return who === me && listing === listingId && typeof person === 'string' ? person : null;
}

// ---- Parties ----

/** The party for a person with an account on this event, made when new, proven: they pressed it signed in. */
async function personParty(q: Q, eventKey: string, personId: string, now: Date, proven = true): Promise<Party> {
  const first = (await firstNames(q, [personId])).get(personId)?.first ?? null;
  const { rows: [row] } = await q.query<Party>(
    `insert into campus_pact_party(event_key,person_id,name,proven_at) values($1,$2,$3,$4)
     on conflict (event_key,person_id) where person_id is not null do update set name=coalesce(excluded.name,campus_pact_party.name), proven_at=coalesce(campus_pact_party.proven_at,excluded.proven_at)
     returning ${PARTY}`, [eventKey, personId, first, proven ? now.toISOString() : null]);
  return row;
}
const lastOf = `(select c.type from campus_pact_commit c where c.party=p.id order by c.at desc, c.id desc limit 1)`;

/** The plan on the event, when it has one (an event people go with, or a plan on a want): its outing is where people go. */
async function planOf(q: Q, listingId: string): Promise<{ id: string; outingId: string } | null> {
  const { rows: [row] } = await q.query<{ id: string; outingId: string }>('select id, outing_id as "outingId" from campus_intent_plan where listing_id=$1 order by created_at limit 1', [listingId]);
  return row ?? null;
}
/**
 * Puts a person in an outing on the event: the plan's when there is one, else `near` (the outing of someone they go
 * with), else as "I'm in" does. Someone in an outing already stays where they are.
 */
async function putIn(q: Q, listingId: string, personId: string, near: string | null, now: Date): Promise<string> {
  const { rows: [held] } = await q.query<{ outingId: string }>('select outing_id as "outingId" from campus_outing_member where listing_id=$1 and person_id=$2', [listingId, personId]);
  if (held) return held.outingId;
  const plan = await planOf(q, listingId), into = plan?.outingId ?? near;
  if (into) {
    await q.query('insert into campus_outing_member(outing_id,listing_id,person_id,joined_at) values($1,$2,$3,$4) on conflict do nothing', [into, listingId, personId, now.toISOString()]);
    if (plan) await logStep(q, { planId: plan.id, personId, kind: 'going', by: 'rule' }, now);
    return into;
  }
  const { token } = await imInWith(q, personId, listingId, now);
  return (await q.query<{ id: string }>('select id from campus_outing where token=$1', [token])).rows[0].id;
}
async function live(q: Q, listingId: string, now: Date): Promise<number> {
  const start = await startOf(q, listingKey(listingId));
  if (start === null) throw new CampusError('That event is not there any more.');
  if (start <= now.getTime()) throw new CampusError('This event has started.');
  return start;
}

// ---- Reads for the card ----

export type CardPerson = { personId: string; in: boolean; maybe: boolean };
/**
 * Who the card offers: people the person knows, most-seen first, at most eight. `maybe`: only those who said Maybe here
 * and are not in (Bring someone, after I'm in).
 */
export async function cardPeople(q: Q, me: string, listingId: string, only: 'all' | 'maybe' = 'all'): Promise<CardPerson[]> {
  const [known, times] = await Promise.all([knownTo(q, me), timesOut(q, me)]);
  const ids = [...known.keys()].filter(id => id !== me);
  if (!ids.length) return [];
  const { rows } = await q.query<{ id: string; in: boolean; maybe: boolean }>(
    `select x.id, exists(select 1 from campus_outing_member m where m.listing_id=$1 and m.person_id=x.id) as in,
            coalesce((select ${lastOf}='maybe' from campus_pact_party p where p.event_key=$2 and p.person_id=x.id),false) as maybe
       from unnest($3::uuid[]) as x(id)`, [listingId, listingKey(listingId), ids]);
  const people = rows.filter(r => only === 'all' || (r.maybe && !r.in))
    .sort((a, b) => (times.get(b.id) ?? 0) - (times.get(a.id) ?? 0) || Number(b.maybe) - Number(a.maybe) || a.id.localeCompare(b.id));
  return people.slice(0, MOST_OFFERED).map(r => ({ personId: r.id, in: r.in, maybe: r.maybe }));
}

/** The person's own side of a listed event: their last answer, their live picks, who they were confirmed with. */
export type MineOnListing = { last: 'in' | 'maybe' | 'cant' | null; picks: { personId: string | null; name: string; status: 'pending' | 'accepted' }[]; with: string[] };
export async function mineOnListing(q: Q, me: string, listingId: string): Promise<MineOnListing | null> {
  const eventKey = listingKey(listingId);
  const { rows: [p] } = await q.query<{ id: string; last: MineOnListing['last'] }>(`select p.id, ${lastOf} as last from campus_pact_party p where p.event_key=$1 and p.person_id=$2`, [eventKey, me]);
  if (!p) return null;
  const { rows: picks } = await q.query<{ personId: string | null; name: string | null; status: 'pending' | 'accepted' }>(
    `select r.person_id as "personId", r.name, k.status from campus_pact k join campus_pact_party r on r.id=k.recipient
      where k.sender=$1 and k.status in ('pending','accepted') order by k.created_at`, [p.id]);
  const { rows: matches } = await q.query<{ parties: { party: string; with: string[] }[] }>('select parties from campus_pact_match where event_key=$1 order by at', [eventKey]);
  const together = new Set<string>();
  for (const m of matches) for (const x of m.parties) {
    if (x.party === p.id) x.with.forEach(w => together.add(w));
    else if (x.with.includes(p.id)) together.add(x.party);
  }
  together.delete(p.id);
  const { rows: names } = together.size ? await q.query<{ name: string }>('select name from campus_pact_party where id=any($1) and name is not null order by name', [[...together]]) : { rows: [] };
  return { last: p.last, picks: picks.map(k => ({ personId: k.personId, name: k.name ?? 'Someone', status: k.status })), with: names.map(n => n.name) };
}

// ---- Writes: each takes the event's lock and settles ----

/** I'm in from the card, and Go anyway: in an outing on the event, kept as a commitment; whoever waited on them is settled. */
export async function inOnListing(db: Db, me: string, listingId: string, now: Date = new Date()): Promise<void> {
  await db.tx(q => inOnListingIn(q, me, listingId, now));
}
async function inOnListingIn(q: Q, me: string, listingId: string, now: Date) {
  const eventKey = listingKey(listingId);
  await lock(q, eventKey);
  await live(q, listingId, now);
  const party = await personParty(q, eventKey, me, now);
  await putIn(q, listingId, me, null, now);
  await commit(q, eventKey, party.id, 'in', 'card', now);
  const { rows } = await q.query<{ id: string }>(`update campus_pact set status='accepted', closed_at=$2 where recipient=$1 and status='pending' returning id`, [party.id, now.toISOString()]);
  for (const r of rows) await log(q, eventKey, 'accepted', { pact: r.id, party: party.id, detail: { by: 'in' } }, now);
  await settleListing(q, eventKey, now);
}

export type Typed = { name: string; email: string };
/**
 * Maybe on the card, or Bring someone after I'm in: up to three people, from the card's list (by handle, already read)
 * or typed (a first name and an email). After Maybe a pick is a condition; after I'm in, an invitation. The person
 * is proven, so the picks wait the usual time and go out; someone already in holds the condition at once.
 */
export async function pickOnListing(db: Db, o: { me: string; listingId: string; answer: 'in' | 'maybe'; people: string[]; typed: Typed[]; now?: Date }) {
  const now = o.now ?? new Date(), eventKey = listingKey(o.listingId);
  const typed = o.typed.map(t => ({ name: t.name.trim(), email: t.email.trim().toLowerCase() }));
  if (typed.some(t => !t.name || t.name.length > 80 || t.email.length > 254 || !EMAIL.test(t.email))) throw new CampusError('Give a first name and an email.');
  const people = [...new Set(o.people)].filter(id => id !== o.me), emails = [...new Set(typed.map(t => t.email))];
  if (!people.length && !emails.length) throw new CampusError('Add someone first.');
  return db.tx(async q => {
    await lock(q, eventKey);
    const start = await live(q, o.listingId, now);
    const sender = await personParty(q, eventKey, o.me, now);
    const targets: Party[] = [];
    for (const id of people) targets.push(await personParty(q, eventKey, id, now, false));
    for (const t of typed) if (!targets.some(x => x.email === t.email)) targets.push(await partyOf(q, eventKey, t.email, t.name));
    const { rows: held } = await q.query<{ recipient: string; status: string; inviteId: string | null }>('select recipient, status, invite_id as "inviteId" from campus_pact where sender=$1', [sender.id]);
    const liveHeld = held.filter(h => h.status === 'pending' || h.status === 'accepted');
    const fresh = targets.filter(t => !liveHeld.some(h => h.recipient === t.id));
    if (fresh.some(t => held.some(h => h.recipient === t.id && (h.status !== 'released' || h.inviteId)))) throw new CampusError('You already asked them.');
    if (liveHeld.length + fresh.length > MOST) throw new CampusError('Three is the most.');
    const newTyped = fresh.filter(t => !t.personId).length;
    if (newTyped) {
      const { rows: [day] } = await q.query<{ n: number }>(
        `select count(*)::int as n from campus_pact k join campus_pact_party s on s.id=k.sender join campus_pact_party r on r.id=k.recipient
          where s.person_id=$1 and r.person_id is null and k.created_at > $2`, [o.me, new Date(now.getTime() - 86_400_000).toISOString()]);
      if (day.n + newTyped > MOST_TYPED) throw new CampusError(`${MOST_TYPED} new addresses a day is the most.`);
    }
    const going = new Map<string, boolean>();
    for (const t of fresh) going.set(t.id, await isGoing(q, t));
    if (o.answer === 'in' && fresh.some(t => going.get(t.id))) throw new CampusError('They’re in already.');
    if (o.answer === 'in') {
      if (!await isGoing(q, sender)) { await putIn(q, o.listingId, o.me, null, now); await commit(q, eventKey, sender.id, 'in', 'card', now); }
    } else await commit(q, eventKey, sender.id, 'maybe', 'card', now);
    for (const t of fresh) {
      const status = going.get(t.id) ? 'accepted' : 'pending', sendAfter = status === 'pending' ? sendAfterFrom(start, now).toISOString() : null;
      const { rows: [pact] } = await q.query<{ id: string }>(
        `insert into campus_pact(event_key,sender,recipient,status,source,send_after,created_at) values($1,$2,$3,$4,'card',$5,$6)
         on conflict (sender,recipient) do update set status=excluded.status, send_after=excluded.send_after, created_at=excluded.created_at, closed_at=null
         returning id`, [eventKey, sender.id, t.id, status, sendAfter, now.toISOString()]);
      await log(q, eventKey, 'picked', { pact: pact.id, party: sender.id, detail: { status, typed: !t.personId } }, now);
    }
    await settleListing(q, eventKey, now);
    return { party: sender.id };
  });
}

/** Taking a pick off on the card: a pick not sent yet sends nothing. By the person's id, or a typed address. */
export async function releaseOnListing(db: Db, me: string, listingId: string, who: { personId?: string; email?: string }, now: Date = new Date()): Promise<boolean> {
  const eventKey = listingKey(listingId);
  return db.tx(async q => {
    await lock(q, eventKey);
    const { rows: [pact] } = await q.query<{ id: string; sender: string }>(
      `update campus_pact k set status='released', closed_at=$4 from campus_pact_party s, campus_pact_party r
        where k.sender=s.id and k.recipient=r.id and s.event_key=$1 and s.person_id=$2 and k.status='pending'
          and (r.person_id=$3 or (r.email is not null and r.email=$5)) returning k.id, k.sender`,
      [eventKey, me, who.personId ?? null, now.toISOString(), who.email?.trim().toLowerCase() ?? null]);
    if (pact) await log(q, eventKey, 'released', { pact: pact.id, party: pact.sender }, now);
    return !!pact;
  });
}

/**
 * Can't on any listed event (design D10): kept as a commitment, the person's own picks taken back, out of their outing
 * unless they checked in, and on an event with a plan, "Can't" on it, as Go with's Can't does.
 */
export async function cantOnListing(db: Db, me: string, listingId: string, now: Date = new Date()): Promise<void> {
  const eventKey = listingKey(listingId);
  await db.tx(async q => {
    await lock(q, eventKey);
    const party = await personParty(q, eventKey, me, now);
    const { rows: [here] } = await q.query<{ outingId: string; checked: boolean }>('select outing_id as "outingId", checked_in_at is not null as checked from campus_outing_member where listing_id=$1 and person_id=$2', [listingId, me]);
    if (here?.checked) throw new CampusError('You have checked in, so you are staying in.');
    await commit(q, eventKey, party.id, 'cant', 'card', now);
    await releaseAll(q, party.id, now);
    const plan = await planOf(q, listingId);
    if (plan) {
      const { rows } = await q.query(`update campus_plan_answer set answer='cant', at=$3, stayed_at=null where plan_id=$1 and person_id=$2 and answer='can' returning 1`, [plan.id, me, now.toISOString()]);
      if (rows.length) await logStep(q, { planId: plan.id, personId: me, kind: 'cant', by: 'person' }, now);
    }
    if (here) {
      await q.query('delete from campus_outing_member where outing_id=$1 and person_id=$2', [here.outingId, me]);
      await q.query('delete from campus_invite where outing_id=$1 and inviter_id=$2', [here.outingId, me]);
      await q.query('delete from campus_outing o where o.id=$1 and not o.open_to_anyone and not exists(select 1 from campus_outing_member m where m.outing_id=o.id) and not exists(select 1 from campus_intent_plan ip where ip.outing_id=o.id)', [here.outingId]);
      if (plan) await logStep(q, { planId: plan.id, personId: me, kind: 'dropped', by: 'person' }, now);
      await log(q, eventKey, 'left', { party: party.id }, now);
    }
  });
}

/**
 * Works out who is confirmed on a listed event and puts them in: people with accounts in an outing (the plan's, or the
 * one of someone they go with, else a new one), typed friends in the match only. A Go with number held on the event's
 * plan is a second condition, checked in the same pass. Then the plan is resettled, and round again until neither
 * adds anyone (design D5). Call inside a transaction holding the event's lock.
 */
export async function settleListing(q: Q, eventKey: string, now: Date): Promise<string[]> {
  const listingId = listingOf(eventKey);
  if (!listingId) return [];
  const plan = await planOf(q, listingId), all: string[] = [];
  for (let round = 0; round < 60; round++) {
    const { rows: parties } = await q.query<Party & { last: string | null }>(`select ${PARTY.split(', ').map(c => `p.${c}`).join(', ')}, ${lastOf} as last from campus_pact_party p where p.event_key=$1`, [eventKey]);
    const { rows: pacts } = await q.query<{ sender: string; recipient: string }>(`select sender, recipient from campus_pact where event_key=$1 and status in ('pending','accepted')`, [eventKey]);
    const { rows: members } = await q.query<{ id: string; outingId: string }>('select person_id as id, outing_id as "outingId" from campus_outing_member where listing_id=$1', [listingId]);
    const { rows: matched } = await q.query<{ id: string }>(`select distinct x->>'party' as id from campus_pact_match m, jsonb_array_elements(m.parties) x where m.event_key=$1`, [eventKey]);
    const { rows: mins } = plan ? await q.query<{ id: string; min: number }>(
      `select a.person_id as id, m.min_people as min from campus_plan_answer a join campus_intent_plan ip on ip.id=a.plan_id
         join campus_intent_member m on m.intent_id=ip.intent_id and m.person_id=a.person_id and m.left_at is null where a.plan_id=$1 and a.answer='can'`, [plan.id]) : { rows: [] };
    const outingOf = new Map(members.map(m => [m.id, m.outingId])), seen = new Set(matched.map(m => m.id)), minOf = new Map(mins.map(m => [m.id, m.min]));
    const names = new Map<string, string[]>();
    for (const k of pacts) names.set(k.sender, [...names.get(k.sender) ?? [], k.recipient]);
    const going = (p: Party & { last: string | null }) => p.personId ? outingOf.has(p.personId) : seen.has(p.id) && p.last !== 'cant';
    const match = parties.map(p => {
      const mine = names.get(p.id) ?? [], maybe = p.last === 'maybe';
      return { id: p.id, going: going(p), said: !!p.provenAt && ((maybe && mine.length > 0) || p.last === 'in'), names: maybe ? mine : [], min: maybe && p.personId ? minOf.get(p.personId) ?? null : null };
    });
    const inParties = new Set(parties.flatMap(p => p.personId && outingOf.has(p.personId) ? [p.personId] : []));
    const set = confirmed(match, members.length - inParties.size);
    const fresh = parties.filter(p => set.has(p.id) && !going(p));
    if (fresh.length) {
      const byId = new Map(parties.map(p => [p.id, p]));
      for (const p of fresh) {
        if (!p.personId) continue;
        // Near the people they go with: a pick in an outing already, or someone confirmed with them now.
        const near = (names.get(p.id) ?? []).map(id => byId.get(id)?.personId).find(id => id && outingOf.has(id));
        outingOf.set(p.personId, await putIn(q, listingId, p.personId, near ? outingOf.get(near)! : null, now));
      }
      const record = fresh.map(p => {
        const held = (names.get(p.id) ?? []).filter(n => set.has(n)), min = match.find(m => m.id === p.id)?.min ?? null;
        return { party: p.id, with: held, conditions: [...held.length ? [{ kind: 'people', source: 'card' }] : [], ...min ? [{ kind: 'count', n: min, source: 'panel' }] : []] };
      });
      const { rows: [m] } = await q.query<{ id: string }>('insert into campus_pact_match(event_key,parties,at) values($1,$2,$3) returning id', [eventKey, JSON.stringify(record), now.toISOString()]);
      for (const p of fresh) {
        await log(q, eventKey, 'confirmed', { party: p.id, detail: { match: m.id } }, now);
        await queue(q, p.id, 'on', m.id, now);
      }
      all.push(...fresh.map(p => p.id));
    }
    const added = plan ? await resettle(q, plan.id, now, false) : [];
    if (!fresh.length && !added.length) break;
  }
  return all;
}

