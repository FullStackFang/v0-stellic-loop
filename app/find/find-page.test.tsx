import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { withPortalTestSession } from '@/lib/emba/portal-session';
import FindPage from './page';

// Spec: openspec/changes/loopd-find/specs/find-tonight (three at a time) and find-gate (admins only at first).
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), unstable_cache: (run: () => unknown) => run }));
vi.mock('@/app/c/on-you', () => ({ OnYou: () => null, startOnYou: () => {} }));
vi.mock('@/lib/campus/linkedin-account', () => ({ linkedinAccount: async () => null }));
vi.mock('next/navigation', async original => ({ ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useParams: () => ({}), usePathname: () => '/find' }));
vi.mock('@/lib/find/tonight', async original => ({ ...(await original<typeof import('@/lib/find/tonight')>()), readLive: async () => [],
  pick: (day: string) => day === 'tomorrow' || late.now ? [] : ['One', 'Two', 'Three', 'Four'].map(title => ({ title, kind: 'Jazz', place: 'Here', at: ['2026-12-25T00:00:00Z', '2026-12-25T02:30:00Z'], price: null, url: `https://x.test/${title}`, picture: null })) }));

const late = vi.hoisted(() => ({ now: false }));
let t: TestDb, admin: Principal, other: Principal;
beforeAll(async () => { t = await openTestDb(); }); afterAll(async () => { await t?.close(); });
async function signedIn(name: string, email: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
beforeEach(async () => { await t.reset(); admin = await signedIn('Ana Lopez', 'ana@cornell.edu'); other = await signedIn('Dev Shah', 'dev@cornell.edu'); vi.stubEnv('LOOP_ADMIN', 'ana@cornell.edu'); });
afterEach(() => { late.now = false; cleanup(); vi.unstubAllEnvs(); });

it('shows the admin three things with their times, then the rest', async () => {
  await withPortalTestSession(admin, async () => { render(await FindPage({ searchParams: Promise.resolve({}) })); });
  expect(screen.getAllByText('7pm or 9:30pm')).toHaveLength(3);
  expect(screen.getByRole('link', { name: 'See One' })).toHaveAttribute('href', 'https://x.test/One');
  fireEvent.click(screen.getByRole('button', { name: 'Three more' }));
  expect(screen.getByText('Four')).toBeInTheDocument();
  expect(screen.queryByText('One')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Back to the first three' }));
  expect(screen.getByText('One')).toBeInTheDocument();
});
it('says so when a day has nothing', async () => {
  await withPortalTestSession(admin, async () => { render(await FindPage({ searchParams: Promise.resolve({ day: 'tomorrow' }) })); });
  expect(screen.getByText('Nothing found for tomorrow yet.')).toBeInTheDocument();
});
it('opens on tomorrow when nothing is left tonight', async () => {
  late.now = true;
  await withPortalTestSession(admin, async () => { render(await FindPage({ searchParams: Promise.resolve({}) })); });
  expect(screen.getByRole('heading', { name: 'Tomorrow in New York' })).toBeInTheDocument();
});
it('tells anyone else the page does not exist', async () => {
  await withPortalTestSession(other, async () => { await expect(FindPage({ searchParams: Promise.resolve({}) })).rejects.toMatchObject({ digest: expect.stringContaining('404') }); });
});
