import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate } from '@/lib/emba/access';
import { withPortalTestSession } from '@/lib/emba/portal-session';
import { createWorkspace } from '@/lib/emba/workspaces';
import { createInnerGroup } from '@/lib/emba/group-tree';
import { forgetLinkTries, linkContact } from '@/lib/people/contacts';
import { makeClub } from '@/lib/clubs/official';
import { TopBar } from '@/components/campus/top-bar';
import type { BarClub } from '@/components/campus/club';
import TeamPage from './[namespace]/team/page';
import MembersPage from './[namespace]/page';
import InnerTeamPage from './[namespace]/in/[slug]/team/page';
import GamesPage from './[namespace]/games/page';
import ClubClosePage from './[namespace]/games/close/page';

// Spec: openspec/changes/official-club.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/navigation', async original => ({ ...await original<typeof import('next/navigation')>(), useParams: () => ({}), usePathname: () => '/groups', useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); for (const table of ['group_official', 'group_contact', 'contact']) await t.db.query(`delete from ${table}`); forgetLinkTries(); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

async function person(email: string) {
  const row = await makePerson(t.db);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
/** EMBA NYC 2027 made a club from its class list (Ann, Bo, Cy), with Running crew inside, and a plain group beside it. */
async function world() {
  const owner = await person('owner@example.test');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', owner.subject);
  for (const [email, name] of [['ann@cornell.edu', 'Ann A'], ['bo@cornell.edu', 'Bo B'], ['cy@cornell.edu', 'Cy C']])
    await t.db.query("insert into contact (email, name, cohort, source) values ($1, $2, 'emba-nyc-2027', 'directory')", [email, name]);
  const club = await makeClub(t.db, { principal: owner, personId: owner.personId, admin: true }, { cohort: 'emba-nyc-2027', name: 'EMBA NYC 2027', namespace: 'emba-nyc-2027' });
  await createInnerGroup(t.db, owner, { orgId: club.orgId, parentLoopId: club.loopId, name: 'Running crew', description: '', slug: 'running-crew' });
  await createWorkspace(t.db, owner, { name: 'Book club', description: '', namespace: 'book-club' });
  const ann = await person('ann@cornell.edu'), bo = await person('bo@cornell.edu'), out = await person('out@example.test');
  await linkContact(t.db, ann.personId, 'ann@cornell.edu'); await linkContact(t.db, bo.personId, 'bo@cornell.edu');
  // Ann has joined; Bo is on the list and has not.
  await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2)', [club.orgId, ann.personId]);
  await t.db.query("insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,'member')", [club.orgId, club.loopId, ann.personId]);
  return { owner, club, ann, bo, out };
}
const params = (namespace: string, slug?: string) => ({ params: Promise.resolve({ namespace, ...(slug ? { slug } : {}) }), searchParams: Promise.resolve({}) });
type P = Awaited<ReturnType<typeof person>>;
const show = async (p: P, page: (props: ReturnType<typeof params>) => Promise<React.ReactNode>, namespace: string, slug?: string) => render(await withPortalTestSession(p, () => page(params(namespace, slug))) as React.ReactElement);
const sections = () => [...document.querySelectorAll('.gt-facts a')].map(link => link.getAttribute('aria-label'));

