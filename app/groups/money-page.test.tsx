import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { startGroup } from '@/lib/emba/group-start';
import { withPortalTestSession } from '@/lib/emba/portal-session';
import { markPaid, saidSent, setDues } from '@/lib/dues/dues';
import MoneyPage from './[namespace]/money/page';

// Spec: openspec/changes/group-dues/specs/group-dues. The page as a member, an organizer and a follower see it.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/navigation', async original => ({ ...await original<typeof import('next/navigation')>(), useRouter: () => ({ refresh: vi.fn() }), useParams: () => ({}), usePathname: () => '/groups', useSearchParams: () => new URLSearchParams() }));
// A press in the page calls its action outside the page's own session, so each action is run as the person looking.
const looking = vi.hoisted(() => ({ who: null as unknown }));
vi.mock('./dues-actions', async original => {
  const real = await original<typeof import('./dues-actions')>(), { withPortalTestSession: as } = await import('@/lib/emba/portal-session');
  const wrap = <A extends unknown[], R>(run: (...args: A) => R) => (...args: A) => as(looking.who as Principal, () => run(...args));
  return { saveDues: wrap(real.saveDues), endDuesRound: wrap(real.endDuesRound), sentOnVenmo: wrap(real.sentOnVenmo), markDuesPaid: wrap(real.markDuesPaid), undoDuesPaid: wrap(real.undoDuesPaid), remindDues: wrap(real.remindDues) };
});

// PREVIEW_DIR=… writes each state as a static page for screenshots, with the app's own style sheets and the pictures of a running dev server.
const sheet = (file: string) => `<link rel="stylesheet" href="${pathToFileURL(file).href}">`;
const preview = (name: string) => process.env.PREVIEW_DIR && writeFileSync(`${process.env.PREVIEW_DIR}/${name}.html`, `<!doctype html><html data-kit="cornell"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="http://localhost:3000/"><link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap" rel="stylesheet">${['app/loop.css', 'app/c/campus.css', 'app/groups/campus-look.css', 'app/groups/group-picture.css', 'app/groups/suite.css'].map(sheet).join('')}<style>body{margin:0}.cs,.lp{--font-archivo:Archivo}</style></head><body><div class="cs gb"><div class="lp"><main class="lp-main"><div class="lp-wrap">${document.body.firstElementChild!.innerHTML}</div></main></div></div></body></html>`);

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => [], text: async () => '' }))); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

async function person(email: string, name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
async function crew() {
  const maya = await person('maya@example.test', 'Maya Lead');
  const { group } = await startGroup(t.db, maya, { name: '6am Crew', slug: 'sixam', parent: null, links: [], people: [], note: '', files: [] });
  const scope = { orgId: group.orgId, loopId: group.loopId };
  const add = async (email: string, name: string, role = 'member') => { const who = await person(email, name);
    await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2)', [scope.orgId, who.personId]);
    await t.db.query('insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,$4)', [scope.orgId, scope.loopId, who.personId, role]); return who; };
  const dev = await add('dev@example.test', 'Dev Shah'), noor = await add('noor@example.test', 'Noor Ali'), sam = await add('sam@example.test', 'Sam Okafor'), fay = await add('fay@example.test', 'Fay Follower', 'follower');
  return { maya, dev, noor, sam, fay, scope };
}
const SPRING = { round: 'Spring 2027', amount: '10', covers: 'term', venmo: 'sixam-crew', manual: true };
const money = async (p: Principal) => { looking.who = p; return render(await withPortalTestSession(p, () => MoneyPage({ params: Promise.resolve({ namespace: 'sixam' }) }))); };

