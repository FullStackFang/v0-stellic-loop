// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { createWorkspace } from '@/lib/emba/workspaces';
import { answerAsk, createAsk } from '@/lib/emba/team-asks';
import { saveBrief } from '@/lib/emba/team-read';
import { chooseHeadache, keyTool, nextJob, openNow } from '@/lib/home/hub';
import { jobOf } from '@/lib/tools/jobs';

// Spec: openspec/changes/organizer-hub/specs/organizer-hub: Open now, the key tool, the next job, Get a headcount.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); });

async function person(email: string, name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2100-01-01'), verifiedEmail: email })))!;
}
type Scope = { orgId: string; loopId: string };
const join = async (scope: Scope, who: Principal) => {
  await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2) on conflict do nothing', [scope.orgId, who.personId]);
  await t.db.query("insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,'member')", [scope.orgId, scope.loopId, who.personId]);
};
/** Gladys runs the AI club; Dev, Noor and Sam are members. */
async function world() {
  const gladys = await person('gladys@cornell.edu', 'Gladys Lead');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', gladys.subject);
  const group = await createWorkspace(t.db, gladys, { name: 'AI club', description: '', namespace: 'aiclub' }), scope = { orgId: group.orgId, loopId: group.loopId };
  await saveBrief(t.db, gladys, { ...scope, body: 'We build.', timezone: 'UTC', expectedVersion: 0 });
  const dev = await person('dev@cornell.edu', 'Dev Shah'), noor = await person('noor@cornell.edu', 'Noor Ali'), sam = await person('sam@cornell.edu', 'Sam Okafor');
  for (const who of [dev, noor, sam]) await join(scope, who);
  return { gladys, dev, noor, sam, scope };
}
const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString().slice(0, 19) + 'Z';
async function headcount(scope: Scope, by: Principal, question: string, hours: number, minCount?: number) {
  const made = await createAsk(t.db, by, { ...scope, question, kind: 'one', options: ["I'm in", 'Maybe', "Can't"], closesAt: at(hours), ...(minCount ? { minCount } : {}) });
  if (!made.saved) throw new Error(JSON.stringify(made));
  return made.ask.number;
}
const say = (scope: Scope, who: Principal, number: number, choice: string) => answerAsk(t.db, who, { ...scope, number, choices: [choice] });

