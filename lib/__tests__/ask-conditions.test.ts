// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { createWorkspace } from '@/lib/emba/workspaces';
import { answerAsk, askResults, closeDueAsks, createAsk, listAsks } from '@/lib/emba/team-asks';
import { saveBrief } from '@/lib/emba/team-read';
import { conditionTotalsFor, confirmConditions, myHeadcount, myStanding, nudgeAsk, offerToHost, proposeSession, readAskLine, saveStanding } from '@/lib/emba/team-conditions';
import { openNow } from '@/lib/home/hub';

// Spec: openspec/changes/tool-members/specs/ask-conditions.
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
const NAMES = ['Maya Chen', 'Dev Shah', 'Noor Ali', 'Sam Okafor', 'Aisha Khan', 'Tomas Ruiz', 'Leo Park'];
/** Gladys runs the AI club; seven members. */
async function world() {
  const gladys = await person('gladys@cornell.edu', 'Gladys Lead');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', gladys.subject);
  const group = await createWorkspace(t.db, gladys, { name: 'AI club', description: '', namespace: 'aiclub' }), scope = { orgId: group.orgId, loopId: group.loopId };
  await saveBrief(t.db, gladys, { ...scope, body: 'We build.', timezone: 'UTC', expectedVersion: 0 });
  const members: Principal[] = [];
  for (const name of NAMES) {
    const who = await person(`${name.split(' ')[0].toLowerCase()}@cornell.edu`, name);
    await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2) on conflict do nothing', [scope.orgId, who.personId]);
    await t.db.query("insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,'member')", [scope.orgId, scope.loopId, who.personId]);
    members.push(who);
  }
  return { gladys, members, scope };
}
const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString().slice(0, 19) + 'Z';
async function headcount(scope: Scope, by: Principal, hours = 72, minCount?: number) {
  const made = await createAsk(t.db, by, { ...scope, question: 'Build night', kind: 'one', options: ["I'm in", 'Maybe', "Can't"], closesAt: at(hours), job: 'headcount', ...(minCount ? { minCount } : {}) });
  if (!made.saved) throw new Error(JSON.stringify(made));
  return made.ask.number;
}
const say = (scope: Scope, who: Principal, number: number, choice: string) => answerAsk(t.db, who, { ...scope, number, choices: [choice] });
const yesIf = (scope: Scope, who: Principal, number: number, conditions: object) => confirmConditions(t.db, who, { ...scope, number, conditions });

it('a typed line is read, corrected and kept; the answer counts only once confirmed', async () => {
  const { gladys, members: [maya, dev], scope } = await world();
  const n = await headcount(scope, gladys, 72, 3);
  const reading = await readAskLine(t.db, maya, { ...scope, number: n, text: "if at least five come and it's under $20" });
  expect(reading.conditions).toEqual({ min_people: 5, max_cost: 20 });
  expect((await myHeadcount(t.db, maya, { ...scope, number: n })).answer).toBeNull();
  const saved = await yesIf(scope, maya, n, { min_people: 4, max_cost: 20 });
  expect(saved.saved).toBe(true);
  const { rows: [row] } = await t.db.query<{ raw: string; parsed: object; conditions: object; corrections: { key: string; from: number; to: number }[] }>('select raw,parsed,conditions,corrections from emba_ask_condition where person_id=$1', [maya.personId]);
  expect(row).toMatchObject({ raw: "if at least five come and it's under $20", parsed: { min_people: 5, max_cost: 20 }, conditions: { min_people: 4, max_cost: 20 } });
  expect(row.corrections).toMatchObject([{ key: 'min_people', from: 5, to: 4 }]);
  const mine = await myHeadcount(t.db, maya, { ...scope, number: n });
  expect(mine).toMatchObject({ answer: 'yes', conditions: { min_people: 4, max_cost: 20 }, typed: "if at least five come and it's under $20", counted: 0, you: { counted: false, line: 'Counted once 4 are in.' } });
  // Dev sees none of it.
  const devView = await myHeadcount(t.db, dev, { ...scope, number: n });
  expect(JSON.stringify(devView)).not.toMatch(/five|\$20|min_people/);
});

it('a chain: six who need six, one says no, all drop and the hub shows it', async () => {
  const { gladys, members, scope } = await world();
  const n = await headcount(scope, gladys, 72, 6);
  for (const who of members.slice(0, 6)) await yesIf(scope, who, n, { min_people: 6 });
  expect((await openNow(t.db, gladys, scope))![0]).toMatchObject({ count: 6, of: 6 });
  const { rows: met } = await t.db.query("select 1 from emba_ask_event where type='ask.met'");
  expect(met).toHaveLength(1);
  await say(scope, members[0], n, "Can't");
  const [row] = (await openNow(t.db, gladys, scope))!;
  expect(row).toMatchObject({ count: 0, of: 6, bottleneck: { kind: 'short', line: '6 short of 6' }, conditions: ['5 people need at least 6'] });
  expect((await myHeadcount(t.db, members[1], { ...scope, number: n })).you).toEqual({ counted: false, line: 'Counted once 6 are in.' });
});

it('a yes with conditions is not counted by the database on the way in', async () => {
  const { gladys, members, scope } = await world();
  const n = await headcount(scope, gladys, 72, 2);
  await say(scope, members[0], n, "I'm in");
  await yesIf(scope, members[1], n, { with_person: members[2].personId });
  // Two said yes, but one waits on someone who has not: the number is not met.
  expect((await t.db.query("select 1 from emba_ask_event where type='ask.met'")).rows).toHaveLength(0);
  expect((await myHeadcount(t.db, members[1], { ...scope, number: n })).you).toEqual({ counted: false, line: 'Counted once Noor Ali is in.' });
  await say(scope, members[2], n, "I'm in");
  expect((await openNow(t.db, gladys, scope))![0]).toMatchObject({ count: 3 });
});

