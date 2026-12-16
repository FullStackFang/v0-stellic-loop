import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { startGroup } from '@/lib/emba/group-start';
import { withPortalTestSession } from '@/lib/emba/portal-session';
import { createAsk } from '@/lib/emba/team-asks';
import { addEvent } from '@/lib/emba/team-events';
import { proposeIdea } from '@/lib/emba/team-ideas';
import { markPaid, saidSent, setDues } from '@/lib/dues/dues';
import HomePage from './[namespace]/home/page';
import InnerHomePage from './[namespace]/in/[slug]/home/page';
import OrganizePage from './[namespace]/organize/page';

// Spec: openspec/changes/organizer-home/specs/organizer-home. The page as an organizer and a member see it.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
// The model is never reached in a test: the switch is off, and this stands in if it were not.
vi.mock('@/lib/home/note-writer', () => ({ gatewayNote: vi.fn(async () => { throw new Error('no model in tests'); }) }));
const looking = vi.hoisted(() => ({ who: null as unknown }));
vi.mock('./home-actions', async original => {
  const real = await original<typeof import('./home-actions')>(), { withPortalTestSession: as } = await import('@/lib/emba/portal-session');
  return { getPro: (...args: Parameters<typeof real.getPro>) => as(looking.who as Principal, () => real.getPro(...args)) };
});
vi.mock('next/navigation', async original => ({ ...await original<typeof import('next/navigation')>(), useRouter: () => ({ refresh: vi.fn() }), useParams: () => ({}), usePathname: () => '/groups', useSearchParams: () => new URLSearchParams() }));

// PREVIEW_DIR=… writes each state as a static page for screenshots, with the app's own style sheets and the pictures of a running dev server.
const sheet = (file: string) => `<link rel="stylesheet" href="${pathToFileURL(file).href}">`;
const preview = (name: string) => process.env.PREVIEW_DIR && writeFileSync(`${process.env.PREVIEW_DIR}/${name}.html`, `<!doctype html><html data-kit="cornell"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="http://localhost:3000/"><link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap" rel="stylesheet">${['app/loop.css', 'app/c/campus.css', 'app/groups/campus-look.css', 'app/groups/group-picture.css', 'app/groups/suite.css', 'app/groups/home.css'].map(sheet).join('')}<style>body{margin:0}.cs,.lp{--font-archivo:Archivo}</style></head><body><div class="cs gb"><div class="lp"><main class="lp-main"><div class="lp-wrap">${document.body.firstElementChild!.innerHTML}</div></main></div></div></body></html>`);

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); localStorage.clear(); vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => [], text: async () => '' }))); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

async function person(email: string, name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
/** Maya started the 6am Crew; she alone is in it. */
async function started() {
  const maya = await person('maya@example.test', 'Maya Lead');
  const { group } = await startGroup(t.db, maya, { name: '6am Crew', slug: 'sixam', parent: null, links: [], people: [], note: '', files: [] });
  return { maya, scope: { orgId: group.orgId, loopId: group.loopId } };
}
async function crew() {
  const { maya, scope } = await started();
  const add = async (email: string, name: string, role = 'member') => { const who = await person(email, name);
    await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2)', [scope.orgId, who.personId]);
    await t.db.query('insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,$4)', [scope.orgId, scope.loopId, who.personId, role]); return who; };
  const dev = await add('dev@example.test', 'Dev Shah'), noor = await add('noor@example.test', 'Noor Ali'), sam = await add('sam@example.test', 'Sam Okafor'), fay = await add('fay@example.test', 'Fay Follower', 'follower');
  return { maya, dev, noor, sam, fay, scope };
}
type Scope = { orgId: string; loopId: string };
let tags = 0;
/** An event `days` from now (before now when negative), with these people in on it. */
async function event(scope: Scope, by: Principal, name: string, days: number, people: Principal[]) {
  const added = await addEvent(t.db, by, { ...scope, slug: `event-${++tags}`, name, startsAt: '2099-01-01T06:00' });
  if (!added.saved) throw new Error('event not saved');
  const { rows: [row] } = await t.db.query<{ id: string }>("update emba_team_event set starts_at=date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC'+$2::int*interval '1 day'+interval '6 hours' where org_id=$1 and slug=$3 returning id", [scope.orgId, days, added.event.slug]);
  for (const who of people) await t.db.query("insert into emba_event_interest(event_id,org_id,loop_id,person_id,route) values($1,$2,$3,$4,'site')", [row.id, scope.orgId, scope.loopId, who.personId]);
}
const SPRING = { round: 'Spring 2027', amount: '10', covers: 'term', venmo: 'sixam-crew', manual: true };
const home = async (p: Principal) => { looking.who = p; return render(await withPortalTestSession(p, () => HomePage({ params: Promise.resolve({ namespace: 'sixam' }) }))); };
const card = (name: string | RegExp) => within(screen.getByRole('heading', { name }).closest('section')!);
const num = (name: string) => screen.getByRole('region', { name }).textContent;
const sentTo = (path: string) => expect.objectContaining({ digest: expect.stringContaining(`;${path};`) });

