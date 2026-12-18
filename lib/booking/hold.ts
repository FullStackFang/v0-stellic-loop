import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { canAccessLoop, type Principal } from '../emba/access';
import { CampusError } from '../campus/errors';
import { zoned } from '../campus/time';
import { report } from '../errors/logged';
import { accountOf, payReady } from '../pay/pay';
import type { HoldApi } from '../pay/hold-api';
import { bookingReady, type Who } from './booking';
import { cardColumns } from './card-on';
import { bookTotal } from './fee';

// Pay only if it goes (openspec pay-if-it-goes; public/demo/mockups-pay-if-it-goes.html). On an outing that asks for a
// card, I'm in saves the card on the Stripe account of a group the organizer runs and charges nothing. The join that
// reaches the number marks the outing as gone, and every saved card is then charged once. If the time to decide by
// passes first, nobody is charged and the cards are forgotten. A ticket's state is written from Stripe's own answer to
// each charge: nothing here waits for a webhook.

/** Whether the tables this needs are all there: booking, Loopd Pay, and this change's own migration. */
export const cardsReady = async (q: Q) => await bookingReady(q) && await payReady(q) && await cardColumns(q);

export type CardState = 'saved' | 'paid' | 'failed' | 'refunded';
const uuid = z.uuid();
const SESSION = /^cs_[A-Za-z0-9_]{8,200}$/;
const own = (who: Who) => { if (who.clientId !== null) throw new CampusError('Only you can do that, signed in on the site.'); };
const SOON = 'Loopd Pay is coming soon.';
const GONE = 'This outing is gone.';

type Facts = { organizerId: string; title: string; tz: string; startsAt: string; priceCents: number; need: number; most: number | null; bookedAt: string | null;
  card: boolean; payOrgId: string | null; payLoopId: string | null; decideAt: string | null; wentAt: string | null; lapsedAt: string | null };
async function facts(q: Q, bookingId: string, lock = false): Promise<Facts> {
  if (!uuid.safeParse(bookingId).success) throw new CampusError(GONE);
  const { rows: [row] } = await q.query<Facts>(`select organizer_id as "organizerId",title,tz,starts_at as "startsAt",price_cents as "priceCents",need,most,booked_at as "bookedAt",
    card,pay_org_id as "payOrgId",pay_loop_id as "payLoopId",decide_at as "decideAt",went_at as "wentAt",lapsed_at as "lapsedAt" from booking where id=$1 and cancelled_at is null${lock ? ' for update' : ''}`, [bookingId]);
  if (!row) throw new CampusError(GONE);
  return row;
}
const time = (value: string | Date | null) => value ? new Date(value).getTime() : null;
/** The time to decide by passed before the number was reached. */
const lapsed = (f: Facts, now: Date) => f.card && !f.wentAt && (!!f.lapsedAt || (time(f.decideAt) ?? Infinity) <= now.getTime());
const others = async (q: Q, bookingId: string, organizerId: string) => (await q.query<{ n: number }>('select count(*)::int as n from booking_ticket where booking_id=$1 and left_at is null and person_id<>$2', [bookingId, organizerId])).rows[0].n;

/** A ticket whose card was given on other terms than the outing's now (design D3, D9) is handed back: its holder is asked again. */
const release = (q: Q, bookingId: string) => q.query(`update booking_ticket t set left_at=now() from booking b where b.id=t.booking_id and t.booking_id=$1 and t.left_at is null and t.card_state='saved' and b.went_at is null
  and (not b.card or t.held_cents is distinct from b.price_cents or t.held_need is distinct from b.need or t.held_by is distinct from b.decide_at)`, [bookingId]);

export type PayGroup = { orgId: string; loopId: string; name: string };
/** The groups this person owns or organizes whose Loopd Pay can take payments: where an outing's money may land (design D1). */
export async function payGroups(db: Db, who: Who): Promise<PayGroup[]> {
  if (who.clientId !== null || !await cardsReady(db)) return [];
  return (await db.query<PayGroup>(`select a.org_id as "orgId",a.loop_id as "loopId",coalesce(l.name,o.name) as name from group_pay_account a
    join emba_loop l on l.org_id=a.org_id and l.id=a.loop_id join emba_organization o on o.id=a.org_id
    where a.ready and exists(select 1 from emba_role r where r.org_id=a.org_id and r.loop_id=a.loop_id and r.person_id=$1 and r.role in ('owner','organizer')) order by name`, [who.personId])).rows;
}

