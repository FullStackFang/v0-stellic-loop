// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { startGroup } from '@/lib/emba/group-start';
import type { PayApi, PaySession, SubState } from '@/lib/pay/api';
import { connectPay, refunded, settle } from '@/lib/pay/pay';
import { BURST, chipAdmin, chipPage, chipThanks, hideChip, refundChip, setChipIn, startChip, stopByToken, stopChip, stopPage } from '@/lib/chip/chip';
import { syncSub } from '@/lib/chip/settle';

// Spec: openspec/changes/chip-in/specs/chip-in. Stripe is a stand-in here; lib/pay/api.ts holds the real calls.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); }); afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); });

async function person(email: string, name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
/** A Stripe that remembers what it was asked. A checkout is paid once `pay(id)` is called; a monthly one then has a subscription. */
function stripe() {
  const asked: Parameters<PayApi['windowCheckout']>[0][] = [], sessions = new Map<string, PaySession>(), refunds: string[] = [], stopped: string[] = [], subs = new Map<string, SubState>(), state = { ready: false, accounts: 0 };
  const api: PayApi = {
    createAccount: async () => `acct_test${++state.accounts}00000`,
    accountReady: async () => state.ready,
    onboardingLink: async account => `https://connect.stripe.test/setup/${account}`,
    checkout: async () => { throw new Error('Chip in never uses Stripe\'s own page'); },
    windowCheckout: async input => { asked.push(input); const id = `cs_test_${asked.length}0000000`; sessions.set(id, { paid: false, intent: null, metadata: input.metadata }); return { id, secret: `${id}_secret_x` }; },
    session: async (_account, id) => sessions.get(id) ?? { paid: false, intent: null, metadata: {} },
    refund: async (_account, intent) => { refunds.push(intent); },
    subscription: async (_account, sub) => subs.get(sub) ?? 'ended',
    stopSubscription: async (_account, sub) => { stopped.push(sub); subs.set(sub, 'ended'); },
  };
  const idOf = (started: { session: string }) => started.session;
  const pay = (id: string) => { const monthly = !!asked[Number(id.slice(8, -7)) - 1].monthly, sub = monthly ? `sub_${id.slice(8)}` : null;
    if (sub) subs.set(sub, 'active');
    sessions.set(id, { ...sessions.get(id)!, paid: true, intent: `pi_${id}`, sub, email: 'giver@example.test' }); return sub; };
  return { api, asked, refunds, stopped, subs, state, pay, idOf };
}
const URLS = { done: 'https://loop.test/chip/sixam?paid={CHECKOUT_SESSION_ID}', back: 'https://loop.test/chip/sixam' };
const ON = { on: true, line: 'Keeps the boats on the water.', presets: [500, 1000, 2500], goalCount: 3, goalLine: 'At 3 we buy a new shell.' };
const GIFT = { amount: 1000, kind: 'once', cover: false, name: 'Ana', message: 'Row well', private: false };

async function crew(slug = 'sixam', lead = 'maya') {
  const maya = await person(`${lead}@example.test`, 'Maya Lead');
  const { group } = await startGroup(t.db, maya, { name: slug === 'sixam' ? '6am Crew' : 'Night Owls', slug, parent: null, links: [], people: [], note: '', files: [] });
  const scope = { orgId: group.orgId, loopId: group.loopId };
  return { maya, scope };
}
/** A group whose Stripe account can take payments, with Chip in on. */
async function live(s = stripe()) {
  const f = await crew();
  const dev = await person('dev@example.test', 'Dev Shah');
  await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2)', [f.scope.orgId, dev.personId]);
  await t.db.query("insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,'member')", [f.scope.orgId, f.scope.loopId, dev.personId]);
  await connectPay(t.db, f.maya, f.scope, s.api, { back: URLS.back }); s.state.ready = true;
  await setChipIn(t.db, f.maya, { ...f.scope, ...ON }, s.api);
  return { ...f, dev, s, account: 'acct_test100000' };
}
type Live = Awaited<ReturnType<typeof live>>;
/** A gift started, paid at Stripe, and settled. Answers the checkout's id and the subscription's, if monthly. */
async function give(f: Live, gift: Partial<typeof GIFT> = {}) {
  const id = f.s.idOf(await startChip(t.db, null, { ...f.scope, ...GIFT, ...gift }, f.s.api, URLS.back)), sub = f.s.pay(id);
  await settle(t.db, f.s.api, f.account, id);
  return { id, sub };
}

