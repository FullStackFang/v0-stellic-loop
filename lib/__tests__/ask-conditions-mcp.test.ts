// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { grantLease } from '@/lib/emba/consent';
import { createWorkspace } from '@/lib/emba/workspaces';
import { setMemberHandle } from '@/lib/emba/tags';
import { answerAsk, createAsk } from '@/lib/emba/team-asks';
import { saveBrief } from '@/lib/emba/team-read';
import { confirmConditions, myHeadcount, outsideOn } from '@/lib/emba/team-conditions';
import { createTeamEvent } from '@/lib/emba/team-events';
import { setInterest } from '@/lib/emba/team-interest';
import { LINE } from '@/lib/emba/team-format';
import { createTeamMcpServer } from '@/lib/emba/team-mcp';

// Spec: openspec/changes/tool-members/specs/member-assistant-answers, "Members answer through their own assistant",
// and specs/ask-conditions, "Organizers see totals only" through their assistant.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); });
const forever = '2099-01-01T00:00:00Z';
const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

async function person(email: string, name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse(forever), verifiedEmail: email })))!;
}
/** The person's own assistant, with read and write access to the group. */
async function assistant(who: Principal, scope: { orgId: string; loopId: string }) {
  await grantLease(t.db, who, { ...scope, clientId: 'claude', actions: ['plan:read', 'group-memory:write'], expiresAt: forever });
  const agent = (await authenticate(t.db, 'test', async () => ({ issuer: who.issuer, subject: who.subject, clientId: 'claude', scopes: ['plan:read', 'group-memory:write'], expiresAt: Date.parse(forever) })))!;
  const server = createTeamMcpServer(t.db, agent), client = new Client({ name: 'claude', version: '1' }), [a, b] = InMemoryTransport.createLinkedPair(), seen: string[] = [];
  await server.connect(b); await client.connect(a);
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args }), text = (result.content as { text: string }[]).map(item => item.text).join('\n');
    seen.push(JSON.stringify(result));
    expect(text).not.toMatch(uuid);
    for (const line of text.split('\n')) expect([...line].length, line).toBeLessThanOrEqual(LINE);
    return { text, data: (result.structuredContent ?? {}) as Record<string, unknown>, isError: Boolean(result.isError) };
  };
  return { call, seen, close: async () => { await client.close(); await server.close(); } };
}
async function world() {
  const gladys = await person('gladys@cornell.edu', 'Gladys Lead');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', gladys.subject);
  const group = await createWorkspace(t.db, gladys, { name: 'AI club', description: '', namespace: 'aiclub' }), scope = { orgId: group.orgId, loopId: group.loopId };
  await saveBrief(t.db, gladys, { ...scope, body: 'We build.', timezone: 'UTC', expectedVersion: 0 });
  const join = async (name: string, handle: string) => {
    const who = await person(`${handle}@cornell.edu`, name);
    await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2)', [scope.orgId, who.personId]);
    await t.db.query("insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,'member')", [scope.orgId, scope.loopId, who.personId]);
    await setMemberHandle(t.db, who, { orgId: scope.orgId, handle });
    return who;
  };
  const sam = await join('Sam Okafor', 'sam'), maya = await join('Maya Chen', 'maya');
  const at = new Date(Date.now() + 72 * 3_600_000).toISOString().slice(0, 19) + 'Z';
  const made = await createAsk(t.db, gladys, { ...scope, question: 'Build night: ship your first agent', kind: 'one', options: ["I'm in", 'Maybe', "Can't"], closesAt: at, job: 'headcount', minCount: 2 });
  if (!made.saved) throw new Error(JSON.stringify(made));
  return { gladys, sam, maya, scope, number: made.ask.number };
}

it('put me in for build night if Maya is going: read, confirmed, then counted once she is', async () => {
  const w = await world(), claude = await assistant(w.sam, w.scope);
  try {
    const open = await claude.call('list_open_asks');
    expect(open.text).toContain(`@aiclub #${w.number}, a headcount (answer it with answer_ask)`);
    expect(open.text).toContain('Build night: ship your first agent');
    const read = await claude.call('answer_ask', { team: '@aiclub', number: w.number, answer: 'yes', depends: "if maya's going" });
    expect(read.isError).toBe(false);
    expect(read.text).toContain('@aiclub/maya going');
    expect(read.data).toMatchObject({ saved: false, confirmed: false, kinds: ['with_person'] });
    // Nothing counts before the member confirms.
    expect((await myHeadcount(t.db, w.sam, { ...w.scope, number: w.number })).answer).toBeNull();
    const confirmed = await claude.call('confirm_conditions', { team: '@aiclub', number: w.number });
    expect(confirmed.text).toContain('Counted once @aiclub/maya is in.');
    expect(confirmed.data).toMatchObject({ saved: true, counted: 0 });
    await answerAsk(t.db, w.maya, { ...w.scope, number: w.number, choices: ["I'm in"] });
    const status = await claude.call('my_status');
    expect(status.text).toContain('2 counted of the 2 it needs.');
    expect(status.data).toMatchObject({ headcounts: [{ counted: true }] });
  } finally { await claude.close(); }
});