const flag = z.union([z.boolean(), z.enum(['true', 'false', 'on', '']).transform(value => value === 'true' || value === 'on')]).optional().transform(value => value ?? false);
const cardSchema = z.object({ card: flag, payGroup: z.string().optional(), decideDate: z.string().optional(), decideTime: z.string().optional() });
/**
 * The organizer switches paying by card on or off, and sets the group paid and the time to decide by. The group and the
 * switch itself change only while nobody else is in; a new time asks everyone who gave a card to give it again.
 */
export async function setCard(db: Db, principal: Principal, bookingId: string, input: unknown, api: HoldApi | null, now = new Date()): Promise<void> {
  const read = cardSchema.safeParse(input);
  if (!read.success) throw new CampusError('Check the details and try again.');
  const want = read.data, ready = await cardsReady(db);
  if (!want.card && !ready) return;
  if (want.card && (!api || !ready)) throw new CampusError(SOON);
  await db.tx(async q => {
    const f = await facts(q, bookingId, true);
    own(principal); if (f.organizerId !== principal.personId) throw new CampusError('Only the organizer can do that.');
    if (!want.card) {
      if (!f.card) return;
      if (f.wentAt) throw new CampusError('Cards were charged, so paying by card stays on.');
      if (await others(q, bookingId, f.organizerId)) throw new CampusError('People have given a card. Call it off, or leave paying by card on.');
      await q.query('update booking set card=false,pay_org_id=null,pay_loop_id=null,decide_at=null,lapsed_at=null where id=$1', [bookingId]);
      return;
    }
    const [orgId, loopId] = (want.payGroup ?? '').split('/');
    if (!uuid.safeParse(orgId).success || !uuid.safeParse(loopId).success) throw new CampusError('Pick the group the money goes to.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(want.decideDate ?? '') || !/^\d{2}:\d{2}$/.test(want.decideTime ?? '')) throw new CampusError('Pick the day and time to decide by.');
    const decideAt = zoned(f.tz, `${want.decideDate}T${want.decideTime}`), same = time(f.decideAt) === decideAt.getTime(), sameGroup = f.payOrgId === orgId && f.payLoopId === loopId;
    if (f.card && same && sameGroup) return;
    if (f.wentAt || f.lapsedAt) throw new CampusError('It has been decided, so paying by card stays as it is.');
    if (decideAt.getTime() <= now.getTime()) throw new CampusError('The time to decide by has to be still to come.');
    if (decideAt.getTime() >= time(f.startsAt)!) throw new CampusError('The time to decide by has to be before it starts.');
    if (!(f.card && sameGroup)) {
      if (await others(q, bookingId, f.organizerId)) throw new CampusError('Others are in already. Paying by card is set before anyone else is in.');
      if (!await canAccessLoop(q, principal, orgId, loopId, 'manage')) throw new CampusError('Only an owner or organizer of that group can send its money there.');
      if (!(await accountOf(q, { orgId, loopId }))?.ready) throw new CampusError('Finish setting up Loopd Pay for that group first.');
    }
    await q.query('update booking set card=true,pay_org_id=$2,pay_loop_id=$3,decide_at=$4 where id=$1', [bookingId, orgId, loopId, decideAt.toISOString()]);
    await release(q, bookingId);
  });
  if (api && ready) await settleUp(db, api, bookingId, now);
}

/** After the organizer changed the outing: cards given on the old price or number are let go, and forgotten at Stripe. */
export async function afterChange(db: Db, bookingId: string, api: HoldApi | null, now = new Date()): Promise<void> {
  if (!await cardsReady(db)) return;
  await release(db, bookingId);
  if (api) await settleUp(db, api, bookingId, now);
}
/** Before the organizer changes the outing: once cards were charged, the price is the one they were charged. */
export async function beforeChange(db: Db, bookingId: string, priceCents: number | null): Promise<void> {
  if (!await cardsReady(db)) return;
  const f = await facts(db, bookingId);
  if (f.wentAt && priceCents !== null && priceCents !== f.priceCents) throw new CampusError('Cards were charged, so the price stays as it is.');
}
/** Before the organizer calls it off: anyone charged is refunded first, so no one pays for an outing that is gone. */
export async function beforeCancel(db: Db, bookingId: string): Promise<void> {
  if (!await cardsReady(db)) return;
  if ((await db.query("select 1 from booking_ticket where booking_id=$1 and card_state='paid' limit 1", [bookingId])).rows.length) throw new CampusError('Refund everyone who paid by card first, then call it off.');
}

export type Started = { session: string; secret: string; account: string };
/** I'm in, on an outing that asks for a card: starts the saving of one. Answers what the sheet finishes it with. */
export async function startSave(db: Db, who: Who, bookingId: string, api: HoldApi | null, returnUrl: string, now = new Date()): Promise<Started> {
  own(who);
  if (!api || !await cardsReady(db)) throw new CampusError(SOON);
  const found = await db.tx(async q => {
    const f = await facts(q, bookingId);
    if (!f.card) throw new CampusError('This outing does not ask for a card.');
    if (f.organizerId === who.personId) throw new CampusError('You organize it: there is nothing for you to pay.');
    if (lapsed(f, now)) throw new CampusError(`It did not reach ${f.need} in time, so it is not going ahead.`);
    const { rows: [mine] } = await q.query<{ state: CardState | null; left: boolean }>('select card_state as state,left_at is not null as left from booking_ticket where booking_id=$1 and person_id=$2', [bookingId, who.personId]);
    const holds = !!mine && !mine.left;
    if (holds && (mine.state === 'saved' || mine.state === 'paid')) throw new CampusError('You are in already.');
    if (!holds && f.bookedAt) throw new CampusError('It\'s booked. Ask the organizer if there\'s room for one more.');
    if (!holds && f.most !== null && await others(q, bookingId, '00000000-0000-0000-0000-000000000000') >= f.most) throw new CampusError(`It's full: ${f.most} have tickets.`);
    const account = await accountOf(q, { orgId: f.payOrgId!, loopId: f.payLoopId! });
    if (!account?.ready) throw new CampusError('This outing is not taking cards right now.');
    const { rows: [person] } = await q.query<{ name: string }>('select coalesce(name,\'Someone\') as name from person where id=$1', [who.personId]);
    const { rows: [known] } = await q.query<{ customer: string }>('select stripe_customer as customer from pay_customer where stripe_account=$1 and person_id=$2', [account.account, who.personId]);
    return { f, account: account.account, name: person?.name ?? 'Someone', customer: known?.customer ?? null };
  });
  let customer = found.customer;
  if (!customer) {
    const made = await api.customer(found.account, found.name);
    // Two presses at once: the first customer written is the person's.
    await db.query('insert into pay_customer(stripe_account,person_id,stripe_customer) values($1,$2,$3) on conflict(stripe_account,person_id) do nothing', [found.account, who.personId, made]);
    customer = (await db.query<{ customer: string }>('select stripe_customer as customer from pay_customer where stripe_account=$1 and person_id=$2', [found.account, who.personId])).rows[0].customer;
  }
  // The terms the card is given on travel with it, so a card is never charged on terms its holder did not see.
  const session = await api.saveSession({ account: found.account, customer, returnUrl,
    metadata: { booking: bookingId, person: who.personId, cents: String(found.f.priceCents), need: String(found.f.need), by: String(time(found.f.decideAt)) } });
  return { session: session.id, secret: session.secret, account: found.account };
}

/**
 * The sheet says a card was saved: Stripe is asked, and only its answer is believed. The person then holds a ticket.
 * If that brings the count to the number, or the outing has gone already, cards are charged. Answers where their card stands.
 */
export async function saveCard(db: Db, who: Who, bookingId: string, sessionId: string, api: HoldApi | null, now = new Date()): Promise<CardState> {
  own(who);
  if (!api || !await cardsReady(db)) throw new CampusError(SOON);
  if (!SESSION.test(sessionId)) throw new CampusError('That card could not be saved. Try again.');
  const before = await facts(db, bookingId);
  const account = before.card ? await accountOf(db, { orgId: before.payOrgId!, loopId: before.payLoopId! }) : null;
  if (!account) throw new CampusError('This outing does not ask for a card.');
  const got = await api.saved(account.account, sessionId);
  if (!got.done || !got.card || !got.customer || got.metadata.booking !== bookingId || got.metadata.person !== who.personId) throw new CampusError('Stripe has not finished saving that card. Try again.');
  const card = got.card;
  const kept = await db.tx(async q => {
    const f = await facts(q, bookingId, true);
    const { rows: [mine] } = await q.query<{ state: CardState | null; left: boolean; card: string | null; spot: number }>('select card_state as state,left_at is not null as left,stripe_card as card,spot from booking_ticket where booking_id=$1 and person_id=$2 for update', [bookingId, who.personId]);
    const holds = !!mine && !mine.left;
    // Asked twice about one card, or already paid: nothing more to write.
    if (holds && (mine.state === 'paid' || mine.card === card)) return true;
    if (!f.card || lapsed(f, now)) return `It did not reach ${f.need} in time, so it is not going ahead. Nothing was charged.`;
    if (got.metadata.cents !== String(f.priceCents) || got.metadata.need !== String(f.need) || got.metadata.by !== String(time(f.decideAt))) return 'The outing changed while you were giving your card. Press I\'m in again.';
    if (!holds && f.most !== null && await others(q, bookingId, '00000000-0000-0000-0000-000000000000') >= f.most) return `It's full: ${f.most} have tickets.`;
    const held = [got.customer, card, got.last4, f.priceCents, f.need, f.decideAt];
    if (mine) await q.query(`update booking_ticket set left_at=null,joined_at=case when left_at is null then joined_at else now() end,way=null,back=null,back_at=null,asked_at=null,stripe_pay=null,paid_cents=null,
      stripe_customer=$3,stripe_card=$4,card_last4=$5,card_state='saved',held_cents=$6,held_need=$7,held_by=$8 where booking_id=$1 and person_id=$2`, [bookingId, who.personId, ...held]);
    else {
      const { rows: [next] } = await q.query<{ spot: number }>('select coalesce(max(spot),0)+1 as spot from booking_ticket where booking_id=$1', [bookingId]);
      await q.query(`insert into booking_ticket(booking_id,person_id,spot,stripe_customer,stripe_card,card_last4,card_state,held_cents,held_need,held_by) values($1,$2,$3,$4,$5,$6,'saved',$7,$8,$9)`, [bookingId, who.personId, next.spot, ...held]);
    }
    // The number is reached by the organizer and everyone whose card is saved (design D6). Only one join can mark it.
    if (!f.wentAt) await q.query(`update booking set went_at=now() where id=$1 and went_at is null and need<=(select count(*) from booking_ticket t where t.booking_id=$1 and t.left_at is null and (t.person_id=$2 or t.card_state='saved'))`, [bookingId, f.organizerId]);
    return true;
  });
  if (kept !== true) { await api.forget(account.account, card).catch(error => report('lib/booking/hold: forget a card not kept', error)); throw new CampusError(kept); }
  await settleUp(db, api, bookingId, now);
  return (await db.query<{ state: CardState }>('select card_state as state from booking_ticket where booking_id=$1 and person_id=$2', [bookingId, who.personId])).rows[0].state;
}

/**
 * Brings an outing's cards to where they should be, and may be run any number of times: marks an outing whose time
 * passed; charges, once each, the saved cards of an outing that has gone (design D4, D5); and removes at Stripe every
 * card that is no longer wanted: charged, refused, handed back, lapsed or called off.
 */
export async function settleUp(db: Db, api: HoldApi, bookingId: string, now = new Date()): Promise<void> {
  await db.query('update booking set lapsed_at=$2 where id=$1 and card and went_at is null and lapsed_at is null and cancelled_at is null and decide_at<=$2', [bookingId, now.toISOString()]);
  const { rows: due } = await db.query<{ personId: string; customer: string; card: string; cents: number; title: string; account: string }>(`select t.person_id as "personId",t.stripe_customer as customer,t.stripe_card as card,b.price_cents as cents,b.title,a.stripe_account as account
    from booking_ticket t join booking b on b.id=t.booking_id join group_pay_account a on a.org_id=b.pay_org_id and a.loop_id=b.pay_loop_id
    where b.id=$1 and b.card and b.went_at is not null and b.cancelled_at is null and t.left_at is null and t.card_state='saved' and t.stripe_card is not null and t.stripe_customer is not null and t.held_cents=b.price_cents order by t.spot`, [bookingId]);
  for (const each of due) {
    const total = bookTotal(each.cents);
    // A failure that is not the card's own answer (the network, Stripe down) leaves the ticket waiting: the sweep asks again, with the same key.
    const answer = await api.charge({ account: each.account, customer: each.customer, card: each.card, cents: total.chargeCents, feeCents: total.loopdCents, name: each.title, key: `book:${bookingId}:${each.personId}:${each.card}`,
      metadata: { booking: bookingId, person: each.personId } }).catch(error => { report('lib/booking/hold: charge', error); return null; });
    if (!answer) continue;
    if (answer.paid) await db.query("update booking_ticket set card_state='paid',stripe_pay=$3,paid_cents=$4 where booking_id=$1 and person_id=$2 and card_state='saved'", [bookingId, each.personId, answer.intent, total.chargeCents]);
    else await db.query("update booking_ticket set card_state='failed' where booking_id=$1 and person_id=$2 and card_state='saved'", [bookingId, each.personId]);
  }
  const { rows: spare } = await db.query<{ personId: string; card: string; account: string }>(`select t.person_id as "personId",t.stripe_card as card,a.stripe_account as account
    from booking_ticket t join booking b on b.id=t.booking_id join group_pay_account a on a.org_id=b.pay_org_id and a.loop_id=b.pay_loop_id
    where b.id=$1 and t.stripe_card is not null and (t.left_at is not null or t.card_state is distinct from 'saved' or b.cancelled_at is not null or b.lapsed_at is not null or not b.card)`, [bookingId]);
  for (const each of spare) {
    const gone = await api.forget(each.account, each.card).then(() => true, error => { report('lib/booking/hold: forget', error); return false; });
    if (gone) await db.query('update booking_ticket set stripe_card=null where booking_id=$1 and person_id=$2 and stripe_card=$3', [bookingId, each.personId, each.card]);
  }
}

/** The scheduled pass (design D7): every outing whose time has passed, or that still holds a card it should not, is settled. */
export async function sweepCards(db: Db, api: HoldApi | null, now = new Date()): Promise<{ settled: number }> {
  if (!api || !await cardsReady(db)) return { settled: 0 };
  const { rows } = await db.query<{ id: string }>(`select b.id from booking b where b.card and (
      (b.went_at is null and b.lapsed_at is null and b.cancelled_at is null and b.decide_at<=$1)
      or exists(select 1 from booking_ticket t where t.booking_id=b.id and t.stripe_card is not null
        and (b.went_at is not null or b.lapsed_at is not null or b.cancelled_at is not null or t.left_at is not null or t.card_state is distinct from 'saved'))) limit 200`, [now.toISOString()]);
  for (const { id } of rows) await settleUp(db, api, id, now).catch(error => report('lib/booking/hold: sweep', error));
  return { settled: rows.length };
}

const personSchema = z.object({ personId: uuid });
async function asOrganizer(q: Q, who: Who, bookingId: string) { own(who); const f = await facts(q, bookingId, true); if (f.organizerId !== who.personId) throw new CampusError('Only the organizer can do that.'); return f; }
/** The organizer asks someone whose card was refused to pay (design D10). Their page then opens on it. */
export async function askAgain(db: Db, who: Who, bookingId: string, input: unknown): Promise<void> {
  const { personId } = personSchema.parse(input);
  if (!await cardsReady(db)) throw new CampusError(SOON);
  await db.tx(async q => {
    await asOrganizer(q, who, bookingId);
    const { rows } = await q.query("update booking_ticket set asked_at=now() where booking_id=$1 and person_id=$2 and left_at is null and card_state='failed' returning 1", [bookingId, personId]);
    if (!rows.length) throw new CampusError('There is no refused card to ask about.');
  });
}
/** The organizer gives one person's card payment back, whole. */
export async function refundTicket(db: Db, who: Who, bookingId: string, input: unknown, api: HoldApi | null): Promise<void> {
  const { personId } = personSchema.parse(input);
  if (!api || !await cardsReady(db)) throw new CampusError(SOON);
  const found = await db.tx(async q => {
    const f = await asOrganizer(q, who, bookingId);
    const { rows: [ticket] } = await q.query<{ intent: string | null }>("select stripe_pay as intent from booking_ticket where booking_id=$1 and person_id=$2 and card_state='paid'", [bookingId, personId]);
    const account = f.payOrgId && f.payLoopId ? await accountOf(q, { orgId: f.payOrgId, loopId: f.payLoopId }) : null;
    if (!account || !ticket?.intent) throw new CampusError('There is no card payment to refund.');
    return { account: account.account, intent: ticket.intent };
  });
  await api.refund(found.account, found.intent);
  await bookRefunded(db, found.account, found.intent);
}
/** A full refund made at Stripe, from Loopd or from the group's own Stripe dashboard. */
export async function bookRefunded(db: Db, account: string, intent: string): Promise<void> {
  if (!await cardsReady(db)) return;
  await db.query(`update booking_ticket t set card_state='refunded' from booking b, group_pay_account a
    where t.stripe_pay=$1 and t.card_state='paid' and b.id=t.booking_id and a.org_id=b.pay_org_id and a.loop_id=b.pay_loop_id and a.stripe_account=$2`, [intent, account]);
}

export type CardRow = { state: CardState | null; last4: string | null; asked: boolean };
export type HoldView = {
  /** off: no card asked. soon: asked, but this server has no Stripe keys. open: waiting for the number. on: gone, cards charged. lapsed: the time passed. */
  state: 'off' | 'soon' | 'open' | 'on' | 'lapsed';
  decideAt: string | null; payGroup: string | null;
  /** The viewer's own card, when they hold a ticket. */
  mine: CardRow | null;
  /** Everyone's, by person, for the organizer alone. */
  rows: Record<string, CardRow> | null;
  /** What was charged (gone) or would be (waiting): how many, the sum, Stripe's fee, Loopd's share and what lands. */
  money: { count: number; cents: number; feeCents: number; loopdCents: number; landsCents: number } | null;
};
const OFF: HoldView = { state: 'off', decideAt: null, payGroup: null, mine: null, rows: null, money: null };
/** An outing's cards as `who` sees them: their own card's state; the organizer also sees everyone's and the money. */
export async function holdView(db: Db, who: Who | null, bookingId: string, api: HoldApi | null, now = new Date()): Promise<HoldView> {
  if (!uuid.safeParse(bookingId).success || !await cardsReady(db)) return OFF;
  const { rows: [f] } = await db.query<Facts>(`select organizer_id as "organizerId",title,tz,starts_at as "startsAt",price_cents as "priceCents",need,most,booked_at as "bookedAt",
    card,pay_org_id as "payOrgId",pay_loop_id as "payLoopId",decide_at as "decideAt",went_at as "wentAt",lapsed_at as "lapsedAt" from booking where id=$1 and cancelled_at is null`, [bookingId]);
  if (!f?.card) return OFF;
  const me = who && who.clientId === null ? who.personId : null, isOrganizer = me === f.organizerId;
  const { rows: tickets } = await db.query<{ personId: string; state: CardState | null; last4: string | null; asked: boolean; paidCents: number | null }>(
    'select person_id as "personId",card_state as state,card_last4 as last4,asked_at is not null as asked,paid_cents as "paidCents" from booking_ticket where booking_id=$1 and left_at is null', [bookingId]);
  const row = (each: typeof tickets[number]): CardRow => ({ state: each.state, last4: each.last4, asked: each.asked });
  const mine = tickets.find(each => each.personId === me);
  const state = f.wentAt ? 'on' : lapsed(f, now) ? 'lapsed' : api ? 'open' : 'soon';
  const one = bookTotal(f.priceCents), paid = tickets.filter(each => each.state === 'paid'), count = state === 'on' ? paid.length : state === 'lapsed' ? 0 : f.need;
  const group = isOrganizer && f.payOrgId && f.payLoopId ? (await db.query<{ name: string }>('select coalesce(l.name,o.name) as name from emba_loop l join emba_organization o on o.id=l.org_id where l.org_id=$1 and l.id=$2', [f.payOrgId, f.payLoopId])).rows[0]?.name ?? null : null;
  return { state, decideAt: f.decideAt, payGroup: group, mine: mine ? row(mine) : null,
    rows: isOrganizer ? Object.fromEntries(tickets.map(each => [each.personId, row(each)])) : null,
    money: isOrganizer ? { count, cents: count * one.chargeCents, feeCents: count * one.cardCents, loopdCents: count * one.loopdCents, landsCents: count * one.groupCents } : null };
}
