// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { createCampusMcpServer } from '@/lib/campus/assistant';
import { findCampus } from '@/lib/campus/listings';
import { addPlan, answerPlan, joinIntent, postIntent } from '@/lib/campus/intents';
import { pressTap } from '@/lib/campus/tap';

// Spec: openspec/changes/conditional-intents/specs/campus-assistant-tools; design D12.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); });

const NOW = new Date('2099-03-03T22:00:00Z');   // Tuesday 5pm in New York
async function person(email: string, name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2100-01-01'), verifiedEmail: email })))!;
}
type Called = { text: string; data: Record<string, unknown>; meta: Record<string, unknown> | undefined };
async function connect(who: Principal) {
  const server = createCampusMcpServer(t.db, { ...who, clientId: 'claude' } as Principal, { now: () => NOW }), client = new Client({ name: 'claude', version: '1' }), [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b); await client.connect(a);
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<Called> => {
    const result = await client.callTool({ name, arguments: args });
    return { text: (result.content as { text: string }[]).map(item => item.text).join('\n'), data: (result.structuredContent ?? {}) as Record<string, unknown>, meta: result._meta as Record<string, unknown> | undefined };
  };
  return { client, call, close: async () => { await client.close(); await server.close(); } };
}
const wantsOf = async (who: Principal) => (await t.db.query<{ title: string; min: number; via: string }>(`select i.title,m.min_people as min,m.via from campus_intent_member m join campus_intent i on i.id=m.intent_id
  where m.person_id=$1 and m.left_at is null order by i.title`, [who.personId])).rows;
const cornell = async () => (await findCampus(t.db, 'cornell'))!;

describe('the tool list', () => {
  it('is the eight, and none of them answers a plan', async () => {
    const ana = await person('ana@cornell.edu', 'Ana Alvarez'), c = await connect(ana);
    const { tools } = await c.client.listTools();
    expect(tools.map(tool => tool.name).sort()).toEqual(['close_loop', 'find', 'find_groups', 'interested', 'join', 'my_wants', 'want', 'whos_in']);
    for (const tool of tools) expect(Object.keys((tool.inputSchema as { properties?: object }).properties ?? {})).not.toContain('answer');
    await c.close();
  });
});

describe('want', () => {
  it('posts nothing; the press posts it with the terms read, set through an assistant', async () => {
    const ana = await person('ana@cornell.edu', 'Ana Alvarez'), c = await connect(ana);
    const said = await c.call('want', { line: 'pickup basketball, if at least 6 come' });
    expect(said.data).toMatchObject({ pending: true, read: { minPeople: 6 } });
    expect(said.text).toMatch(/Nothing is posted yet/);
    expect(await wantsOf(ana)).toEqual([]);
    const pressed = await c.call('want', { code: said.meta!.tap as string });
    expect(pressed.data).toMatchObject({ saved: true, action: 'want_post' });
    expect(await wantsOf(ana)).toEqual([expect.objectContaining({ min: 6, via: 'assistant' })]);
    expect((await c.call('want', { code: said.meta!.tap as string })).data).toMatchObject({ saved: false, reason: 'used' });
    await c.close();
  });
  it('offers a close want with I\'m in, and still allows a new one', async () => {
    const [ana, ben] = [await person('ana@cornell.edu', 'Ana Alvarez'), await person('ben@cornell.edu', 'Ben Brown')];
    const run = (await postIntent(t.db, ben.personId, await cornell(), { title: 'Run the island', tags: ['running'] }, NOW)).id;
    const c = await connect(ana), said = await c.call('want', { line: 'jogging by the river', fewest: 3, most: 5 });
    expect(said.data).toMatchObject({ close: { title: 'Run the island', count: 1 } });
    expect(said.meta).toHaveProperty('join');
    expect(said.meta).toHaveProperty('tap');
    await c.call('want', { code: said.meta!.join as string });
    const { rows: [row] } = await t.db.query<{ min: number; max: number }>('select min_people as min,max_cents as max from campus_intent_member where intent_id=$1 and person_id=$2', [run, ana.personId]);
    expect(row).toEqual({ min: 3, max: 500 });
    await c.close();
  });
  it('a press only works for the person it was made for, and runs out after ten minutes', async () => {
    const [ana, ben] = [await person('ana@cornell.edu', 'Ana Alvarez'), await person('ben@cornell.edu', 'Ben Brown')];
    const c = await connect(ana), said = await c.call('want', { line: 'board games' }), link = (said.data.link as string).split('/c/tap/')[1];
    expect(await pressTap(t.db, ben.personId, link, 'link', NOW)).toMatchObject({ done: false, reason: 'not_yours' });
    expect(await pressTap(t.db, ana.personId, link, 'link', new Date(NOW.getTime() + 11 * 60000))).toMatchObject({ done: false, reason: 'expired' });
    expect(await pressTap(t.db, ana.personId, link, 'link', NOW)).toMatchObject({ done: true, action: 'want_post' });
    await c.close();
  });
});

describe('my_wants', () => {
  it('lists the wants, the person\'s own terms and where they stand, never anyone else\'s terms', async () => {
    const people = await Promise.all(['ana', 'ben', 'cy'].map(name => person(`${name}@cornell.edu`, `${name} X`)));
    const [ana, ben, cy] = people;
    const run = (await postIntent(t.db, ana.personId, await cornell(), { title: 'Run the island', conditions: { minPeople: 3, maxCents: 500 } }, NOW)).id;
    await joinIntent(t.db, ben.personId, run, { minPeople: 7 }, 'typed', NOW);
    await joinIntent(t.db, cy.personId, run, {}, 'typed', NOW);
    const plan = (await addPlan(t.db, ana.personId, run, { starts: '2099-03-04T18:00', place: 'Southpoint Park' }, NOW)).id;
    await answerPlan(t.db, cy.personId, plan, 'can', NOW);
    const c = await connect(ana), mine = await c.call('my_wants');
    expect(mine.text).toMatch(/Run the island/);
    expect(mine.text).toMatch(/at least 3/);
    expect(mine.text).toMatch(/up to \$5/);
    expect(mine.text).toMatch(/Southpoint Park/);
    expect(mine.text).not.toMatch(/\b7\b/);
    expect(JSON.stringify(mine.data)).not.toMatch(/"minPeople":7|ben/i);
    await c.close();
  });
  it('says so when the person is in none', async () => {
    const c = await connect(await person('ana@cornell.edu', 'Ana Alvarez'));
    expect((await c.call('my_wants')).text).toMatch(/in no wants/);
    await c.close();
  });
});
