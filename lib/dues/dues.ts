import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { canAccessLoop, type Principal } from '../emba/access';
import { audit } from '../emba/consent';
import { posts } from '../emba/team-core';
import { CampusError } from '../campus/errors';
import { there } from '../campus/there';

// Group dues (openspec group-dues). A group sets one round of dues at a time and switches on its ways to be paid.
// Venmo and cash cost nothing and are tracked here: a member says they sent it, an owner or organizer confirms.
// Loopd Pay (card, through Stripe) is Part B and writes "paid" on Stripe's word alone. Loopd never holds the money.
// Money is done on the site only: nothing in this file answers an assistant.

export const AMOUNT = { least: 100, most: 50_000 } as const;
export const COVERS = ['term', 'year', 'once'] as const;
export type Covers = typeof COVERS[number];
export type Way = 'pay' | 'venmo' | 'manual';
export type Scope = { orgId: string; loopId: string };

/** Whether the dues migration (20261201100000) has been run. Until it has, nothing here is read or written (design D11). */
export const duesReady = (q: Q) => there(q, 'group_dues',
  "select to_regclass('group_dues') is not null and to_regclass('group_dues_payment') is not null and to_regclass('group_dues_reminder') is not null as ok");

/** "$10" or "10.50" as cents, or null when it is not an amount from $1 to $500. */
export function readAmount(raw: string): number | null {
  const found = /^\$?\s*(\d{1,3})(?:\.(\d{1,2}))?$/.exec(raw.trim());
  if (!found) return null;
  const cents = Number(found[1]) * 100 + Number((found[2] ?? '').padEnd(2, '0'));
  return cents >= AMOUNT.least && cents <= AMOUNT.most ? cents : null;
}
/** Cents as a person reads them: "$10", "$10.50". */
export const dollars = (cents: number) => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;
/** The address that opens Venmo to pay someone, with the amount and a note filled in. */
export function venmoPayLink(handle: string, cents: number, note: string): string {
  const link = new URL(`https://venmo.com/${encodeURIComponent(handle)}`);
  link.searchParams.set('txn', 'pay');
  link.searchParams.set('amount', (cents / 100).toFixed(2));
  link.searchParams.set('note', note);
  return link.toString();
}
/** The address that opens Venmo to pay the group, with the amount and a note filled in (design D3). */
export const venmoLink = (handle: string, cents: number, group: string, round: string): string => venmoPayLink(handle, cents, `${group} dues, ${round}`);

const scopeSchema = z.strictObject({ orgId: z.uuid(), loopId: z.uuid() });
const lineSchema = z.string().trim().min(1).max(40).regex(/^[^\p{C}\p{Zl}\p{Zp}]+$/u);
const handleSchema = z.string().trim().transform(value => value.replace(/^@/, '')).pipe(z.union([z.literal(''), z.string().regex(/^[A-Za-z0-9_-]{5,30}$/)]));
const flag = z.union([z.boolean(), z.enum(['true', 'false', 'on', '']).transform(value => value === 'true' || value === 'on')]).optional().transform(value => value ?? false);

type Row = { id: string; round: string; cents: number; covers: Covers; feeOn: 'member' | 'club'; venmo: string | null; manual: boolean; pay: boolean };
const LIVE = `select id,round,amount_cents as cents,covers,fee_on as "feeOn",venmo,manual,pay from group_dues where org_id=$1 and loop_id=$2 and ended_at is null`;
const live = async (q: Q, scope: Scope, lock = false) => (await q.query<Row>(`${LIVE}${lock ? ' for update' : ''}`, [scope.orgId, scope.loopId])).rows[0] ?? null;
const groupName = async (q: Q, scope: Scope) => (await q.query<{ name: string }>('select coalesce(l.name,o.name) as name from emba_loop l join emba_organization o on o.id=l.org_id where l.org_id=$1 and l.id=$2', [scope.orgId, scope.loopId])).rows[0]?.name ?? 'Group';

/** Owners and organizers only, through their own sign-in. */
async function manager(q: Q, principal: Principal, scope: Scope): Promise<void> {
  if (principal.clientId !== null || !await canAccessLoop(q, principal, scope.orgId, scope.loopId, 'manage')) throw new CampusError('Only an owner or organizer of this group can do that.');
}
/** A member (not a follower), through their own sign-in. */
const member = async (q: Q, principal: Principal, scope: Scope) => principal.clientId === null && await canAccessLoop(q, principal, scope.orgId, scope.loopId, 'post');

/**
 * Sets the group's dues, or changes the round that is live. The amount holds once anyone has paid or said they paid:
 * to change it, end the round and start another.
 */