it('a headcount short of its number shows yes of the number and how many short', async () => {
  const { gladys, dev, noor, scope } = await world();
  const n = await headcount(scope, gladys, 'AI club build night', 72, 3);
  await say(scope, dev, n, "I'm in"); await say(scope, noor, n, "I'm in");
  const [row] = (await openNow(t.db, gladys, scope))!;
  expect(row).toMatchObject({ number: n, question: 'AI club build night', count: 2, of: 3, bottleneck: { kind: 'short', line: '1 short of 3' } });
  expect(row.path).toMatch(/^\/a\//);
  // Counts only: no member is named anywhere in the row.
  expect(JSON.stringify(row)).not.toMatch(/Dev|Noor|Sam|Shah|Ali|Okafor/);
});

it('lists soonest closing first, each with its own bottleneck', async () => {
  const { gladys, dev, noor, sam, scope } = await world();
  const later = await headcount(scope, gladys, 'Pizza order', 96);
  const soon = await headcount(scope, gladys, 'Demo day', 12, 2);
  await say(scope, dev, soon, "I'm in"); await say(scope, noor, soon, "I'm in"); await say(scope, sam, soon, 'Maybe');
  const rows = (await openNow(t.db, gladys, scope))!;
  expect(rows.map(row => row.number)).toEqual([soon, later]);
  expect(rows[0].bottleneck.line).toBe('1 maybe lapses tomorrow');
  expect(rows[1]).toMatchObject({ count: 0, of: 4, bottleneck: { line: 'Waiting on 4 people' } });
});

it('ready when everyone answered and the number is reached', async () => {
  const { gladys, dev, noor, sam, scope } = await world();
  const n = await headcount(scope, gladys, 'Build night', 72, 2);
  for (const who of [gladys, dev, noor]) await say(scope, who, n, "I'm in");
  await say(scope, sam, n, "Can't");
  expect((await openNow(t.db, gladys, scope))![0].bottleneck).toEqual({ kind: 'ready', line: 'Ready' });
});

it('is for owners and organizers only', async () => {
  const { gladys, dev, scope } = await world();
  await headcount(scope, gladys, 'Build night', 72);
  expect(await openNow(t.db, dev, scope)).toBeNull();
});

it('is quiet without the new column', async () => {
  const { gladys, scope } = await world();
  await headcount(scope, gladys, 'Build night', 72);
  await t.db.query('alter table emba_ask rename column min_count to min_count_gone');
  try { expect(await openNow(t.db, gladys, scope)).toBeNull(); }
  finally { await t.db.query('alter table emba_ask rename column min_count_gone to min_count'); }
});

it('Get a headcount builds the ask the spec describes, and it opens at 0 of its number', async () => {
  const { gladys, scope } = await world();
  const input = jobOf('headcount')!.build({ what: 'AI club build night', closes: at(72).slice(0, 16), least: '8' });
  expect(input).toMatchObject({ question: 'AI club build night', kind: 'one', options: ["I'm in", 'Maybe', "Can't"], minCount: 8, job: 'headcount' });
  expect(jobOf('headcount')!.build({ what: 'Drinks', closes: at(72).slice(0, 16), least: '' })).not.toHaveProperty('minCount');
  expect(() => jobOf('headcount')!.build({ what: ' ', closes: at(72).slice(0, 16) })).toThrow();
  const made = await createAsk(t.db, gladys, { ...scope, ...input });
  expect(made.saved).toBe(true);
  expect((await openNow(t.db, gladys, scope))![0]).toMatchObject({ question: 'AI club build night', count: 0, of: 8, bottleneck: { line: '8 short of 8' } });
});

it('the key tool follows the headache answer, and a job not built yet pins Get a headcount', async () => {
  const { gladys, dev, scope } = await world();
  expect(await keyTool(t.db, gladys, scope)).toMatchObject({ headache: null, job: { key: 'headcount' } });
  expect(await chooseHeadache(t.db, gladys, { ...scope, headache: 'votes' })).toBe(true);
  // Get a vote is built (tool-gladys): it is pinned for its own headache.
  expect(await keyTool(t.db, gladys, scope)).toMatchObject({ headache: 'votes', job: { key: 'vote' } });
  // Collecting signatures is not built yet: Get a headcount stands in.
  await chooseHeadache(t.db, gladys, { ...scope, headache: 'signatures' });
  expect(await keyTool(t.db, gladys, scope)).toMatchObject({ headache: 'signatures', job: { key: 'headcount' } });
  // Changeable: the newest answer wins.
  await chooseHeadache(t.db, gladys, { ...scope, headache: 'replies' });
  expect((await keyTool(t.db, gladys, scope))!.headache).toBe('replies');
  expect(await chooseHeadache(t.db, dev, { ...scope, headache: 'other' })).toBe(false);
  expect(await keyTool(t.db, dev, scope)).toBeNull();
});

it('offers the next job for a day once a headcount is met, and nothing for an ask written by hand', async () => {
  const { gladys, dev, noor, scope } = await world();
  const plain = await createAsk(t.db, gladys, { ...scope, question: 'Dinner after?', kind: 'one', options: ['Yes', 'No'], closesAt: at(48), minCount: 1 });
  if (plain.saved) await say(scope, dev, plain.ask.number, 'Yes');
  expect(await nextJob(t.db, gladys, scope)).toBeNull();
  const made = await createAsk(t.db, gladys, { ...scope, ...jobOf('headcount')!.build({ what: 'Build night', closes: at(72).slice(0, 16), least: '2' }) });
  if (!made.saved) throw new Error('not saved');
  await say(scope, dev, made.ask.number, "I'm in");
  expect(await nextJob(t.db, gladys, scope)).toBeNull();
  await say(scope, noor, made.ask.number, "I'm in");
  expect(await nextJob(t.db, gladys, scope)).toEqual({ question: 'Build night', line: 'Check people in at the door', job: 'door' });
  expect(await nextJob(t.db, dev, scope)).toBeNull();
});
