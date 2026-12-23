import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { Db, Q } from '../db';
import type { Principal } from '../emba/access';
import { CampusError } from '../campus/errors';
import { there } from '../campus/there';
import { validTimezone, zoned } from '../campus/time';
import { readAmount, venmoPayLink } from '../dues/dues';
import { facesOf } from '../when/faces';
import { cardColumns, cardOn, chargesStand, release } from './card-on';

// Group booking (openspec group-booking, public/demo/mockups-climb-booking.html). One outing at a venue with a group
// price: I'm in gives a ticket, the organizer books and pays the venue for everyone, then each holder pays the organizer
// back by Venmo, Zelle or cash. Venue accounts, the venue's own waiver, a receipt for the venue and a punch card.
// Loopd takes no money and talks to no venue: every venue step is the organizer's, by hand.

/** Whether the migration (20261206100000_group_booking.sql) has been run (design D9). */
export const bookingReady = (q: Q) => there(q, 'booking',
  "select to_regclass('booking') is not null and to_regclass('booking_ticket') is not null and to_regclass('booking_account') is not null and to_regclass('booking_waiver') is not null as ok");

export const PER_DAY = 10;
export const WAYS = ['venmo', 'zelle', 'cash'] as const;
export type Way = typeof WAYS[number];
export type AccountState = 'make' | 'made' | 'linked';
export type Who = Pick<Principal, 'personId' | 'clientId'>;

const venueKey = (venue: string) => venue.trim().toLowerCase().slice(0, 80);
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const id = z.uuid();
/** Words over several lines: line breaks and tabs allowed, other control characters not. */
const text = (most: number) => z.string().trim().max(most).refine(value => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value));
const line = (most: number) => z.string().trim().max(most).regex(/^[^\p{C}\p{Zl}\p{Zp}]*$/u);
const optional = (most: number) => line(most).optional().transform(value => value || null);
const flag = z.union([z.boolean(), z.enum(['true', 'false', 'on', '']).transform(value => value === 'true' || value === 'on')]).optional().transform(value => value ?? false);
const count = (least: number, most: number) => z.union([z.number(), z.string().trim()]).transform(Number).pipe(z.number().int().min(least).max(most));
const optionalCount = (least: number, most: number) => z.union([z.string(), z.number()]).nullish().transform((value, ctx) => {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  if (Number.isInteger(n) && n >= least && n <= most) return n;
  ctx.addIssue({ code: 'custom', message: `${least} to ${most}` });
  return z.NEVER;
});

