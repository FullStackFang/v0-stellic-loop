import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { canAccessLoop, type Principal } from '../emba/access';
import { CampusError } from '../campus/errors';
import { there } from '../campus/there';
import { dollars, duesReady } from '../dues/dues';
import { cardTotal } from '../dues/fee';
import type { PayApi } from './api';
import { chipRefunded, settleChip } from '../chip/settle';
import { logged } from '@/lib/errors/logged';

// Loopd Pay: dues by card, through the group's own Stripe account (openspec group-dues, Part B). The group is the
// merchant and Loopd never holds the money (design D7). A payment is marked paid on Stripe's word alone: what Stripe
// answers when asked about the checkout, whether the member's return or Stripe's signed webhook prompted the asking
// (design D9). Money is done on the site only: nothing here answers an assistant.

type Scope = { orgId: string; loopId: string };
const scopeSchema = z.strictObject({ orgId: z.uuid(), loopId: z.uuid() });
const SESSION = /^cs_[A-Za-z0-9_]{8,200}$/;
const UUID = z.uuid();

/** Whether the Loopd Pay migration (20261201130000) has been run, after the dues one. */
export const payReady = async (q: Q) => await duesReady(q) && await there(q, 'group_pay_account',
  "select to_regclass('group_pay_account') is not null as ok");

const only = 'Only an owner or organizer of this group can do that.';
export async function manager(q: Q, principal: Principal, scope: Scope): Promise<void> {
  if (principal.clientId !== null || !await canAccessLoop(q, principal, scope.orgId, scope.loopId, 'manage')) throw new CampusError(only);
}
export const accountOf = async (q: Q, scope: Scope) => (await q.query<{ account: string; ready: boolean }>('select stripe_account as account,ready from group_pay_account where org_id=$1 and loop_id=$2', [scope.orgId, scope.loopId])).rows[0] ?? null;
export const groupName = async (q: Q, scope: Scope) => (await q.query<{ name: string }>('select coalesce(l.name,o.name) as name from emba_loop l join emba_organization o on o.id=l.org_id where l.org_id=$1 and l.id=$2', [scope.orgId, scope.loopId])).rows[0]?.name ?? 'Group';

/** soon: no Stripe keys or no table. none: the group has no Stripe account. setup: it has one that cannot take payments yet. ready: it can. */
export type PayState = 'soon' | 'none' | 'setup' | 'ready';
/**
 * Where the group's Loopd Pay stands, for its owners and organizers. An account that was not ready is asked about
 * again at Stripe, so coming back from Stripe's pages shows the truth without waiting for anything.
 */
export async function payState(db: Db, principal: Principal, input: unknown, api: PayApi | null): Promise<PayState> {
  const scope = scopeSchema.parse(input);
  if (!api || !await payReady(db)) return 'soon';
  const row = await db.tx(async q => { await manager(q, principal, scope); return accountOf(q, scope); });
  if (!row) return 'none';
  if (row.ready) return 'ready';
  const ready = await api.accountReady(row.account).catch(logged('lib/pay/pay: accountReady', false));
  if (ready) await db.query('update group_pay_account set ready=true where org_id=$1 and loop_id=$2', [scope.orgId, scope.loopId]);
  return ready ? 'ready' : 'setup';
}

/** Starts or carries on setting up the group's Stripe account. Answers the address on Stripe to go to. */
export async function connectPay(db: Db, principal: Principal, input: unknown, api: PayApi | null, urls: { back: string }): Promise<string> {
  const scope = scopeSchema.parse(input);
  if (!api || !await payReady(db)) throw new CampusError('Loopd Pay is coming soon.');
  let row = await db.tx(async q => { await manager(q, principal, scope); return accountOf(q, scope); });
  if (!row) {
    const made = await api.createAccount(await groupName(db, scope));
    // Two presses at once: the first account written is the group's.
    await db.query('insert into group_pay_account(org_id,loop_id,stripe_account,connected_by) values($1,$2,$3,$4) on conflict(org_id,loop_id) do nothing', [scope.orgId, scope.loopId, made, principal.personId]);
    row = (await accountOf(db, scope))!;
  }
  return api.onboardingLink(row.account, urls.back, urls.back);
}

const paySchema = scopeSchema.extend({ on: z.union([z.boolean(), z.enum(['true', 'false']).transform(value => value === 'true')]) });
/** Switches card payments on or off for the live round. On needs a Stripe account that can take payments. */
export async function setPay(db: Db, principal: Principal, input: unknown, api: PayApi | null): Promise<void> {
  const { on, ...scope } = paySchema.parse(input);
  if (on && await payState(db, principal, scope, api) !== 'ready') throw new CampusError('Finish setting up Loopd Pay with Stripe first.');
  await db.tx(async q => {
    await manager(q, principal, scope);
    const { rows } = await q.query('update group_dues set pay=$3 where org_id=$1 and loop_id=$2 and ended_at is null returning 1', [scope.orgId, scope.loopId, on]);
    if (!rows.length) throw new CampusError('Set dues first.');
  });
}

/** What a card payment comes to, as the member is shown it before the tap (design D8). */
export const cardWords = (cents: number, feeOn: 'member' | 'club') => { const total = cardTotal(cents, feeOn); return { charge: dollars(total.chargeCents), gets: dollars(total.groupCents) }; };

