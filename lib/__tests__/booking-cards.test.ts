// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { startGroup } from '@/lib/emba/group-start';
import { bookingView, cancelBooking, createBooking, join, leave, updateBooking } from '@/lib/booking/booking';
import { afterChange, askAgain, beforeCancel, beforeChange, bookRefunded, holdView, payGroups, refundTicket, saveCard, setCard, settleUp, startSave, sweepCards } from '@/lib/booking/hold';
import { bookTotal, BOOK_RATE } from '@/lib/booking/fee';
import type { Charged, HoldApi } from '@/lib/pay/hold-api';

// Spec: openspec/changes/pay-if-it-goes/specs/pay-if-it-goes. Stripe is a stand-in here; lib/pay/hold-api.ts holds the real calls.
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); });

const NOW = new Date('2026-12-06T15:00:00Z'), LATE = new Date('2026-12-12T23:30:00Z');
const PLAN = { title: 'Climbing Saturday', venue: 'Basecamp Bouldering', date: '2026-12-13', time: '10:00', price: '$25', need: '3', cash: 'true' };
const BY = { decideDate: '2026-12-12', decideTime: '18:00' };

async function person(name: string): Promise<Principal> {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: `${row.id}@example.test` })))!;
}
async function groupOf(owner: Principal, slug: string, ready = true) {
  const { group } = await startGroup(t.db, owner, { name: `Crew ${slug}`, slug, parent: null, links: [], people: [], note: '', files: [] });
  await t.db.query('insert into group_pay_account(org_id,loop_id,stripe_account,connected_by,ready) values($1,$2,$3,$4,$5)', [group.orgId, group.loopId, `acct_${slug}00000000`, owner.personId, ready]);
  return `${group.orgId}/${group.loopId}`;
}
/** A Stripe that remembers what it was asked. A card is saved once `give(session)` is called; a card in `refuse` is refused when charged. */
function stripe() {
  type Session = { account: string; customer: string; metadata: Record<string, string>; done: boolean; card: string | null };
  const sessions = new Map<string, Session>(), charges: (Parameters<HoldApi['charge']>[0] & { answer: Charged })[] = [], forgot: string[] = [], refunds: string[] = [], refuse = new Set<string>(), net = { down: false };
  let n = 0;
  const api: HoldApi = {
    customer: async () => `cus_${++n}`,
    saveSession: async input => { const id = `cs_test_${String(++n).padStart(8, '0')}`; sessions.set(id, { ...input, done: false, card: null }); return { id, secret: `${id}_secret` }; },
    saved: async (_account, id) => { const s = sessions.get(id); return { done: !!s?.done, customer: s?.customer ?? null, card: s?.card ?? null, last4: s?.card ? '4242' : null, metadata: s?.metadata ?? {} }; },
    charge: async input => {
      if (net.down) throw new Error('network');
      const seen = charges.find(each => each.key === input.key);
      if (seen) return seen.answer;
      const answer: Charged = refuse.has(input.card) ? { paid: false, intent: null } : { paid: true, intent: `pi_${++n}` };
      charges.push({ ...input, answer }); return answer;
    },
    forget: async (_account, card) => { forgot.push(card); },
    refund: async (_account, intent) => { refunds.push(intent); },
  };
  const give = (id: string, card = `pm_${++n}`) => { Object.assign(sessions.get(id)!, { done: true, card }); return card; };
  return { api, sessions, charges, forgot, refunds, refuse, net, give };
}
type Stripe = ReturnType<typeof stripe>;
const state = async (id: string, who: Principal) => (await t.db.query<{ state: string | null; card: string | null; left: boolean }>('select card_state as state,stripe_card as card,left_at is not null as left from booking_ticket where booking_id=$1 and person_id=$2', [id, who.personId])).rows[0];

async function world(s: Stripe, plan: Record<string, string> = {}) {
  const [lead, alex, priya, marcus] = [await person('Stephen F'), await person('Alex Chen'), await person('Priya Raman'), await person('Marcus Bell')];
  const group = await groupOf(lead, 'climb');
  const { id } = await createBooking(t.db, lead, { ...PLAN, ...plan }, NOW);
  await setCard(t.db, lead, id, { card: 'on', payGroup: group, ...BY }, s.api, NOW);
  /** I'm in with a card: the sheet is opened, the card is given, the page says so. */
  const inWith = async (who: Principal, card?: string, now = NOW) => { const started = await startSave(t.db, who, id, s.api, 'http://localhost/back', now); const kept = s.give(started.session, card); return { card: kept, state: await saveCard(t.db, who, id, started.session, s.api, now) }; };
  return { lead, alex, priya, marcus, group, id, inWith };
}

