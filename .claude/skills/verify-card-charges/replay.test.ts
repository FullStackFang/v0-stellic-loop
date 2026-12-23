// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { startGroup } from '@/lib/emba/group-start';
import { cancelBooking, createBooking, updateBooking } from '@/lib/booking/booking';
import { afterChange, beforeCancel, beforeChange, refundTicket, saveCard, setCard, startSave, sweepCards } from '@/lib/booking/hold';
import type { Charged, HoldApi } from '@/lib/pay/hold-api';

// The orderings the model in CardCharges.tla finds, run one step per step against the real lib/booking code, with a
// stand-in for Stripe. `it.fails` marks a finding that is still in the code; a plain `it` one that was fixed.
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); });

const NOW = new Date('2026-12-06T15:00:00Z');
const PLAN = { title: 'Climbing Saturday', venue: 'Basecamp Bouldering', date: '2026-12-13', time: '10:00', price: '$25', need: '3', cash: 'true' };

async function person(name: string): Promise<Principal> {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: `${row.id}@example.test` })))!;
}

/** Stripe as the model has it: one payment per key; a card that was removed takes no new charge. `during` runs once a payment is made and before Loopd hears of it; `lose` drops the answer. */
function stripe() {
  const sessions = new Map<string, { customer: string; metadata: Record<string, string>; card: string }>(), answers = new Map<string, Charged>(), removed = new Set<string>();
  const payments: { person: string; intent: string; back: boolean }[] = [];
  const hooks: { during: (() => Promise<void>) | null; lose: boolean } = { during: null, lose: false };
  let n = 0;
  const api: HoldApi = {
    customer: async () => `cus_${++n}`,
    saveSession: async input => { const id = `cs_test_${String(++n).padStart(8, '0')}`; sessions.set(id, { ...input, card: `pm_${n}` }); return { id, secret: 'secret' }; },
    saved: async (_account, id) => { const s = sessions.get(id)!; return { done: true, customer: s.customer, card: s.card, last4: '4242', metadata: s.metadata }; },
    charge: async input => {
      let answer = answers.get(input.key);
      if (!answer) {
        if (removed.has(input.card)) throw new Error('No such payment method');
        answer = { paid: true, intent: `pi_${++n}` };
        answers.set(input.key, answer); payments.push({ person: input.metadata.person, intent: answer.intent!, back: false });
      }
      const during = hooks.during; hooks.during = null;
      if (during) await during();
      if (hooks.lose) throw new Error('the answer was lost');
      return answer;
    },
    forget: async (_account, card) => { removed.add(card); },
    refund: async (_account, intent) => { payments.find(each => each.intent === intent)!.back = true; },
  };
  const kept = (who?: Principal) => payments.filter(each => !each.back && (!who || each.person === who.personId)).length;
  return { api, hooks, kept };
}

async function world(s: ReturnType<typeof stripe>, need = '3') {
  const [lead, alex, priya] = [await person('Stephen F'), await person('Alex Chen'), await person('Priya Raman')];
  const { group } = await startGroup(t.db, lead, { name: 'Crew', slug: 'crew', parent: null, links: [], people: [], note: '', files: [] });
  await t.db.query('insert into group_pay_account(org_id,loop_id,stripe_account,connected_by,ready) values($1,$2,$3,$4,true)', [group.orgId, group.loopId, 'acct_crew00000000', lead.personId]);
  const { id } = await createBooking(t.db, lead, { ...PLAN, need }, NOW);
  await setCard(t.db, lead, id, { card: 'on', payGroup: `${group.orgId}/${group.loopId}`, decideDate: '2026-12-12', decideTime: '18:00' }, s.api, NOW);
  const start = async (who: Principal) => (await startSave(t.db, who, id, s.api, 'http://localhost/back', NOW)).session;
  const save = (who: Principal, session: string) => saveCard(t.db, who, id, session, s.api, NOW);
  /** cancelBookingAction, in its order. */
  const callOff = async () => { await beforeCancel(t.db, id); await cancelBooking(t.db, lead, id); await afterChange(t.db, id, s.api, NOW); };
  return { lead, alex, priya, id, start, save, callOff };
}

describe('OncePerPerson', () => {
  it('two sheets open: the second card replaces the first while the first is being charged', async () => {
    const s = stripe(), w = await world(s);
    const one = await w.start(w.alex), two = await w.start(w.alex), priya = await w.start(w.priya);
    await w.save(w.alex, one);
    s.hooks.during = async () => { await expect(w.save(w.alex, two)).rejects.toThrow('another card'); };
    await w.save(w.priya, priya);
    expect(s.kept(w.alex)).toBe(1);
  });
  it('two sheets open: the first charge went through but its answer was lost, then the second card is saved', async () => {
    const s = stripe(), w = await world(s);
    const one = await w.start(w.alex), two = await w.start(w.alex), priya = await w.start(w.priya);
    await w.save(w.alex, one);
    s.hooks.lose = true; await w.save(w.priya, priya); s.hooks.lose = false;
    await expect(w.save(w.alex, two)).rejects.toThrow('another card');
    await sweepCards(t.db, s.api, NOW);
    expect(s.kept(w.alex)).toBe(1);
  });
});

describe('NobodyPaysForCalledOff', () => {
  it('called off after a charge is made and before Loopd hears of it', async () => {
    const s = stripe(), w = await world(s, '2');
    const one = await w.start(w.alex);
    s.hooks.during = async () => { await expect(w.callOff()).rejects.toThrow('being charged'); };
    await w.save(w.alex, one);
    await expect(w.callOff()).rejects.toThrow('Refund everyone');
    await refundTicket(t.db, w.lead, w.id, { personId: w.alex.personId }, s.api);
    await w.callOff();
    expect(s.kept()).toBe(0);
  });
  it('called off after a charge whose answer was lost: refused until the sweep has found it and it is refunded', async () => {
    const s = stripe(), w = await world(s, '2');
    const one = await w.start(w.alex);
    s.hooks.lose = true; await w.save(w.alex, one); s.hooks.lose = false;
    await expect(cancelBooking(t.db, w.lead, w.id)).rejects.toThrow('being charged');
    await sweepCards(t.db, s.api, NOW);
    await refundTicket(t.db, w.lead, w.id, { personId: w.alex.personId }, s.api);
    await w.callOff();
    expect(s.kept()).toBe(0);
  });
});

describe('OnAgreedTerms', () => {
  it('the number is lowered, and a join lands before the old cards are handed back', async () => {
    const s = stripe(), w = await world(s, '4');
    await w.save(w.alex, await w.start(w.alex)); // Alex agreed to: only if 4 are in.
    // updateBookingAction, in its order, with Priya's join between two of its steps.
    await beforeChange(t.db, w.id, 2500);
    await updateBooking(t.db, w.lead, w.id, { ...PLAN, need: '3' });
    await w.save(w.priya, await w.start(w.priya));
    await afterChange(t.db, w.id, s.api, NOW);
    expect(s.kept(w.alex)).toBe(0); // Three are in, not four.
  });
});
