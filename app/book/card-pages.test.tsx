import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { startGroup } from '@/lib/emba/group-start';
import { withPortalTestSession } from '@/lib/emba/portal-session';
import { createBooking, join } from '@/lib/booking/booking';
import { askAgain, saveCard, setCard, startSave } from '@/lib/booking/hold';
import type { HoldApi } from '@/lib/pay/hold-api';

// An outing's page when it asks for a card (openspec pay-if-it-goes, public/demo/mockups-pay-if-it-goes.html).
// Stripe is a stand-in; lib/__tests__/booking-cards.test.ts holds the rules.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => undefined }) }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); }, redirect: vi.fn(), useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
const stripe = vi.hoisted(() => ({ api: null as unknown }));
vi.mock('@/lib/pay/hold-api', () => ({ holdApi: () => stripe.api }));
import BookingPage from './[id]/page';
import NewBookingPage from './new/page';

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://loopd.test'); vi.stubEnv('NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', 'pk_test_x'); });
afterAll(async () => { vi.unstubAllEnvs(); await t?.close(); });
beforeEach(async () => { await t.reset(); });
afterEach(cleanup);

async function person(name: string): Promise<Principal> {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: `${row.id}@cornell.edu` })))!;
}
const day = (ahead: number) => new Date(Date.now() + ahead * 86400000).toISOString().slice(0, 10);
const PLAN = { title: 'Climbing Saturday', venue: 'Basecamp Bouldering', date: day(7), time: '10:00', price: '25', need: '3', venmo: 'stephen-f', zelle: '(212) 555-0142', cash: 'true' };

/** Stephen organizes an outing that asks for a card, paid into a group he runs. `inWith` is I'm in with a card. */
async function crew(keys = true) {
  const refuse = new Set<string>(), cards = new Map<string, { customer: string; metadata: Record<string, string>; card: string }>();
  let n = 0;
  const api: HoldApi = { customer: async () => `cus_${++n}`,
    saveSession: async input => { const id = `cs_test_${String(++n).padStart(8, '0')}`; cards.set(id, { customer: input.customer, metadata: input.metadata, card: `pm_${n}` }); return { id, secret: `${id}_secret` }; },
    saved: async (_account, id) => ({ done: true, customer: cards.get(id)!.customer, card: cards.get(id)!.card, last4: '4242', metadata: cards.get(id)!.metadata }),
    charge: async input => refuse.has(input.metadata.person) ? { paid: false, intent: null } : { paid: true, intent: `pi_${++n}` }, forget: async () => {}, refund: async () => {} };
  stripe.api = api;
  const [lead, alex, priya, dana] = [await person('Stephen F'), await person('Alex Chen'), await person('Priya Raman'), await person('Dana Ortiz')];
  const { group } = await startGroup(t.db, lead, { name: 'Climb Crew', slug: 'climb', parent: null, links: [], people: [], note: '', files: [] });
  await t.db.query("insert into group_pay_account(org_id,loop_id,stripe_account,connected_by,ready) values($1,$2,'acct_climb00000000',$3,true)", [group.orgId, group.loopId, lead.personId]);
  const { id } = await createBooking(t.db, lead, PLAN);
  await setCard(t.db, lead, id, { card: 'on', payGroup: `${group.orgId}/${group.loopId}`, decideDate: day(5), decideTime: '18:00' }, api);
  const inWith = async (who: Principal) => saveCard(t.db, who, id, (await startSave(t.db, who, id, api, 'https://loopd.test/back')).session, api);
  if (!keys) stripe.api = null;
  return { lead, alex, priya, dana, id, api, refuse, inWith };
}
const open = async (who: Principal | null, id: string) => {
  const page = () => BookingPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) });
  return render(await (who ? withPortalTestSession(who, page) : page()));
};
const clean = () => expect(document.body.innerHTML).not.toContain('—');

it('a signed-out visitor signs in; the price line says the card is charged only if it goes', async () => {
  const { id } = await crew();
  await open(null, id);
  expect(screen.getByRole('link', { name: 'Sign in for your ticket' })).toBeInTheDocument();
  expect(screen.getByText(/charged only if 3 are in by/)).toBeInTheDocument();
  clean();
});

