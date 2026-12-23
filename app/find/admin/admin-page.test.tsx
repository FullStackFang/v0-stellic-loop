import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { withPortalTestSession } from '@/lib/emba/portal-session';
import { findSources } from '@/lib/find/sources';
import { addSourceAction, setSourceOnAction } from './actions';
import FindAdminPage from './page';

// Spec: openspec/changes/loopd-find/specs/find-sources (adding a source) and find-gate (admins only at first).
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/app/c/on-you', () => ({ OnYou: () => null, startOnYou: () => {} }));
vi.mock('@/lib/campus/linkedin-account', () => ({ linkedinAccount: async () => null }));
vi.mock('next/navigation', async original => ({ ...(await original<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useParams: () => ({}), usePathname: () => '/find/admin' }));

let t: TestDb, admin: Principal, other: Principal;
beforeAll(async () => { t = await openTestDb(); }); afterAll(async () => { await t?.close(); });
async function signedIn(name: string, email: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
beforeEach(async () => {
  await t.reset(); await t.db.query('truncate find_source, find_event cascade');
  admin = await signedIn('Ana Lopez', 'ana@cornell.edu'); other = await signedIn('Dev Shah', 'dev@cornell.edu');
  vi.stubEnv('LOOP_ADMIN', 'ana@cornell.edu');
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

const form = (fields: Record<string, string>) => { const data = new FormData(); for (const [key, value] of Object.entries(fields)) data.set(key, value); return data; };
const source = { name: 'LES Ecology Center', kind: 'ics', url: 'https://www.lesecologycenter.org/feed.ics', city: 'new-york', audience: 'public', tier: 'organization', borough: 'Manhattan', terms: 'Its own calendar file' };
/** Every action ends by going somewhere: where, or 'not found'. */
const ends = async (run: Promise<void>) => { try { await run; } catch (error) { const digest = String((error as { digest?: string }).digest); return digest.includes('404') ? 'not found' : decodeURIComponent(digest); } return 'nowhere'; };

it('the admin adds a source, sees it, and turns it off', async () => {
  await withPortalTestSession(admin, async () => {
    expect(await ends(addSourceAction(form(source)))).toContain('LES Ecology Center added');
    render(await FindAdminPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText('LES Ecology Center')).toBeInTheDocument();
    expect(screen.getByText('Not read yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Read now' })).toBeInTheDocument();
    const [{ id }] = await findSources(t.db);
    await ends(setSourceOnAction(form({ source: id, on: 'false' })));
    expect((await findSources(t.db))[0].on).toBe(false);
    expect(await ends(addSourceAction(form(source)))).toContain('already a source');
  });
});
it('the admin adds Luma for a city by naming only the city', async () => {
  await withPortalTestSession(admin, async () => {
    expect(await ends(addSourceAction(form({ ...source, name: 'Luma Lisbon', kind: 'luma', city: 'lisbon', url: '', terms: '', tier: 'city' })))).toContain('Luma Lisbon added');
    render(await FindAdminPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText(/^Lisbon · Everyone · City$/)).toBeInTheDocument();
    expect(screen.getByText(/written permission/)).toBeInTheDocument();
  });
});
it('anyone else is told the page does not exist, and can add nothing', async () => {
  await withPortalTestSession(other, async () => {
    expect(await ends(FindAdminPage({ searchParams: Promise.resolve({}) }).then(() => {}))).toBe('not found');
    expect(await ends(addSourceAction(form(source)))).toBe('not found');
  });
  expect(await findSources(t.db)).toEqual([]);
});