describe('the bar', () => {
  const one: BarClub = { name: 'EMBA NYC 2027', short: 'NYC 2027', href: '/groups/emba-nyc-2027/games', picture: null, more: [] };
  it('has no pill for someone in no club', () => {
    render(<TopBar home="/c/cornell" account={null} />);
    expect(document.querySelector('.cs-club')).toBeNull();
    expect(screen.getByRole('link', { name: 'Claim your club' })).toBeInTheDocument();
  });
  it('shows one club as a pill with its seal, leading to its Games, before Claim your club', () => {
    render(<TopBar home="/c/cornell" club={one} account={null} />);
    const pills = screen.getAllByRole('link', { name: 'EMBA NYC 2027, official club' });
    expect(pills.map(pill => pill.getAttribute('href'))).toEqual(['/groups/emba-nyc-2027/games', '/groups/emba-nyc-2027/games']);
    expect(pills.map(pill => pill.textContent)).toEqual(['NYC 2027', 'EMBA NYC 2027']);
    expect(pills.every(pill => pill.querySelector('.cs-seal'))).toBe(true);
    const wide = pills[1], claim = screen.getByRole('link', { name: 'Claim your club' });
    expect(wide.compareDocumentPosition(claim) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('shows the first of two clubs with +1, and a press lists both; Escape closes the list', () => {
    render(<TopBar home="/c/cornell" club={{ ...one, more: [{ name: 'Wine club', short: 'Wine club', href: '/groups/wine-club/games', picture: null }] }} account={null} />);
    const [, wide] = screen.getAllByRole('button', { name: 'EMBA NYC 2027 and 1 more club' });
    expect(wide.textContent).toContain('+1');
    fireEvent.click(wide);
    const list = screen.getByRole('dialog', { name: 'Your clubs' });
    expect(within(list).getAllByRole('link').map(link => [link.textContent, link.getAttribute('href')])).toEqual([['EMBA NYC 2027', '/groups/emba-nyc-2027/games'], ['Wine club', '/groups/wine-club/games']]);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Your clubs' })).toBeNull();
  });
});

describe('the head', () => {
  it('shows the seal and Games on the club, and neither on a group inside it or on a plain group', async () => {
    const w = await world();
    await show(w.ann, TeamPage, 'emba-nyc-2027');
    expect(screen.getByText('Official club')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Games' })).toHaveAttribute('href', '/groups/emba-nyc-2027/games');
    expect(sections().at(-1)).toBe('Games');
    cleanup();
    await show(w.owner, InnerTeamPage, 'emba-nyc-2027', 'running-crew');
    expect(screen.getByRole('heading', { level: 1, name: 'Running crew' })).toBeInTheDocument();
    expect([screen.queryByText('Official club'), screen.queryByRole('link', { name: 'Games' })]).toEqual([null, null]);
    cleanup();
    await show(w.owner, TeamPage, 'book-club');
    expect([screen.queryByText('Official club'), screen.queryByRole('link', { name: 'Games' })]).toEqual([null, null]);
  });
});

describe('games and joining', () => {
  it('gives a member the Who’s close ticket with Play, and the groups in the club', async () => {
    const w = await world();
    await show(w.ann, GamesPage, 'emba-nyc-2027');
    expect(screen.getByRole('link', { name: 'Play' })).toHaveAttribute('href', '/groups/emba-nyc-2027/games/close');
    expect(screen.getByText('2 min · 0 played')).toBeInTheDocument();
    cleanup();
    await show(w.owner, GamesPage, 'emba-nyc-2027');
    const row = screen.getByRole('navigation', { name: 'Groups in this club' });
    expect(within(row).getByRole('link', { name: 'Running crew' })).toHaveAttribute('href', '/groups/emba-nyc-2027/in/running-crew');
    expect(within(row).getByRole('link', { name: 'Start a group in the club' })).toHaveAttribute('href', '/groups/new?in=%40emba-nyc-2027');
  });

  it('shows a placed classmate who has not joined the head and Join the club, and nobody else', async () => {
    const w = await world();
    await show(w.bo, GamesPage, 'emba-nyc-2027');
    expect(screen.getByText('Official club')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Join the club' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Play' })).toBeNull();
    cleanup();
    await show(w.bo, MembersPage, 'emba-nyc-2027');
    expect(screen.getByRole('button', { name: 'Join the club' })).toBeInTheDocument();
    expect((await t.db.query('select 1 from emba_role where person_id = $1', [w.bo.personId])).rows).toHaveLength(0);
    cleanup();
    await show(w.out, GamesPage, 'emba-nyc-2027');
    expect(screen.getByRole('heading', { name: 'Group unavailable' })).toBeInTheDocument();
    cleanup();
    await show(w.out, MembersPage, 'emba-nyc-2027');
    expect(screen.queryByRole('button', { name: 'Join the club' })).toBeNull();
  });

  it('is not found under a plain group or a group inside the club', async () => {
    const w = await world();
    await expect(withPortalTestSession(w.owner, () => GamesPage(params('book-club')))).rejects.toMatchObject({ digest: expect.stringContaining('404') });
    await expect(withPortalTestSession(w.owner, () => GamesPage(params('emba-nyc-2027', 'running-crew')))).rejects.toMatchObject({ digest: expect.stringContaining('404') });
  });

  it('plays Who’s close under the club’s head for a member, and sends a classmate who has not joined back to Games', async () => {
    const w = await world();
    await show(w.ann, ClubClosePage, 'emba-nyc-2027');
    expect(screen.getByRole('heading', { level: 1, name: 'EMBA NYC 2027' })).toBeInTheDocument();
    expect(document.querySelector('.cs-close .cg')).not.toBeNull();
    await expect(withPortalTestSession(w.bo, () => ClubClosePage(params('emba-nyc-2027')))).rejects.toMatchObject({ digest: expect.stringContaining('/groups/emba-nyc-2027/games') });
  });
});
