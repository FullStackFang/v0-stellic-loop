import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import type { Principal } from '../emba/access';
import { CampusError } from '../campus/errors';
import type { PayApi } from '../pay/api';
import { accountOf, groupName, manager, payReady, payState, settle, type PayState } from '../pay/pay';
import { chipRate, chipTotal, type ChipKind } from './fee';
import { chipRefunded, chipTables } from './settle';
import { logged } from '@/lib/errors/logged';

// Chip in (openspec chip-in): anyone can give to a group, once or monthly, on the group's own Stripe account. The
// page is open, so nothing a giver sends is believed beyond what it is: an amount in range and some short text.
// A gift is paid on Stripe's word alone (lib/chip/settle.ts). Settings, the list, hiding, refunds and stopping from
// the list are for owners and organizers, on the site only.

type Scope = { orgId: string; loopId: string };
const scopeSchema = z.strictObject({ orgId: z.uuid(), loopId: z.uuid() });
export const MIN_CENTS = 100, MAX_CENTS = 50000;
/** Checkouts started and left unpaid for one group in ten minutes before more are refused (design D8). */
export const BURST = 20;
const cents = z.coerce.number().int().min(MIN_CENTS).max(MAX_CENTS);
const flag = z.union([z.boolean(), z.enum(['true', 'false', 'on', '']).transform(value => value === 'true' || value === 'on')]);
const line = (max: number) => z.string().transform(value => value.replace(/\s+/g, ' ').trim()).pipe(z.string().max(max));
const range = 'Choose an amount from $1 to $500.';

/** Whether both migrations have been run: Loopd Pay's and Chip in's. */
export const chipReady = async (q: Q) => await payReady(q) && await chipTables(q);

export type ChipSettings = { on: boolean; line: string; presets: number[]; goalCount: number | null; goalLine: string };
const DEFAULTS: ChipSettings = { on: false, line: '', presets: [500, 1000, 2500], goalCount: null, goalLine: '' };
const settingsOf = async (q: Q, scope: Scope): Promise<ChipSettings> => (await q.query<ChipSettings>(
  'select "on",line,presets,goal_count as "goalCount",goal_line as "goalLine" from group_chip_in where org_id=$1 and loop_id=$2', [scope.orgId, scope.loopId])).rows[0] ?? DEFAULTS;
const supporters = async (q: Q, scope: Scope) => Number((await q.query<{ n: string }>("select count(*) as n from group_chip_sub where org_id=$1 and loop_id=$2 and state='active'", [scope.orgId, scope.loopId])).rows[0].n);

const setSchema = scopeSchema.extend({ on: flag, line: line(120), presets: z.array(cents).length(3), goalCount: z.union([z.literal('').transform(() => null), z.null(), z.coerce.number().int().min(2).max(10000)]), goalLine: line(120) });
/** An owner or organizer sets the group's Chip in. On needs a Stripe account that can take payments. */
export async function setChipIn(db: Db, principal: Principal, input: unknown, api: PayApi | null): Promise<void> {
  const parsed = setSchema.safeParse(input);
  if (!parsed.success) throw new CampusError('Check the amounts ($1 to $500), the goal (2 or more) and the lines (120 characters at most).');
  const { on, line: words, presets, goalCount, goalLine, ...scope } = parsed.data;
  if (!api || !await chipReady(db)) throw new CampusError('Loopd Pay is coming soon.');
  if (on && await payState(db, principal, scope, api) !== 'ready') throw new CampusError('Finish setting up Loopd Pay with Stripe first.');
  await db.tx(async q => {
    await manager(q, principal, scope);
    await q.query(`insert into group_chip_in(org_id,loop_id,"on",line,presets,goal_count,goal_line,set_by) values($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict(org_id,loop_id) do update set "on"=excluded."on",line=excluded.line,presets=excluded.presets,goal_count=excluded.goal_count,goal_line=excluded.goal_line,set_by=excluded.set_by,set_at=now()`,
      [scope.orgId, scope.loopId, on, words, presets, goalCount, goalLine, principal.personId]);
  });
}

export type WallGift = { id: string; name: string; message: string; kind: ChipKind; giftCents: number; at: string };
export type ChipPage = { group: string; line: string; presets: number[]; goal: { have: number; of: number; line: string } | null; wall: WallGift[] };
/** What anyone sees on a group's Chip in page, or null when there is no page: off, not ready, or the account cannot take payments. */
export async function chipPage(db: Db, input: unknown): Promise<ChipPage | null> {
  const scope = scopeSchema.safeParse(input);
  if (!scope.success || !await chipReady(db)) return null;
  const settings = await settingsOf(db, scope.data);
  if (!settings.on || !(await accountOf(db, scope.data))?.ready) return null;
  const { rows: wall } = await db.query<WallGift>(`select id,case when btrim(name)='' then 'Someone' else name end as name,message,kind,gift_cents as "giftCents",paid_at as at from group_chip
    where org_id=$1 and loop_id=$2 and state='paid' and not private and not hidden order by paid_at desc limit 20`, [scope.data.orgId, scope.data.loopId]);
  return { group: await groupName(db, scope.data), line: settings.line, presets: settings.presets,
    goal: settings.goalCount ? { have: await supporters(db, scope.data), of: settings.goalCount, line: settings.goalLine } : null, wall };
}

