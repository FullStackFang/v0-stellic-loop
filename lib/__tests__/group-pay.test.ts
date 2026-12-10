// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { startGroup } from '@/lib/emba/group-start';
import { duesFor, duesList, markPaid, saidSent, setDues, undoPaid } from '@/lib/dues/dues';
import type { PayApi, PaySession } from '@/lib/pay/api';
import { cardWords, connectPay, payState, refundPay, refunded, setPay, settle, settleReturn, startCheckout } from '@/lib/pay/pay';

// Spec: openspec/changes/group-dues/specs/loopd-pay. Stripe is a stand-in here; lib/pay/api.ts holds the real calls.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); }); afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); });
afterEach(() => { vi.unstubAllEnvs(); });

async function person(email: string, name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
async function crew() {
  const maya = await person('maya@example.test', 'Maya Lead');
  const { group } = await startGroup(t.db, maya, { name: '6am Crew', slug: 'sixam', parent: null, links: [], people: [], note: '', files: [] });
  const scope = { orgId: group.orgId, loopId: group.loopId };
  const add = async (email: string, name: string, role = 'member') => { const who = await person(email, name);
    await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2)', [scope.orgId, who.personId]);
    await t.db.query('insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,$4)', [scope.orgId, scope.loopId, who.personId, role]); return who; };
  const dev = await add('dev@example.test', 'Dev Shah'), noor = await add('noor@example.test', 'Noor Ali'), fay = await add('fay@example.test', 'Fay Follower', 'follower');
  await setDues(t.db, maya, { ...scope, round: 'Spring 2027', amount: '10', covers: 'term', venmo: 'sixam-crew', manual: true });
  return { maya, dev, noor, fay, scope };
}
/** A Stripe that remembers what it was asked. An account is ready once `ready` says so; a checkout is paid once `pay(id)` is called. */
function stripe() {
  const made: string[] = [], asked: Parameters<PayApi['checkout']>[0][] = [], sessions = new Map<string, PaySession>(), refunds: string[] = [], state = { ready: false };
  const api: PayApi = {
    createAccount: async name => { made.push(name); return `acct_test${made.length}00000`; },
    accountReady: async () => state.ready,
    onboardingLink: async (account, back) => `https://connect.stripe.test/setup/${account}?back=${encodeURIComponent(back)}`,
    checkout: async input => { asked.push(input); const id = `cs_test_${asked.length}0000000`; sessions.set(id, { paid: false, intent: null, metadata: input.metadata }); return `https://checkout.stripe.test/${id}`; },
    session: async (_account, id) => sessions.get(id) ?? { paid: false, intent: null, metadata: {} },
    refund: async (_account, intent) => { refunds.push(intent); },
    windowCheckout: async () => ({ id: 'cs_test_w', secret: 'cs_test_w_secret' }), subscription: async () => 'active', stopSubscription: async () => {},
  };
  return { api, made, asked, refunds, state, pay: (id: string, intent = `pi_${id}`) => sessions.set(id, { ...sessions.get(id)!, paid: true, intent }), idOf: (url: string) => url.split('/').pop()! };
}
const URLS = { done: 'https://loop.test/groups/sixam/money?paid={CHECKOUT_SESSION_ID}', back: 'https://loop.test/groups/sixam/money' };
/** A group whose Stripe account can take payments, with card payments switched on. */
async function live() {
  const f = await crew(), s = stripe();
  await connectPay(t.db, f.maya, f.scope, s.api, URLS); s.state.ready = true;
  await setPay(t.db, f.maya, { ...f.scope, on: true }, s.api);
  return { ...f, s, account: 'acct_test100000' };
}
const paidBy = async (f: { scope: { orgId: string; loopId: string }; maya: Principal }) => (await duesList(t.db, f.maya, f.scope))!.people.filter(each => each.state === 'paid').map(each => `${each.name}:${each.way}`);

it('says what a card payment comes to, both ways round', () => {
  expect(cardWords(1000, 'member')).toEqual({ charge: '$10.95', gets: '$10' });
  expect(cardWords(1000, 'club')).toEqual({ charge: '$10', gets: '$9.11' });
});

