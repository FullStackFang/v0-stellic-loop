// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { createWorkspace } from '@/lib/emba/workspaces';
import { enableAccessRequests, setJoinMode } from '@/lib/emba/access-requests';
import { addEvent } from '@/lib/emba/team-events';
import { observeConnector } from '@/lib/emba/connector-log';
import { CAMPUS_TOOLS, createCampusMcpServer } from '@/lib/campus/assistant';
import { keptPhrases, listGroup } from '@/lib/campus/groups-found';
import { findCampus } from '@/lib/campus/listings';
import { addHandListing } from '@/lib/campus/manage';
import { pressTap } from '@/lib/campus/tap';

// Spec: openspec/changes/campus-find-my-groups/specs (find-my-groups, campus-assistant-tools).
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from campus_feed'); vi.unstubAllEnvs(); });

const NOW = new Date('2099-03-03T22:00:00Z');   // Tuesday 5pm in New York
async function person(email: string, name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2100-01-01'), verifiedEmail: email })))!;
}
const viaAssistant = (who: Principal) => ({ ...who, clientId: 'claude' }) as Principal;
type Called = { text: string; data: Record<string, unknown>; meta: Record<string, unknown> | undefined; raw: string };
async function connect(who: Principal) {
  const server = createCampusMcpServer(t.db, viaAssistant(who), { now: () => NOW }), client = new Client({ name: 'claude', version: '1' }), [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b); await client.connect(a);
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<Called> => {
    const result = await client.callTool({ name, arguments: args });
    return { text: (result.content as { text: string }[]).map(item => item.text).join('\n'), data: (result.structuredContent ?? {}) as Record<string, unknown>, meta: result._meta as Record<string, unknown> | undefined,
      raw: JSON.stringify({ content: result.content, structuredContent: result.structuredContent }) };
  };
  return { client, call, close: async () => { await client.close(); await server.close(); } };
}
async function world() {
  const owner = await person('olga@cornell.edu', 'Olga Owner');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', owner.subject);
  const club = async (name: string, namespace: string, about: string, mode: 'admit' | 'ask_first') => {
    const group = await createWorkspace(t.db, owner, { name, description: '', namespace }), scope = { orgId: group.orgId, loopId: group.loopId };
    await enableAccessRequests(t.db, owner, { ...scope, publicLabel: name }); await setJoinMode(t.db, owner, { ...scope, mode });
    await listGroup(t.db, owner, { ...scope, about });
    return scope;
  };
  const climbers = await club('Roosevelt Island Climbers', 'ri-climbers', 'Bouldering on Thursdays', 'admit');
  const consulting = await club('Consulting Club', 'consulting-club', 'Case nights', 'ask_first');
  await addEvent(t.db, owner, { ...climbers, slug: 'thursday-climb', name: 'Thursday climb', startsAt: '2099-03-06T00:00', place: 'The Cliffs LIC' });
  const ana = await person('ana@cornell.edu', 'Ana Alvarez');
  return { owner, ana, climbers, consulting };
}
const memberOf = async (scope: { loopId: string }, who: Principal) => (await t.db.query("select 1 from emba_role where loop_id=$1 and person_id=$2 and revoked_at is null", [scope.loopId, who.personId])).rows.length > 0;
const kept = async (who: Principal) => (await t.db.query('select phrase from campus_person_interest where person_id=$1', [who.personId])).rows.length;