/** A member pays the live round by card. Answers the address of Stripe's checkout. */
export async function startCheckout(db: Db, principal: Principal, input: unknown, api: PayApi | null, urls: { done: string; back: string }): Promise<string> {
  const scope = scopeSchema.parse(input);
  if (!api || !await payReady(db)) throw new CampusError('Loopd Pay is coming soon.');
  const found = await db.tx(async q => {
    if (principal.clientId !== null || !await canAccessLoop(q, principal, scope.orgId, scope.loopId, 'post')) throw new CampusError('Only a member of this group can pay its dues.');
    const { rows: [round] } = await q.query<{ id: string; round: string; cents: number; feeOn: 'member' | 'club'; pay: boolean }>('select id,round,amount_cents as cents,fee_on as "feeOn",pay from group_dues where org_id=$1 and loop_id=$2 and ended_at is null', [scope.orgId, scope.loopId]);
    const account = await accountOf(q, scope);
    if (!round?.pay || !account?.ready) throw new CampusError('This group is not taking dues by card.');
    if ((await q.query("select 1 from group_dues_payment where dues_id=$1 and person_id=$2 and state='paid'", [round.id, principal.personId])).rows.length) throw new CampusError('You have already paid.');
    return { round, account: account.account, name: await groupName(q, scope) };
  });
  const total = cardTotal(found.round.cents, found.round.feeOn);
  return api.checkout({ account: found.account, chargeCents: total.chargeCents, feeCents: total.loopdCents, name: `${found.name} dues, ${found.round.round}`, successUrl: urls.done, cancelUrl: urls.back,
    metadata: { dues: found.round.id, person: principal.personId, group_cents: String(total.groupCents) } });
}

/**
 * Asks Stripe about one checkout on one account and, if Stripe says it is paid, marks that member's dues paid.
 * Everything is checked against Loopd's own rows: the round must belong to the group that owns the account.
 * Asking twice writes once. Answers whether the dues are now marked paid by this payment. A checkout that was for a
 * gift (openspec chip-in, design D5) goes to the gift's rules instead, and answers the gift's id once it is paid.
 */
export async function settle(db: Db, api: PayApi, account: string, sessionId: string): Promise<boolean | string> {
  if (!SESSION.test(sessionId) || !await payReady(db)) return false;
  const session = await api.session(account, sessionId);
  if (session.metadata.chip) return await settleChip(db, account, session) ?? false;
  const dues = UUID.safeParse(session.metadata.dues), person = UUID.safeParse(session.metadata.person), cents = Number(session.metadata.group_cents);
  if (!session.paid || !session.intent || !dues.success || !person.success || !Number.isInteger(cents) || cents <= 0) return false;
  const { rows } = await db.query(`insert into group_dues_payment(dues_id,person_id,way,state,amount_cents,paid_at,stripe_ref)
    select d.id,$2::uuid,'pay','paid',$3,now(),$4 from group_dues d join group_pay_account a on a.org_id=d.org_id and a.loop_id=d.loop_id
    where d.id=$1::uuid and a.stripe_account=$5 and not exists(select 1 from group_dues_payment x where x.stripe_ref=$4)
    on conflict(dues_id,person_id) do update set way='pay',state='paid',amount_cents=excluded.amount_cents,paid_at=excluded.paid_at,stripe_ref=excluded.stripe_ref,said_at=null,marked_by=null
      where group_dues_payment.way<>'pay' returning 1`, [dues.data, person.data, cents, session.intent, account]);
  return rows.length > 0 || (await db.query('select 1 from group_dues_payment where stripe_ref=$1', [session.intent])).rows.length > 0;
}

/** The member is back from Stripe's checkout: ask Stripe about it now. False means "Finishing up". */
export async function settleReturn(db: Db, principal: Principal, input: unknown, sessionId: string, api: PayApi | null): Promise<boolean> {
  const scope = scopeSchema.parse(input);
  if (!api || !await payReady(db)) return false;
  const account = await accountOf(db, scope);
  return account ? settle(db, api, account.account, sessionId).then(done => done === true, () => false) : false;
}

/** A full refund made at Stripe (from Loopd or from the group's Stripe dashboard): the member is back to not paid. */
export async function refunded(db: Db, account: string, intent: string): Promise<void> {
  if (!await payReady(db)) return;
  await chipRefunded(db, account, intent);
  await db.query(`delete from group_dues_payment p using group_dues d, group_pay_account a
    where p.stripe_ref=$1 and p.way='pay' and d.id=p.dues_id and a.org_id=d.org_id and a.loop_id=d.loop_id and a.stripe_account=$2`, [intent, account]);
}

const refundSchema = scopeSchema.extend({ personId: z.uuid() });
/** An owner or organizer gives a member's card payment back, whole. */
export async function refundPay(db: Db, principal: Principal, input: unknown, api: PayApi | null): Promise<void> {
  const { personId, ...scope } = refundSchema.parse(input);
  if (!api || !await payReady(db)) throw new CampusError('Loopd Pay is coming soon.');
  const found = await db.tx(async q => {
    await manager(q, principal, scope);
    const account = await accountOf(q, scope);
    const { rows: [payment] } = await q.query<{ intent: string | null }>(`select p.stripe_ref as intent from group_dues_payment p join group_dues d on d.id=p.dues_id
      where d.org_id=$1 and d.loop_id=$2 and d.ended_at is null and p.person_id=$3 and p.way='pay'`, [scope.orgId, scope.loopId, personId]);
    if (!account || !payment?.intent) throw new CampusError('There is no card payment to refund.');
    return { account: account.account, intent: payment.intent };
  });
  await api.refund(found.account, found.intent);
  await refunded(db, found.account, found.intent);
}