const planSchema = z.object({
  title: line(80).pipe(z.string().min(1)),
  venue: line(80).pipe(z.string().min(1)),
  place: optional(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  tz: z.string().optional().transform(value => value || 'America/New_York'),
  minutes: optionalCount(15, 1440).transform(value => value ?? 120),
  price: z.string(),
  usual: z.string().optional(),
  need: count(2, 100),
  most: optionalCount(2, 200),
  includes: optional(120),
  venmo: z.string().optional().transform(value => (value ?? '').trim().replace(/^@/, '')),
  zelle: optional(80),
  cash: flag,
  venueEmail: optional(120),
  waiver: text(20000).optional().transform(value => value || null),
  perk: optional(80),
  punchEvery: optionalCount(2, 50),
});
type Plan = { title: string; venue: string; place: string | null; startsAt: Date; tz: string; minutes: number; priceCents: number; usualCents: number | null; need: number; most: number | null;
  includes: string | null; venmo: string | null; zelle: string | null; cash: boolean; venueEmail: string | null; waiver: string | null; perk: string | null; punchEvery: number | null };

/** The form's words as an outing, or a plain reason it is not one. */
function readPlan(input: unknown): Plan {
  const read = planSchema.safeParse(input);
  if (!read.success) {
    const field = String(read.error.issues[0]?.path[0] ?? '');
    throw new CampusError(({ title: 'Give it a title.', venue: 'Say where: the venue\'s name.', date: 'Pick the day.', time: 'Pick the time.', need: 'How many for the group price? 2 to 100.', most: 'The most is 2 to 200.', minutes: 'How long, in minutes: 15 to 1440.', punchEvery: 'The punch card is every 2nd to every 50th visit.' } as Record<string, string>)[field] ?? 'Check the details and try again.');
  }
  const plan = read.data;
  if (!validTimezone(plan.tz)) throw new CampusError('That timezone is not one we know.');
  const priceCents = readAmount(plan.price), usualCents = plan.usual?.trim() ? readAmount(plan.usual) : null;
  if (priceCents === null) throw new CampusError('The group price is between $1 and $500 each.');
  if (plan.usual?.trim() && usualCents === null) throw new CampusError('The usual price is between $1 and $500, or leave it empty.');
  if (plan.most !== null && plan.most < plan.need) throw new CampusError('The most has to be at least the number for the group price.');
  if (plan.venmo && !/^[A-Za-z0-9_-]{5,30}$/.test(plan.venmo)) throw new CampusError('That does not look like a Venmo handle. It is 5 to 30 letters, digits, - or _.');
  if (!plan.venmo && !plan.zelle && !plan.cash) throw new CampusError('Give at least one way to pay you back: Venmo, Zelle or cash.');
  if (plan.venueEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(plan.venueEmail)) throw new CampusError('That venue email does not look right.');
  if (plan.perk && !plan.punchEvery) throw new CampusError('Say every how many visits the perk comes, or leave the perk empty.');
  return { ...plan, startsAt: zoned(plan.tz, `${plan.date}T${plan.time}`), priceCents, usualCents, venmo: plan.venmo || null };
}

type Row = { id: string; organizerId: string; title: string; venue: string; place: string | null; startsAt: string; tz: string; minutes: number; priceCents: number; usualCents: number | null;
  need: number; most: number | null; includes: string | null; venmo: string | null; zelle: string | null; cash: boolean; venueEmail: string | null; waiver: string | null; perk: string | null;
  punchEvery: number | null; confirmation: string | null; bookedAt: string | null; paidCents: number | null; createdAt: string };
const COLUMNS = `id,organizer_id as "organizerId",title,venue,place,starts_at as "startsAt",tz,minutes,price_cents as "priceCents",usual_cents as "usualCents",need,most,includes,venmo,zelle,cash,
  venue_email as "venueEmail",waiver,perk,punch_every as "punchEvery",confirmation,booked_at as "bookedAt",paid_cents as "paidCents",created_at as "createdAt"`;
async function outing(q: Q, bookingId: string, lock = false): Promise<Row> {
  if (!id.safeParse(bookingId).success) throw new CampusError('This outing is gone.');
  const { rows: [row] } = await q.query<Row>(`select ${COLUMNS} from booking where id=$1 and cancelled_at is null${lock ? ' for update' : ''}`, [bookingId]);
  if (!row) throw new CampusError('This outing is gone.');
  return row;
}
const own = (who: Who) => { if (who.clientId !== null) throw new CampusError('Only you can do that, signed in on the site.'); };
function organizer(row: Row, who: Who) { own(who); if (row.organizerId !== who.personId) throw new CampusError('Only the organizer can do that.'); }
const holding = async (q: Q, bookingId: string) => (await q.query<{ n: number }>('select count(*)::int as n from booking_ticket where booking_id=$1 and left_at is null', [bookingId])).rows[0].n;
async function ticketOf(q: Q, bookingId: string, personId: string) {
  const { rows: [ticket] } = await q.query<{ spot: number; way: Way | null; back: 'said' | 'got' | null }>('select spot,way,back from booking_ticket where booking_id=$1 and person_id=$2 and left_at is null for update', [bookingId, personId]);
  return ticket ?? null;
}
async function mustHold(q: Q, bookingId: string, who: Who) {
  own(who);
  const ticket = await ticketOf(q, bookingId, who.personId);
  if (!ticket) throw new CampusError('Press I\'m in first.');
  return ticket;
}

/** Makes an outing. The organizer takes ticket #1 unless they say they are not going (`going` false). */
export async function createBooking(db: Db, who: Who, input: unknown, now = new Date()): Promise<{ id: string }> {
  own(who);
  const plan = readPlan(input), going = (input as { going?: unknown })?.going;
  return db.tx(async q => {
    const { rows: [made] } = await q.query<{ n: number }>('select count(*)::int as n from booking where organizer_id=$1 and created_at>$2', [who.personId, new Date(now.getTime() - 86400000).toISOString()]);
    if (made.n >= PER_DAY) throw new CampusError('That is ten outings today. Try again tomorrow.');
    const { rows: [row] } = await q.query<{ id: string }>(`insert into booking(organizer_id,title,venue,place,starts_at,tz,minutes,price_cents,usual_cents,need,most,includes,venmo,zelle,cash,venue_email,waiver,perk,punch_every)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) returning id`,
      [who.personId, plan.title, plan.venue, plan.place, plan.startsAt.toISOString(), plan.tz, plan.minutes, plan.priceCents, plan.usualCents, plan.need, plan.most, plan.includes, plan.venmo, plan.zelle, plan.cash, plan.venueEmail, plan.waiver, plan.perk, plan.punchEvery]);
    if (going !== false && going !== 'false') await q.query('insert into booking_ticket(booking_id,person_id,spot,way,back,back_at) values($1,$2,1,\'cash\',\'got\',now())', [row.id, who.personId]);
    return row;
  });
}

/** The organizer changes an outing. The price holds once it is booked; the waiver's words hold once anyone signed (D6). */
export async function updateBooking(db: Db, who: Who, bookingId: string, input: unknown): Promise<void> {
  const plan = readPlan(input);
  await db.tx(async q => {
    const row = await outing(q, bookingId, true);
    organizer(row, who);
    if (row.bookedAt && plan.priceCents !== row.priceCents) throw new CampusError('It is booked, so the price stays as it is.');
    if (plan.priceCents !== row.priceCents && (await cardOn(q, bookingId)).went) throw new CampusError('Cards were charged, so the price stays as it is.');
    if ((plan.waiver ?? '') !== (row.waiver ?? '') && (await q.query('select 1 from booking_waiver where booking_id=$1 limit 1', [bookingId])).rows.length)
      throw new CampusError('Someone has signed the waiver, so its words stay as they are.');
    if (plan.most !== null && plan.most < await holding(q, bookingId)) throw new CampusError('More people than that already have tickets.');
    await q.query(`update booking set title=$2,venue=$3,place=$4,starts_at=$5,tz=$6,minutes=$7,price_cents=$8,usual_cents=$9,need=$10,most=$11,includes=$12,venmo=$13,zelle=$14,cash=$15,venue_email=$16,waiver=$17,perk=$18,punch_every=$19 where id=$1`,
      [bookingId, plan.title, plan.venue, plan.place, plan.startsAt.toISOString(), plan.tz, plan.minutes, plan.priceCents, plan.usualCents, plan.need, plan.most, plan.includes, plan.venmo, plan.zelle, plan.cash, plan.venueEmail, plan.waiver, plan.perk, plan.punchEvery]);
    // In the same step as the change, so no join can count a card that was given on the old terms.
    if (await cardColumns(q)) await release(q, bookingId);
  });
}

/** The organizer calls it off. Tickets, waivers and all go with it from every page. Not while a card payment stands or is on its way: a gone outing cannot be refunded. */
export async function cancelBooking(db: Db, who: Who, bookingId: string): Promise<void> {
  await db.tx(async q => {
    organizer(await outing(q, bookingId, true), who);
    const stands = await chargesStand(q, bookingId);
    if (stands === 'saved') throw new CampusError('Cards are being charged right now. Try again in 15 minutes, and refund everyone who paid first.');
    if (stands) throw new CampusError('Refund everyone who paid by card first, then call it off.');
    await q.query('update booking set cancelled_at=now() where id=$1', [bookingId]);
  });
}

/** I'm in: a ticket with the next spot number (D2). Pressing it again changes nothing. */
export async function join(db: Db, who: Who, bookingId: string): Promise<{ spot: number }> {
  own(who);
  return db.tx(async q => {
    const row = await outing(q, bookingId, true);
    const { rows: [had] } = await q.query<{ spot: number; left: boolean }>('select spot,left_at is not null as left from booking_ticket where booking_id=$1 and person_id=$2', [bookingId, who.personId]);
    if (had && !had.left) return { spot: had.spot };
    // An outing that asks for a card gives a ticket once the card is saved (lib/booking/hold.ts); its organizer pays nothing.
    if (row.organizerId !== who.personId && (await cardOn(q, bookingId)).card) throw new CampusError('This outing asks for a card. Press I\'m in on its page.');
    if (row.bookedAt) throw new CampusError(`It's booked. Ask the organizer if there's room for one more.`);
    if (row.most !== null && await holding(q, bookingId) >= row.most) throw new CampusError(`It's full: ${row.most} have tickets.`);
    if (had) { await q.query('update booking_ticket set left_at=null,joined_at=now(),way=null,back=null,back_at=null where booking_id=$1 and person_id=$2', [bookingId, who.personId]); return { spot: had.spot }; }
    const { rows: [next] } = await q.query<{ spot: number }>('select coalesce(max(spot),0)+1 as spot from booking_ticket where booking_id=$1', [bookingId]);
    await q.query('insert into booking_ticket(booking_id,person_id,spot) values($1,$2,$3)', [bookingId, who.personId, next.spot]);
    return { spot: next.spot };
  });
}

/** Gives a ticket back, before it is booked. After, it is between the holder and the organizer. */
export async function leave(db: Db, who: Who, bookingId: string): Promise<void> {
  await db.tx(async q => {
    const row = await outing(q, bookingId, true);
    await mustHold(q, bookingId, who);
    if (row.bookedAt) throw new CampusError('It\'s booked and paid for. Tell the organizer you can\'t make it.');
    if (row.organizerId === who.personId) throw new CampusError('You organize it: call it off instead.');
    if ((await cardOn(q, bookingId)).went) throw new CampusError('It\'s going ahead and cards were charged. Ask the organizer.');
    await q.query('update booking_ticket set left_at=now() where booking_id=$1 and person_id=$2', [bookingId, who.personId]);
  });
}

const bookSchema = z.object({ confirmation: line(60).pipe(z.string().min(1)) });
/** The organizer has booked and paid the venue for everyone holding a ticket (D3). */
export async function markBooked(db: Db, who: Who, bookingId: string, input: unknown): Promise<void> {
  const read = bookSchema.safeParse(input);
  if (!read.success) throw new CampusError('Type the venue\'s confirmation number.');
  await db.tx(async q => {
    const row = await outing(q, bookingId, true);
    organizer(row, who);
    const n = await holding(q, bookingId);
    if (n < row.need) throw new CampusError(`It needs ${row.need} for the group price; ${n} have tickets.`);
    await q.query('update booking set confirmation=$2,booked_at=coalesce(booked_at,now()),paid_cents=$3 where id=$1', [bookingId, read.data.confirmation, n * row.priceCents]);
  });
}

/** Back to not booked, for a mistake. Refused once anyone has paid the organizer back. */
export async function unbook(db: Db, who: Who, bookingId: string): Promise<void> {
  await db.tx(async q => {
    const row = await outing(q, bookingId, true);
    organizer(row, who);
    if ((await q.query("select 1 from booking_ticket where booking_id=$1 and person_id<>$2 and back is not null and left_at is null limit 1", [bookingId, row.organizerId])).rows.length)
      throw new CampusError('Someone has paid you back already, so it stays booked.');
    await q.query('update booking set confirmation=null,booked_at=null,paid_cents=null where id=$1', [bookingId]);
  });
}

const waySchema = z.object({ way: z.enum(WAYS) });
/** The holder picks how they will pay the organizer back, or says they have (D4). Only after it is booked. */
export async function payBack(db: Db, who: Who, bookingId: string, input: unknown, said = false): Promise<void> {
  const read = waySchema.safeParse(input);
  if (!read.success) throw new CampusError('Pick Venmo, Zelle or cash.');
  await db.tx(async q => {
    const row = await outing(q, bookingId);
    const ticket = await mustHold(q, bookingId, who);
    if (!row.bookedAt) throw new CampusError('Nothing is owed until it is booked.');
    const offered = { venmo: !!row.venmo, zelle: !!row.zelle, cash: row.cash }[read.data.way];
    if (!offered) throw new CampusError('The organizer does not take that way.');
    if (ticket.back === 'got') return;
    await q.query(`update booking_ticket set way=$3,back=$4,back_at=case when $4::text is null then null else now() end where booking_id=$1 and person_id=$2`, [bookingId, who.personId, read.data.way, said ? 'said' : null]);
  });
}

const markSchema = z.object({ personId: id, way: z.enum(WAYS).optional() });
/** The organizer has the money: confirms what the holder said, or marks it straight away (cash in hand). */
export async function markGot(db: Db, who: Who, bookingId: string, input: unknown): Promise<void> {
  const { personId, way } = markSchema.parse(input);
  await db.tx(async q => {
    const row = await outing(q, bookingId);
    organizer(row, who);
    if (!row.bookedAt) throw new CampusError('Nothing is owed until it is booked.');
    const ticket = await ticketOf(q, bookingId, personId);
    if (!ticket) throw new CampusError('That person has no ticket.');
    await q.query("update booking_ticket set way=coalesce($3,way,'cash'),back='got',back_at=now() where booking_id=$1 and person_id=$2", [bookingId, personId, way ?? null]);
  });
}
/** The organizer takes back a "got" or a "said" that never arrived. */
export async function undoGot(db: Db, who: Who, bookingId: string, input: unknown): Promise<void> {
  const { personId } = markSchema.parse(input);
  await db.tx(async q => {
    const row = await outing(q, bookingId);
    organizer(row, who);
    if (personId === row.organizerId) return;
    await q.query('update booking_ticket set back=null,back_at=null where booking_id=$1 and person_id=$2', [bookingId, personId]);
  });
}

const memberSchema = z.object({ memberNo: line(40).pipe(z.string().min(1)) });
/** "Make one for me": the holder asks the organizer to make their account at the venue (D5). */
export async function askAccount(db: Db, who: Who, bookingId: string): Promise<void> {
  await db.tx(async q => {
    const row = await outing(q, bookingId);
    await mustHold(q, bookingId, who);
    await q.query("insert into booking_account(venue_key,person_id,state) values($1,$2,'make') on conflict(venue_key,person_id) do nothing", [venueKey(row.venue), who.personId]);
  });
}
/** "I have one": the holder links their own account at the venue by its member number or email. */
export async function linkAccount(db: Db, who: Who, bookingId: string, input: unknown): Promise<void> {
  const read = memberSchema.safeParse(input);
  if (!read.success) throw new CampusError('Type your member number, or the email you used there.');
  await db.tx(async q => {
    const row = await outing(q, bookingId);
    await mustHold(q, bookingId, who);
    await q.query("insert into booking_account(venue_key,person_id,state,member_no) values($1,$2,'linked',$3) on conflict(venue_key,person_id) do update set state='linked',member_no=excluded.member_no,at=now()", [venueKey(row.venue), who.personId, read.data.memberNo]);
  });
}
/** The organizer made a holder's account at the venue and types its member number. */
export async function madeAccount(db: Db, who: Who, bookingId: string, input: unknown): Promise<void> {
  const read = memberSchema.extend({ personId: id }).safeParse(input);
  if (!read.success) throw new CampusError('Type the member number the venue gave.');
  await db.tx(async q => {
    const row = await outing(q, bookingId);
    organizer(row, who);
    if (!await ticketOf(q, bookingId, read.data.personId)) throw new CampusError('That person has no ticket.');
    await q.query("insert into booking_account(venue_key,person_id,state,member_no) values($1,$2,'made',$3) on conflict(venue_key,person_id) do update set state=case when booking_account.state='linked' then 'linked' else 'made' end,member_no=excluded.member_no,at=now()", [venueKey(row.venue), read.data.personId, read.data.memberNo]);
  });
}

const signSchema = z.object({
  fullName: line(100).pipe(z.string().min(2)), birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), phone: line(30).pipe(z.string().min(7)),
  emergency: line(120).pipe(z.string().min(3)), signature: line(100).pipe(z.string().min(2)), adult: flag,
});
/** The holder signs the venue's waiver (D6): its words as they are now, 18 or older only. Signing again replaces it. */
export async function signWaiver(db: Db, who: Who, bookingId: string, input: unknown, now = new Date()): Promise<void> {
  const read = signSchema.safeParse(input);
  if (!read.success) {
    const field = String(read.error.issues[0]?.path[0] ?? '');
    throw new CampusError(({ fullName: 'Type your full legal name.', birthDate: 'Add your date of birth.', phone: 'Add a phone number.', emergency: 'Add someone to call in an emergency, with their number.', signature: 'Type your name to sign.' } as Record<string, string>)[field] ?? 'Check the details and try again.');
  }
  const sign = read.data, born = new Date(`${sign.birthDate}T00:00:00Z`);
  if (!sign.adult) throw new CampusError('Only someone 18 or older can sign this waiver.');
  const eighteen = new Date(Date.UTC(born.getUTCFullYear() + 18, born.getUTCMonth(), born.getUTCDate()));
  if (Number.isNaN(born.getTime()) || eighteen > now || born.getUTCFullYear() < 1900) throw new CampusError('Only someone 18 or older can sign this waiver.');
  await db.tx(async q => {
    const row = await outing(q, bookingId);
    await mustHold(q, bookingId, who);
    if (!row.waiver) throw new CampusError('This outing has no waiver to sign.');
    await q.query(`insert into booking_waiver(booking_id,person_id,full_name,birth_date,phone,emergency,signature,text_sha256) values($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict(booking_id,person_id) do update set full_name=excluded.full_name,birth_date=excluded.birth_date,phone=excluded.phone,emergency=excluded.emergency,signature=excluded.signature,text_sha256=excluded.text_sha256,signed_at=now()`,
      [bookingId, who.personId, sign.fullName, sign.birthDate, sign.phone, sign.emergency, sign.signature, sha(row.waiver)]);
  });
}

