import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { openTestDb, type TestDb } from '@/test/db';
import { setDb } from '@/lib/db';
import { pledge } from '@/lib/deal/pledge';

// /deal/[slug]: I'm in with a typed Cornell email, no sign-in (public/demo/mockups-granny-annies.html).
const jar = new Map<string, string>();
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (k: string) => jar.has(k) ? { value: jar.get(k) } : undefined, set: (k: string, v: string) => { jar.set(k, v); }, delete: (k: string) => { jar.delete(k); } }) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const missing = new Error('NEXT_NOT_FOUND');
vi.mock('next/navigation', () => ({ notFound: () => { throw missing; } }));
const { default: DealPage } = await import('./[slug]/page');
const { pledgeAction, forgetAction } = await import('./[slug]/actions');

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); setDb(t.db); });
afterAll(async () => { setDb(null); await t?.close(); });
beforeEach(async () => { jar.clear(); await t.db.query('delete from deal_pledge'); });
afterEach(cleanup);

const page = async (slug = 'granny-annies') => render(await DealPage({ params: Promise.resolve({ slug }) }));
const form = (email: string) => { const data = new FormData(); data.set('email', email); return data; };

it('shows the count, both steps and the email box to a stranger', async () => {
  for (let i = 0; i < 14; i++) await pledge(t.db, 'granny-annies', `p${i}@cornell.edu`);
  await page();
  expect(screen.getByText('14 of 20')).toBeTruthy();
  expect(screen.getByText('20+ of you · 6 to go')).toBeTruthy();
  expect(screen.getByText('40+ of you · 26 to go')).toBeTruthy();
  expect(screen.getByLabelText('Your Cornell email')).toBeTruthy();
});

it('refuses a non-Cornell email and saves nothing', async () => {
  expect(await pledgeAction('granny-annies', null, form('me@gmail.com'))).toEqual({ error: 'Use your Cornell email (ending in cornell.edu).' });
  expect((await t.db.query('select * from deal_pledge')).rows).toHaveLength(0);
});

it('a Cornell email says I am in, the phone remembers it, and Not you? forgets it', async () => {
  expect(await pledgeAction('granny-annies', null, form(' Ab123@Cornell.edu'))).toBeNull();
  await page();
  expect(screen.getByText("You're in · #1")).toBeTruthy();
  expect(screen.getByText(/ab123@cornell.edu/)).toBeTruthy();
  expect(screen.queryByLabelText('Your Cornell email')).toBeNull();
  cleanup();
  await forgetAction('granny-annies');
  await page();
  expect(screen.getByLabelText('Your Cornell email')).toBeTruthy();
  expect(screen.getByText('1 of 20')).toBeTruthy();
});

it('says it is on at 20', async () => {
  for (let i = 0; i < 20; i++) await pledge(t.db, 'granny-annies', `p${i}@cornell.edu`);
  await page();
  expect(screen.getByText('20+ of you · on')).toBeTruthy();
  expect(screen.getByText('40+ of you · 20 to go')).toBeTruthy();
});

it('a plain RSVP (no steps) shows the count, the room and no deal', async () => {
  for (let i = 0; i < 3; i++) await pledge(t.db, 'humai-demo-day', `p${i}@cornell.edu`);
  await page('humai-demo-day');
  expect(screen.getByText('RSVP')).toBeTruthy();
  expect(screen.getByText('3 in', { selector: 'h3 span' })).toBeTruthy();
  expect(screen.queryByText(/pay him back/)).toBeNull();
  expect(screen.queryByRole('img', { name: 'HumAi Demo Day' })).toBeNull();
  expect(await pledgeAction('humai-demo-day', null, form('ab1@cornell.edu'))).toBeNull();
  cleanup();
  await page('humai-demo-day');
  expect(screen.getByText("You're in · #4")).toBeTruthy();
  expect(screen.getByText(/write to ab1@cornell.edu before it starts/)).toBeTruthy();
});

it('an unknown deal is not found', async () => {
  await expect(page('nope')).rejects.toBe(missing);
});