it('a correction through the assistant is stored as one, and maybe and no answer plainly', async () => {
  const w = await world(), claude = await assistant(w.sam, w.scope);
  try {
    await claude.call('answer_ask', { team: '@aiclub', number: w.number, answer: 'yes', depends: 'if at least five come and it is under $20' });
    await claude.call('confirm_conditions', { team: '@aiclub', number: w.number, min_people: 4, drop: ['max_cost'] });
    const { rows: [row] } = await t.db.query<{ conditions: object; corrections: { key: string }[] }>('select conditions,corrections from emba_ask_condition where person_id=$1', [w.sam.personId]);
    expect(row.conditions).toEqual({ min_people: 4 });
    expect(row.corrections.map(each => each.key).sort()).toEqual(['max_cost', 'min_people']);
    expect((await claude.call('answer_ask', { team: '@aiclub', number: w.number, answer: 'maybe' })).isError).toBe(false);
    expect((await myHeadcount(t.db, w.sam, { ...w.scope, number: w.number })).answer).toBe('maybe');
    expect((await claude.call('answer_ask', { team: '@aiclub', number: w.number, answer: 'no', depends: 'x' })).isError).toBe(true);
  } finally { await claude.close(); }
});

it('the organizer\'s assistant never gets a member\'s words or whose condition is whose', async () => {
  const w = await world(), sams = await assistant(w.sam, w.scope);
  try {
    await sams.call('answer_ask', { team: '@aiclub', number: w.number, answer: 'yes', depends: 'only if the pizza is vegan' });
    await sams.call('confirm_conditions', { team: '@aiclub', number: w.number });
  } finally { await sams.close(); }
  const lead = await assistant(w.gladys, w.scope);
  try {
    for (const [name, args] of [['ask_results', { team: '@aiclub', number: w.number }], ['ask_results', { team: '@aiclub' }], ['list_open_asks', {}], ['my_status', {}], ['waiting', {}], ['team_brief', { team: '@aiclub' }]] as const)
      expect((await lead.call(name, args)).isError, name).toBe(false);
    expect(lead.seen.join('\n')).not.toMatch(/vegan|pizza|min_people|with_person|other/);
  } finally { await lead.close(); }
});

it('suggests a session that needs a host', async () => {
  const w = await world(), claude = await assistant(w.maya, w.scope);
  try {
    const at = new Date(Date.now() + 48 * 3_600_000).toISOString().slice(0, 16);
    const made = await claude.call('propose_session', { team: '@aiclub', what: 'Claude Code study hall', at, least: 4 });
    expect(made.isError).toBe(false);
    expect(made.text).toContain('It needs a host until someone offers.');
    const { rows } = await t.db.query<{ needs_host: boolean; min_count: number; job: string }>("select needs_host,min_count,job from emba_ask where question='Claude Code study hall'");
    expect(rows).toEqual([{ needs_host: true, min_count: 4, job: 'headcount' }]);
  } finally { await claude.close(); }
});

// Spec: member-assistant-answers, "Anyone's assistant can ask what is on, counts only".
it('without a sign-in, an official club answers with events, times, counts and join links, and no names', async () => {
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://loopd.test');
  const w = await world();
  expect(await outsideOn(t.db, 'aiclub')).toBeNull();
  await t.db.query('insert into group_official(org_id,loop_id) values($1,$2)', [w.scope.orgId, w.scope.loopId]);
  const startsAt = new Date(Date.now() + 50 * 3_600_000).toISOString().slice(0, 16);
  await createTeamEvent(t.db, w.gladys, { ...w.scope, slug: 'demo-night', name: 'Demo night', startsAt, place: 'Bloomberg 131' });
  await setInterest(t.db, w.maya, { ...w.scope, event: 'demo-night', interested: true });
  await answerAsk(t.db, w.maya, { ...w.scope, number: w.number, choices: ["I'm in"] });
  await confirmConditions(t.db, w.sam, { ...w.scope, number: w.number, conditions: { min_people: 5 } });
  const on = (await outsideOn(t.db, 'aiclub'))!;
  expect(on.events).toEqual([expect.objectContaining({ name: 'Demo night', place: 'Bloomberg 131', going: 1, join: expect.stringMatching(/^https:\/\/loopd\.test\/e\/[0-9a-f]{32}$/) })]);
  expect(on.headcounts).toEqual([expect.objectContaining({ question: 'Build night: ship your first agent', counted: 1, needs: 2, join: expect.stringMatching(/^https:\/\/loopd\.test\/a\//) })]);
  expect(JSON.stringify(on)).not.toMatch(/Maya|Sam|Gladys|maya|sam|min_people/);
  expect(await outsideOn(t.db, 'nobody-here')).toBeNull();
});