const cameSchema = z.object({ personId: id, came: flag });
/** The organizer ticks who came: each tick is a punch at the venue (D8). */
export async function markCame(db: Db, who: Who, bookingId: string, input: unknown): Promise<void> {
  const { personId, came } = cameSchema.parse(input);
  await db.tx(async q => {
    const row = await outing(q, bookingId);
    organizer(row, who);
    if (!row.bookedAt) throw new CampusError('Tick who came once it is booked.');
    if (!await ticketOf(q, bookingId, personId)) throw new CampusError('That person has no ticket.');
    await q.query('update booking_ticket set came_at=case when $3 then coalesce(came_at,now()) else null end where booking_id=$1 and person_id=$2', [bookingId, personId, came]);
  });
}

// Reading.

export type Holder = { personId: string; name: string; face: string; spot: number };
export type Account = { state: AccountState; memberNo: string | null } | null;
export type Signed = { fullName: string; birthDate: string; phone: string; emergency: string; signature: string; signedAt: string; current: boolean };
export type DeskRow = Holder & { way: Way | null; back: 'said' | 'got' | null; backAt: string | null; account: Account; waiver: Signed | null; came: boolean; visits: number };
export type Mine = { spot: number; way: Way | null; back: 'said' | 'got' | null; owes: boolean; account: Account; signedAt: string | null; visits: number };
export type BookingView = Omit<Row, 'organizerId' | 'venmo' | 'zelle' | 'venueEmail' | 'waiver'> & {
  organizer: { personId: string; name: string; face: string }; isOrganizer: boolean; holders: Holder[]; count: number; on: boolean; full: boolean;
  ways: { venmo: boolean; zelle: string | null; cash: boolean }; waiver: string | null; hasWaiver: boolean; mine: Mine | null; venmoLink: string | null;
  desk: DeskRow[] | null; venueEmail: string | null; venmoHandle: string | null;
};