it('someone not in yet gets I\'m in with the amount, the promise, and no Venmo, Zelle or cash', async () => {
  const { dana, id } = await crew();
  await open(dana, id);
  expect(screen.getByRole('button', { name: /I'm in\s*\$25 if it goes/ })).toBeInTheDocument();
  expect(screen.getByText(/You pay \$25 only if 3 are in by .*If not, nothing is charged\./)).toBeInTheDocument();
  expect(screen.getByText('Not charged now.')).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/Venmo|Zelle|pay Stephen back|555-0142/);
  clean();
});

it('with no Stripe keys the outing says paying by card is coming soon', async () => {
  const { dana, id } = await crew(false);
  await open(dana, id);
  expect(screen.getByText(/Paying by card is coming soon/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /I'm in/ })).toBeNull();
});

it('a holder whose card is saved sees it is not charged, and can step out', async () => {
  const { alex, id, inWith } = await crew();
  await inWith(alex);
  await open(alex, id);
  expect(screen.getByText('You\'re in.')).toBeInTheDocument();
  expect(screen.getByText(/Card ending 4242 saved\. Not charged unless 3 are in by/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Step out' })).toBeInTheDocument();
  expect(screen.queryByText('Cards')).toBeNull();
  expect(document.body.textContent).not.toMatch(/Venmo|Zelle|You owe/);
  clean();
});

it('once it goes a holder sees the charge and can no longer step out', async () => {
  const { alex, priya, id, inWith } = await crew();
  await inWith(alex); await inWith(priya);
  await open(alex, id);
  expect(screen.getByText('It\'s on. You\'re going.')).toBeInTheDocument();
  expect(screen.getByText(/\$25 charged to your card ending 4242/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Step out' })).toBeNull();
});

it('a holder whose card was refused is asked to pay now', async () => {
  const { alex, priya, id, inWith, refuse } = await crew();
  refuse.add(alex.personId);
  await inWith(alex); await inWith(priya);
  await open(alex, id);
  expect(screen.getByText('Your card did not go through')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Pay now\s*\$25 now/ })).toBeInTheDocument();
});

it('past the time to decide by, nobody was charged and nobody can join', async () => {
  const { alex, dana, id, inWith } = await crew();
  await inWith(alex);
  await t.db.query("update booking set decide_at=now()-interval '1 hour' where id=$1", [id]);
  await open(alex, id);
  expect(screen.getByText('It didn\'t reach 3.')).toBeInTheDocument();
  expect(screen.getByText(/Nothing was charged\. Your card has been forgotten\./)).toBeInTheDocument();
  cleanup();
  await open(dana, id);
  expect(screen.getByText('Nobody was charged.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /I'm in/ })).toBeNull();
});

it('the organizer sees each card, what would land, and after it goes the sums with Ask again and Refund', async () => {
  const { lead, alex, priya, id, inWith, refuse } = await crew();
  await inWith(alex);
  await open(lead, id);
  const cards = screen.getByText('Cards').closest('section, div')!.parentElement!;
  expect(within(cards).getByText('$25 if it goes')).toBeInTheDocument();
  expect(within(cards).getByText(/if it goes, 3 × \$25/)).toBeInTheDocument();
  expect(within(cards).getByText('Loopd takes').previousElementSibling).toHaveTextContent('$0');
  expect(screen.queryByText('Tickets and who owes you')).toBeNull();
  expect(screen.getByText(/Everyone else pays by card, into Climb Crew's account/)).toBeInTheDocument();
  expect(screen.getByText(/You save a card and it's charged only if we get there by/)).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/you pay me back after/);
  clean(); cleanup();

  refuse.add(priya.personId);
  await inWith(priya);
  await open(lead, id);
  expect(screen.getByText('$25 charged')).toBeInTheDocument();
  expect(screen.getByText(/charged, 1 × \$25/)).toBeInTheDocument();
  expect(screen.getByText('card fees (Stripe)').previousElementSibling).toHaveTextContent('$1.03');
  expect(screen.getByText(/lands in Climb Crew's account/).previousElementSibling).toHaveTextContent('$23.97');
  expect(screen.getByText('Not paid')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Ask again' })).toBeInTheDocument();
  // Refund is pressed twice: the first press only asks.
  fireEvent.click(screen.getByRole('button', { name: 'Refund' }));
  expect(screen.getByRole('button', { name: 'Refund $25' })).toBeInTheDocument();
  expect((await t.db.query("select 1 from booking_ticket where booking_id=$1 and card_state='paid'", [id])).rows).toHaveLength(1);
  cleanup();
  await askAgain(t.db, lead, id, { personId: priya.personId });
  await open(lead, id);
  expect(screen.getByText(/card declined · asked again/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Ask again' })).toBeNull();
});

it('an outing without cards is as it was', async () => {
  stripe.api = null;
  const [lead, alex, dana] = [await person('Stephen F'), await person('Alex Chen'), await person('Dana Ortiz')];
  const { id } = await createBooking(t.db, lead, PLAN);
  await join(t.db, alex, id);
  await open(dana, id);
  expect(screen.getByRole('button', { name: 'I\'m in' })).toBeInTheDocument();
  expect(screen.getByText(/you pay Stephen back after/)).toBeInTheDocument();
  cleanup();
  await open(lead, id);
  expect(screen.getByText('Tickets and who owes you')).toBeInTheDocument();
  expect(screen.queryByText('Cards')).toBeNull();
});

it('the form offers paying by card with the organizer\'s ready groups, or says how to get one', async () => {
  const { lead, dana } = await crew();
  render(await withPortalTestSession(lead, () => NewBookingPage()));
  expect(screen.getByText('Pay by card, only if it goes')).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Climb Crew' })).toBeInTheDocument();
  expect(screen.getByLabelText('Decide by, day')).toBeInTheDocument();
  cleanup();
  render(await withPortalTestSession(dana, () => NewBookingPage()));
  expect(screen.getByText(/needs a group you run with Loopd Pay set up/)).toBeInTheDocument();
  cleanup();
  stripe.api = null;
  render(await withPortalTestSession(lead, () => NewBookingPage()));
  expect(screen.getByText(/Coming soon\. Until then people pay you back as above\./)).toBeInTheDocument();
});
