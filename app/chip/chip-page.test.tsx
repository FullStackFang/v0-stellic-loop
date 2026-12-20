import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate } from '@/lib/emba/access';
import { startGroup } from '@/lib/emba/group-start';
import type { PayApi, PaySession, SubState } from '@/lib/pay/api';
import { connectPay } from '@/lib/pay/pay';
import { setChipIn } from '@/lib/chip/chip';
import ChipPage from './[namespace]/page';
import StopPage from './stop/[token]/page';

// Spec: openspec/changes/chip-in/specs/chip-in, as the open page shows it: "The page is open to anyone", "Giving
// once", "Giving monthly", "The wall", "Make it monthly", "Stopping monthly support". Stripe's card form is a
// stand-in whose Pay marks the checkout paid at the stand-in Stripe; everything Loopd does after that is real.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({ headers: async () => new Map([['host', 'loop.test']]) }));
vi.mock('next/navigation', async original => ({ ...await original<typeof import('next/navigation')>(), useRouter: () => ({ refresh: vi.fn() }) }));
const stripe = vi.hoisted(() => ({ api: null as unknown, confirm: null as unknown as (email?: string) => { type: 'success' } | { type: 'error'; error: { message: string } }, loaded: [] as unknown[] }));
vi.mock('@/lib/pay/api', () => ({ payApi: () => stripe.api, stripeClient: () => null }));
vi.mock('@stripe/stripe-js', () => ({ loadStripe: async (...args: unknown[]) => { stripe.loaded.push(args); return {}; } }));
vi.mock('@stripe/react-stripe-js/checkout', () => ({
  CheckoutElementsProvider: ({ children }: { children: ReactNode }) => <>{children}</>, PaymentElement: () => <div data-testid="card-form" />, ExpressCheckoutElement: () => null,
  useCheckoutElements: () => ({ type: 'success', checkout: { canConfirm: true, total: { total: { amount: '$10.00' } }, confirm: async ({ email }: { email?: string }) => stripe.confirm(email) } }),
}));

// PREVIEW_DIR=… writes each state as a static page for screenshots, with the app's own style sheets and the pictures of a running dev server.
const sheet = (file: string) => `<link rel="stylesheet" href="${pathToFileURL(file).href}">`;
const preview = (name: string) => process.env.PREVIEW_DIR && writeFileSync(`${process.env.PREVIEW_DIR}/${name}.html`, `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="http://localhost:3000/"><link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap" rel="stylesheet">${['app/c/campus.css', 'app/chip/chip.css'].map(sheet).join('')}<style>body{margin:0}.cs{--font-archivo:Archivo}dialog[open]{position:static;margin:16px auto}</style></head><body><div class="cs">${document.body.firstElementChild!.innerHTML}</div></body></html>`);

let t: TestDb;
// The pay step is fetched on demand (app/chip/window.tsx): it is read once here, so the first gift does not wait on it.
beforeAll(async () => { t = await openTestDb(); await import('./pay-form'); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => {
  await t.reset(); stripe.api = null; stripe.loaded = []; vi.stubEnv('NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', 'pk_test_x');
  // The test browser has no top layer: opening and closing a window is its `open` attribute.
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open'); };
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

const ACCOUNT = 'acct_test100000';
/** 6am Crew with a Stripe account that takes payments and Chip in on, and a Stripe whose checkouts are paid by the stand-in card form. */
async function live(on = true) {
  const row = await makePerson(t.db, 'Maya Lead');
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  const maya = (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: 'maya@example.test' })))!;
  const { group } = await startGroup(t.db, maya, { name: '6am Crew', slug: 'sixam', parent: null, links: [], people: [], note: '', files: [] });
  const scope = { orgId: group.orgId, loopId: group.loopId }, sessions = new Map<string, PaySession & { monthly: boolean }>(), subs = new Map<string, SubState>(), asked: Parameters<PayApi['windowCheckout']>[0][] = [], stopped: string[] = [];
  const api: PayApi = { createAccount: async () => ACCOUNT, accountReady: async () => true, onboardingLink: async () => 'https://connect.stripe.test', refund: async () => {}, checkout: async () => 'https://checkout.stripe.test',
    windowCheckout: async input => { asked.push(input); const id = `cs_test_${asked.length}0000000`; sessions.set(id, { paid: false, intent: null, metadata: input.metadata, monthly: !!input.monthly }); return { id, secret: `${id}_secret` }; },
    session: async (_account, id) => sessions.get(id) ?? { paid: false, intent: null, metadata: {} },
    subscription: async (_account, sub) => subs.get(sub) ?? 'ended', stopSubscription: async (_account, sub) => { stopped.push(sub); subs.set(sub, 'ended'); } };
  stripe.api = api;
  await connectPay(t.db, maya, scope, api, { back: 'https://loop.test/x' });
  await setChipIn(t.db, maya, { ...scope, on, line: 'Keeps the boats on the water.', presets: [500, 1000, 2500], goalCount: '', goalLine: '' }, api);
  // The card form's Pay: Stripe takes the money for the newest checkout.
  stripe.confirm = () => { const [id, session] = [...sessions].at(-1)!, sub = session.monthly ? `sub_${id.slice(8)}` : null;
    if (sub) subs.set(sub, 'active');
    sessions.set(id, { ...session, paid: true, intent: `pi_${id}`, sub, email: 'giver@example.test' }); return { type: 'success' }; };
  return { scope, asked, stopped };
}
const page = async (paid?: string) => render(await ChipPage({ params: Promise.resolve({ namespace: 'sixam' }), searchParams: Promise.resolve(paid ? { paid } : {}) }));
const windowOf = () => within(screen.getByRole('dialog', { hidden: true }));
/** Opens the window, fills the first step and presses Continue. */
async function toPay(fill: () => void = () => {}) {
  fireEvent.click(screen.getByRole('button', { name: 'Loopd Pay' }));
  fill();
  fireEvent.click(windowOf().getByRole('button', { name: /^Continue/ }));
  await waitFor(() => expect(screen.getByTestId('card-form')).toBeTruthy());
}
async function payBy(email = 'ana@example.test') {
  fireEvent.change(windowOf().getByLabelText('Email for your receipt'), { target: { value: email } });
  fireEvent.click(windowOf().getByRole('button', { name: /^Pay/ }));
}