/** Visits to a venue per person: the tickets marked came at outings there that were not called off. */
async function visitsAt(q: Q, venue: string, personIds: string[]): Promise<Map<string, number>> {
  if (!personIds.length) return new Map();
  const { rows } = await q.query<{ personId: string; n: number }>(`select t.person_id as "personId",count(*)::int as n from booking_ticket t join booking b on b.id=t.booking_id
    where lower(btrim(b.venue))=$1 and b.cancelled_at is null and t.came_at is not null and t.left_at is null and t.person_id=any($2::uuid[]) group by t.person_id`, [venueKey(venue), personIds]);
  return new Map(rows.map(row => [row.personId, row.n]));
}

/**
 * An outing as `who` sees it: anyone with the link sees the outing and who holds tickets; a holder also sees their own
 * ticket, what they owe and how to pay, their venue account and waiver; the organizer also gets the desk. Null when gone.
 */
export async function bookingView(db: Db, who: Who | null, bookingId: string): Promise<BookingView | null> {
  if (!id.safeParse(bookingId).success) return null;
  return db.tx(async q => {
    const { rows: [row] } = await q.query<Row>(`select ${COLUMNS} from booking where id=$1 and cancelled_at is null`, [bookingId]);
    if (!row) return null;
    const me = who && who.clientId === null ? who.personId : null, isOrganizer = me === row.organizerId;
    const { rows: tickets } = await q.query<{ personId: string; name: string; spot: number; way: Way | null; back: 'said' | 'got' | null; backAt: string | null; came: boolean }>(
      `select t.person_id as "personId",coalesce(p.name,'Someone') as name,t.spot,t.way,t.back,t.back_at as "backAt",t.came_at is not null as came
       from booking_ticket t join person p on p.id=t.person_id where t.booking_id=$1 and t.left_at is null order by t.spot`, [bookingId]);
    const { rows: [boss] } = await q.query<{ name: string }>('select coalesce(name,\'The organizer\') as name from person where id=$1', [row.organizerId]);
    const faces = await facesOf(q, [row.organizerId, ...tickets.map(each => each.personId)]);
    const face = (personId: string) => faces.get(personId) ?? '/animals/01.webp';
    const holders = tickets.map(each => ({ personId: each.personId, name: each.name, face: face(each.personId), spot: each.spot }));
    const mineRow = me ? tickets.find(each => each.personId === me) : undefined;
    const seen = isOrganizer ? tickets.map(each => each.personId) : mineRow ? [mineRow.personId] : [];
    const { rows: accounts } = seen.length ? await q.query<{ personId: string; state: AccountState; memberNo: string | null }>('select person_id as "personId",state,member_no as "memberNo" from booking_account where venue_key=$1 and person_id=any($2::uuid[])', [venueKey(row.venue), seen]) : { rows: [] };
    const { rows: waivers } = seen.length ? await q.query<Signed & { personId: string; sha: string }>(`select person_id as "personId",full_name as "fullName",to_char(birth_date,'YYYY-MM-DD') as "birthDate",phone,emergency,signature,signed_at as "signedAt",text_sha256 as sha
      from booking_waiver where booking_id=$1 and person_id=any($2::uuid[])`, [bookingId, seen]) : { rows: [] };
    const visits = await visitsAt(q, row.venue, seen);
    const account = (personId: string): Account => { const found = accounts.find(each => each.personId === personId); return found ? { state: found.state, memberNo: found.memberNo } : null; };
    const current = row.waiver ? sha(row.waiver) : null;
    const signed = (personId: string): Signed | null => { const found = waivers.find(each => each.personId === personId); if (!found) return null; return { fullName: found.fullName, birthDate: found.birthDate, phone: found.phone, emergency: found.emergency, signature: found.signature, signedAt: found.signedAt, current: found.sha === current }; };
    const owes = (personId: string) => !!row.bookedAt && personId !== row.organizerId;
    const { organizerId, venmo, zelle, venueEmail, waiver, ...facts } = row;
    const n = tickets.length;
    return {
      ...facts, organizer: { personId: organizerId, name: boss?.name ?? 'The organizer', face: face(organizerId) }, isOrganizer, holders, count: n, on: n >= row.need, full: row.most !== null && n >= row.most,
      ways: { venmo: !!venmo, zelle: mineRow || isOrganizer ? zelle : zelle ? '' : null, cash: row.cash }, waiver: mineRow || isOrganizer ? waiver : null, hasWaiver: !!waiver,
      mine: mineRow ? { spot: mineRow.spot, way: mineRow.way, back: mineRow.back, owes: owes(mineRow.personId), account: account(mineRow.personId), signedAt: signed(mineRow.personId)?.signedAt ?? null, visits: visits.get(mineRow.personId) ?? 0 } : null,
      venmoLink: mineRow && venmo && row.bookedAt ? venmoPayLink(venmo, row.priceCents, row.title) : null,
      desk: isOrganizer ? tickets.map(each => ({ ...holders.find(holder => holder.personId === each.personId)!, way: each.way, back: each.back, backAt: each.backAt, account: account(each.personId), waiver: signed(each.personId), came: each.came, visits: visits.get(each.personId) ?? 0 })) : null,
      venueEmail: isOrganizer ? venueEmail : null, venmoHandle: isOrganizer ? venmo : null,
    };
  });
}

