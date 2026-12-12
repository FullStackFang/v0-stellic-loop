import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { createWorkspace } from '@/lib/emba/workspaces';
import { enableAccessRequests, setJoinMode } from '@/lib/emba/access-requests';
import { keptPhrases, listGroup } from '@/lib/campus/groups-found';
import { FindForm } from './find-form';

// Spec: openspec/changes/campus-find-my-groups/specs/find-my-groups ("The same search without a connection", "Nothing
// is kept without Keep"). The form's buttons call the real actions, run as whoever `session.who` names.
const session = vi.hoisted(() => ({ who: null as unknown }));
vi.mock('./actions', async original => {
  const real = await original<typeof import('./actions')>(), { withPortalTestSession: as } = await import('@/lib/emba/portal-session');
  const signedIn = <A extends unknown[], R>(action: (...args: A) => R) => (...args: A) => session.who ? as(session.who as Principal, () => action(...args)) : action(...args);
  return { ...real, findMyGroups: signedIn(real.findMyGroups), joinFromFind: signedIn(real.joinFromFind), keepFromFind: signedIn(real.keepFromFind), clearKept: signedIn(real.clearKept), interestedFromFind: signedIn(real.interestedFromFind) };
});
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from campus_feed'); session.who = null; });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

async function person(email: string, name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
async function world() {
  const owner = await person('olga@cornell.edu', 'Olga Owner');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', owner.subject);
  const group = await createWorkspace(t.db, owner, { name: 'Roosevelt Island Climbers', description: '', namespace: 'ri-climbers' }), scope = { orgId: group.orgId, loopId: group.loopId };
  await enableAccessRequests(t.db, owner, { ...scope, publicLabel: 'Climbers' }); await setJoinMode(t.db, owner, { ...scope, mode: 'admit' });
  await listGroup(t.db, owner, { ...scope, about: 'Bouldering on Thursdays' });
  return { ana: await person('ana@cornell.edu', 'Ana Alvarez'), scope };
}
const search = (words: string) => {
  fireEvent.change(screen.getByRole('textbox', { name: 'What your assistant said' }), { target: { value: words } });
  fireEvent.click(screen.getByRole('button', { name: 'Find my groups' }));
};

it('shows both steps signed out, and asks for a school email before showing any group', async () => {
  await world();
  render(<FindForm signIn="/sign-in?redirect_url=%2Fc%2Ffind" kept={[]} />);
  expect(screen.getByRole('button', { name: 'Copy the prompt' })).toBeInTheDocument();
  search('climbing');
  expect(await screen.findByText('Sign in with your school email to see your groups.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in?redirect_url=%2Fc%2Ffind');
  expect(screen.queryByText('Roosevelt Island Climbers')).toBeNull();
});

it('signed in: finds the groups for a pasted list, joins on the press, and keeps only on Keep', async () => {
  const { ana, scope } = await world();
  session.who = ana;
  render(<FindForm signIn={null} kept={[]} />);
  search('climbing, running, board games');
  expect(await screen.findByText('Roosevelt Island Climbers', {}, { timeout: 8000 })).toBeInTheDocument();
  expect(await keptPhrases(t.db, ana.personId)).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'Join' }));
  expect(await screen.findByText('You are in.', {}, { timeout: 8000 })).toBeInTheDocument();
  expect((await t.db.query("select 1 from emba_role where loop_id=$1 and person_id=$2 and revoked_at is null", [scope.loopId, ana.personId])).rows).toHaveLength(1);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Keep' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
  expect(await screen.findByText('climbing, running, board games', {}, { timeout: 8000 })).toBeInTheDocument();
  expect(await keptPhrases(t.db, ana.personId)).toEqual(['board games', 'climbing', 'running']);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Clear' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull(), { timeout: 8000 });
  await waitFor(async () => expect(await keptPhrases(t.db, ana.personId)).toEqual([]), { timeout: 8000 });
});

it('says plainly when nothing fits, and refuses a list outside the shape', async () => {
  const { ana } = await world();
  session.who = ana;
  render(<FindForm signIn={null} kept={[]} />);
  search('falconry');
  expect(await screen.findByText('Nothing at Cornell Tech fits those yet.', {}, { timeout: 8000 })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'See what is on' })).toHaveAttribute('href', '/c/cornell-tech');
  search('ana@cornell.edu');
  expect(await screen.findByText(/Paste 1 to 15 short phrases/, {}, { timeout: 8000 })).toBeInTheDocument();
});