it('is coming soon with no Stripe keys, and for nobody but an owner or organizer', async () => {
  const f = await crew(), s = stripe();
  expect(await payState(t.db, f.maya, f.scope, null)).toBe('soon');
  await expect(connectPay(t.db, f.maya, f.scope, null, URLS)).rejects.toThrow('Loopd Pay is coming soon.');
  await expect(startCheckout(t.db, f.dev, f.scope, null, URLS)).rejects.toThrow('Loopd Pay is coming soon.');
  await expect(payState(t.db, f.dev, f.scope, s.api)).rejects.toThrow('Only an owner or organizer');
  await expect(connectPay(t.db, f.dev, f.scope, s.api, URLS)).rejects.toThrow('Only an owner or organizer');
  expect(s.made).toEqual([]);
});

it('connects once: the group gets one Stripe account, named for the group, and is ready when Stripe says so', async () => {
  const f = await crew(), s = stripe();
  expect(await payState(t.db, f.maya, f.scope, s.api)).toBe('none');
  expect(await connectPay(t.db, f.maya, f.scope, s.api, URLS)).toContain('https://connect.stripe.test/setup/acct_test100000');
  expect(await connectPay(t.db, f.maya, f.scope, s.api, URLS)).toContain('acct_test100000');
  expect(s.made).toEqual(['6am Crew']);
  expect(await payState(t.db, f.maya, f.scope, s.api)).toBe('setup');
  await expect(setPay(t.db, f.maya, { ...f.scope, on: true }, s.api)).rejects.toThrow('Finish setting up Loopd Pay with Stripe first.');
  s.state.ready = true;
  expect(await payState(t.db, f.maya, f.scope, s.api)).toBe('ready');
  await setPay(t.db, f.maya, { ...f.scope, on: true }, s.api);
  expect((await duesFor(t.db, f.dev, f.scope))!.dues!.pay).toBe(true);
  await setPay(t.db, f.maya, { ...f.scope, on: false }, s.api);
  expect((await duesFor(t.db, f.dev, f.scope))!.dues!.pay).toBe(false);
});

it('opens a checkout on the group\'s account for the dues and the fee, with Loopd\'s share alone as the fee', async () => {
  const f = await live();
  const url = await startCheckout(t.db, f.dev, f.scope, f.s.api, URLS);
  expect(url).toMatch(/^https:\/\/checkout\.stripe\.test\/cs_test_/);
  expect(f.s.asked[0]).toMatchObject({ account: f.account, chargeCents: 1095, feeCents: 33, name: '6am Crew dues, Spring 2027', successUrl: URLS.done, cancelUrl: URLS.back, metadata: { person: f.dev.personId, group_cents: '1000' } });
  // Nothing is paid by opening it.
  expect(await paidBy(f)).toEqual([]);
});

it('refuses a checkout for a follower, with card payments off, and for someone who has paid', async () => {
  const f = await live();
  await expect(startCheckout(t.db, f.fay, f.scope, f.s.api, URLS)).rejects.toThrow('Only a member of this group can pay its dues.');
  await markPaid(t.db, f.maya, { ...f.scope, personId: f.noor.personId, way: 'manual' });
  await expect(startCheckout(t.db, f.noor, f.scope, f.s.api, URLS)).rejects.toThrow('You have already paid.');
  await setPay(t.db, f.maya, { ...f.scope, on: false }, f.s.api);
  await expect(startCheckout(t.db, f.dev, f.scope, f.s.api, URLS)).rejects.toThrow('This group is not taking dues by card.');
  expect(f.s.asked).toEqual([]);
});

