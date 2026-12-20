import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { withPortalTestSession } from '@/lib/emba/portal-session';
import { createWorkspace } from '@/lib/emba/workspaces';
import { addEvent } from '@/lib/emba/team-events';
import { DISCORD } from '@/lib/tools/discord';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import ToolsPage from './[namespace]/tools/page';
import { checkRoster, connectDiscordChannel, makeInvite, makeSheet } from './tools-actions';

// Spec: openspec/changes/group-tools-shelf/specs/group-tools (the shelf, the other tiles, quiet until set up).
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

// PREVIEW_DIR=… writes each state as a static page for screenshots, with the app's own style sheets and the pictures of a running dev server.
const sheet = (file: string) => `<link rel="stylesheet" href="${pathToFileURL(file).href}">`;
const preview = (name: string) => process.env.PREVIEW_DIR && writeFileSync(`${process.env.PREVIEW_DIR}/${name}.html`, `<!doctype html><html data-kit="cornell"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="http://localhost:3000/"><link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap" rel="stylesheet">${['app/loop.css', 'app/c/campus.css', 'app/groups/campus-look.css', 'app/groups/group-picture.css', 'app/groups/suite.css', 'app/groups/tools.css'].map(sheet).join('')}<style>body{margin:0}.cs,.lp{--font-archivo:Archivo}</style></head><body><div class="cs gb"><div class="lp"><main class="lp-main"><div class="lp-wrap">${document.body.firstElementChild!.innerHTML}</div></main></div></div></body></html>`);

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from emba_deletion_tombstone'); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const HOOK = 'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJ-0123456789';
const idle = { status: 'idle' as const, message: '' };
function form(values: Record<string, string>) { const data = new FormData(); for (const [key, value] of Object.entries(values)) data.set(key, value); return data; }
async function person(email: string, name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
async function fixture() {
  const owner = await person('olga@example.test', 'Olga Owner');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', owner.subject);
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://loop.test');
  const group = await createWorkspace(t.db, owner, { name: 'Run Club', description: '', namespace: 'run-club' }), scope = { orgId: group.orgId, loopId: group.loopId };
  const join = async (email: string, name: string, role: string) => {
    const who = await person(email, name);
    await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2)', [scope.orgId, who.personId]);
    await t.db.query('insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,$4)', [scope.orgId, scope.loopId, who.personId, role]);
    return who;
  };
  return { owner, scope, organizer: await join('omar@example.test', 'Omar Organizer', 'organizer'), ana: await join('ana@example.test', 'Ana Alvarez', 'member') };
}
const page = async (principal: Principal, tool?: string) => render(await withPortalTestSession(principal, () => ToolsPage({ params: Promise.resolve({ namespace: 'run-club' }), searchParams: Promise.resolve(tool ? { tool } : {}) })));
const tile = (name: string) => within(screen.getByRole('article', { name }));
// The connector tiles only: the jobs above them (openspec organizer-hub) are covered in lib/__tests__/home-hub.test.ts and below.
const shelf = () => screen.queryByRole('region', { name: 'Tools' });
const names = () => within(shelf()!).queryAllByRole('article').map(item => item.getAttribute('aria-label'));
const act = <T,>(principal: Principal, run: () => Promise<T>) => withPortalTestSession(principal, run);

