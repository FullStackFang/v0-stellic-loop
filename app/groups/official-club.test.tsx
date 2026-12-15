import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate } from '@/lib/emba/access';
import { withPortalTestSession } from '@/lib/emba/portal-session';
import { createWorkspace } from '@/lib/emba/workspaces';
import { createInnerGroup } from '@/lib/emba/group-tree';
import { forgetLinkTries, linkContact } from '@/lib/people/contacts';
import { clubOfEmail, makeClub } from '@/lib/clubs/official';
import { closeRoundAction } from './[namespace]/games/actions';
import { TopBar } from '@/components/campus/top-bar';
import TeamPage from './[namespace]/team/page';
import MembersPage from './[namespace]/page';
import InnerTeamPage from './[namespace]/in/[slug]/team/page';
import GamesPage from './[namespace]/games/page';
import ClubClosePage from './[namespace]/games/close/page';
import CrosswordPage from './[namespace]/games/crossword/page';
import { ALL, BIT, markPlayed } from '@/lib/games/store';
import { dayOf } from '@/lib/games/clock';
import { clubShelves } from '@/lib/games/shelf';

// Spec: openspec/changes/official-club.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
// These clubs are a handful of people, to try each game where it starts to work; the number a club's games open at is tried at the end.
const gate = vi.hoisted(() => ({ fewest: 2 }));
vi.mock('@/lib/games/shelf', async original => ({ ...await original<typeof import('@/lib/games/shelf')>(), get GAMES_FEWEST() { return gate.fewest; } }));
vi.mock('next/navigation', async original => ({ ...await original<typeof import('next/navigation')>(), useParams: () => ({}), usePathname: () => '/groups', useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); for (const table of ['group_official', 'group_contact', 'contact']) await t.db.query(`delete from ${table}`); forgetLinkTries(); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); gate.fewest = 2; });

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
  it('has no club pill: a club is reached from Groups, where the current group is the first row', () => {
    render(<TopBar home="/c/cornell" account={null} />);
    expect(document.querySelector('.cs-club')).toBeNull();
    expect(screen.getByRole('link', { name: 'Claim your club' })).toBeInTheDocument();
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

  it('lets a placed classmate who has not joined play, with the rest of the club locked, and nobody else', async () => {
    const w = await world();
    await show(w.bo, GamesPage, 'emba-nyc-2027');
    expect(screen.getByText('Official club')).toBeInTheDocument();
    expect(screen.getByText('You’re on the class list')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Who’s close' })).getByRole('link', { name: 'Play' })).toHaveAttribute('href', '/groups/emba-nyc-2027/games/close');
    expect(sections()).toEqual(['Team, for members', 'Members, for members', 'Dues, for members', 'Games']);
    expect(screen.queryByRole('button', { name: 'Join the club' })).toBeNull();
    // A locked section asks them to join, in place of going there; Not now closes it.
    fireEvent.click(screen.getByRole('link', { name: 'Members, for members' }));
    const ask = screen.getByRole('dialog', { name: 'Join EMBA NYC 2027' });
    expect(within(ask).getByRole('button', { name: 'Join the club' })).toBeInTheDocument();
    fireEvent.click(within(ask).getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('dialog', { name: 'Join EMBA NYC 2027' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Groups in this club' })).toBeNull();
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

  it('plays Who’s close under the club’s head for a member and for a classmate on the list who has not joined', async () => {
    const w = await world();
    for (const who of [w.ann, w.bo]) {
      await show(who, ClubClosePage, 'emba-nyc-2027');
      expect(screen.getByRole('heading', { level: 1, name: 'EMBA NYC 2027' })).toBeInTheDocument();
      // It opens on the splash; Play moves into the board on the same page.
      fireEvent.click(screen.getByRole('button', { name: 'Play' }));
      expect(document.querySelector('.cs-close .cg')).not.toBeNull();
      cleanup();
    }
    // A finished round counts for Bo too, without joining; someone not on the list cannot save one.
    await withPortalTestSession(w.bo, () => closeRoundAction('emba-nyc-2027'));
    expect((await t.db.query('select played from game_day where person_id = $1', [w.bo.personId])).rows).toEqual([{ played: BIT.close }]);
    expect((await t.db.query('select 1 from emba_role where person_id = $1', [w.bo.personId])).rows).toHaveLength(0);
    await expect(withPortalTestSession(w.out, () => closeRoundAction('emba-nyc-2027'))).rejects.toThrow();
  });

  it('knows which club’s list an email is on, for the deal page', async () => {
    await world();
    expect(await clubOfEmail(t.db, ' Bo@Cornell.edu ')).toEqual({ namespace: 'emba-nyc-2027', name: 'EMBA NYC 2027' });
    expect(await clubOfEmail(t.db, 'out@example.test')).toBeNull();
  });
});

describe('Today on the club’s Games', () => {
  const day = () => dayOf('America/New_York', new Date());
  /** Five more classmates on the club's list, with names that cross and what the list says about them. */
  const more = async () => {
    for (const [first, title, employer, location] of [['Tamir', 'Product lead', 'Halo Health', 'Brooklyn'], ['Priya', 'VP, Strategy', 'Pfizer', 'Hoboken'], ['Bhavani', 'Engineering manager', 'Datadog', 'Manhattan'], ['Kofi', 'Consultant', 'McKinsey', 'Queens'], ['Marco', 'Founder', 'Forno Group', 'Brooklyn']])
      await t.db.query("insert into contact (email, name, title, employer, location, cohort, source) values ($1, $2, $3, $4, $5, 'emba-nyc-2027', 'directory')", [`${first.toLowerCase()}@cornell.edu`, `${first} Person`, title, employer, location]);
    await t.db.query("insert into group_contact (org_id, loop_id, contact_id) select l.org_id, l.id, c.id from emba_loop l, contact c where l.path = 'emba-nyc-2027' and c.email like '%@cornell.edu' on conflict do nothing");
  };

  it('lists Who’s close and the class crossword, and shows the results card once the day is done', async () => {
    const w = await world();
    await show(w.ann, GamesPage, 'emba-nyc-2027');
    expect(screen.queryByRole('region', { name: 'This or that' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Would you go' })).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Class crossword' })).getByText('Not enough classmates yet')).toBeInTheDocument();
    cleanup();
    await more();
    await show(w.ann, GamesPage, 'emba-nyc-2027');
    expect(within(screen.getByRole('region', { name: 'Class crossword' })).getByRole('link', { name: 'Play' })).toHaveAttribute('href', '/groups/emba-nyc-2027/games/crossword');
    // The word games: a row each, and Play opens the game's own page when the list makes one today.
    for (const [name, path] of [['Class Bee', 'bee'], ['Class Strands', 'strands'], ['Fours', 'fours'], ['Team guesser', 'teams']]) {
      const row = within(screen.getByRole('region', { name }));
      const play = row.queryByRole('link', { name: 'Play' });
      if (play) expect(play).toHaveAttribute('href', `/groups/emba-nyc-2027/games/${path}`); else expect(row.getByText('Not enough classmates yet')).toBeInTheDocument();
    }
    expect(screen.queryByRole('region', { name: 'Today’s done' })).toBeNull();
    cleanup();
    await markPlayed(t.db, w.ann.personId, w.club, day(), ALL);
    await show(w.ann, GamesPage, 'emba-nyc-2027');
    const done = screen.getByRole('region', { name: 'Today’s done' });
    expect(within(done).getByRole('button', { name: 'Share with the class' })).toBeInTheDocument();
    expect(within(done).getByText('Class crossword')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Who’s close' })).getByText('Done')).toBeInTheDocument();
  });

  it('opens the crossword to a classmate on the list who has not joined, with its splash; none when names do not cross', async () => {
    const w = await world();
    await t.db.query("insert into contact (email, name, cohort, source) values ('dee@cornell.edu', 'Dee D', 'emba-nyc-2027', 'directory')");
    await t.db.query("insert into group_contact (org_id, loop_id, contact_id) select $1, $2, id from contact where email = 'dee@cornell.edu'", [w.club.orgId, w.club.loopId]);
    await show(w.bo, CrosswordPage, 'emba-nyc-2027');
    expect(screen.getByRole('heading', { name: 'No crossword today.' })).toBeInTheDocument();
    cleanup();
    await more();
    await show(w.bo, CrosswordPage, 'emba-nyc-2027');
    expect(screen.getByRole('heading', { name: 'Class crossword' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(screen.getByRole('group', { name: 'The crossword' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Person|@cornell/);
    cleanup();
    render(await withPortalTestSession(w.out, () => CrosswordPage(params('emba-nyc-2027'))) as React.ReactElement);
    expect(screen.queryByRole('group', { name: 'The crossword' })).toBeNull();
  });
});

// PREVIEW_DIR=… writes the games' screens as static pages, with the real stylesheets, for screenshots.
it.skipIf(!process.env.PREVIEW_DIR)('previews', async () => {
  const { writeFileSync } = await import('node:fs'), { pathToFileURL } = await import('node:url');
  const { XwGame } = await import('./[namespace]/games/xw-game'), { crosswordOf, answerOf, clueOf } = await import('@/lib/games/crossword');
  const PlayedPage = (await import('@/app/c/played/[club]/[token]/page')).default;
  const { shareToken } = await import('@/lib/games/share');
  const at = (file: string) => process.env.PREVIEW_ASSETS ? `${process.env.PREVIEW_ASSETS}/${file}` : pathToFileURL(file).href;
  const sheet = (file: string) => `<link rel="stylesheet" href="${at(file)}">`;
  const save = (name: string, inner: string, wrap = true) => writeFileSync(`${process.env.PREVIEW_DIR}/${name}.html`, `<!doctype html><html data-kit="cornell"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="http://localhost:3000/"><link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap" rel="stylesheet">${['app/loop.css', 'app/c/campus.css', 'app/groups/campus-look.css', 'app/groups/group-picture.css', 'app/groups/suite.css', 'app/groups/[namespace]/games/games.css', 'app/c/close/game.css', 'components/campus/club.css'].map(sheet).join('')}<style>@font-face{font-family:SS4;src:url(${at('public/fonts/SourceSerif4.woff2')})}body{margin:0}.cs,.lp{--font-archivo:Archivo}:root{--font-serif4:SS4}</style></head><body>${wrap ? `<div class="cs gb"><div class="lp"><main class="lp-main"><div class="lp-wrap">${inner}</div></main></div></div>` : inner}</body></html>`);
  const page = async (name: string, p: P, el: () => Promise<React.ReactNode>, wrap = true) => { render(await withPortalTestSession(p, el) as React.ReactElement); save(name, document.body.firstElementChild!.innerHTML, wrap); cleanup(); };
  const w = await world();
  vi.stubEnv('SESSION_SECRET', 'a-test-secret-of-enough-length');
  await page('games-today', w.ann, () => GamesPage(params('emba-nyc-2027')));
  await page('games-join', w.bo, () => GamesPage(params('emba-nyc-2027')));
  const sample = [['Tamir', 'Product lead', 'Halo Health', 'Brooklyn'], ['Priya', 'VP, Strategy', 'Pfizer', 'Hoboken'], ['Bhavani', 'Engineering manager', 'Datadog', 'Manhattan'], ['Kofi', 'Consultant', 'McKinsey', 'Queens'], ['Lena', 'Brand director', 'Coach', 'Manhattan'], ['Marco', 'Founder', 'Forno Group', 'Brooklyn'], ['Yuki', 'Data scientist', 'Netflix', 'Manhattan']]
    .map(([first, title, employer, location], i) => ({ word: answerOf(first)!, clue: clueOf({ title, employer, location })!, name: first, face: `/animals/${String(i * 5 + 1).padStart(2, '0')}.webp` }));
  render(<div className="kg"><div className="kg-play"><div className="kg-top"><span className="kg-ttl kg-disp">Class crossword</span></div><XwGame puzzle={crosswordOf(sample, 'preview')!} done={async () => {}} /></div></div>);
  save('games-xw', document.body.firstElementChild!.innerHTML); cleanup();
  await markPlayed(t.db, w.ann.personId, w.club, dayOf('America/New_York', new Date()), ALL);
  await page('games-done', w.ann, () => GamesPage(params('emba-nyc-2027')));
  await page('games-played', w.out, () => PlayedPage({ params: Promise.resolve({ club: 'emba-nyc-2027', token: shareToken('emba-nyc-2027', dayOf('America/New_York', new Date()), w.ann.personId) }) }), false);
  // Who's close, Pick the closest, as it sits on a laptop: the module is loaded again until that way comes up.
  const face = (id: string, name: string, n: string) => ({ id, name, first: name, face: `/animals/${n}.webp`, groups: [] });
  const closeDeck = { mode: 'member' as const, me: face('me', 'You', '01'), people: [face('a', 'Tamir', '32'), face('b', 'Jayashree', '33'), face('c', 'Suryakant', '02'), face('d', 'Azka', '05'), face('e', 'Dan', '17')], groups: [], known: [], recent: [], possible: 5 };
  for (let i = 0; i < 60; i++) {
    vi.resetModules();
    const { CloseGame } = await import('@/app/c/close/game');
    render(<div className="kg"><div className="kg-play"><div className="kg-top"><span className="kg-ttl kg-disp">Who’s close</span></div><div className="cs-close"><CloseGame deck={closeDeck} save={async () => {}} /></div></div></div>);
    if (screen.queryByText(/closest to\?/)) break;
    cleanup();
  }
  save('games-close-a', document.body.firstElementChild!.innerHTML); cleanup();
});

describe('a club’s games open at eight people', () => {
  it('says so on the club’s Games with the way to add people, and on the Games page’s shelf; at eight they open', async () => {
    gate.fewest = 8;
    const w = await world();
    await show(w.ann, GamesPage, 'emba-nyc-2027');
    expect(screen.getByRole('status')).toHaveTextContent('Games open at 8 people. This club has 3.');
    expect(screen.getByRole('link', { name: 'Add 5 more' })).toHaveAttribute('href', '/groups/emba-nyc-2027/add');
    expect(screen.queryByRole('link', { name: 'Play' })).toBeNull();
    cleanup();
    // Bo is on the list and has not joined: told the same, with nobody to add.
    await show(w.bo, GamesPage, 'emba-nyc-2027');
    expect(screen.getByRole('status')).toHaveTextContent('Games open at 8 people.');
    expect(screen.queryByRole('link', { name: /^Add/ })).toBeNull();
    const [shut] = await clubShelves(t.db, w.ann.personId);
    expect(shut).toMatchObject({ namespace: 'emba-nyc-2027', name: 'EMBA NYC 2027', member: true, placed: 3, open: false });
    expect(shut.games.length).toBeGreaterThanOrEqual(6);
    expect(shut.games.every(each => each.state === null)).toBe(true);
    for (const first of ['Dee', 'Eli', 'Fay', 'Gus', 'Hal'])
      await t.db.query("insert into contact (email, name, cohort, source) values ($1, $2, 'emba-nyc-2027', 'directory')", [`${first.toLowerCase()}@cornell.edu`, `${first} Person`]);
    await t.db.query("insert into group_contact (org_id, loop_id, contact_id) select $1, $2, id from contact on conflict do nothing", [w.club.orgId, w.club.loopId]);
    const [open] = await clubShelves(t.db, w.ann.personId);
    expect(open).toMatchObject({ placed: 8, open: true });
    expect(open.games.find(each => each.game === 'close')).toMatchObject({ name: 'Who’s close', state: 'new' });
  });
});
