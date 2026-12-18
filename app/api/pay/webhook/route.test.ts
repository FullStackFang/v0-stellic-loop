// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate } from '@/lib/emba/access';
import { startGroup } from '@/lib/emba/group-start';
import type { PayApi, PaySession, SubState } from '@/lib/pay/api';
import { connectPay } from '@/lib/pay/pay';
import { chipAdmin, chipPage, setChipIn, startChip } from '@/lib/chip/chip';

// Spec: openspec/changes/chip-in/specs/chip-in, "Paid on Stripe's word only", "A failed month", "Stopping monthly
// support" and "A refund undoes a gift", as Stripe's signed notices reach the route. Signatures are real; Stripe's
// answers are a stand-in.
const SECRET = 'whsec_test_secret', signer = new Stripe('sk_test_x');
const state = vi.hoisted(() => ({ db: null as unknown, api: null as unknown }));
vi.mock('@/lib/db', async original => ({ ...(await original<typeof import('@/lib/db')>()), db: () => state.db }));
vi.mock('@/lib/pay/api', () => ({ payApi: () => state.api, stripeClient: () => signer }));
import { POST } from './route';

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); state.db = t.db; vi.stubEnv('STRIPE_WEBHOOK_SECRET', SECRET); });
afterAll(async () => { vi.unstubAllEnvs(); await t?.close(); });
beforeEach(async () => { await t.reset(); });

const ACCOUNT = 'acct_test100000', URLS = { done: 'https://loop.test/x', back: 'https://loop.test/x' };
async function live() {
  const row = await makePerson(t.db, 'Maya Lead');
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  const maya = (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: 'maya@example.test' })))!;
  const { group } = await startGroup(t.db, maya, { name: '6am Crew', slug: 'sixam', parent: null, links: [], people: [], note: '', files: [] });
  const scope = { orgId: group.orgId, loopId: group.loopId }, sessions = new Map<string, PaySession>(), subs = new Map<string, SubState>();
  const api: PayApi = { createAccount: async () => ACCOUNT, accountReady: async () => true, onboardingLink: async () => 'https://connect.stripe.test', refund: async () => {},
    checkout: async () => 'https://checkout.stripe.test',
    windowCheckout: async input => { const id = `cs_test_${sessions.size + 1}0000000`; sessions.set(id, { paid: false, intent: null, metadata: input.metadata }); return { id, secret: `${id}_secret` }; },
    session: async (_account, id) => sessions.get(id) ?? { paid: false, intent: null, metadata: {} },
    subscription: async (_account, sub) => subs.get(sub) ?? 'ended', stopSubscription: async () => {} };
  state.api = api;
  await connectPay(t.db, maya, scope, api, { back: URLS.back });
  await setChipIn(t.db, maya, { ...scope, on: true, line: '', presets: [500, 1000, 2500], goalCount: 5, goalLine: '' }, api);
  const start = async (kind: 'once' | 'monthly') => (await startChip(t.db, null, { ...scope, amount: 1000, kind, cover: false, name: 'Ana', message: '', private: false }, api, URLS.back)).session;
  const pay = (id: string, sub: string | null = null) => { if (sub) subs.set(sub, 'active'); sessions.set(id, { ...sessions.get(id)!, paid: true, intent: `pi_${id}`, sub, email: null }); };
  return { maya, scope, api, subs, start, pay };
}
/** Stripe's notice of `type` about `object`, signed (or not) and sent to the route. */
function send(type: string, object: object, signed = true, account: string | null = ACCOUNT) {
  const body = JSON.stringify({ id: 'evt_1', object: 'event', type, account, data: { object } });
  const headers: Record<string, string> = signed ? { 'stripe-signature': signer.webhooks.generateTestHeaderString({ payload: body, secret: SECRET }) } : { 'stripe-signature': 't=1,v1=forged' };
  return POST(new Request('https://loop.test/api/pay/webhook', { method: 'POST', body, headers }));
}
const invoice = (id: string, sub: string, reason: string) => ({ id, object: 'invoice', billing_reason: reason, parent: { type: 'subscription_details', subscription_details: { subscription: sub } } });