/** A week in the life of the crew: a run ahead, dues half in, an idea short of its number, things members want. */
async function busy() {
  const f = await crew(), { maya, dev, noor, sam, scope } = f;
  await event(scope, maya, 'Tuesday run', 2, [maya, dev, noor]);
  for (const days of [-7, -14]) await event(scope, maya, 'Last run', days, [dev, noor, sam]);
  await setDues(t.db, maya, { ...scope, ...SPRING });
  await markPaid(t.db, maya, { ...scope, personId: dev.personId, way: 'manual' });
  await saidSent(t.db, noor, scope);
  const asker = await person('ola@example.test', 'Ola Asks');
  await t.db.query("insert into emba_group_membership_request(org_id,loop_id,person_id,state) values($1,$2,$3,'pending')", [scope.orgId, scope.loopId, asker.personId]);
  const run = await proposeIdea(t.db, dev, { ...scope, name: 'A Sunday long run', needed: 6, startsAt: new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 16) + 'Z' });
  if (!run.saved) throw new Error('idea not saved');
  for (const who of [noor, sam]) await t.db.query("insert into emba_event_interest(event_id,org_id,loop_id,person_id,route) select id,org_id,loop_id,$2,'site' from emba_team_event where org_id=$1 and slug=$3", [scope.orgId, who.personId, run.event.slug]);
  await proposeIdea(t.db, noor, { ...scope, name: 'Breakfast after', needed: 4 });
  for (const who of [dev, noor, sam]) await t.db.query("insert into campus_person_interest(person_id,phrase) values($1,'trail running')", [who.personId]);
  await t.db.query("insert into campus_person_interest(person_id,phrase) values($1,'chess'),($2,'chess')", [dev.personId, noor.personId]);
  await createAsk(t.db, maya, { ...scope, question: 'Boots or trainers on Sunday?', kind: 'one', options: ['Boots', 'Trainers'], closesAt: new Date(Date.now() + 24 * 3_600_000).toISOString().slice(0, 19) + 'Z' });
  return f;
}