describe('the fee', () => {
  it('takes nothing for Loopd; the card fee comes out of what the group receives', () => {
    expect(BOOK_RATE).toBe(0);
    expect(bookTotal(2500)).toEqual({ chargeCents: 2500, loopdCents: 0, cardCents: 103, groupCents: 2397 });
  });
});

describe('switching an outing to pay by card', () => {
  it('needs a ready group the organizer runs and a time before the start', async () => {
    const s = stripe(), lead = await person('Stephen F'), other = await person('Dana Else');
    const mine = await groupOf(lead, 'mine'), unready = await groupOf(lead, 'unready', false), theirs = await groupOf(other, 'theirs');
    const { id } = await createBooking(t.db, lead, PLAN, NOW);
    expect((await payGroups(t.db, lead)).map(each => each.name)).toEqual(['Crew mine']);
    await expect(setCard(t.db, lead, id, { card: 'on', payGroup: mine, ...BY }, null, NOW)).rejects.toThrow('coming soon');
    await expect(setCard(t.db, lead, id, { card: 'on', payGroup: theirs, ...BY }, s.api, NOW)).rejects.toThrow('owner or organizer of that group');
    await expect(setCard(t.db, lead, id, { card: 'on', payGroup: unready, ...BY }, s.api, NOW)).rejects.toThrow('Finish setting up');
    await expect(setCard(t.db, lead, id, { card: 'on', payGroup: mine, decideDate: '2026-12-13', decideTime: '11:00' }, s.api, NOW)).rejects.toThrow('before it starts');
    await expect(setCard(t.db, lead, id, { card: 'on', payGroup: mine, decideDate: '2026-12-01', decideTime: '11:00' }, s.api, NOW)).rejects.toThrow('still to come');
    await expect(setCard(t.db, other, id, { card: 'on', payGroup: theirs, ...BY }, s.api, NOW)).rejects.toThrow('Only the organizer');
    await setCard(t.db, lead, id, { card: 'on', payGroup: mine, ...BY }, s.api, NOW);
    expect(await holdView(t.db, lead, id, s.api, NOW)).toMatchObject({ state: 'open', decideAt: '2026-12-12T23:00:00.000Z', payGroup: 'Crew mine' });
    expect((await holdView(t.db, lead, id, null, NOW)).state).toBe('soon');
    await setCard(t.db, lead, id, { card: '' }, s.api, NOW);
    expect((await holdView(t.db, lead, id, s.api, NOW)).state).toBe('off');
  });
});

describe('I\'m in with a card', () => {
  it('saves the card, charges nothing and gives a ticket; a bare I\'m in is refused', async () => {
    const s = stripe(), w = await world(s);
    await expect(join(t.db, w.alex, w.id)).rejects.toThrow('asks for a card');
    expect((await w.inWith(w.alex)).state).toBe('saved');
    expect(s.charges).toHaveLength(0);
    expect((await bookingView(t.db, w.alex, w.id))!.count).toBe(2);
    expect((await holdView(t.db, w.alex, w.id, s.api, NOW))).toMatchObject({ state: 'open', mine: { state: 'saved', last4: '4242' }, rows: null, money: null });
    await expect(startSave(t.db, w.alex, w.id, s.api, 'http://localhost/back', NOW)).rejects.toThrow('in already');
    await expect(startSave(t.db, w.lead, w.id, s.api, 'http://localhost/back', NOW)).rejects.toThrow('nothing for you to pay');
  });

  it('gives no ticket when the sheet is closed, or when Stripe has not finished', async () => {
    const s = stripe(), w = await world(s);
    const started = await startSave(t.db, w.alex, w.id, s.api, 'http://localhost/back', NOW);
    await expect(saveCard(t.db, w.alex, w.id, started.session, s.api, NOW)).rejects.toThrow('not finished');
    expect((await bookingView(t.db, w.lead, w.id))!.count).toBe(1);
    // One person's saved card cannot be claimed by another.
    s.give(started.session);
    await expect(saveCard(t.db, w.priya, w.id, started.session, s.api, NOW)).rejects.toThrow('not finished');
  });

  it('keeps one Stripe customer per person', async () => {
    const s = stripe(), w = await world(s);
    const a = await startSave(t.db, w.alex, w.id, s.api, 'http://localhost/back', NOW), b = await startSave(t.db, w.alex, w.id, s.api, 'http://localhost/back', NOW);
    expect(s.sessions.get(a.session)!.customer).toBe(s.sessions.get(b.session)!.customer);
  });
});