it('shows anyone the group, one Loopd Pay button, and a window with the three amounts', async () => {
  await live();
  await page();
  expect(screen.getByRole('heading', { name: '6am Crew' })).toBeTruthy();
  expect(screen.getByText('Keeps the boats on the water.')).toBeTruthy();
  expect(screen.getByRole('dialog', { hidden: true }).hasAttribute('open')).toBe(false);
  preview('chip-page');
  fireEvent.click(screen.getByRole('button', { name: 'Loopd Pay' }));
  expect(screen.getByRole('dialog').hasAttribute('open')).toBe(true);
  for (const amount of ['$5', '$10', '$25']) expect(windowOf().getByRole('button', { name: amount })).toBeTruthy();
  expect(windowOf().getByRole('button', { name: '$10' }).getAttribute('aria-pressed')).toBe('true');
  expect(windowOf().getByRole('button', { name: 'Continue, $10 once' })).toBeTruthy();
  preview('chip-give');
  fireEvent.click(windowOf().getByRole('button', { name: 'Close' }));
  expect(screen.getByRole('dialog', { hidden: true }).hasAttribute('open')).toBe(false);
});

it('gives once without leaving the page: the card form is on the group account, and the thank-you waits for Stripe', async () => {
  const f = await live();
  const first = await page();
  await toPay(() => {
    fireEvent.click(windowOf().getByRole('button', { name: '$25' }));
    fireEvent.change(windowOf().getByLabelText('Your name, optional'), { target: { value: 'Ana Lopez' } });
    fireEvent.change(windowOf().getByLabelText('Your message, optional'), { target: { value: 'Row well' } });
  });
  expect(f.asked[0]).toMatchObject({ account: ACCOUNT, chargeCents: 2500, feeCents: 0, returnUrl: 'https://board.test/chip/sixam?paid={CHECKOUT_SESSION_ID}' });
  expect(f.asked[0].monthly).toBeUndefined();
  await waitFor(() => expect(stripe.loaded).toEqual([['pk_test_x', { stripeAccount: ACCOUNT }]]));
  preview('chip-pay');
  // No email: nothing is sent to Stripe.
  fireEvent.click(windowOf().getByRole('button', { name: /^Pay/ }));
  expect(windowOf().getByText('Type the email your receipt goes to.')).toBeTruthy();
  expect((await t.db.query("select state from group_chip")).rows).toEqual([{ state: 'started' }]);
  await payBy();
  await waitFor(() => expect(windowOf().getByText('Thank you, Ana!')).toBeTruthy());
  expect(windowOf().getByText('$25 is with 6am Crew. Your receipt is in your email.')).toBeTruthy();
  expect(windowOf().getByRole('button', { name: 'Make it $25 a month' })).toBeTruthy();
  expect((await t.db.query("select state,gift_cents,name,message from group_chip")).rows).toEqual([{ state: 'paid', gift_cents: 2500, name: 'Ana Lopez', message: 'Row well' }]);
  preview('chip-thanks');
  first.unmount();
  await page();
  const wall = within(screen.getByRole('region', { name: 'Supporters' }));
  expect(wall.getByText('Ana Lopez')).toBeTruthy(); expect(wall.getByText('$25')).toBeTruthy(); expect(wall.getByText('Row well')).toBeTruthy();
});