const startSchema = scopeSchema.extend({ amount: cents, kind: z.enum(['once', 'monthly']), cover: flag, name: line(40), message: line(200), private: flag });
/**
 * Anyone starts a gift. `person` is who they are when they happen to be signed in. The gift is written as started,
 * with what they typed, and only its id goes to Stripe. Answers what the window pays with: the checkout's id, its
 * secret, and the group's Stripe account (design D15). `back` is where a bank's own page sends the giver back.
 */
export type Started = { session: string; secret: string; account: string };
export async function startChip(db: Db, person: string | null, input: unknown, api: PayApi | null, back: string): Promise<Started> {
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) throw new CampusError(parsed.error.issues.some(issue => issue.path[0] === 'amount') ? range : 'That name or message is too long.');
  const { amount, kind, cover, name, message, private: hide, ...scope } = parsed.data;
  if (!api || !await chipReady(db)) throw new CampusError('Loopd Pay is coming soon.');
  const total = chipTotal(amount, kind, cover);
  const found = await db.tx(async q => {
    const account = await accountOf(q, scope);
    if (!(await settingsOf(q, scope)).on || !account?.ready) throw new CampusError('This group is not taking support right now.');
    const { rows: [burst] } = await q.query<{ n: string }>("select count(*) as n from group_chip where org_id=$1 and loop_id=$2 and state='started' and created_at>now()-interval '10 minutes'", [scope.orgId, scope.loopId]);
    if (Number(burst.n) >= BURST) throw new CampusError('A lot of people are giving right now. Try again in a few minutes.');
    const { rows: [row] } = await q.query<{ id: string }>(`insert into group_chip(org_id,loop_id,kind,gift_cents,charge_cents,cover,name,message,private,person_id)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`, [scope.orgId, scope.loopId, kind, amount, total.chargeCents, cover, name, message, hide, person]);
    return { id: row.id, account: account.account, group: await groupName(q, scope) };
  });
  const made = await api.windowCheckout({ account: found.account, chargeCents: total.chargeCents, feeCents: total.loopdCents, name: kind === 'monthly' ? `${found.group}, monthly support` : `${found.group}, support`,
    returnUrl: back, metadata: { chip: found.id }, ...(kind === 'monthly' ? { monthly: { feePercent: chipRate('monthly') * 100 } } : {}) });
  return { session: made.id, secret: made.secret, account: found.account };
}

export type Thanks = { kind: ChipKind; giftCents: number; name: string; /** The supporter's own way to stop a monthly gift. */ stopToken: string | null };
/** The giver is back from Stripe's checkout: ask Stripe about it now. Null means "Finishing up", or not this group's. */
export async function chipThanks(db: Db, input: unknown, sessionId: string, api: PayApi | null): Promise<Thanks | null> {
  const scope = scopeSchema.safeParse(input);
  if (!scope.success || !api || !await chipReady(db)) return null;
  const account = await accountOf(db, scope.data);
  if (!account) return null;
  const chip = await settle(db, api, account.account, sessionId).catch(logged('lib/chip/chip: settle', false));
  if (typeof chip !== 'string') return null;
  return (await db.query<Thanks>(`select c.kind,c.gift_cents as "giftCents",c.name,s.stop_token as "stopToken" from group_chip c left join group_chip_sub s on s.id=c.sub_id
    where c.id=$1 and c.org_id=$2 and c.loop_id=$3`, [chip, scope.data.orgId, scope.data.loopId])).rows[0] ?? null;
}

export type ListGift = { id: string; name: string; message: string; kind: ChipKind; giftCents: number; state: 'paid' | 'refunded'; private: boolean; hidden: boolean; email: string | null; at: string;
  /** A monthly gift's support: its id, and where it stands. */ subId: string | null; subState: 'active' | 'late' | 'ended' | null };
export type ChipAdmin = { state: PayState; settings: ChipSettings; gifts: ListGift[]; once: number; monthly: number };
/** Everything an owner or organizer sees about the group's Chip in. `state` is Loopd Pay's: Chip in can be on only when it is ready. */
export async function chipAdmin(db: Db, principal: Principal, input: unknown, api: PayApi | null): Promise<ChipAdmin> {
  const scope = scopeSchema.parse(input);
  if (!api || !await chipReady(db)) return { state: 'soon', settings: DEFAULTS, gifts: [], once: 0, monthly: 0 };
  const state = await payState(db, principal, scope, api);
  return db.tx(async q => {
    await manager(q, principal, scope);
    const { rows: gifts } = await q.query<ListGift>(`select c.id,c.name,c.message,c.kind,c.gift_cents as "giftCents",c.state,c.private,c.hidden,c.email,c.paid_at as at,s.id as "subId",s.state as "subState"
      from group_chip c left join group_chip_sub s on s.id=c.sub_id where c.org_id=$1 and c.loop_id=$2 and c.state<>'started' order by c.paid_at desc limit 200`, [scope.orgId, scope.loopId]);
    const { rows: [once] } = await q.query<{ n: string }>("select count(*) as n from group_chip where org_id=$1 and loop_id=$2 and state='paid' and kind='once'", [scope.orgId, scope.loopId]);
    return { state, settings: await settingsOf(q, scope), gifts, once: Number(once.n), monthly: await supporters(q, scope) };
  });
}