it('a member sees the dues, the Venmo pill, and nobody else', async () => {
  const { maya, dev, noor, scope } = await crew();
  await setDues(t.db, maya, { ...scope, ...SPRING });
  await markPaid(t.db, maya, { ...scope, personId: noor.personId, way: 'manual' });
  await money(dev);
  expect(screen.getByRole('heading', { name: 'Dues for Spring 2027' })).toBeTruthy();
  expect(screen.getByText('$10')).toBeTruthy();
  const venmo = screen.getByRole('link', { name: 'Venmo $10' }) as HTMLAnchorElement;
  expect(venmo.href).toContain('venmo.com/sixam-crew'); expect(venmo.href).toContain('amount=10.00');
  expect(screen.queryByText(/Noor/)).toBeNull();
  expect(screen.queryByRole('heading', { name: /Who has paid/ })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Home' })).toBeNull();
  preview('money-member');
});

it('after the Venmo pill it asks, and "I sent it" is waiting, not paid', async () => {
  const { maya, dev, scope } = await crew();
  await setDues(t.db, maya, { ...scope, ...SPRING });
  const first = await money(dev);
  fireEvent.click(screen.getByRole('link', { name: 'Venmo $10' }));
  expect(screen.getByText(/Sent on Venmo\?/)).toBeTruthy();
  preview('money-member-asked');
  fireEvent.click(screen.getByRole('button', { name: 'I sent it' }));
  await waitFor(() => expect(screen.getByText(/Noted\. An organizer confirms it/)).toBeTruthy());
  first.unmount();
  await money(dev);
  expect(screen.getByText(/You said you sent it on Venmo/)).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Venmo $10' })).toBeNull();
  preview('money-member-sent');
});

it('an organizer sets dues, sees who has paid, and confirms', async () => {
  const { maya, dev, noor, sam, scope } = await crew();
  await setDues(t.db, maya, { ...scope, ...SPRING });
  await saidSent(t.db, noor, scope);
  await markPaid(t.db, maya, { ...scope, personId: dev.personId, way: 'venmo' });
  await markPaid(t.db, maya, { ...scope, personId: sam.personId, way: 'manual' });
  const first = await money(maya);
  const list = screen.getByRole('heading', { name: /Who has paid/ }).closest('section')!;
  expect(within(list).getByText('2 of 4 · $20')).toBeTruthy();
  expect(within(list).queryByText(/Fay/)).toBeNull();
  expect(screen.getByText('Coming soon')).toBeTruthy();
  const copied = vi.fn(async () => {}); vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: copied } });
  fireEvent.click(within(list).getByRole('button', { name: 'Copy a reminder' }));
  expect(copied).toHaveBeenCalledWith(expect.stringMatching(/^6am Crew dues for Spring 2027 are \$10\. Pay here: .*\/groups\/.*money$/));
  preview('money-organizer');
  fireEvent.click(within(list).getByRole('button', { name: 'Confirm' }));
  await waitFor(() => expect(within(list).getByText('Noor Ali paid, by Venmo.')).toBeTruthy());
  first.unmount();
  await money(maya);
  expect(screen.getByText('3 of 4 · $30')).toBeTruthy();
});

it('offers Remind only when Loopd is sending, and says how many it reminds', async () => {
  const { maya, scope } = await crew();
  await setDues(t.db, maya, { ...scope, ...SPRING });
  const first = await money(maya);
  expect(screen.queryByRole('button', { name: 'Remind' })).toBeNull();
  first.unmount(); cleanup();
  vi.stubEnv('LOOP_REACH_SENDING', 'on');
  await money(maya);
  fireEvent.click(screen.getByRole('button', { name: 'Remind' }));
  await waitFor(() => expect(screen.getByText('Loopd is reminding 3 members.')).toBeTruthy());
  preview('money-remind');
});

it('with no dues, a member is told so and an organizer is offered to set them', async () => {
  const { maya, dev } = await crew();
  const first = await money(dev);
  expect(screen.getByText('6am Crew has no dues.')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Set dues' })).toBeNull();
  first.unmount();
  await money(maya);
  expect(screen.getByRole('heading', { name: 'Set dues' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Name of the round'), { target: { value: 'Spring 2027' } });
  fireEvent.click(screen.getByRole('button', { name: 'Set dues' }));
  await waitFor(() => expect(screen.getByText('Saved.')).toBeTruthy());
  preview('money-organizer-new');
});

it('a follower is told dues are for members', async () => {
  const { maya, fay, scope } = await crew();
  await setDues(t.db, maya, { ...scope, ...SPRING });
  await money(fay);
  expect(screen.getByText('Dues are for the members of this group.')).toBeTruthy();
  expect(screen.queryByText('$10')).toBeNull();
});

it('before the migration the page says dues are not set up yet', async () => {
  const { dev } = await crew();
  await t.db.query('alter table group_dues rename to group_dues_away');
  try {
    await money(dev);
    expect(screen.getByText('Dues are not set up yet.')).toBeTruthy();
  } finally { await t.db.query('alter table group_dues_away rename to group_dues'); }
});
