// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import {
  askAccount, bookingView, cancelBooking, createBooking, join, leave, linkAccount, madeAccount, markBooked, markCame, markGot, myBookings, payBack,
  receiptView, signWaiver, unbook, undoGot, updateBooking, type Who,
} from '@/lib/booking/booking';

// Group booking (openspec group-booking): tickets on I'm in, the organizer books and pays the venue, holders pay back,
// venue accounts, the venue's waiver, the receipt and the punch card.
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); });

const NOW = new Date('2026-12-06T15:00:00Z');
const person = async (name: string): Promise<Who> => ({ personId: (await makePerson(t.db, name)).id, clientId: null });
const PLAN = { title: 'Climbing Saturday', venue: 'Basecamp Bouldering', place: 'Gowanus', date: '2026-12-13', time: '10:00', price: '$25', usual: '43', need: '3', venmo: 'stephen-f', zelle: '(212) 555-0142', cash: 'true',
  venueEmail: 'groups@basecamp.test', waiver: 'I know climbing can hurt me.\nI release the gym.', perk: '5th climb $15', punchEvery: '5' };
const SIGN = { fullName: 'Alex Chen', birthDate: '1992-04-17', phone: '(917) 555-0110', emergency: 'Jamie Chen (917) 555-0188', signature: 'Alex Chen', adult: 'on' };
async function world(plan: Record<string, string> = {}) {
  const [lead, alex, priya, marcus] = [await person('Stephen F'), await person('Alex Chen'), await person('Priya Raman'), await person('Marcus Bell')];
  const { id } = await createBooking(t.db, lead, { ...PLAN, ...plan }, NOW);
  return { lead, alex, priya, marcus, id };
}

describe('making an outing', () => {
  it('gives the organizer ticket #1 and owes them nothing; the time is the venue\'s clock', async () => {
    const { lead, id } = await world();
    const view = (await bookingView(t.db, lead, id))!;
    expect(view).toMatchObject({ isOrganizer: true, count: 1, on: false, priceCents: 2500, usualCents: 4300, need: 3, startsAt: '2026-12-13T15:00:00.000Z' });
    expect(view.mine).toMatchObject({ spot: 1, owes: false, back: 'got' });
  });

  it('says plainly what is wrong with the plan', async () => {
    const lead = await person('Stephen F');
    await expect(createBooking(t.db, lead, { ...PLAN, price: '$900' })).rejects.toThrow('between $1 and $500');
    await expect(createBooking(t.db, lead, { ...PLAN, venmo: '', zelle: '', cash: '' })).rejects.toThrow('at least one way');
    await expect(createBooking(t.db, lead, { ...PLAN, most: '2' })).rejects.toThrow('at least the number');
    await expect(createBooking(t.db, lead, { ...PLAN, title: '' })).rejects.toThrow('title');
    await expect(createBooking(t.db, { ...lead, clientId: 'assistant' }, PLAN)).rejects.toThrow('signed in on the site');
  });
});

describe('tickets', () => {
  it('hands out spots in order, keeps a given-back spot, and stops at the most and once booked', async () => {
    const { lead, alex, priya, marcus, id } = await world({ most: '3' });
    expect(await join(t.db, alex, id)).toEqual({ spot: 2 });
    expect(await join(t.db, alex, id)).toEqual({ spot: 2 });
    await leave(t.db, alex, id);
    expect(await join(t.db, priya, id)).toEqual({ spot: 3 });
    expect(await join(t.db, alex, id)).toEqual({ spot: 2 });
    await expect(join(t.db, marcus, id)).rejects.toThrow('full');
    expect((await bookingView(t.db, null, id))!).toMatchObject({ count: 3, on: true, full: true, mine: null });
    await markBooked(t.db, lead, id, { confirmation: 'BB-4471' });
    await expect(leave(t.db, alex, id)).rejects.toThrow('booked');
    await expect(leave(t.db, lead, id)).rejects.toThrow();
  });
});