it('says what Stripe said when the card is refused, and the gift stays unpaid', async () => {
  await live();
  await page();
  await toPay();
  stripe.confirm = () => ({ type: 'error', error: { message: 'Your card was declined.' } });
  await payBy();
  await waitFor(() => expect(windowOf().getByText('Your card was declined.')).toBeTruthy());
  expect((await t.db.query("select state from group_chip")).rows).toEqual([{ state: 'started' }]);
  expect(windowOf().getByRole('button', { name: /^Pay/ })).toBeTruthy();
});

it('refuses an amount out of range before anything is started', async () => {
  const f = await live();
  await page();
  fireEvent.click(screen.getByRole('button', { name: 'Loopd Pay' }));
  fireEvent.change(windowOf().getByLabelText('Another amount, $1 to $500'), { target: { value: '900' } });
  expect(windowOf().getByText('Choose an amount from $1 to $500.')).toBeTruthy();
  fireEvent.click(windowOf().getByRole('button', { name: 'Continue' }));
  expect(f.asked).toHaveLength(0);
  fireEvent.change(windowOf().getByLabelText('Another amount, $1 to $500'), { target: { value: '12.50' } });
  expect(windowOf().getByRole('button', { name: 'Continue, $12.50 once' })).toBeTruthy();
});

it('gives monthly, with Loopd taking 3% of each month, and hands over the link that stops it', async () => {
  const f = await live();
  await page();
  await toPay(() => fireEvent.click(windowOf().getByRole('button', { name: 'Make this monthly' })));
  expect(f.asked[0]).toMatchObject({ chargeCents: 1000, monthly: { feePercent: 3 } });
  await payBy();
  await waitFor(() => expect(windowOf().getByText('Thank you!')).toBeTruthy());
  expect(windowOf().getByText(/\$10 a month to 6am Crew\. The stop link ends it at any time\./)).toBeTruthy();
  expect(windowOf().queryByRole('button', { name: /Make it/ })).toBeNull();
  const copied = vi.fn(async () => {}); vi.stubGlobal('navigator', { clipboard: { writeText: copied } });
  fireEvent.click(windowOf().getByRole('button', { name: 'Copy the stop link' }));
  const { rows: [sub] } = await t.db.query<{ stop_token: string }>('select stop_token from group_chip_sub');
  expect(copied).toHaveBeenCalledWith(`${window.location.origin}/chip/stop/${sub.stop_token}`);
  vi.unstubAllGlobals();
  preview('chip-thanks-monthly');

  // The supporter opens that link later and stops it themselves.
  cleanup();
  const stop = render(await StopPage({ params: Promise.resolve({ token: sub.stop_token }) }));
  expect(screen.getByRole('heading', { name: '$10 a month to 6am Crew' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Stop monthly support' })).toBeTruthy();
  preview('chip-stop');
  const { stopGift } = await import('./actions');
  await stopGift(sub.stop_token);
  expect(f.stopped).toHaveLength(1);
  stop.unmount();
  render(await StopPage({ params: Promise.resolve({ token: sub.stop_token }) }));
  expect(screen.getByRole('heading', { name: 'Stopped' })).toBeTruthy();
});

it('after a gift given once, Make it monthly starts a monthly gift of the same amount', async () => {
  const f = await live();
  await page();
  await toPay();
  await payBy();
  await waitFor(() => expect(windowOf().getByRole('button', { name: 'Make it $10 a month' })).toBeTruthy());
  fireEvent.click(windowOf().getByRole('button', { name: 'Make it $10 a month' }));
  await waitFor(() => expect(f.asked).toHaveLength(2));
  expect(f.asked[1]).toMatchObject({ chargeCents: 1000, monthly: { feePercent: 3 } });
  await waitFor(() => expect(windowOf().getByRole('button', { name: /^Pay .* a month$/ })).toBeTruthy());
});

it('back from a bank\'s own page with the checkout\'s id, the thank-you is open', async () => {
  await live();
  const first = await page();
  await toPay();
  stripe.confirm();
  first.unmount();
  await page('cs_test_10000000');
  expect(screen.getByRole('dialog').hasAttribute('open')).toBe(true);
  expect(windowOf().getByText('$10 is with 6am Crew. Your receipt is in your email.')).toBeTruthy();
});

it('is not found when Chip in is off, when the address is no group, and at a stop address that matches nothing', async () => {
  await live(false);
  await expect(page()).rejects.toThrow();
  await expect(ChipPage({ params: Promise.resolve({ namespace: 'nobody' }), searchParams: Promise.resolve({}) })).rejects.toThrow();
  cleanup();
  render(await StopPage({ params: Promise.resolve({ token: 'x'.repeat(43) }) }));
  expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeTruthy();
});