it('shows an organizer one tile per tool, each with a name, one line and one pill', async () => {
  const f = await fixture();
  await page(f.organizer);
  expect(names()).toEqual(['Loopd Pay', 'Venmo', 'Calendar', 'CampusGroups', 'Discord', 'Google Sheets', 'WhatsApp', 'Your assistant']);
  for (const name of names()) expect(within(screen.getByRole('article', { name: name! })).queryAllByRole('link')).toHaveLength(name === 'Loopd Pay' ? 0 : 1);
  expect(tile('Loopd Pay').queryByRole('link')).toBeNull(); expect(tile('Loopd Pay').getByText('Coming soon')).toBeInTheDocument();
  expect(tile('Calendar').getByRole('link', { name: 'Calendar: On' })).toHaveAttribute('href', '/groups/run-club/tools?tool=calendar#tool');
  expect(tile('CampusGroups').getByRole('link')).toHaveTextContent('Connect');
  expect(tile('Discord').getByRole('link')).toHaveTextContent('Connect');
  expect(tile('Google Sheets').getByRole('link')).toHaveTextContent('Connect');
  expect(tile('WhatsApp').getByRole('link')).toHaveTextContent('Copy message');
  expect(tile('Your assistant').getByRole('link')).toHaveAttribute('href', '/groups/connections');
  // The head carries the way to every page the group is run from.
  expect(screen.getByRole('link', { name: 'Tools' })).toHaveAttribute('aria-current', 'page');
  preview('tools-shelf');
  // No panel is open until a tile's pill is pressed.
  expect(document.getElementById('tool')).toBeNull();
});

it('is unavailable to a member who is not an owner or organizer', async () => {
  const f = await fixture();
  await page(f.ana, 'sheet');
  expect(screen.getByRole('heading', { name: 'Tools unavailable' })).toBeInTheDocument();
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  expect(await act(f.ana, () => makeSheet(idle, form(f.scope)))).toMatchObject({ status: 'error', message: expect.stringContaining('Only an owner or organizer') });
});

it('says Venmo and Loopd Pay are on when the group\'s dues have them on', async () => {
  const f = await fixture();
  await t.db.query("insert into group_dues(org_id,loop_id,round,amount_cents,covers,venmo) values($1,$2,'Spring',1000,'term','run-club')", [f.scope.orgId, f.scope.loopId]);
  await page(f.owner);
  expect(tile('Venmo').getByRole('link', { name: 'Venmo: On' })).toHaveAttribute('href', '/groups/run-club/money');
  expect(tile('Loopd Pay').getByText('Coming soon')).toBeInTheDocument();
});

it('says CampusGroups is on for a group whose organizer has an approved club claim', async () => {
  const f = await fixture();
  await t.db.query("insert into campus_club_claim(person_id,club_url,club_name,state,how) values($1,'https://cornell.campusgroups.com/run/club_signup','Run Club','approved','officer list')", [f.organizer.personId]);
  await page(f.owner, 'campusgroups');
  expect(tile('CampusGroups').getByRole('link')).toHaveTextContent('On');
  expect(within(screen.getByRole('region', { name: 'CampusGroups' })).getByRole('textbox', { name: 'Roster to paste' })).toBeInTheDocument();
});

it('connects Discord, never shows the address again, and says when it needs reconnecting', async () => {
  const f = await fixture();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
  expect(await act(f.organizer, () => connectDiscordChannel(idle, form({ ...f.scope, address: 'https://example.com/hook' })))).toMatchObject({ status: 'error', message: expect.stringContaining('not a Discord webhook') });
  expect(fetch).not.toHaveBeenCalled();
  expect(await act(f.organizer, () => connectDiscordChannel(idle, form({ ...f.scope, address: HOOK })))).toMatchObject({ status: 'success' });
  await page(f.organizer, 'discord');
  expect(tile('Discord').getByRole('link')).toHaveTextContent('On');
  const panel = within(screen.getByRole('region', { name: 'Discord' }));
  expect(panel.getByText('Connected to a Discord channel')).toBeInTheDocument();
  expect(panel.getByRole('button', { name: 'Disconnect' })).toBeInTheDocument();
  expect(document.body.innerHTML).not.toMatch(/api\/webhooks\/\d|abcdefghijklmnop/);
  cleanup();
  await t.db.query(`update group_tool set setting='{"failures":${DISCORD.failures}}' where tool='discord'`);
  await page(f.organizer, 'discord');
  expect(tile('Discord').getByRole('link')).toHaveTextContent('Reconnect');
  expect(within(screen.getByRole('region', { name: 'Discord' })).getByText(/Discord needs reconnecting/)).toBeInTheDocument();
  expect(document.body.innerHTML).not.toMatch(/abcdefghijklmnop/);
});