it('marks a gift paid from a signed notice, once, and nothing from a forged one', async () => {
  const f = await live(), id = await f.start('once'); f.pay(id);
  expect((await send('checkout.session.completed', { id, object: 'checkout.session' }, false)).status).toBe(400);
  expect((await chipPage(t.db, f.scope))!.wall).toEqual([]);
  expect((await send('checkout.session.completed', { id, object: 'checkout.session' })).status).toBe(200);
  expect((await send('checkout.session.completed', { id, object: 'checkout.session' })).status).toBe(200);
  expect((await chipPage(t.db, f.scope))!.wall).toHaveLength(1);
  expect((await chipAdmin(t.db, f.maya, f.scope, f.api)).once).toBe(1);
});

it('follows a monthly gift: the first month is not counted twice, a later month once, late, then ended', async () => {
  const f = await live(), id = await f.start('monthly'), sub = 'sub_test1000000'; f.pay(id, sub);
  await send('checkout.session.completed', { id, object: 'checkout.session' });
  const row = async () => (await t.db.query<{ state: string; paid_count: number }>('select state,paid_count from group_chip_sub')).rows[0];
  await send('invoice.paid', invoice('in_1', sub, 'subscription_create'));
  expect(await row()).toEqual({ state: 'active', paid_count: 1 });
  await send('invoice.paid', invoice('in_2', sub, 'subscription_cycle')); await send('invoice.paid', invoice('in_2', sub, 'subscription_cycle'));
  expect(await row()).toEqual({ state: 'active', paid_count: 2 });
  f.subs.set(sub, 'late');
  expect((await send('invoice.payment_failed', invoice('in_3', sub, 'subscription_cycle'))).status).toBe(200);
  expect(await row()).toEqual({ state: 'late', paid_count: 2 });
  expect((await chipPage(t.db, f.scope))!.goal!.have).toBe(0);
  // A forged ending changes nothing; a signed one is believed only as far as Stripe's own answer.
  f.subs.set(sub, 'ended');
  await send('customer.subscription.deleted', { id: sub, object: 'subscription' }, false);
  expect((await row()).state).toBe('late');
  await send('customer.subscription.deleted', { id: sub, object: 'subscription' });
  expect((await row()).state).toBe('ended');
});

it('takes a refund made at Stripe off the wall, and ignores a notice about Loopd\'s own account', async () => {
  const f = await live(), id = await f.start('once'); f.pay(id);
  await send('checkout.session.completed', { id, object: 'checkout.session' });
  expect((await send('charge.refunded', { id: 'ch_1', object: 'charge', refunded: true, payment_intent: `pi_${id}` }, true, null)).status).toBe(200);
  expect((await chipPage(t.db, f.scope))!.wall).toHaveLength(1);
  await send('charge.refunded', { id: 'ch_1', object: 'charge', refunded: true, payment_intent: `pi_${id}` });
  expect((await chipPage(t.db, f.scope))!.wall).toEqual([]);
});

it('marks an outing\'s card payment refunded from a refund made at Stripe, once', async () => {
  // openspec pay-if-it-goes: a ticket paid by card, on an outing whose money lands in this group's account.
  const f = await live(), alex = await makePerson(t.db, 'Alex Chen');
  const { rows: [outing] } = await t.db.query<{ id: string }>(`insert into booking(organizer_id,title,venue,starts_at,tz,price_cents,need,card,pay_org_id,pay_loop_id,decide_at,went_at)
    values($1,'Climbing Saturday','Basecamp',now()+interval '7 days','America/New_York',2500,2,true,$2,$3,now()+interval '5 days',now()) returning id`, [f.maya.personId, f.scope.orgId, f.scope.loopId]);
  await t.db.query("insert into booking_ticket(booking_id,person_id,spot,card_state,stripe_pay,paid_cents) values($1,$2,2,'paid','pi_outing1',2500)", [outing.id, alex.id]);
  const read = async () => (await t.db.query<{ state: string }>('select card_state as state from booking_ticket where booking_id=$1 and person_id=$2', [outing.id, alex.id])).rows[0].state;
  expect((await send('charge.refunded', { id: 'ch_2', object: 'charge', refunded: true, payment_intent: 'pi_outing1' }, false)).status).toBe(400);
  expect(await read()).toBe('paid');
  for (let again = 0; again < 2; again++) expect((await send('charge.refunded', { id: 'ch_2', object: 'charge', refunded: true, payment_intent: 'pi_outing1' })).status).toBe(200);
  expect(await read()).toBe('refunded');
});