describe('booking and paying back', () => {
  it('only the organizer books, only with enough tickets, and the amount is price times tickets', async () => {
    const { lead, alex, priya, id } = await world();
    await join(t.db, alex, id);
    await expect(markBooked(t.db, lead, id, { confirmation: 'BB-1' })).rejects.toThrow('needs 3');
    await join(t.db, priya, id);
    await expect(markBooked(t.db, alex, id, { confirmation: 'BB-1' })).rejects.toThrow('Only the organizer');
    await markBooked(t.db, lead, id, { confirmation: 'BB-4471' });
    const view = (await bookingView(t.db, alex, id))!;
    expect(view).toMatchObject({ confirmation: 'BB-4471', paidCents: 7500 });
    expect(view.mine).toMatchObject({ owes: true, back: null });
    expect(view.venmoLink).toBe('https://venmo.com/stephen-f?txn=pay&amount=25.00&note=Climbing+Saturday');
  });

  it('a holder picks a way and says they paid; the organizer confirms or undoes; nothing before booking', async () => {
    const { lead, alex, priya, id } = await world({ zelle: '' });
    await join(t.db, alex, id); await join(t.db, priya, id);
    await expect(payBack(t.db, alex, id, { way: 'venmo' }, true)).rejects.toThrow('until it is booked');
    expect((await bookingView(t.db, alex, id))!.venmoLink).toBeNull();
    await markBooked(t.db, lead, id, { confirmation: 'BB-4471' });
    await expect(payBack(t.db, alex, id, { way: 'zelle' }, true)).rejects.toThrow('does not take');
    await payBack(t.db, alex, id, { way: 'venmo' }, true);
    await expect(markGot(t.db, priya, id, { personId: alex.personId })).rejects.toThrow('Only the organizer');
    let desk = (await bookingView(t.db, lead, id))!.desk!;
    expect(desk.find(row => row.personId === alex.personId)).toMatchObject({ way: 'venmo', back: 'said' });
    await markGot(t.db, lead, id, { personId: alex.personId });
    await markGot(t.db, lead, id, { personId: priya.personId });
    desk = (await bookingView(t.db, lead, id))!.desk!;
    expect(desk.map(row => [row.name, row.way, row.back])).toEqual([['Stephen F', 'cash', 'got'], ['Alex Chen', 'venmo', 'got'], ['Priya Raman', 'cash', 'got']]);
    await expect(unbook(t.db, lead, id)).rejects.toThrow('paid you back');
    await undoGot(t.db, lead, id, { personId: priya.personId });
    expect((await bookingView(t.db, priya, id))!.mine).toMatchObject({ back: null, owes: true });
  });
});

describe('venue accounts', () => {
  it('asked for, made by the organizer, and found again at the next outing at the same venue', async () => {
    const { lead, alex, priya, id } = await world();
    await join(t.db, alex, id); await join(t.db, priya, id);
    await askAccount(t.db, alex, id);
    await linkAccount(t.db, priya, id, { memberNo: 'BB-20931' });
    expect((await bookingView(t.db, alex, id))!.mine!.account).toEqual({ state: 'make', memberNo: null });
    await expect(madeAccount(t.db, alex, id, { personId: alex.personId, memberNo: 'X' })).rejects.toThrow('Only the organizer');
    await madeAccount(t.db, lead, id, { personId: alex.personId, memberNo: 'BB-4517' });
    const { id: next } = await createBooking(t.db, lead, { ...PLAN, venue: '  basecamp bouldering ', date: '2026-12-20' }, NOW);
    await join(t.db, alex, next); await join(t.db, priya, next);
    expect((await bookingView(t.db, lead, next))!.desk!.map(row => row.account)).toEqual([null, { state: 'made', memberNo: 'BB-4517' }, { state: 'linked', memberNo: 'BB-20931' }]);
  });
});

