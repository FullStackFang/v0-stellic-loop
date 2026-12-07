import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { withPortalTestSession } from '@/lib/emba/portal-session';
import { askAccount, createBooking, join, linkAccount, markBooked, markCame, markGot, payBack, signWaiver } from '@/lib/booking/booking';
import BookingPage from './[id]/page';
import ReceiptPage from './[id]/receipt/page';
import BookingsPage from './page';
import NewBookingPage from './new/page';

// Group booking's pages (openspec group-booking, public/demo/mockups-climb-booking.html).
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => undefined }) }));
const missing = new Error('NEXT_NOT_FOUND');
vi.mock('next/navigation', () => ({ notFound: () => { throw missing; }, redirect: vi.fn() }));

// PREVIEW_DIR=… writes each state as a static page for screenshots, with the app's own style sheets.
const sheet = (file: string) => `<link rel="stylesheet" href="${pathToFileURL(file).href}">`;
const preview = (name: string) => process.env.PREVIEW_DIR && writeFileSync(`${process.env.PREVIEW_DIR}/${name}.html`, `<!doctype html><html data-kit="cornell"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="http://localhost:3000/"><link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap" rel="stylesheet">${['app/loop.css', 'app/c/campus.css', 'app/when/when.css', 'app/book/book.css'].map(sheet).join('')}<style>body{margin:0}.cs{--font-archivo:Archivo;min-height:100vh;display:flex;flex-direction:column}</style></head><body><div class="cs">${document.body.firstElementChild!.innerHTML}</div></body></html>`);

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://loopd.test'); });
afterAll(async () => { vi.unstubAllEnvs(); await t?.close(); });
beforeEach(async () => { await t.reset(); });
afterEach(cleanup);

async function person(name: string): Promise<Principal> {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: `${row.id}@cornell.edu` })))!;
}
const soon = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const PLAN = { title: 'Climbing Saturday', venue: 'Basecamp Bouldering', place: 'Gowanus', date: soon, time: '10:00', price: '25', usual: '43', need: '4', includes: 'Shoes and harness', venmo: 'stephen-f', zelle: '(212) 555-0142', cash: 'true',
  venueEmail: 'groups@basecamp.test', waiver: 'I understand climbing can injure me.\nI release Basecamp Bouldering from claims except gross negligence.', perk: '5th climb $15', punchEvery: '5' };
const SIGN = { fullName: 'Alex Chen', birthDate: '1992-04-17', phone: '(917) 555-0110', emergency: 'Jamie Chen, (917) 555-0188', signature: 'Alex Chen', adult: 'on' };
/** Stephen organizes; Alex, Priya and Marcus are in, so it is going ahead. */
async function crew() {
  const [lead, alex, priya, marcus, dana] = [await person('Stephen F'), await person('Alex Chen'), await person('Priya Raman'), await person('Marcus Bell'), await person('Dana Ortiz')];
  const { id } = await createBooking(t.db, lead, PLAN);
  for (const who of [alex, priya, marcus]) await join(t.db, who, id);
  return { lead, alex, priya, marcus, dana, id };
}
const open = async (who: Principal | null, id: string, query: { sign?: string } = {}) => {
  const page = () => BookingPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve(query) });
  return render(await (who ? withPortalTestSession(who, page) : page()));
};
const clean = () => expect(document.body.innerHTML).not.toContain('—');

it('shows the outing to anyone with the link, and a signed-out visitor signs in for a ticket', async () => {
  const { id } = await crew();
  await open(null, id);
  expect(screen.getByRole('heading', { name: 'Climbing Saturday' })).toBeInTheDocument();
  expect(screen.getByText(/4 in/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Sign in for your ticket' })).toHaveAttribute('href', `/sign-in?redirect_url=${encodeURIComponent(`/book/${id}`)}`);
  expect(screen.queryByText(/555-0142/)).toBeNull();
  clean(); preview('book-signed-out');
});

it('a signed-in person not yet in gets one button: I\'m in', async () => {
  const { dana, id } = await crew();
  await open(dana, id);
  expect(screen.getByRole('button', { name: 'I\'m in' })).toBeInTheDocument();
  preview('book-not-in');
});

it('a holder sees their ticket, the account, the waiver to sign and, before booking, nothing owed', async () => {
  const { alex, id } = await crew();
  await open(alex, id);
  expect(screen.getByText('Your ticket')).toBeInTheDocument();
  expect(screen.getByText('#2')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Make one for me' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Sign the waiver' })).toHaveAttribute('href', `/book/${id}?sign=1`);
  expect(screen.getByText(/pays the venue for everyone/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'I can\'t make it' })).toBeInTheDocument();
  expect(screen.queryByText('Pass it on')).toBeNull();
  clean(); preview('book-holder');
});

it('the waiver sheet has the venue\'s words, the fields and the 18-or-older tick', async () => {
  const { alex, id } = await crew();
  await open(alex, id, { sign: '1' });
  expect(screen.getByText(/I release Basecamp Bouldering/)).toBeInTheDocument();
  for (const label of ['Full legal name', 'Date of birth', 'Phone', 'Emergency contact and their number', 'Type your name to sign']) expect(screen.getByLabelText(label)).toBeInTheDocument();
  expect(screen.getByLabelText(/18 or older/)).toBeRequired();
  expect(screen.getByLabelText('Full legal name')).toHaveValue('Alex Chen');
  preview('book-waiver');
});