it('is switched on only by an owner or organizer, and only with a Stripe account that can take payments', async () => {
  const f = await crew(), s = stripe();
  await expect(setChipIn(t.db, f.maya, { ...f.scope, ...ON }, null)).rejects.toThrow('Loopd Pay is coming soon.');
  await expect(setChipIn(t.db, f.maya, { ...f.scope, ...ON }, s.api)).rejects.toThrow('Finish setting up Loopd Pay with Stripe first.');
  expect(await chipPage(t.db, f.scope)).toBeNull();
  await connectPay(t.db, f.maya, f.scope, s.api, { back: URLS.back });
  await expect(setChipIn(t.db, f.maya, { ...f.scope, ...ON }, s.api)).rejects.toThrow('Finish setting up');
  s.state.ready = true;
  await setChipIn(t.db, f.maya, { ...f.scope, ...ON }, s.api);
  expect(await chipPage(t.db, f.scope)).toEqual({ group: '6am Crew', line: ON.line, presets: ON.presets, goal: { have: 0, of: 3, line: ON.goalLine }, wall: [] });
});

it('refuses a member, a setting out of range, and an assistant', async () => {
  const f = await live();
  await expect(setChipIn(t.db, f.dev, { ...f.scope, ...ON }, f.s.api)).rejects.toThrow('Only an owner or organizer');
  await expect(chipAdmin(t.db, f.dev, f.scope, f.s.api)).rejects.toThrow('Only an owner or organizer');
  for (const bad of [{ presets: [50, 1000, 2500] }, { presets: [500, 1000] }, { goalCount: 1 }, { line: 'x'.repeat(121) }])
    await expect(setChipIn(t.db, f.maya, { ...f.scope, ...ON, ...bad }, f.s.api)).rejects.toThrow('Check the amounts');
  const assistant = { ...f.maya, clientId: 'client-1' } as Principal;
  await expect(setChipIn(t.db, assistant, { ...f.scope, ...ON }, f.s.api)).rejects.toThrow('Only an owner or organizer');
  await expect(chipAdmin(t.db, assistant, f.scope, f.s.api)).rejects.toThrow('Only an owner or organizer');
});

it('has no page when switched off, and no goal when none is set', async () => {
  const f = await live();
  await setChipIn(t.db, f.maya, { ...f.scope, ...ON, goalCount: '' }, f.s.api);
  expect((await chipPage(t.db, f.scope))!.goal).toBeNull();
  await setChipIn(t.db, f.maya, { ...f.scope, ...ON, on: false }, f.s.api);
  expect(await chipPage(t.db, f.scope)).toBeNull();
  await expect(startChip(t.db, null, { ...f.scope, ...GIFT }, f.s.api, URLS.back)).rejects.toThrow('not taking support');
});

it('lets anyone give once: Stripe is asked for the gift on the group account, with no share for Loopd', async () => {
  const f = await live();
  const started = await startChip(t.db, null, { ...f.scope, ...GIFT }, f.s.api, URLS.back);
  // The window pays with these: the checkout, its secret, and the group's own account.
  expect(started).toEqual({ session: 'cs_test_10000000', secret: 'cs_test_10000000_secret_x', account: f.account });
  expect(f.s.asked[0]).toMatchObject({ account: f.account, chargeCents: 1000, feeCents: 0, name: '6am Crew, support', returnUrl: URLS.back });
  expect(f.s.asked[0].monthly).toBeUndefined();
  expect(Object.keys(f.s.asked[0].metadata)).toEqual(['chip']);
});

it('charges more with the fee box ticked, so the group gets the whole gift', async () => {
  const f = await live();
  await startChip(t.db, null, { ...f.scope, ...GIFT, cover: true }, f.s.api, URLS.back);
  expect(f.s.asked[0].chargeCents).toBe(1061);
});

it('refuses an amount outside $1 to $500 and text that is too long', async () => {
  const f = await live();
  for (const amount of [99, 50001, 10.5, 'ten']) await expect(startChip(t.db, null, { ...f.scope, ...GIFT, amount }, f.s.api, URLS.back)).rejects.toThrow('Choose an amount from $1 to $500.');
  await expect(startChip(t.db, null, { ...f.scope, ...GIFT, message: 'x'.repeat(201) }, f.s.api, URLS.back)).rejects.toThrow('too long');
  expect(f.s.asked).toEqual([]);
});

