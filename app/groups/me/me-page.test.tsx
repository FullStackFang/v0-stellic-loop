import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { withPortalTestSession } from '@/lib/emba/portal-session';
import { createWorkspace } from '@/lib/emba/workspaces';
import { recordViews } from '@/lib/people/my-information';
import MyInformationPage from './page';
import MemberPage from '../[namespace]/people/[personId]/page';

// Spec: openspec/changes/member-control/specs/member-control. My information as Quinn sees it, and Quinn as Gladys,
// who runs Ezra Ventures, sees them. Layout per public/demo/mockups-member-control.html.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const looking = vi.hoisted(() => ({ who: null as unknown }));
vi.mock('./actions', async original => {
  const real = await original<typeof import('./actions')>(), { withPortalTestSession: as } = await import('@/lib/emba/portal-session');
  return { ...real, setGrantAction: (...args: Parameters<typeof real.setGrantAction>) => as(looking.who as Principal, () => real.setGrantAction(...args)) };
});
vi.mock('next/navigation', async original => ({ ...await original<typeof import('next/navigation')>(), useRouter: () => ({ refresh: vi.fn() }), useParams: () => ({}), usePathname: () => '/groups/me', useSearchParams: () => new URLSearchParams() }));

// PREVIEW_DIR=… writes each state as a static page, with the app's style sheets, for a look in a browser.
const sheet = (file: string) => `<link rel="stylesheet" href="${pathToFileURL(file).href}">`;
const preview = (name: string) => process.env.PREVIEW_DIR && writeFileSync(`${process.env.PREVIEW_DIR}/${name}.html`, `<!doctype html><html><head><meta charset="utf-8"><base href="http://localhost:3000/"><link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap" rel="stylesheet">${['app/loop.css', 'app/groups/me/me.css'].map(sheet).join('')}<style>body{margin:0;background:oklch(96.2% 0.004 230)}.lp{--font-archivo:Archivo;font-family:Archivo}</style></head><body><div class="lp"><main class="lp-main"><div class="lp-wrap">${document.body.firstElementChild!.innerHTML}</div></main></div></body></html>`);

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

async function person(email: string, name: string, phone?: string) {
  const row = await makePerson(t.db, name, phone ? { phone } : {});
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
async function world() {
  const gladys = await person('gladys@cornell.edu', 'Gladys Ezra'), marcus = await person('marcus@cornell.edu', 'Marcus Ai'), quinn = await person('quinn@cornell.edu', 'Quinn Alvarez', '+16465550142');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', `${gladys.subject},${marcus.subject}`);
  const ezraAt = await createWorkspace(t.db, gladys, { name: 'Ezra Ventures', description: '', namespace: 'ezra' }), ezra = { orgId: ezraAt.orgId, loopId: ezraAt.loopId };
  const aiAt = await createWorkspace(t.db, marcus, { name: 'AI club', description: '', namespace: 'aiclub' }), ai = { orgId: aiAt.orgId, loopId: aiAt.loopId };
  await t.db.query("insert into group_official(org_id,loop_id,cohort) values($1,$2,'emba-nyc-2027')", [ezra.orgId, ezra.loopId]);
  await t.db.query("insert into contact(email,person_id,name,employer,title,cohort,source) values('quinn@cornell.edu',$1,'Quinn M. Alvarez','Stripe','Product lead, payments','emba-nyc-2027','directory')", [quinn.personId]);
  for (const group of [ezra, ai]) {
    await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2)', [group.orgId, quinn.personId]);
    await t.db.query("insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,'member')", [group.orgId, group.loopId, quinn.personId]);
  }
  return { gladys, marcus, quinn, ezra, ai };
}
const mine = async (who: Principal, tab: string) => { looking.who = who; render(await withPortalTestSession(who, () => MyInformationPage({ searchParams: Promise.resolve({ tab }) }))); };

it('Everything shows what Quinn gave, their class list with its source, and what they did', async () => {
  const { quinn, ai } = await world();
  await recordViews(t.db, ai, 'organizer', 'roster_export', [quinn.personId]);
  await mine(quinn, 'all');
  expect(screen.getByRole('heading', { name: 'Everything Loopd holds about you' })).toBeInTheDocument();
  expect(screen.getByText('EMBA NYC 2027 class list')).toBeInTheDocument();
  expect(screen.getByText('Stripe')).toBeInTheDocument();
  expect(screen.getByText('+16465550142')).toBeInTheDocument();
  expect(screen.getByText(/AI club · organizer · exported the roster/)).toBeInTheDocument();
  preview('me-all');
});

it('Groups: Ezra sees the class list by community, the AI club only by a switch; a switch turns a field off', async () => {
  const { quinn } = await world();
  await mine(quinn, 'groups');
  expect(screen.getByText('Ezra Ventures')).toBeInTheDocument();
  expect(screen.getByText('AI club')).toBeInTheDocument();
  expect(screen.getAllByText('Class list')).toHaveLength(1);
  const phone = screen.getByRole('switch', { name: 'Phone for AI club' });
  expect(phone).toHaveAttribute('aria-checked', 'false');
  fireEvent.click(phone);
  await waitFor(() => expect(phone).toHaveAttribute('aria-checked', 'true'));
  expect((await t.db.query("select field from person_grant where person_id=$1 and field='phone' and revoked_at is null", [quinn.personId])).rows).toHaveLength(1);
  preview('me-groups');
});

it('Who looked lists the group and role, never a name; Download and Delete are offered', async () => {
  const { quinn, ai } = await world();
  await recordViews(t.db, ai, 'organizer', 'roster_export', [quinn.personId]);
  await mine(quinn, 'looked');
  expect(screen.getByText('Exported the roster')).toBeInTheDocument();
  expect(document.body.textContent).not.toContain('Marcus');
  preview('me-looked');
  cleanup();
  await mine(quinn, 'data');
  expect(screen.getByRole('button', { name: 'JSON' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Delete my account' })).toBeInTheDocument();
  expect(screen.getByText(/Hidden from all 2 groups/)).toBeInTheDocument();
  preview('me-data');
});

it("Gladys opens Quinn: name, email, class list labelled; no phone, no AI club; Quinn sees she looked", async () => {
  const { gladys, quinn } = await world();
  render(await withPortalTestSession(gladys, () => MemberPage({ params: Promise.resolve({ namespace: 'ezra', personId: quinn.personId }) })));
  const page = screen.getByRole('heading', { name: 'Quinn Alvarez' }).closest('section')!;
  expect(within(page).getByText('Stripe')).toBeInTheDocument();
  expect(within(page).getAllByText('EMBA NYC 2027 class list').length).toBeGreaterThan(0);
  expect(page.textContent).not.toContain('+16465550142');
  expect(page.textContent).not.toContain('AI club');
  expect(page.textContent).toContain('Not shared with Ezra Ventures: phone, LinkedIn.');
  preview('member-page');
  expect((await t.db.query("select viewer_role,kind from profile_view where person_id=$1", [quinn.personId])).rows).toEqual([{ viewer_role: 'owner', kind: 'profile' }]);
});

it('the AI club organizer cannot open Quinn through Ezra', async () => {
  const { marcus, quinn } = await world();
  render(await withPortalTestSession(marcus, () => MemberPage({ params: Promise.resolve({ namespace: 'ezra', personId: quinn.personId }) })));
  expect(screen.getByRole('heading', { name: 'Member unavailable' })).toBeInTheDocument();
  expect((await t.db.query('select 1 from profile_view')).rows).toHaveLength(0);
});