export async function setDues(db: Db, principal: Principal, input: unknown): Promise<void> {
  const read = scopeSchema.extend({ round: z.string(), amount: z.string(), covers: z.string(), feeOn: z.string().optional(), venmo: z.string().optional(), manual: flag }).parse(input);
  const scope = { orgId: read.orgId, loopId: read.loopId };
  await db.tx(async q => {
    await manager(q, principal, scope);
    const cents = readAmount(read.amount), round = lineSchema.safeParse(read.round), covers = z.enum(COVERS).safeParse(read.covers), venmo = handleSchema.safeParse(read.venmo ?? '');
    if (cents === null) throw new CampusError('Dues are between $1 and $500.');
    if (!round.success) throw new CampusError('Give the round a short name, like "Spring 2027".');
    if (!covers.success) throw new CampusError('Dues cover a term, a year, or are paid once.');
    if (!venmo.success) throw new CampusError('That does not look like a Venmo handle. It is 5 to 30 letters, digits, - or _.');
    const feeOn = read.feeOn === 'club' ? 'club' : 'member', handle = venmo.data || null, now = await live(q, scope, true);
    const taken = () => new CampusError(`This group already had a round called "${round.data}". Give this one another name.`);
    const clash = async (run: () => Promise<unknown>) => { try { await run(); } catch (error) { if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') throw taken(); throw error; } };
    // A name the group used before is refused before the write, so the transaction is not left broken by the unique index.
    const { rows: used } = await q.query('select 1 from group_dues where org_id=$1 and loop_id=$2 and lower(btrim(round))=lower($3) and id is distinct from $4', [scope.orgId, scope.loopId, round.data, now?.id ?? null]);
    if (used.length) throw taken();
    if (now) {
      if (cents !== now.cents && (await q.query('select 1 from group_dues_payment where dues_id=$1 limit 1', [now.id])).rows.length)
        throw new CampusError('Someone has already paid this round. End it and start a new round to change the amount.');
      await clash(() => q.query('update group_dues set round=$2,amount_cents=$3,covers=$4,fee_on=$5,venmo=$6,manual=$7,set_by=$8,set_at=now() where id=$1', [now.id, round.data, cents, covers.data, feeOn, handle, read.manual, principal.personId]));
    } else await clash(() => q.query('insert into group_dues(org_id,loop_id,round,amount_cents,covers,fee_on,venmo,manual,set_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9)', [scope.orgId, scope.loopId, round.data, cents, covers.data, feeOn, handle, read.manual, principal.personId]));
    await audit(q, principal, 'activity:write', scope.loopId);
  });
}

/** Ends the live round. Its payments are kept. The group then has no dues until a new round is set. */
export async function endRound(db: Db, principal: Principal, input: unknown): Promise<void> {
  const scope = scopeSchema.parse(input);
  await db.tx(async q => {
    await manager(q, principal, scope);
    await q.query('update group_dues set ended_at=now() where org_id=$1 and loop_id=$2 and ended_at is null', [scope.orgId, scope.loopId]);
    await audit(q, principal, 'activity:write', scope.loopId);
  });
}

/** The dues as a member is shown them. The Venmo handle itself is not here: it travels only inside the pay link. */
export type DuesView = { round: string; cents: number; covers: Covers; feeOn: 'member' | 'club'; venmo: boolean; manual: boolean; pay: boolean };
export type Mine = { state: 'none' | 'said' | 'paid'; way: Way | null };
const view = (row: Row): DuesView => ({ round: row.round, cents: row.cents, covers: row.covers, feeOn: row.feeOn, venmo: row.venmo !== null, manual: row.manual, pay: row.pay });

/**
 * What a member sees: the dues, the ways to pay and their own state, and nothing of anyone else (design D4).
 * Null for a follower, for anyone outside the group, and for an assistant.
 */
export async function duesFor(db: Db, principal: Principal, input: unknown): Promise<{ dues: DuesView | null; mine: Mine; venmoLink: string | null; manager: boolean } | null> {
  const scope = scopeSchema.parse(input);
  return db.tx(async q => {
    if (!await member(q, principal, scope)) return null;
    const row = await live(q, scope), isManager = await canAccessLoop(q, principal, scope.orgId, scope.loopId, 'manage');
    if (!row) return { dues: null, mine: { state: 'none' as const, way: null }, venmoLink: null, manager: isManager };
    const { rows: [paid] } = await q.query<{ state: 'said' | 'paid'; way: Way }>('select state,way from group_dues_payment where dues_id=$1 and person_id=$2', [row.id, principal.personId]);
    return { dues: view(row), mine: paid ? { state: paid.state, way: paid.way } : { state: 'none' as const, way: null },
      venmoLink: row.venmo ? venmoLink(row.venmo, row.cents, await groupName(q, scope), row.round) : null, manager: isManager };
  });
}

export type DuesPerson = { personId: string; name: string; state: 'none' | 'said' | 'paid'; way: Way | null; at: string | null };
export type DuesList = { dues: (DuesView & { venmoHandle: string | null }) | null; people: DuesPerson[]; paid: number; of: number; totalCents: number };
/**
 * What an owner or organizer sees: every member with their state, how many have paid and the total collected.
 * Someone who left is not listed; what they paid is still in the total. Null for anyone else.
 */
export async function duesList(db: Db, principal: Principal, input: unknown): Promise<DuesList | null> {
  const scope = scopeSchema.parse(input);
  return db.tx(async q => {
    if (principal.clientId !== null || !await canAccessLoop(q, principal, scope.orgId, scope.loopId, 'manage')) return null;
    const row = await live(q, scope);
    const { rows: people } = await q.query<DuesPerson>(`select p.id as "personId",p.name,coalesce(d.state,'none') as state,d.way,coalesce(d.paid_at,d.said_at) as at
      from emba_membership m join person p on p.id=m.person_id left join group_dues_payment d on d.person_id=p.id and d.dues_id=$3
      where m.org_id=$1 and m.revoked_at is null and ${posts('m.person_id')} order by p.name,p.id`, [scope.orgId, scope.loopId, row?.id ?? null]);
    const { rows: [sum] } = await q.query<{ total: number }>("select coalesce(sum(amount_cents),0)::int as total from group_dues_payment where dues_id=$1 and state='paid'", [row?.id ?? null]);
    return { dues: row ? { ...view(row), venmoHandle: row.venmo } : null, people, paid: people.filter(each => each.state === 'paid').length, of: people.length, totalCents: sum.total };
  });
}

/** A member says they sent the dues on Venmo. It is recorded as said, never as paid (design D2). Saying it again changes nothing. */
export async function saidSent(db: Db, principal: Principal, input: unknown): Promise<void> {
  const scope = scopeSchema.parse(input);
  await db.tx(async q => {
    if (!await member(q, principal, scope)) throw new CampusError('Only a member of this group can pay its dues.');
    const row = await live(q, scope);
    if (!row?.venmo) throw new CampusError('This group is not taking dues on Venmo.');
    await q.query("insert into group_dues_payment(dues_id,person_id,way,state,amount_cents,said_at) values($1,$2,'venmo','said',$3,now()) on conflict(dues_id,person_id) do nothing", [row.id, principal.personId, row.cents]);
  });
}

const markSchema = scopeSchema.extend({ personId: z.uuid(), way: z.enum(['venmo', 'manual']) });
/** An owner or organizer confirms a Venmo payment, or marks a member paid by Zelle or cash. Who did it and when is kept. */
export async function markPaid(db: Db, principal: Principal, input: unknown): Promise<void> {
  const { personId, way, ...scope } = markSchema.parse(input);
  await db.tx(async q => {
    await manager(q, principal, scope);
    const row = await live(q, scope);
    if (!row) throw new CampusError('This group has no dues set.');
    if (!(await q.query(`select 1 where ${posts('$3::uuid')}`, [scope.orgId, scope.loopId, personId])).rows.length) throw new CampusError('That person is not in this group.');
    // A card payment is Stripe's to mark: it is never written over by hand.
    await q.query(`insert into group_dues_payment(dues_id,person_id,way,state,amount_cents,paid_at,marked_by) values($1,$2,$3,'paid',$4,now(),$5)
      on conflict(dues_id,person_id) do update set way=excluded.way,state='paid',paid_at=now(),marked_by=excluded.marked_by where group_dues_payment.way<>'pay'`, [row.id, personId, way, row.cents, principal.personId]);
    await audit(q, principal, 'activity:write', scope.loopId);
  });
}

const undoSchema = scopeSchema.extend({ personId: z.uuid() });
/** An owner or organizer takes back a payment marked by hand, or a "sent" that never arrived. A card payment is undone by a refund. */
export async function undoPaid(db: Db, principal: Principal, input: unknown): Promise<void> {
  const { personId, ...scope } = undoSchema.parse(input);
  await db.tx(async q => {
    await manager(q, principal, scope);
    const row = await live(q, scope);
    if (!row) return;
    const { rows: [paid] } = await q.query<{ way: Way }>('select way from group_dues_payment where dues_id=$1 and person_id=$2 for update', [row.id, personId]);
    if (paid?.way === 'pay') throw new CampusError('A card payment is undone with a refund.');
    await q.query('delete from group_dues_payment where dues_id=$1 and person_id=$2', [row.id, personId]);
    await audit(q, principal, 'activity:write', scope.loopId);
  });
}