it('organizers see totals, never whose and never the words, on every path', async () => {
  const { gladys, members, scope } = await world();
  const n = await headcount(scope, gladys, 72, 8);
  await readAskLine(t.db, members[0], { ...scope, number: n, text: 'only if Priya brings the snacks' });
  await yesIf(scope, members[0], n, { other: 'only if Priya brings the snacks' });
  for (const who of members.slice(1, 4)) await yesIf(scope, who, n, { min_people: 8 });
  await yesIf(scope, members[4], n, { with_person: members[5].personId });
  const totals = await conditionTotalsFor(t.db, gladys, { ...scope, number: n });
  expect(totals?.totals).toEqual(['3 people need at least 8', '1 person needs a named member there', '1 condition needs you']);
  expect(await conditionTotalsFor(t.db, members[1], { ...scope, number: n })).toBeNull();
  const seen = JSON.stringify([totals, await openNow(t.db, gladys, scope), await askResults(t.db, gladys, { ...scope, number: n }), await listAsks(t.db, gladys, scope)]);
  expect(seen).not.toMatch(/snacks|Priya|min_people|with_person|other/);
});

it('a maybe turns into a no 24 hours before closing, logged as ask.lapsed', async () => {
  const { gladys, members: [maya, dev], scope } = await world();
  const n = await headcount(scope, gladys, 20);
  // Answers written while the ask is more than a day out, then the clock moves past the lapse.
  await say(scope, maya, n, 'Maybe'); await say(scope, dev, n, "I'm in");
  expect((await myHeadcount(t.db, maya, { ...scope, number: n })).maybeLapsesAt).toBeTruthy();
  await closeDueAsks(t.db, scope);
  expect((await myHeadcount(t.db, maya, { ...scope, number: n })).answer).toBe('no');
  expect((await myHeadcount(t.db, dev, { ...scope, number: n })).answer).toBe('yes');
  const { rows } = await t.db.query<{ person_id: string; source: string }>("select person_id,source from emba_ask_event where type='ask.lapsed'");
  expect(rows).toEqual([{ person_id: maya.personId, source: 'loopd' }]);
});

it('a maybe further out stays a maybe', async () => {
  const { gladys, members: [maya], scope } = await world();
  const n = await headcount(scope, gladys, 72);
  await say(scope, maya, n, 'Maybe');
  await closeDueAsks(t.db, scope);
  expect((await myHeadcount(t.db, maya, { ...scope, number: n })).answer).toBe('maybe');
});

it('two nudges the same day remind each person once, and say nothing of who pressed', async () => {
  const { gladys, members, scope } = await world();
  const n = await headcount(scope, gladys);
  await say(scope, members[0], n, "I'm in");
  expect(await nudgeAsk(t.db, members[0], { ...scope, number: n })).toEqual({ reminded: 7 });
  expect(await nudgeAsk(t.db, members[1], { ...scope, number: n })).toEqual({ reminded: 0 });
  const { rows } = await t.db.query<{ n: number }>('select count(*)::int as n from emba_ask_nudge');
  expect(rows[0].n).toBe(7);
  expect(Object.keys((await t.db.query('select * from emba_ask_nudge limit 1')).rows[0]).sort()).toEqual(['ask_id', 'at', 'day', 'person_id']);
});

it('standing conditions are the member\'s own, without names', async () => {
  const { members: [maya, dev], scope } = await world();
  void scope;
  expect(await myStanding(t.db, maya)).toEqual({ typed: null, conditions: {} });
  await saveStanding(t.db, maya, { typed: 'at least 5, under $20', conditions: { min_people: 5, max_cost: 20, with_person: dev.personId } });
  expect(await myStanding(t.db, maya)).toEqual({ typed: 'at least 5, under $20', conditions: { min_people: 5, max_cost: 20 } });
  expect(await myStanding(t.db, dev)).toEqual({ typed: null, conditions: {} });
  await saveStanding(t.db, maya, { conditions: {} });
  expect(await myStanding(t.db, maya)).toEqual({ typed: null, conditions: {} });
});

// Spec: openspec/changes/tool-members/specs/my-groups, "Suggest something".
it('a suggested session is in Open now as needing a host until someone offers', async () => {
  const { gladys, members: [maya, dev], scope } = await world();
  const made = await proposeSession(t.db, maya, { ...scope, what: 'Claude Code study hall', closesAt: at(48), least: 4 });
  if (!made.saved) throw new Error(JSON.stringify(made));
  const [row] = (await openNow(t.db, gladys, scope))!;
  expect(row).toMatchObject({ question: 'Claude Code study hall', of: 4, bottleneck: { kind: 'host', line: 'Needs a host' } });
  expect(await offerToHost(t.db, dev, { ...scope, number: made.ask.number })).toEqual({ host: true });
  expect(await offerToHost(t.db, maya, { ...scope, number: made.ask.number })).toEqual({ host: false });
  expect((await openNow(t.db, gladys, scope))![0].bottleneck).toEqual({ kind: 'short', line: '4 short of 4' });
  expect((await myHeadcount(t.db, dev, { ...scope, number: made.ask.number })).youHost).toBe(true);
});