describe('the venue\'s waiver', () => {
  it('is signed by holders 18 or older, seen only by them and the organizer, and its words lock once signed', async () => {
    const { lead, alex, priya, id } = await world();
    await expect(signWaiver(t.db, alex, id, SIGN, NOW)).rejects.toThrow('I\'m in first');
    await join(t.db, alex, id); await join(t.db, priya, id);
    await expect(signWaiver(t.db, alex, id, { ...SIGN, adult: '' }, NOW)).rejects.toThrow('18 or older');
    await expect(signWaiver(t.db, alex, id, { ...SIGN, birthDate: '2010-01-01' }, NOW)).rejects.toThrow('18 or older');
    await expect(signWaiver(t.db, alex, id, { ...SIGN, emergency: '' }, NOW)).rejects.toThrow('emergency');
    await signWaiver(t.db, alex, id, SIGN, NOW);
    expect((await bookingView(t.db, alex, id))!.mine!.signedAt).toBeTruthy();
    const priyaSees = (await bookingView(t.db, priya, id))!;
    expect(priyaSees.desk).toBeNull();
    expect(JSON.stringify(priyaSees)).not.toContain('555-0188');
    expect((await bookingView(t.db, null, id))!.waiver).toBeNull();
    expect((await bookingView(t.db, lead, id))!.desk!.find(row => row.personId === alex.personId)!.waiver).toMatchObject({ fullName: 'Alex Chen', birthDate: '1992-04-17', emergency: 'Jamie Chen (917) 555-0188', current: true });
    await expect(updateBooking(t.db, lead, id, { ...PLAN, waiver: 'New words' })).rejects.toThrow('signed the waiver');
    await updateBooking(t.db, lead, id, { ...PLAN, title: 'Climbing Sat 10am' });
  });

  it('cannot be signed when the outing has none', async () => {
    const { alex, id } = await world({ waiver: '' });
    await join(t.db, alex, id);
    await expect(signWaiver(t.db, alex, id, SIGN, NOW)).rejects.toThrow('no waiver');
  });
});

describe('came, the punch card and the receipt', () => {
  it('counts visits to the venue across outings, ticked by the organizer once booked', async () => {
    const { lead, alex, priya, id } = await world();
    await join(t.db, alex, id); await join(t.db, priya, id);
    await expect(markCame(t.db, lead, id, { personId: alex.personId, came: 'true' })).rejects.toThrow('once it is booked');
    await markBooked(t.db, lead, id, { confirmation: 'BB-4471' });
    await markCame(t.db, lead, id, { personId: alex.personId, came: 'true' });
    const { id: next } = await createBooking(t.db, lead, { ...PLAN, date: '2026-12-20' }, NOW);
    await join(t.db, alex, next); await join(t.db, priya, next);
    await markBooked(t.db, lead, next, { confirmation: 'BB-5000' });
    await markCame(t.db, lead, next, { personId: alex.personId, came: 'true' });
    expect((await bookingView(t.db, alex, next))!.mine!.visits).toBe(2);
    await markCame(t.db, lead, next, { personId: alex.personId, came: '' });
    expect((await bookingView(t.db, alex, next))!.mine!.visits).toBe(1);
  });

  it('the receipt is the organizer\'s only; a called-off outing is gone everywhere', async () => {
    const { lead, alex, id } = await world();
    await join(t.db, alex, id);
    await expect(receiptView(t.db, alex, id)).rejects.toThrow('Only the organizer');
    expect((await receiptView(t.db, lead, id))!.desk).toHaveLength(2);
    expect((await myBookings(t.db, alex)).map(each => [each.title, each.organizing])).toEqual([['Climbing Saturday', false]]);
    await cancelBooking(t.db, lead, id);
    expect(await bookingView(t.db, alex, id)).toBeNull();
    expect(await myBookings(t.db, lead)).toEqual([]);
  });
});