it('an organizer sees the four numbers, what needs them, what members want and the note', async () => {
  const { maya } = await busy();
  await home(maya);
  expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe('page');
  expect(num('Next event')).toMatch(/^3going \w+Tuesday run · 6:00 AM$/);
  expect(num('Members')).toBe('4members4 new this month');
  expect(num('Dues')).toBe('$10dues in1 of 4 paid');
  expect(num('Weeks running')).toBe('2weeks running3 came back last week');
  const needs = card('Needs you');
  expect(needs.getByText('Noor Ali says it is sent')).toBeTruthy();
  expect(needs.getByRole('link', { name: 'Confirm' }).getAttribute('href')).toBe('/groups/sixam/money');
  expect(needs.getByText('2 have not paid')).toBeTruthy();
  expect(needs.getByText('1 asking to join')).toBeTruthy();
  expect(needs.getByRole('link', { name: 'Review' }).getAttribute('href')).toBe('/groups/sixam/add');
  expect(needs.getByText(/day has 3 of 6$/)).toBeTruthy();
  // An open ask is in Open now (openspec organizer-hub, D2), not again here.
  expect(needs.queryByText('Boots or trainers on Sunday?')).toBeNull();
  expect(within(screen.getByRole('region', { name: /Open now/ })).getByText('Boots or trainers on Sunday?')).toBeTruthy();
  expect(needs.getAllByRole('link').map(link => link.textContent)).toEqual(['Confirm', 'See who', 'Review', 'Open']);
  // What members want: counts and no names. Two members kept "chess", so it is nowhere on the page.
  const wants = card('What members want');
  expect(wants.getAllByRole('link').map(link => link.getAttribute('aria-label'))).toEqual(['Plan it: A Sunday long run', 'Plan it: trail running', 'Plan it: Breakfast after']);
  expect(wants.getAllByText('3 want it')).toHaveLength(2);
  expect(wants.getByRole('link', { name: 'Plan it: A Sunday long run' }).getAttribute('href')).toBe('/groups/sixam/team?tab=plans&name=A%20Sunday%20long%20run#new-event');
  expect(wants.queryByText(/Dev|Noor|Sam/)).toBeNull();
  expect(document.body.textContent).not.toMatch(/chess/i);
  expect(card("This week's note").getByText(/^3 are going to Tuesday run on \w+\. The group has met 2 weeks in a row\. A Sunday long run has 3 of 6\. 3 want "A Sunday long run": plan it next\.$/)).toBeTruthy();
  // The announcement form is the last panel.
  expect(card('Announce').getByRole('button', { name: 'Post announcement' })).toBeTruthy();
  expect([...document.querySelectorAll('.gh section h2')].at(-1)!.textContent).toBe('Announce');
  preview('home-organizer');
});

it('a member is told Home is for owners and organizers, and sees nothing of the group', async () => {
  const { maya, dev, scope } = await crew();
  await setDues(t.db, maya, { ...scope, ...SPRING });
  await home(dev);
  expect(screen.getByText("Home is for this group's owners and organizers.")).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Back to the group' }).getAttribute('href')).toBe('/groups/sixam/team');
  expect(screen.queryByRole('heading', { name: 'Needs you' })).toBeNull();
  expect(document.body.textContent).not.toMatch(/6am Crew|members|dues|\$10/);
  preview('home-member');
});

it('a new group has Claim done, four steps to go, and no dues number', async () => {
  const { maya } = await started();
  await home(maya);
  const steps = within(screen.getByRole('navigation', { name: 'Setup steps' })).getAllByRole('link');
  expect(steps.map(step => step.getAttribute('aria-label'))).toEqual(['Claim: done', 'Members: to do', 'Money: to do', 'Tools: to do', 'Go live: to do']);
  expect(steps.map(step => step.getAttribute('href'))).toEqual(['/organizers/claim', '/groups/sixam/add', '/groups/sixam/money', '/groups/sixam/tools#headache', '/groups/sixam/add']);
  expect(num('Next event')).toBe('NoneNo event plannedPlan one from Team');
  expect(num('Members')).toBe('1member1 new this month');
  expect(num('Weeks running')).toBe('0weeks runningNo meeting last week');
  expect(screen.queryByRole('region', { name: 'Dues' })).toBeNull();
  expect(card("This week's note").getByText('No event is planned. Plan one and see who is in.')).toBeTruthy();
  preview('home-new');
  // "Hide" puts the steps away in this browser, for this group.
  fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
  expect(screen.queryByRole('navigation', { name: 'Setup steps' })).toBeNull();
  cleanup();
  await home(maya);
  expect(screen.queryByRole('navigation', { name: 'Setup steps' })).toBeNull();
});