it('after booking, a holder owes the organizer and pays by Venmo with the amount filled in', async () => {
  const { lead, alex, id } = await crew();
  await askAccount(t.db, alex, id);
  await signWaiver(t.db, alex, id, SIGN);
  await markBooked(t.db, lead, id, { confirmation: 'BB-4471' });
  await payBack(t.db, alex, id, { way: 'venmo' });
  await open(alex, id);
  expect(screen.getByText('Booked · BB-4471')).toBeInTheDocument();
  expect(screen.getByText(/You owe Stephen \$25/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Open Venmo with $25 filled in' })).toHaveAttribute('href', 'https://venmo.com/stephen-f?txn=pay&amount=25.00&note=Climbing+Saturday');
  expect(screen.getByRole('button', { name: 'I paid Stephen' })).toBeInTheDocument();
  expect(screen.getByText('Waiver signed')).toBeInTheDocument();
  expect(screen.getByText(/Stephen is making it/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'I can\'t make it' })).toBeNull();
  clean(); preview('book-holder-booked');
});

it('the organizer\'s desk: pass it on, book with the venue email, who owes, accounts, the receipt, who came', async () => {
  const { lead, alex, priya, marcus, id } = await crew();
  await open(lead, id);
  expect(screen.getByText('Pass it on')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Write the email to Basecamp Bouldering' }).getAttribute('href')).toMatch(/^mailto:groups@basecamp\.test\?subject=Group%20of%204/);
  expect(screen.getByRole('button', { name: 'Paid and booked' })).toBeInTheDocument();
  expect(screen.queryByText('Who came')).toBeNull();
  preview('book-desk-before');
  cleanup();

  await askAccount(t.db, alex, id); await linkAccount(t.db, priya, id, { memberNo: 'BB-20931' });
  await signWaiver(t.db, alex, id, SIGN);
  await markBooked(t.db, lead, id, { confirmation: 'BB-4471' });
  await payBack(t.db, alex, id, { way: 'venmo' }, true);
  await markGot(t.db, lead, id, { personId: priya.personId, way: 'zelle' });
  await markCame(t.db, lead, id, { personId: priya.personId, came: 'true' });
  await open(lead, id);
  const owes = screen.getByText('Tickets and who owes you').closest('section')!;
  expect(within(owes).getByText('Says paid · Venmo')).toBeInTheDocument();
  expect(within(owes).getByRole('button', { name: 'I see it · Got it' })).toBeInTheDocument();
  expect(within(owes).getByText('Paid back · Zelle')).toBeInTheDocument();
  expect(within(owes).getByText('$100')).toBeInTheDocument();
  expect(within(owes).getByText(/Alex, Marcus: \$25 for Climbing Saturday/)).toBeInTheDocument();
  const accounts = screen.getByText('Basecamp Bouldering accounts').closest('section')!;
  expect(within(accounts).getByRole('button', { name: 'Made it' })).toBeInTheDocument();
  expect(within(accounts).getByText('Linked')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Open the receipt' })).toHaveAttribute('href', `/book/${id}/receipt`);
  expect(screen.getByText('Who came')).toBeInTheDocument();
  expect(marcus).toBeTruthy();
  clean(); preview('book-desk-booked');
});

it('the receipt lists each person with member number and waiver time, then each signed waiver; it is the organizer\'s only', async () => {
  const { lead, alex, priya, id } = await crew();
  await linkAccount(t.db, priya, id, { memberNo: 'BB-20931' });
  await signWaiver(t.db, alex, id, SIGN);
  await markBooked(t.db, lead, id, { confirmation: 'BB-4471' });
  render(await withPortalTestSession(lead, () => ReceiptPage({ params: Promise.resolve({ id }) })));
  expect(screen.getByRole('button', { name: 'Save as PDF' })).toBeInTheDocument();
  const table = screen.getByRole('table');
  expect(within(table).getAllByRole('row')).toHaveLength(5);
  expect(within(table).getByText('BB-20931')).toBeInTheDocument();
  expect(screen.getAllByText('$100').length).toBeGreaterThan(0);
  expect(screen.getByText('Jamie Chen, (917) 555-0188')).toBeInTheDocument();
  clean(); preview('book-receipt');
  cleanup();
  render(await withPortalTestSession(alex, () => ReceiptPage({ params: Promise.resolve({ id }) })));
  expect(screen.getByText('Only the organizer can see the receipt.')).toBeInTheDocument();
  expect(screen.queryByText('555-0188')).toBeNull();
});

it('lists your outings, and the new-outing form asks for what it needs', async () => {
  const { alex } = await crew();
  render(await withPortalTestSession(alex, () => BookingsPage()));
  expect(screen.getByRole('link', { name: 'Climbing Saturday' })).toBeInTheDocument();
  cleanup();
  render(await withPortalTestSession(alex, () => NewBookingPage()));
  for (const label of ['What', 'Venue', 'Day', 'Time', 'Each, for the group', 'When this many go', 'Your Venmo (optional)', 'The venue\'s waiver, word for word (optional)']) expect(screen.getByLabelText(label)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Make the link' })).toBeInTheDocument();
  preview('book-new');
});