const hideSchema = scopeSchema.extend({ chipId: z.uuid(), hidden: flag });
/** An owner or organizer takes a gift off the wall, or puts it back. */
export async function hideChip(db: Db, principal: Principal, input: unknown): Promise<void> {
  const { chipId, hidden, ...scope } = hideSchema.parse(input);
  if (!await chipReady(db)) throw new CampusError('Loopd Pay is coming soon.');
  await db.tx(async q => {
    await manager(q, principal, scope);
    await q.query('update group_chip set hidden=$4 where id=$1 and org_id=$2 and loop_id=$3', [chipId, scope.orgId, scope.loopId, hidden]);
  });
}

const refundSchema = scopeSchema.extend({ chipId: z.uuid() });
/** An owner or organizer gives one gift's payment back, whole. It does not stop a monthly support: Stop does. */
export async function refundChip(db: Db, principal: Principal, input: unknown, api: PayApi | null): Promise<void> {
  const { chipId, ...scope } = refundSchema.parse(input);
  if (!api || !await chipReady(db)) throw new CampusError('Loopd Pay is coming soon.');
  const found = await db.tx(async q => {
    await manager(q, principal, scope);
    const account = await accountOf(q, scope);
    const { rows: [gift] } = await q.query<{ intent: string | null }>("select stripe_ref as intent from group_chip where id=$1 and org_id=$2 and loop_id=$3 and state='paid'", [chipId, scope.orgId, scope.loopId]);
    if (!account || !gift?.intent) throw new CampusError('There is no payment to refund.');
    return { account: account.account, intent: gift.intent };
  });
  await api.refund(found.account, found.intent);
  await chipRefunded(db, found.account, found.intent);
}

type Stop = { id: string; account: string; stripeSub: string; state: string };
/** Ends a support at Stripe, then here. Ending one that has ended is no error. */
async function end(db: Db, api: PayApi, found: Stop): Promise<void> {
  if (found.state !== 'ended') await api.stopSubscription(found.account, found.stripeSub);
  await db.query("update group_chip_sub set state='ended',ended_at=coalesce(ended_at,now()) where id=$1", [found.id]);
}
const TOKEN = /^[A-Za-z0-9_-]{32,100}$/;
const byToken = async (q: Q, token: string) => TOKEN.test(token) ? (await q.query<Stop & { group: string; giftCents: number }>(`select s.id,a.stripe_account as account,s.stripe_sub as "stripeSub",s.state,s.gift_cents as "giftCents",coalesce(l.name,o.name) as "group"
  from group_chip_sub s join group_pay_account a on a.org_id=s.org_id and a.loop_id=s.loop_id join emba_loop l on l.org_id=s.org_id and l.id=s.loop_id join emba_organization o on o.id=s.org_id
  where s.stop_token=$1`, [token])).rows[0] ?? null : null;

/** What the supporter's stop address shows: the group, the amount, and whether it has ended. Null for an address that matches nothing. */
export async function stopPage(db: Db, token: string): Promise<{ group: string; giftCents: number; ended: boolean } | null> {
  if (!await chipReady(db)) return null;
  const found = await byToken(db, token);
  return found ? { group: found.group, giftCents: found.giftCents, ended: found.state === 'ended' } : null;
}
/** The supporter stops their own monthly gift, by the address they were given. False for an address that matches nothing. */
export async function stopByToken(db: Db, token: string, api: PayApi | null): Promise<boolean> {
  if (!api || !await chipReady(db)) return false;
  const found = await byToken(db, token);
  if (!found) return false;
  await end(db, api, found);
  return true;
}
const stopSchema = scopeSchema.extend({ subId: z.uuid() });
/** An owner or organizer stops a monthly gift from the list. */
export async function stopChip(db: Db, principal: Principal, input: unknown, api: PayApi | null): Promise<void> {
  const { subId, ...scope } = stopSchema.parse(input);
  if (!api || !await chipReady(db)) throw new CampusError('Loopd Pay is coming soon.');
  const found = await db.tx(async q => {
    await manager(q, principal, scope);
    return (await q.query<Stop>(`select s.id,a.stripe_account as account,s.stripe_sub as "stripeSub",s.state from group_chip_sub s join group_pay_account a on a.org_id=s.org_id and a.loop_id=s.loop_id
      where s.id=$1 and s.org_id=$2 and s.loop_id=$3`, [subId, scope.orgId, scope.loopId])).rows[0];
  });
  if (!found) throw new CampusError('That monthly support was not found.');
  await end(db, api, found);
}