it('shows nothing for a checkout that was left unpaid', async () => {
  const f = await live();
  const id = f.s.idOf(await startChip(t.db, null, { ...f.scope, ...GIFT }, f.s.api, URLS.back));
  expect(await settle(t.db, f.s.api, f.account, id)).toBe(false);
  expect(await chipThanks(t.db, f.scope, id, f.s.api)).toBeNull();
  expect((await chipPage(t.db, f.scope))!.wall).toEqual([]);
  expect(await chipAdmin(t.db, f.maya, f.scope, f.s.api)).toMatchObject({ gifts: [], once: 0, monthly: 0 });
});

it('marks a gift paid on Stripe\'s word, once, and puts it on the wall and the list', async () => {
  const f = await live();
  const id = f.s.idOf(await startChip(t.db, f.dev.personId, { ...f.scope, ...GIFT }, f.s.api, URLS.back));
  f.s.pay(id);
  expect(await chipThanks(t.db, f.scope, id, f.s.api)).toEqual({ kind: 'once', giftCents: 1000, name: 'Ana', stopToken: null });
  // The webhook says the same later: nothing more is written.
  expect(typeof await settle(t.db, f.s.api, f.account, id)).toBe('string');
  expect((await chipPage(t.db, f.scope))!.wall).toMatchObject([{ name: 'Ana', message: 'Row well', kind: 'once' }]);
  const admin = await chipAdmin(t.db, f.maya, f.scope, f.s.api);
  expect(admin).toMatchObject({ state: 'ready', once: 1, monthly: 0 });
  expect(admin.gifts).toMatchObject([{ name: 'Ana', giftCents: 1000, kind: 'once', state: 'paid', email: 'giver@example.test', subId: null }]);
  expect((await t.db.query('select person_id from group_chip')).rows).toEqual([{ person_id: f.dev.personId }]);
});

it('never marks a gift from a checkout on another group\'s account', async () => {
  const s = stripe(), f = await live(s), other = await crew('owls', 'omar');
  await connectPay(t.db, other.maya, other.scope, s.api, { back: URLS.back });
  const id = s.idOf(await startChip(t.db, null, { ...f.scope, ...GIFT }, s.api, URLS.back)); s.pay(id);
  expect(await settle(t.db, s.api, 'acct_test200000', id)).toBe(false);
  expect(await chipThanks(t.db, other.scope, id, s.api)).toBeNull();
  expect((await chipPage(t.db, f.scope))!.wall).toEqual([]);
});

it('keeps a private gift and a hidden gift off the wall, and a nameless one is Someone', async () => {
  const f = await live();
  await give(f, { private: true, name: 'Quiet' }); await give(f, { name: '  ', message: '' }); await give(f, { name: 'Loud' });
  expect((await chipPage(t.db, f.scope))!.wall.map(each => each.name).sort()).toEqual(['Loud', 'Someone']);
  const admin = await chipAdmin(t.db, f.maya, f.scope, f.s.api);
  expect(admin.once).toBe(3);
  const loud = admin.gifts.find(each => each.name === 'Loud')!;
  await expect(hideChip(t.db, f.dev, { ...f.scope, chipId: loud.id, hidden: true })).rejects.toThrow('Only an owner or organizer');
  await hideChip(t.db, f.maya, { ...f.scope, chipId: loud.id, hidden: true });
  expect((await chipPage(t.db, f.scope))!.wall.map(each => each.name)).toEqual(['Someone']);
  await hideChip(t.db, f.maya, { ...f.scope, chipId: loud.id, hidden: false });
  expect((await chipPage(t.db, f.scope))!.wall).toHaveLength(2);
});

