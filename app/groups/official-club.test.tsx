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
import AdminQuestionsPage from '@/app/c/admin/questions/page';
import { addQuestion, BIT, markPlayed, recordAnswer } from '@/lib/games/store';
import { dayOf } from '@/lib/games/clock';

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
  it('gives a member Who’s close with Play on the Today list, and the groups in the club', async () => {
    const w = await world();
    await show(w.ann, GamesPage, 'emba-nyc-2027');
    expect(within(screen.getByRole('region', { name: 'Who’s close' })).getByRole('link', { name: 'Play' })).toHaveAttribute('href', '/groups/emba-nyc-2027/games/close');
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
    expect(screen.getAllByRole('button', { name: 'Join the club' }).length).toBeGreaterThan(0);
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
    // It opens on the splash; Play moves into the board on the same page.
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(document.querySelector('.cs-close .cg')).not.toBeNull();
    await expect(withPortalTestSession(w.bo, () => ClubClosePage(params('emba-nyc-2027')))).rejects.toMatchObject({ digest: expect.stringContaining('/groups/emba-nyc-2027/games') });
  });
});

describe('Today on the club’s Games', () => {
  const day = () => dayOf('America/New_York', new Date());
  it('shows a game part played with Finish and how far, and the results card once the day is done', async () => {
    const w = await world();
    for (const [words, l, r] of [['Dinner or drinks?', 'Dinner', 'Drinks'], ['Early or late?', 'Early', 'Late']])
      await addQuestion(t.db, w.club, { kind: 'this_or_that', words, left: l, right: r, madeBy: 'starter', checks: {} });
    const [first] = (await t.db.query<{ id: string }>("select id from game_question order by words")).rows;
    await recordAnswer(t.db, first.id, w.ann.personId, 'left');
    await show(w.ann, GamesPage, 'emba-nyc-2027');
    const tot = screen.getByRole('region', { name: 'This or that' });
    expect(within(tot).getByRole('link', { name: 'Finish' })).toHaveAttribute('href', '/groups/emba-nyc-2027/games/this-or-that');
    expect(within(tot).getByText('1 of 2 done')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Today’s done' })).toBeNull();
    cleanup();
    await t.db.query("update game_question set state = 'stopped'");
    await markPlayed(t.db, w.ann.personId, w.club, day(), BIT.close | BIT.tot);
    await show(w.ann, GamesPage, 'emba-nyc-2027');
    const done = screen.getByRole('region', { name: 'Today’s done' });
    expect(within(done).getByRole('button', { name: 'Share with the class' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Who’s close' })).getByText('Done')).toBeInTheDocument();
  });

  it('opens the questions page to the admin only', async () => {
    const w = await world();
    await addQuestion(t.db, w.club, { kind: 'this_or_that', words: 'Dinner or drinks?', left: 'Dinner', right: 'Drinks', madeBy: 'starter', checks: { field: 'does' } });
    const page = () => AdminQuestionsPage({ searchParams: Promise.resolve({ club: 'emba-nyc-2027' }) });
    await expect(withPortalTestSession(w.ann, page)).rejects.toMatchObject({ digest: expect.stringContaining('404') });
    vi.stubEnv('LOOP_ADMIN', 'owner@example.test');
    render(await withPortalTestSession(w.owner, page) as React.ReactElement);
    expect(screen.getByText('Dinner or drinks?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Add a question' })).toBeInTheDocument();
  });
});

// PREVIEW_DIR=… writes the games' screens as static pages, with the real stylesheets, for screenshots.
it.skipIf(!process.env.PREVIEW_DIR)('previews', async () => {
  const { writeFileSync } = await import('node:fs'), { pathToFileURL } = await import('node:url');
  const { TotGame } = await import('./[namespace]/games/tot-game'), { GoGame } = await import('./[namespace]/games/go-game');
  const ThisOrThatPage = (await import('./[namespace]/games/this-or-that/page')).default, PlayedPage = (await import('@/app/c/played/[club]/[token]/page')).default;
  const { shareToken } = await import('@/lib/games/share');
  const at = (file: string) => process.env.PREVIEW_ASSETS ? `${process.env.PREVIEW_ASSETS}/${file}` : pathToFileURL(file).href;
  const sheet = (file: string) => `<link rel="stylesheet" href="${at(file)}">`;
  const save = (name: string, inner: string, wrap = true) => writeFileSync(`${process.env.PREVIEW_DIR}/${name}.html`, `<!doctype html><html data-kit="cornell"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="http://localhost:3000/"><link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap" rel="stylesheet">${['app/loop.css', 'app/c/campus.css', 'app/groups/campus-look.css', 'app/groups/group-picture.css', 'app/groups/suite.css', 'app/groups/[namespace]/games/games.css', 'app/c/close/game.css', 'app/c/admin/questions/questions.css', 'components/campus/club.css'].map(sheet).join('')}<style>@font-face{font-family:SS4;src:url(${at('public/fonts/SourceSerif4.woff2')})}body{margin:0}.cs,.lp{--font-archivo:Archivo}:root{--font-serif4:SS4}</style></head><body>${wrap ? `<div class="cs gb"><div class="lp"><main class="lp-main"><div class="lp-wrap">${inner}</div></main></div></div>` : inner}</body></html>`);
  const page = async (name: string, p: P, el: () => Promise<React.ReactNode>, wrap = true) => { render(await withPortalTestSession(p, el) as React.ReactElement); save(name, document.body.firstElementChild!.innerHTML, wrap); cleanup(); };
  const w = await world();
  vi.stubEnv('SESSION_SECRET', 'a-test-secret-of-enough-length');
  for (const [words, l, r] of [['Dinner or drinks?', 'Dinner', 'Drinks'], ['Weeknight or weekend?', 'Weeknight', 'Weekend'], ['Early or late?', 'Early', 'Late']])
    await addQuestion(t.db, w.club, { kind: 'this_or_that', words, left: l, right: r, madeBy: 'starter', checks: { field: 'when' } });
  await page('games-today', w.ann, () => GamesPage(params('emba-nyc-2027')));
  await page('games-join', w.bo, () => GamesPage(params('emba-nyc-2027')));
  await page('games-tot-splash', w.ann, () => ThisOrThatPage(params('emba-nyc-2027')));
  const cards = (await t.db.query<{ id: string; words: string; left: string; right: string }>('select id, words, "left", "right" from game_question order by words')).rows;
  render(<div className="kg"><div className="kg-play"><TotGame cards={cards} answered={0} answer={async () => ({ split: { n: 9, left: 67, right: 33 }, done: false })} /></div></div>);
  fireEvent.click(screen.getByRole('button', { name: cards[0].left }));
  save('games-tot-picked', document.body.firstElementChild!.innerHTML); cleanup();
  render(<div className="kg"><div className="kg-play"><GoGame cards={[{ id: 'x', title: 'Korean barbecue after class', tags: ['food', 'k-town'], when: 'Thursday 7:30 PM', place: 'Jongro BBQ', count: 3 }, { id: 'y', title: 'Sunday long run', tags: [], when: null, place: null, count: 1 }]} answered={0} answer={async () => ({ count: 4, done: false })} /></div></div>);
  save('games-go', document.body.firstElementChild!.innerHTML); cleanup();
  await t.db.query("update game_question set state = 'stopped'");
  await markPlayed(t.db, w.ann.personId, w.club, dayOf('America/New_York', new Date()), BIT.close | BIT.tot);
  await page('games-done', w.ann, () => GamesPage(params('emba-nyc-2027')));
  await page('games-played', w.out, () => PlayedPage({ params: Promise.resolve({ club: 'emba-nyc-2027', token: shareToken('emba-nyc-2027', dayOf('America/New_York', new Date()), w.ann.personId) }) }), false);
  vi.stubEnv('LOOP_ADMIN', 'owner@example.test');
  await page('games-admin', w.owner, () => AdminQuestionsPage({ searchParams: Promise.resolve({ club: 'emba-nyc-2027' }) }), false);
});