it('with all five steps done, the steps are not shown', async () => {
  const { maya, scope } = await crew();
  await setDues(t.db, maya, { ...scope, ...SPRING });
  await t.db.query("insert into group_tool(org_id,loop_id,tool,secret,connected_by) values($1,$2,'invite','https://loop.test/join',$3)", [scope.orgId, scope.loopId, maya.personId]);
  // Starting a group makes its join link, asking first. Here it admits on sign-in.
  expect((await t.db.query("update emba_group_request_link set join_mode='admit' where org_id=$1 and loop_id=$2 and disabled_at is null returning 1", [scope.orgId, scope.loopId])).rows).toHaveLength(1);
  await home(maya);
  expect(screen.queryByRole('navigation', { name: 'Setup steps' })).toBeNull();
  expect(screen.getByRole('heading', { name: 'Needs you' })).toBeTruthy();
});

it('says nothing needs them when nothing does', async () => {
  const { maya } = await crew();
  await home(maya);
  expect(card('Needs you').getByText('Nothing needs you.')).toBeTruthy();
  expect(card('Needs you').queryAllByRole('link')).toEqual([]);
  expect(card('What members want').getByText(/^Nothing yet\./)).toBeTruthy();
  preview('home-quiet');
});

it('before the migrations it shows going, members, weeks running, the wants from ideas and the announcement form', async () => {
  const { maya, dev, noor, scope } = await crew();
  await event(scope, maya, 'Tuesday run', 2, [dev, noor]);
  await proposeIdea(t.db, dev, { ...scope, name: 'Breakfast after', needed: 4 });
  const gone = ['group_dues', 'group_tool', 'campus_person_interest', 'campus_group_listing'];
  for (const table of gone) await t.db.query(`alter table ${table} rename to ${table}_away`);
  try {
    await home(maya);
    expect(num('Next event')).toMatch(/^2going /);
    expect(num('Members')).toMatch(/^4members/);
    expect(num('Weeks running')).toMatch(/^0weeks running/);
    expect(screen.queryByRole('region', { name: 'Dues' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Money' })).toBeNull();
    expect(within(screen.getByRole('navigation', { name: 'Setup steps' })).getAllByRole('link').map(step => step.textContent)).toEqual(['1Claim', '2Members', '3Go live']);
    expect(card('What members want').getByText('Breakfast after')).toBeTruthy();
    expect(card('Needs you').getByText('Nothing needs you.')).toBeTruthy();
    expect(card('Announce').getByRole('button', { name: 'Post announcement' })).toBeTruthy();
    preview('home-before');
  } finally { for (const table of gone) await t.db.query(`alter table ${table}_away rename to ${table}`); }
});

it('the old Organize address leads to Home, for a group and for a group inside it', async () => {
  await started();
  await expect(OrganizePage({ params: Promise.resolve({ namespace: 'sixam' }) })).rejects.toEqual(sentTo('/groups/sixam/home'));
  await expect(OrganizePage({ params: Promise.resolve({ namespace: 'sixam', slug: 'pace' }) })).rejects.toEqual(sentTo('/groups/sixam/in/pace/home'));
  expect(InnerHomePage).toBe(HomePage);
});

it('Pro is shown on every group and asked for with one press, which takes nothing', async () => {
  const { maya } = await started();
  const first = await home(maya);
  const note = screen.getByRole('heading', { name: /This week.s note/ }).closest('section')!;
  expect(within(note).getByText(/Pro is \$29 a month/)).toBeTruthy();
  fireEvent.click(within(note).getByRole('button', { name: 'Get Pro' }));
  await waitFor(() => expect(within(note).getByText(/You.re on the list/)).toBeTruthy());
  expect(within(note).queryByRole('button', { name: 'Get Pro' })).toBeNull();
  preview('home-pro-asked');
  first.unmount(); cleanup();
  await home(maya);
  expect(screen.getByText('On the list')).toBeTruthy();
});

it('any group sees the note written for it this week, and the rule-written one until there is one', async () => {
  const { maya, scope } = await started();
  const free = await home(maya);
  expect(screen.getByText('No event is planned. Plan one and see who is in.')).toBeTruthy();
  free.unmount(); cleanup();
  await t.db.query("insert into group_week_note(org_id,loop_id,week,note,model) values($1,$2,date_trunc('week',now() at time zone 'UTC')::date,'Nothing is planned yet. Pick a morning and see who is in.','test')", [scope.orgId, scope.loopId]);
  const noted = await home(maya);
  expect(screen.getByText('Nothing is planned yet. Pick a morning and see who is in.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Get Pro' })).toBeTruthy();
  noted.unmount(); cleanup();
  await t.db.query('delete from group_week_note');
  await t.db.query('insert into group_pro(org_id,loop_id) values($1,$2)', [scope.orgId, scope.loopId]);
  const first = await home(maya);
  expect(screen.getByText('No event is planned. Plan one and see who is in.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Get Pro' })).toBeNull();
  first.unmount(); cleanup();
  await t.db.query("insert into group_week_note(org_id,loop_id,week,note,model) values($1,$2,date_trunc('week',now() at time zone 'UTC')::date,'Nothing is planned yet. Pick a morning and see who is in.','test')", [scope.orgId, scope.loopId]);
  await home(maya);
  expect(screen.getByText('Nothing is planned yet. Pick a morning and see who is in.')).toBeTruthy();
  expect(screen.getByText(/Written for you this week/)).toBeTruthy();
  preview('home-pro');
});

it('Where members go: the events members go to, by count, with no names; the tab beside This week', async () => {
  vi.stubEnv('LOOPD_GUEST_KEY', 'k'.repeat(40));
  const { maya, dev, noor, sam, scope } = await crew();
  void scope;
  const { rows: [campus] } = await t.db.query<{ id: string }>("select id from campus where slug='cornell'");
  const add = async (title: string, host: string, tags: string[], days: number) => {
    const { rows: [row] } = await t.db.query<{ id: string }>('insert into campus_listing(campus_id,origin,title,starts_at,host_name,place_text) values($1,$2,$3,$4,$5,$6) returning id', [campus.id, 'hand', title, new Date(Date.now() + days * 86_400_000).toISOString(), host, 'Old Ezra’s']);
    await t.db.query("insert into campus_listing_reading(listing_id,text_hash,tags,open,open_conf,model) values($1,repeat('0',64),$2,true,1,'test')", [row.id, tags]);
    await t.db.query("insert into campus_event_link(link,listing_id,service,matched_by) values($1,$2,'luma','new')", [`https://luma.com/e${days}`, row.id]);
    return row.id;
  };
  const party = await add('Cornell EMBA Holiday Party', 'Cornell EMBA (unofficial)', ['parties'], 3), talk = await add('Founders talk', 'eLab', ['founders'], 5);
  for (const who of [dev, noor, sam]) await t.db.query("insert into campus_consent(person_id,version) values($1,1)", [who.personId]);
  for (const [who, id, status] of [[dev, party, 'going'], [noor, party, 'going'], [sam, party, 'interested'], [dev, talk, 'going'], [noor, talk, 'going'], [sam, talk, 'going']] as const)
    await t.db.query("insert into campus_attendance(person_id,listing_id,service,status) values($1,$2,'luma',$3)", [who.personId, id, status]);
  looking.who = maya;
  render(await withPortalTestSession(maya, () => HomePage({ params: Promise.resolve({ namespace: 'sixam' }), searchParams: Promise.resolve({ tab: 'go' }) })));
  expect(screen.getByRole('link', { name: 'Where members go' }).getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('link', { name: 'This week' }).getAttribute('href')).toBe('/groups/sixam/home');
  const list = card('Where they’re going');
  expect(list.getAllByRole('listitem').map(item => item.querySelector('b + b, .gh-go-what b')!.textContent)).toEqual(['Cornell EMBA Holiday Party', 'Founders talk']);
  expect(list.getByRole('img', { name: '2 going, 1 interested' })).toBeTruthy();
  expect(card('What they’re into').getByText('parties')).toBeTruthy();
  expect(card('Who they go out with').getByText('Cornell EMBA (unofficial)')).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/Dev|Noor|Sam/);
  expect(screen.queryByRole('heading', { name: 'Needs you' })).toBeNull();
  preview('home-members-go');
});