describe('find_groups', () => {
  it('is the sixth tool, and its description tells the assistant how to prepare', async () => {
    const { ana } = await world(), s = await connect(ana);
    try {
      expect([...CAMPUS_TOOLS]).toContain('find_groups');
      const tool = (await s.client.listTools()).tools.find(each => each.name === 'find_groups')!;
      expect(tool.description).toMatch(/calendar and mail/);
      expect(tool.description).toMatch(/otherwise|If you cannot, ask the user/);
      expect(tool.description).toMatch(/Show the user the phrases first and let them take any out/);
      expect(tool.description).toMatch(/Never include message text, a person's name, an email or street address, or any number/);
    } finally { await s.close(); }
  });
  it('refuses anything outside the shape, and matches and keeps nothing', async () => {
    const { ana } = await world(), s = await connect(ana);
    try {
      for (const about of [['x'.repeat(300)], Array.from({ length: 16 }, (_, n) => `p${n}`), ['ana@cornell.edu'], []]) {
        const answer = await s.call('find_groups', { about });
        expect(answer.data).toMatchObject({ saved: false, reason: 'refused' });
        expect(answer.raw).not.toContain('Climbers');
      }
      expect((await t.db.query('select 1 from campus_tap')).rows).toHaveLength(0);
      expect(await kept(ana)).toBe(0);
    } finally { await s.close(); }
  });
  it('returns groups with their next step and joins nobody without the person\'s press', async () => {
    const { ana, climbers, consulting } = await world(), s = await connect(ana);
    try {
      const answer = await s.call('find_groups', { about: ['climbing', 'board games'] });
      const groups = answer.data.groups as { name: string; join: string; link: string; next: unknown }[];
      expect(groups.map(group => [group.name, group.join])).toEqual([['Roosevelt Island Climbers', 'join']]);
      const both = await s.call('find_groups', { about: ['consulting', 'climbing'] });
      expect((both.data.groups as { name: string; join: string }[]).map(group => [group.name, group.join]).sort()).toEqual([['Consulting Club', 'ask'], ['Roosevelt Island Climbers', 'join']]);
      expect(groups[0].next).toEqual({ title: 'Thursday climb', day: 'Thu', time: '7pm', place: 'The Cliffs LIC' });
      expect(answer.text).toContain('/c/tap/');
      expect(answer.raw).not.toMatch(/orgId|loopId|score|Olga/);
      // The card codes travel only in _meta.
      const taps = both.meta?.taps as Record<string, string>, at = (name: string) => taps[(both.data.groups as { name: string }[]).findIndex(group => group.name === name)];
      expect(Object.keys(taps)).toEqual(['0', '1']);
      expect(both.raw).not.toContain(taps['0']);
      expect(await memberOf(climbers, ana)).toBe(false);
      // Calling again, or calling with a made-up code, joins nothing.
      await s.call('find_groups', { about: ['climbing'] });
      expect((await s.call('find_groups', { code: 'x'.repeat(24) })).data).toMatchObject({ saved: false, reason: 'unknown' });
      expect(await memberOf(climbers, ana)).toBe(false);
      // The press admits at once where the group admits on sign-in, and a second press does nothing.
      const joined = await s.call('find_groups', { code: at('Roosevelt Island Climbers') });
      expect(joined.data).toMatchObject({ saved: true, action: 'group_join', outcome: 'joined', group: { name: 'Roosevelt Island Climbers', next: { title: 'Thursday climb' } } });
      expect(await memberOf(climbers, ana)).toBe(true);
      expect((await s.call('find_groups', { code: at('Roosevelt Island Climbers') })).data).toMatchObject({ saved: false, reason: 'used' });
      // A group that asks first gets a request, not a member.
      expect((await s.call('find_groups', { code: at('Consulting Club') })).data).toMatchObject({ saved: true, outcome: 'requested' });
      expect(await memberOf(consulting, ana)).toBe(false);
      expect((await t.db.query("select state from emba_group_membership_request where loop_id=$1 and person_id=$2", [consulting.loopId, ana.personId])).rows).toEqual([{ state: 'pending' }]);
    } finally { await s.close(); }
  });
  it('the link\'s code is for /c/tap only, and joins through it as well', async () => {
    const { ana, climbers } = await world(), s = await connect(ana);
    try {
      const answer = await s.call('find_groups', { about: ['climbing'] }), link = String((answer.data.groups as { link: string }[])[0].link).split('/c/tap/')[1];
      expect((await s.call('find_groups', { code: link })).data).toMatchObject({ saved: false, reason: 'unknown' });
      // Without the person's sign-in the step is not taken.
      expect(await pressTap(t.db, ana.personId, link, 'link', NOW)).toEqual({ done: false, reason: 'unknown' });
      expect(await pressTap(t.db, ana.personId, link, 'link', NOW, ana)).toMatchObject({ done: true, action: 'group_join', outcome: 'joined', href: '/groups/ri-climbers' });
      expect(await memberOf(climbers, ana)).toBe(true);
    } finally { await s.close(); }
  });
  it('says plainly when nothing fits, with the campus page', async () => {
    const { ana } = await world(), s = await connect(ana);
    try {
      const answer = await s.call('find_groups', { about: ['falconry'] });
      expect(answer.text).toMatch(/Nothing at Cornell Tech fits those yet/);
      expect(answer.text).toContain('/c/cornell-tech');
      expect(answer.data).toMatchObject({ groups: [], event: null, wants: [] });
    } finally { await s.close(); }
  });
  it('includes the one event this week that fits', async () => {
    const { ana } = await world(), cornell = (await findCampus(t.db, 'cornell-tech'))!;   // Ana starts in New York
    await addHandListing(t.db, { campusId: cornell.id, title: 'Thursday trivia night', startsAt: '2099-03-06T01:00:00Z', endsAt: null });
    const s = await connect(ana);
    try {
      const answer = await s.call('find_groups', { about: ['Thursday trivia'] });
      expect(answer.data.event).toMatchObject({ title: 'Thursday trivia night' });
    } finally { await s.close(); }
  });
});

describe('keeping', () => {
  it('keeps nothing without Keep; Keep stores the phrases, replacing what was kept', async () => {
    const { ana } = await world(), s = await connect(ana);
    try {
      const first = await s.call('find_groups', { about: ['climbing', 'running'] });
      expect(await kept(ana)).toBe(0);
      const second = await s.call('find_groups', { about: ['consulting'] });
      expect(await kept(ana)).toBe(0);
      expect((await s.call('find_groups', { code: first.meta?.keep as string })).data).toMatchObject({ saved: true, action: 'interest_keep', kept: ['climbing', 'running'] });
      expect(await keptPhrases(t.db, ana.personId)).toEqual(['climbing', 'running']);
      await s.call('find_groups', { code: second.meta?.keep as string });
      expect(await keptPhrases(t.db, ana.personId)).toEqual(['consulting']);
    } finally { await s.close(); }
  });
  it('writes the tool\'s name to the request log, never its arguments', async () => {
    const { ana } = await world();
    const request = new Request('https://loop.test/api/mcp/campus', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'find_groups', arguments: { about: ['secret climbing gym'] } } }) });
    await observeConnector(t.db, viaAssistant(ana), request, CAMPUS_TOOLS);
    const { rows } = await t.db.query('select * from emba_connector_call');
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).toContain('find_groups');
    expect(JSON.stringify(rows)).not.toContain('secret');
  });
});