export type Listed = { id: string; title: string; venue: string; startsAt: string; tz: string; count: number; need: number; booked: boolean; organizing: boolean };
/** The outings someone organizes or holds a ticket for, soonest first, then the past ones. */
export async function myBookings(db: Db, who: Who): Promise<Listed[]> {
  if (who.clientId !== null) return [];
  const { rows } = await db.query<Listed>(`select b.id,b.title,b.venue,b.starts_at as "startsAt",b.tz,b.need,b.booked_at is not null as booked,b.organizer_id=$1 as organizing,
      (select count(*)::int from booking_ticket t where t.booking_id=b.id and t.left_at is null) as count
    from booking b where b.cancelled_at is null and (b.organizer_id=$1 or exists(select 1 from booking_ticket t where t.booking_id=b.id and t.person_id=$1 and t.left_at is null))
    order by b.starts_at<now(), case when b.starts_at>=now() then b.starts_at end asc, b.starts_at desc limit 50`, [who.personId]);
  return rows;
}

/** The venue's receipt: the desk with the waiver's words, for the organizer only. */
export async function receiptView(db: Db, who: Who, bookingId: string): Promise<(BookingView & { waiver: string | null; desk: DeskRow[] }) | null> {
  const view = await bookingView(db, who, bookingId);
  if (!view) return null;
  if (!view.isOrganizer || !view.desk) throw new CampusError('Only the organizer can see the receipt.');
  return view as BookingView & { desk: DeskRow[] };
}