describe('reaching the number', () => {
  it('charges every saved card once, with no share for Loopd, and forgets the cards', async () => {
    const s = stripe(), w = await world(s);
    const first = await w.inWith(w.alex);
    expect((await w.inWith(w.priya)).state).toBe('paid');
    expect(s.charges.map(each => [each.cents, each.feeCents, each.account])).toEqual([[2500, 0, 'acct_climb00000000'], [2500, 0, 'acct_climb00000000']]);
    expect(await state(w.id, w.alex)).toMatchObject({ state: 'paid', card: null });
    expect(s.forgot).toContain(first.card);
    expect(await holdView(t.db, w.lead, w.id, s.api, NOW)).toMatchObject({ state: 'on', money: { count: 2, cents: 5000, loopdCents: 0, feeCents: 206, landsCents: 4794 } });
    // Asked again, nothing more is charged.
    await settleUp(t.db, s.api, w.id, NOW);
    expect(s.charges).toHaveLength(2);
  });

  it('charges each card once when two people join at the same moment', async () => {
    const s = stripe(), w = await world(s);
    const a = await startSave(t.db, w.alex, w.id, s.api, 'http://localhost/back', NOW), b = await startSave(t.db, w.priya, w.id, s.api, 'http://localhost/back', NOW);
    s.give(a.session); s.give(b.session);
    await Promise.all([saveCard(t.db, w.alex, w.id, a.session, s.api, NOW), saveCard(t.db, w.priya, w.id, b.session, s.api, NOW)]);
    expect(s.charges).toHaveLength(2);
    expect(new Set(s.charges.map(each => each.metadata.person)).size).toBe(2);
    expect([(await state(w.id, w.alex)).state, (await state(w.id, w.priya)).state]).toEqual(['paid', 'paid']);
  });

  it('charges someone who joins after it has gone as they join', async () => {
    const s = stripe(), w = await world(s);
    await w.inWith(w.alex); await w.inWith(w.priya);
    expect((await w.inWith(w.marcus)).state).toBe('paid');
    expect(s.charges).toHaveLength(3);
  });

  it('finishes charges that could not be made, from the scheduled pass', async () => {
    const s = stripe(), w = await world(s);
    await w.inWith(w.alex);
    s.net.down = true;
    expect((await w.inWith(w.priya)).state).toBe('saved');
    s.net.down = false;
    expect(await sweepCards(t.db, s.api, NOW)).toEqual({ settled: 1 });
    expect(s.charges).toHaveLength(2);
    expect((await state(w.id, w.priya)).state).toBe('paid');
  });
});

describe('a card that is refused', () => {
  it('leaves the rest charged, shows as not paid, and can be paid after Ask again', async () => {
    const s = stripe(), w = await world(s);
    s.refuse.add('pm_bad');
    await w.inWith(w.alex, 'pm_bad');
    await w.inWith(w.priya);
    expect((await state(w.id, w.alex))).toMatchObject({ state: 'failed', card: null, left: false });
    const desk = await holdView(t.db, w.lead, w.id, s.api, NOW);
    expect(desk.rows![w.alex.personId]).toMatchObject({ state: 'failed', asked: false });
    expect(desk.money).toMatchObject({ count: 1, cents: 2500 });
    await expect(askAgain(t.db, w.priya, w.id, { personId: w.alex.personId })).rejects.toThrow('Only the organizer');
    await askAgain(t.db, w.lead, w.id, { personId: w.alex.personId });
    expect((await holdView(t.db, w.alex, w.id, s.api, NOW)).mine).toMatchObject({ state: 'failed', asked: true });
    expect((await w.inWith(w.alex)).state).toBe('paid');
    expect((await holdView(t.db, w.lead, w.id, s.api, NOW)).money).toMatchObject({ count: 2, cents: 5000 });
  });
});

describe('the time to decide by', () => {
  it('charges nobody, forgets the cards and never goes later', async () => {
    const s = stripe(), w = await world(s);
    const first = await w.inWith(w.alex);
    expect((await holdView(t.db, w.alex, w.id, s.api, LATE)).state).toBe('lapsed');
    await expect(startSave(t.db, w.priya, w.id, s.api, 'http://localhost/back', LATE)).rejects.toThrow('did not reach 3 in time');
    expect(await sweepCards(t.db, s.api, LATE)).toEqual({ settled: 1 });
    expect(s.charges).toHaveLength(0);
    expect(s.forgot).toEqual([first.card]);
    expect((await state(w.id, w.alex)).card).toBeNull();
    expect((await holdView(t.db, w.lead, w.id, s.api, LATE)).money).toMatchObject({ count: 0, cents: 0 });
    expect(await sweepCards(t.db, s.api, LATE)).toEqual({ settled: 0 });
  });

  it('forgets a card that was given just as the time passed', async () => {
    const s = stripe(), w = await world(s);
    const started = await startSave(t.db, w.alex, w.id, s.api, 'http://localhost/back', NOW), card = s.give(started.session);
    await expect(saveCard(t.db, w.alex, w.id, started.session, s.api, LATE)).rejects.toThrow('Nothing was charged');
    expect(s.forgot).toEqual([card]);
    expect((await bookingView(t.db, w.lead, w.id))!.count).toBe(1);
  });
});