it('gives the sheet formula once the address is made, and says who can read it', async () => {
  const f = await fixture();
  await page(f.owner, 'sheet');
  expect(within(screen.getByRole('region', { name: 'Google Sheets' })).getByText(/Anyone with the address can read the roster/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Make the address' })).toBeInTheDocument();
  cleanup();
  expect(await act(f.owner, () => makeSheet(idle, form(f.scope)))).toMatchObject({ status: 'success' });
  await page(f.owner, 'sheet');
  expect(tile('Google Sheets').getByRole('link')).toHaveTextContent('On');
  expect((screen.getByRole('textbox', { name: 'Formula to paste into your sheet' }) as HTMLInputElement).value).toMatch(/^=IMPORTDATA\("https:\/\/loop\.test\/api\/sheet\/[A-Za-z0-9_-]{22}"\)$/);
  expect(screen.getByText(/Anyone with the address can read the roster/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Replace the address' })).toBeInTheDocument();
});

it('offers the WhatsApp invite and, only when one is coming, the next event', async () => {
  const f = await fixture();
  await page(f.owner, 'whatsapp');
  const panel = () => within(screen.getByRole('region', { name: 'WhatsApp' }));
  expect(panel().getByText(/WhatsApp does not let apps post in a group chat/)).toBeInTheDocument();
  expect(panel().getByRole('button', { name: 'Make the invite' })).toBeInTheDocument();
  expect(panel().queryByRole('button', { name: 'Copy next event' })).not.toBeInTheDocument();
  cleanup();
  expect(await act(f.owner, () => makeInvite(idle, form(f.scope)))).toMatchObject({ status: 'success' });
  await addEvent(t.db, f.owner, { ...f.scope, slug: 'tuesday-run', name: 'Tuesday run', startsAt: '2099-03-03T06:00', place: 'Arts Quad' });
  await page(f.owner, 'whatsapp');
  expect(panel().getByText(/^Join Run Club on Loopd\.[\s\S]*https:\/\/loop\.test\/groups\/request#token=/)).toBeInTheDocument();
  expect(panel().getByText(/Run Club: Tuesday run[\s\S]*Tue, Mar 3, 6:00 AM at Arts Quad[\s\S]*https:\/\/loop\.test\/e\//)).toBeInTheDocument();
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  panel().getByRole('button', { name: 'Copy invite' }).click();
  await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^Join Run Club on Loopd\.[\s\S]*\nhttps:\/\/loop\.test\/groups\/request#token=[A-Za-z0-9_-]{22}$/)));
  expect(panel().getByRole('button', { name: 'Copy next event' })).toBeInTheDocument();
});

it('checks a pasted roster without adding anybody', async () => {
  const f = await fixture();
  const before = (await t.db.query('select 1 from emba_role')).rows.length;
  const checked = await act(f.organizer, () => checkRoster(idle, form({ ...f.scope, text: 'Dev,Patel,dev@example.test\nNoor,Haddad,noor@example.test' })));
  expect(checked).toMatchObject({ status: 'success', preview: { found: 2, add: [{ email: 'dev@example.test', name: 'Dev Patel' }, { email: 'noor@example.test', name: 'Noor Haddad' }] } });
  expect((await t.db.query('select 1 from emba_role')).rows).toHaveLength(before);
  expect(await act(f.organizer, () => checkRoster(idle, form({ ...f.scope, text: 'no addresses' })))).toMatchObject({ status: 'error', message: expect.stringContaining('found no email addresses') });
  expect(await act(f.ana, () => checkRoster(idle, form({ ...f.scope, text: 'dev@example.test' })))).toMatchObject({ status: 'error' });
});

it('still opens before the migration: Discord and Sheets say coming soon, the rest work', async () => {
  const f = await fixture();
  await t.db.query('alter table group_tool rename to group_tool_later');
  try {
    await page(f.organizer, 'discord');
    expect(names()).toEqual(['Loopd Pay', 'Venmo', 'Calendar', 'CampusGroups', 'Discord', 'Google Sheets', 'WhatsApp', 'Your assistant']);
    for (const name of ['Discord', 'Google Sheets']) { expect(tile(name).getByText('Coming soon')).toBeInTheDocument(); expect(tile(name).queryByRole('link')).not.toBeInTheDocument(); }
    // A tool that is still coming opens no panel, whatever the address asks for.
    expect(document.getElementById('tool')).toBeNull();
    expect(tile('Calendar').getByRole('link')).toHaveTextContent('On');
    expect(tile('CampusGroups').getByRole('link')).toBeInTheDocument();
    expect(tile('Your assistant').getByRole('link')).toBeInTheDocument();
    expect(await act(f.organizer, () => makeSheet(idle, form(f.scope)))).toMatchObject({ status: 'error', message: 'Google Sheets is coming soon.' });
    expect(await act(f.organizer, () => connectDiscordChannel(idle, form({ ...f.scope, address: HOOK })))).toMatchObject({ status: 'error', message: 'Discord is coming soon.' });
    cleanup();
    // WhatsApp works without the table: the invite is made, and shown as long as the page holds it.
    await page(f.owner, 'whatsapp');
    expect(screen.getByRole('button', { name: 'Make the invite' })).toBeInTheDocument();
    cleanup();
    await page(f.owner, 'calendar');
    expect(screen.getByRole('button', { name: 'Make my calendar address' })).toBeInTheDocument();
  } finally { await t.db.query('alter table group_tool_later rename to group_tool'); }
});

it('has no Loopd Pay or Venmo tile where the dues tables are absent', async () => {
  const f = await fixture();
  await t.db.query('alter table group_dues rename to group_dues_later');
  try {
    await page(f.organizer);
    expect(names()).toEqual(['Calendar', 'CampusGroups', 'Discord', 'Google Sheets', 'WhatsApp', 'Your assistant']);
    expect(screen.queryByRole('link', { name: 'Money' })).not.toBeInTheDocument();
  } finally { await t.db.query('alter table group_dues_later rename to group_dues'); }
});

it('opens the Discord panel under the shelf', async () => {
  const f = await fixture();
  await page(f.organizer, 'discord');
  expect(document.getElementById('tool')).not.toBeNull();
  preview('tools-discord');
});

it('puts the jobs above the tiles: the headache question, Get a headcount, and the jobs not built as Soon', async () => {
  const f = await fixture();
  await page(f.organizer);
  const ask = within(screen.getByRole('region', { name: 'Your key tool' }));
  expect(ask.getAllByRole('radio').map(radio => radio.closest('label')!.textContent)).toEqual(['Chasing replies', 'Getting votes in', 'Collecting signatures', 'Getting the word out', 'Something else']);
  const answers = within(screen.getByRole('region', { name: 'Get answers' }));
  expect(answers.getByRole('link', { name: /Get a headcount/ }).getAttribute('href')).toMatch(/\/tools\/headcount$/);
  // Find a time opens a new Loopd When poll already for this group, as a group's Team page does.
  expect(answers.getByRole('link', { name: /Find a time/ }).getAttribute('href')).toMatch(/^\/when\/new\?group=[a-z0-9-]+(%2F[a-z0-9-]+)?$/);
  // Get a vote is built (tool-gladys); Collect signatures is not yet.
  expect(answers.getByRole('link', { name: /Get a vote/ }).getAttribute('href')).toMatch(/\/tools\/vote$/);
  const paper = within(screen.getByRole('region', { name: 'Paperwork and money' }));
  expect(within(paper.getByRole('article', { name: 'Collect signatures, coming soon' })).queryAllByRole('link')).toHaveLength(0);
});
