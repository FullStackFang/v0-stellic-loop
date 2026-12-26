import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { withPortalTestSession } from '@/lib/emba/portal-session';
import FindPage from './page';

// Spec: openspec/changes/loopd-find/specs/find-tonight (three at a time), find-search (each answer removes what does not fit) and find-gate (admins only at first).
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), unstable_cache: (run: () => unknown) => run }));
vi.mock('@/app/c/on-you', () => ({ OnYou: () => null, startOnYou: () => {} }));
vi.mock('@/lib/campus/linkedin-account', () => ({ linkedinAccount: async () => null }));
vi.mock('next/navigation', async original => ({ ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useParams: () => ({}), usePathname: () => '/find' }));
vi.mock('@/lib/find/tonight', async original => ({ ...(await original<typeof import('@/lib/find/tonight')>()), readLive: async () => [],
  pick: (day: string) => (day === 'tomorrow' ? [['Trio', 'Jazz', 40.7344]] : [['Quartet', 'Jazz', 40.7344], ['Stand-up', 'Comedy', 40.7266], ['Rockettes', 'Show', 40.7598], ['Uptown Jazz', 'Jazz', 40.8011], ['Matinee', 'Show', 40.7598], ['Social', 'Event', 40.7344]] as const).map(([title, kind, lat]) => ({ title, kind, place: `${title} Hall`, at: [title === 'Matinee' ? '2026-12-24T19:00:00Z' : '2026-12-25T00:00:00Z'], price: null, url: `https://x.test/${title}`, picture: null, spot: [lat, -73.99] })) }));

let t: TestDb, admin: Principal, other: Principal;
beforeAll(async () => { t = await openTestDb(); }); afterAll(async () => { await t?.close(); });
async function signedIn(name: string, email: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
beforeEach(async () => { await t.reset(); admin = await signedIn('Ana Lopez', 'ana@cornell.edu'); other = await signedIn('Dev Shah', 'dev@cornell.edu'); vi.stubEnv('LOOP_ADMIN', 'ana@cornell.edu'); });
// jsdom draws no dialogs.
beforeAll(() => { HTMLDialogElement.prototype.showModal = function () { this.open = true; }; HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')); }; });
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllEnvs(); });

const opened = async () => withPortalTestSession(admin, async () => { render(await FindPage()); });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
/** What is on the wall: a tile that fell is inert. */
const wall = () => [...document.querySelectorAll('.fd-tile:not([data-out]) h2')].map(each => each.textContent);

it('asks four things, drops what does not fit, and ends on places to go and a night in', async () => {
  await opened();
  expect(screen.getByRole('heading', { name: 'What are we planning for?' })).toBeInTheDocument();
  expect(wall()).toHaveLength(7);
  press('Date night');
  expect(wall()).not.toContain('Matinee');
  press('Near home'); expect(screen.getByRole('heading', { name: 'Where’s home?' })).toBeInTheDocument();
  press('West Village');
  expect(wall()).not.toContain('Uptown Jazz');
  press('Live music');
  expect(wall()).toEqual(['Quartet', 'Uptown Jazz', 'Trio']);
  press('Tonight');
  expect(screen.getByRole('heading', { name: 'For date night' })).toBeInTheDocument();
  expect(wall()).toHaveLength(3);
  expect(screen.getByRole('link', { name: 'See details: Quartet' })).toHaveAttribute('href', 'https://x.test/Quartet');
  press('How it goes'); expect(screen.getByRole('dialog')).toHaveTextContent('No skipping.');
});
it('remembers home, and an answer can be changed', async () => {
  localStorage.setItem('loopd-find-home', '[40.7347,-74.0048]');
  await opened(); press('Just me'); press('Near home');
  expect(screen.getByRole('heading', { name: 'What sounds good?' })).toBeInTheDocument();
  press('Change your answer: Just me');
  expect(screen.getByRole('heading', { name: 'What are we planning for?' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Change your answer: Near home' })).toBeInTheDocument();
});
it('reads someone’s own words, and says when nothing is like them', async () => {
  await opened();
  const say = (words: string) => { fireEvent.change(screen.getByRole('textbox'), { target: { value: words } }); fireEvent.submit(screen.getByRole('textbox')); };
  say('dinner with my wife'); expect(wall()).not.toContain('Matinee');
  press('Anywhere'); say('pottery');
  expect(screen.getByText(/Nothing like “pottery”/)).toBeInTheDocument();
  say('something funny'); expect(wall()).toEqual(['Stand-up']);
});
it('opens any event from the wall and comes back to the same question', async () => {
  await opened(); press('Just me'); press(/^Open Quartet/);
  expect(screen.getByRole('dialog')).toHaveTextContent('Quartet Hall');
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
  expect(screen.getByRole('heading', { name: 'Where will you be?' })).toBeInTheDocument();
});
it('on your own, starts from where you are and offers the day and people to meet', async () => {
  await opened(); press('Just me');
  expect(wall()).toContain('Matinee');
  expect(screen.getAllByRole('button', { name: /^Where I am now|^Near home/ }).map(each => each.textContent)).toEqual(['Where I am now', 'Near home']);
  press('Anywhere');
  expect(screen.getByRole('button', { name: 'Meet people' })).toBeInTheDocument();
  press('A show'); press('Today');
  expect(wall()).toEqual(['Rockettes', 'Matinee']);
  expect(screen.getByText('Today, 2pm')).toBeInTheDocument();
});
it('skips to three picks, and shows three more', async () => {
  await opened(); press('Skip to my picks');
  const first = wall(); expect(first).toHaveLength(3);
  press('Three more'); expect(wall().some(each => first.includes(each))).toBe(false);
});
it('tells anyone else the page does not exist', async () => {
  await withPortalTestSession(other, async () => { await expect(FindPage()).rejects.toMatchObject({ digest: expect.stringContaining('404') }); });
});