it('starts a monthly gift as a subscription with Loopd\'s 3%, and counts the supporter toward the goal', async () => {
  const f = await live();
  const { id, sub } = await give(f, { kind: 'monthly' });
  expect(f.s.asked[0]).toMatchObject({ chargeCents: 1000, name: '6am Crew, monthly support', monthly: { feePercent: 3 } });
  const thanks = await chipThanks(t.db, f.scope, id, f.s.api);
  expect(thanks).toMatchObject({ kind: 'monthly', giftCents: 1000 });
  expect(thanks!.stopToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect((await chipPage(t.db, f.scope))!.goal).toEqual({ have: 1, of: 3, line: ON.goalLine });
  expect(await chipAdmin(t.db, f.maya, f.scope, f.s.api)).toMatchObject({ once: 0, monthly: 1, gifts: [{ kind: 'monthly', subState: 'active' }] });
  expect(sub).toBeTruthy();
});

it('counts a later month once, marks a failed month late, and ends when Stripe says ended', async () => {
  const f = await live(), { sub } = await give(f, { kind: 'monthly' });
  const row = async () => (await t.db.query<{ state: string; paid_count: number }>('select state,paid_count from group_chip_sub')).rows[0];
  await syncSub(t.db, f.s.api, f.account, sub!, 'in_2'); await syncSub(t.db, f.s.api, f.account, sub!, 'in_2');
  expect(await row()).toEqual({ state: 'active', paid_count: 2 });
  f.s.subs.set(sub!, 'late'); await syncSub(t.db, f.s.api, f.account, sub!);
  expect(await row()).toMatchObject({ state: 'late' });
  expect((await chipPage(t.db, f.scope))!.goal!.have).toBe(0);
  expect((await chipAdmin(t.db, f.maya, f.scope, f.s.api)).monthly).toBe(0);
  f.s.subs.set(sub!, 'active'); await syncSub(t.db, f.s.api, f.account, sub!, 'in_3');
  expect(await row()).toEqual({ state: 'active', paid_count: 3 });
  // Another account's word about this subscription changes nothing.
  f.s.subs.set(sub!, 'ended'); await syncSub(t.db, f.s.api, 'acct_test999999', sub!);
  expect(await row()).toMatchObject({ state: 'active' });
  await syncSub(t.db, f.s.api, f.account, sub!);
  expect(await row()).toMatchObject({ state: 'ended' });
});

it('lets the supporter stop by their own address, and nobody by a wrong one', async () => {
  const f = await live(), { id, sub } = await give(f, { kind: 'monthly' });
  const token = (await chipThanks(t.db, f.scope, id, f.s.api))!.stopToken!;
  expect(await stopPage(t.db, 'x'.repeat(43))).toBeNull();
  expect(await stopByToken(t.db, 'x'.repeat(43), f.s.api)).toBe(false);
  expect(await stopPage(t.db, token)).toEqual({ group: '6am Crew', giftCents: 1000, ended: false });
  expect(await stopByToken(t.db, token, f.s.api)).toBe(true);
  expect(f.s.stopped).toEqual([sub]);
  expect(await stopPage(t.db, token)).toMatchObject({ ended: true });
  expect((await chipPage(t.db, f.scope))!.goal!.have).toBe(0);
  // Pressing again asks Stripe nothing more.
  await stopByToken(t.db, token, f.s.api);
  expect(f.s.stopped).toHaveLength(1);
});

it('lets an owner or organizer stop one from the list, and not a member', async () => {
  const f = await live(); await give(f, { kind: 'monthly' });
  const subId = (await chipAdmin(t.db, f.maya, f.scope, f.s.api)).gifts[0].subId!;
  await expect(stopChip(t.db, f.dev, { ...f.scope, subId }, f.s.api)).rejects.toThrow('Only an owner or organizer');
  await stopChip(t.db, f.maya, { ...f.scope, subId }, f.s.api);
  expect((await chipAdmin(t.db, f.maya, f.scope, f.s.api)).gifts[0].subState).toBe('ended');
});

it('refunds a gift whole: it leaves the wall and the count, from Loopd or from the Stripe dashboard', async () => {
  const f = await live(); await give(f, { name: 'One' }); const two = await give(f, { name: 'Two' });
  const one = (await chipAdmin(t.db, f.maya, f.scope, f.s.api)).gifts.find(each => each.name === 'One')!;
  await expect(refundChip(t.db, f.dev, { ...f.scope, chipId: one.id }, f.s.api)).rejects.toThrow('Only an owner or organizer');
  await refundChip(t.db, f.maya, { ...f.scope, chipId: one.id }, f.s.api);
  expect(f.s.refunds).toHaveLength(1);
  await expect(refundChip(t.db, f.maya, { ...f.scope, chipId: one.id }, f.s.api)).rejects.toThrow('no payment to refund');
  await refunded(t.db, f.account, `pi_${two.id}`);
  expect((await chipPage(t.db, f.scope))!.wall).toEqual([]);
  expect(await chipAdmin(t.db, f.maya, f.scope, f.s.api)).toMatchObject({ once: 0, gifts: [{ state: 'refunded' }, { state: 'refunded' }] });
});

it('refuses a burst of checkouts left unpaid', async () => {
  const f = await live();
  for (let k = 0; k < BURST; k += 1) await startChip(t.db, null, { ...f.scope, ...GIFT }, f.s.api, URLS.back);
  await expect(startChip(t.db, null, { ...f.scope, ...GIFT }, f.s.api, URLS.back)).rejects.toThrow('Try again in a few minutes.');
  expect(f.s.asked).toHaveLength(BURST);
});