describe('free', () => {
  it('works on the free plan; the other five say what Ink+ adds and do nothing', async () => {
    const { ana } = await world(), cornell = (await findCampus(t.db, 'cornell'))!;
    const listing = (await addHandListing(t.db, { campusId: cornell.id, title: 'Blitz night', startsAt: '2099-03-04T00:00:00Z', endsAt: null })).id;
    const s = await connect(ana);
    try {
      expect(((await s.call('find_groups', { about: ['climbing'] })).data.groups as unknown[]).length).toBe(1);
      for (const [name, args] of [['find', {}], ['whos_in', { event: listing }], ['interested', { event: listing }], ['join', { event: listing }], ['close_loop', { event: listing }]] as const) {
        const answer = await s.call(name, args);
        expect(answer.data, name).toMatchObject({ reason: 'ink_plus' });
        expect(answer.text, name).toMatch(/comes with Ink\+/);
        expect(answer.text, name).toContain('/c/ink');
      }
      expect((await t.db.query('select 1 from campus_interest')).rows).toHaveLength(0);
      expect((await t.db.query("select 1 from campus_tap where action in ('join','close')")).rows).toHaveLength(0);
    } finally { await s.close(); }
  });
  it('needs a school email', async () => {
    await world();
    const gus = await person('gus@gmail.com', 'Gus'), s = await connect(gus);
    try {
      const answer = await s.call('find_groups', { about: ['climbing'] });
      expect(answer.data).toMatchObject({ reason: 'school_email_needed' });
      expect(answer.raw).not.toContain('Climbers');
    } finally { await s.close(); }
  });
});