it('marks paid only when Stripe says the checkout is paid, and once', async () => {
  const f = await live();
  const id = f.s.idOf(await startCheckout(t.db, f.dev, f.scope, f.s.api, URLS));
  expect(await settleReturn(t.db, f.dev, f.scope, id, f.s.api)).toBe(false);
  expect(await paidBy(f)).toEqual([]);
  f.s.pay(id);
  expect(await settleReturn(t.db, f.dev, f.scope, id, f.s.api)).toBe(true);
  // The webhook says the same later: nothing more is written.
  expect(await settle(t.db, f.s.api, f.account, id)).toBe(true);
  expect(await paidBy(f)).toEqual(['Dev Shah:pay']);
  expect((await duesList(t.db, f.maya, f.scope))!.totalCents).toBe(1000);
  expect((await t.db.query('select 1 from group_dues_payment')).rows.length).toBe(1);
});

it('a card payment replaces "I sent it", and cannot be undone by hand', async () => {
  const f = await live();
  await saidSent(t.db, f.dev, f.scope);
  const id = f.s.idOf(await startCheckout(t.db, f.dev, f.scope, f.s.api, URLS)); f.s.pay(id);
  expect(await settle(t.db, f.s.api, f.account, id)).toBe(true);
  expect(await paidBy(f)).toEqual(['Dev Shah:pay']);
  await expect(undoPaid(t.db, f.maya, { ...f.scope, personId: f.dev.personId })).rejects.toThrow('A card payment is undone with a refund.');
});

it('ignores a checkout from another account, a made-up id, and one with no round behind it', async () => {
  const f = await live();
  const id = f.s.idOf(await startCheckout(t.db, f.dev, f.scope, f.s.api, URLS)); f.s.pay(id);
  expect(await settle(t.db, f.s.api, 'acct_someoneelse00', id)).toBe(false);
  expect(await settle(t.db, f.s.api, f.account, 'not-a-session')).toBe(false);
  expect(await settle(t.db, f.s.api, f.account, 'cs_test_unknown000')).toBe(false);
  expect(await paidBy(f)).toEqual([]);
});

it('a refund gives it back at Stripe and the member is back to not paid', async () => {
  const f = await live();
  const id = f.s.idOf(await startCheckout(t.db, f.dev, f.scope, f.s.api, URLS)); f.s.pay(id);
  await settle(t.db, f.s.api, f.account, id);
  await expect(refundPay(t.db, f.dev, { ...f.scope, personId: f.dev.personId }, f.s.api)).rejects.toThrow('Only an owner or organizer');
  await expect(refundPay(t.db, f.maya, { ...f.scope, personId: f.noor.personId }, f.s.api)).rejects.toThrow('There is no card payment to refund.');
  await refundPay(t.db, f.maya, { ...f.scope, personId: f.dev.personId }, f.s.api);
  expect(f.s.refunds).toEqual([`pi_${id}`]);
  expect(await paidBy(f)).toEqual([]);
  expect((await duesFor(t.db, f.dev, f.scope))!.mine.state).toBe('none');
});

it('a refund made in the group\'s Stripe dashboard also puts the member back to not paid', async () => {
  const f = await live();
  const id = f.s.idOf(await startCheckout(t.db, f.dev, f.scope, f.s.api, URLS)); f.s.pay(id);
  await settle(t.db, f.s.api, f.account, id);
  await refunded(t.db, 'acct_someoneelse00', `pi_${id}`);
  expect(await paidBy(f)).toEqual(['Dev Shah:pay']);
  await refunded(t.db, f.account, `pi_${id}`);
  expect(await paidBy(f)).toEqual([]);
});

it('before its migration, Loopd Pay is coming soon and the rest of dues works', async () => {
  const f = await crew(), s = stripe();
  await t.db.query('alter table group_pay_account rename to group_pay_account_away');
  try {
    expect(await payState(t.db, f.maya, f.scope, s.api)).toBe('soon');
    await expect(connectPay(t.db, f.maya, f.scope, s.api, URLS)).rejects.toThrow('Loopd Pay is coming soon.');
    expect(await settle(t.db, s.api, 'acct_test100000', 'cs_test_10000000')).toBe(false);
    await markPaid(t.db, f.maya, { ...f.scope, personId: f.dev.personId, way: 'manual' });
    expect(await paidBy(f)).toEqual(['Dev Shah:manual']);
  } finally { await t.db.query('alter table group_pay_account_away rename to group_pay_account'); }
});