describe('stepping out and changes', () => {
  it('forgets the card of someone who steps out before it goes, and refuses after', async () => {
    const s = stripe(), w = await world(s);
    const first = await w.inWith(w.alex);
    await leave(t.db, w.alex, w.id); await settleUp(t.db, s.api, w.id, NOW);
    expect(s.forgot).toEqual([first.card]);
    expect((await bookingView(t.db, w.lead, w.id))!.count).toBe(1);
    await w.inWith(w.alex); await w.inWith(w.priya);
    await expect(leave(t.db, w.alex, w.id)).rejects.toThrow('cards were charged');
  });

  it('asks for the card again when the price changes, and holds the price once charged', async () => {
    const s = stripe(), w = await world(s);
    const first = await w.inWith(w.alex);
    await beforeChange(t.db, w.id, 3000);
    await updateBooking(t.db, w.lead, w.id, { ...PLAN, price: '$30' }); await afterChange(t.db, w.id, s.api, NOW);
    expect((await state(w.id, w.alex))).toMatchObject({ left: true, card: null });
    expect(s.forgot).toEqual([first.card]);
    await w.inWith(w.alex); await w.inWith(w.priya);
    expect(s.charges.map(each => each.cents)).toEqual([3000, 3000]);
    await expect(beforeChange(t.db, w.id, 2000)).rejects.toThrow('the price stays');
  });

  it('refuses a card given on terms that changed meanwhile', async () => {
    const s = stripe(), w = await world(s);
    const started = await startSave(t.db, w.alex, w.id, s.api, 'http://localhost/back', NOW), card = s.give(started.session);
    await updateBooking(t.db, w.lead, w.id, { ...PLAN, price: '$30' });
    await expect(saveCard(t.db, w.alex, w.id, started.session, s.api, NOW)).rejects.toThrow('changed while');
    expect(s.forgot).toEqual([card]);
  });

  it('forgets every card when the outing is called off', async () => {
    const s = stripe(), w = await world(s);
    const first = await w.inWith(w.alex);
    await beforeCancel(t.db, w.id);
    await cancelBooking(t.db, w.lead, w.id); await sweepCards(t.db, s.api, NOW);
    expect(s.forgot).toEqual([first.card]);
  });

  it('wants refunds before an outing whose cards were charged is called off', async () => {
    const s = stripe(), w = await world(s);
    await w.inWith(w.alex); await w.inWith(w.priya);
    await expect(beforeCancel(t.db, w.id)).rejects.toThrow('Refund everyone');
  });
});

describe('giving a payment back', () => {
  it('refunds one person whole, for the organizer alone', async () => {
    const s = stripe(), w = await world(s);
    await w.inWith(w.alex); await w.inWith(w.priya);
    await expect(refundTicket(t.db, w.priya, w.id, { personId: w.alex.personId }, s.api)).rejects.toThrow('Only the organizer');
    await refundTicket(t.db, w.lead, w.id, { personId: w.alex.personId }, s.api);
    expect(s.refunds).toEqual([s.charges[0].answer.intent]);
    expect((await state(w.id, w.alex)).state).toBe('refunded');
    expect((await holdView(t.db, w.lead, w.id, s.api, NOW)).money).toMatchObject({ count: 1, cents: 2500 });
    await expect(refundTicket(t.db, w.lead, w.id, { personId: w.alex.personId }, s.api)).rejects.toThrow('no card payment');
  });

  it('marks a refund made at Stripe, only for the account that was paid', async () => {
    const s = stripe(), w = await world(s);
    await w.inWith(w.alex); await w.inWith(w.priya);
    const intent = s.charges[1].answer.intent!;
    await bookRefunded(t.db, 'acct_other00000000', intent);
    expect((await state(w.id, w.priya)).state).toBe('paid');
    await bookRefunded(t.db, 'acct_climb00000000', intent); await bookRefunded(t.db, 'acct_climb00000000', intent);
    expect((await state(w.id, w.priya)).state).toBe('refunded');
  });
});

describe('an outing without cards', () => {
  it('gives a ticket on I\'m in as before', async () => {
    const lead = await person('Stephen F'), alex = await person('Alex Chen');
    const { id } = await createBooking(t.db, lead, PLAN, NOW);
    expect(await join(t.db, alex, id)).toEqual({ spot: 2 });
    expect((await holdView(t.db, alex, id, stripe().api, NOW)).state).toBe('off');
  });
});
