// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { createWorkspace } from '@/lib/emba/workspaces';
import { enableAccessRequests, setJoinMode } from '@/lib/emba/access-requests';
import { addEvent } from '@/lib/emba/team-events';
import { bestEvent, findReady, groupListing, groupsFound, groupWords, listGroup, readPhrases, unlistGroup, wantsFound } from '@/lib/campus/groups-found';
import { findCampus } from '@/lib/campus/listings';
import type { Findable } from '@/lib/campus/search';

// Spec: openspec/changes/campus-find-my-groups/specs/find-my-groups.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); });

const NOW = new Date('2099-03-01T15:00:00Z');
async function person(email: string, name = 'P') {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2100-01-01'), verifiedEmail: email })))!;
}
const join = async (scope: { orgId: string; loopId: string }, who: Principal, role = 'member') => {
  await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2) on conflict do nothing', [scope.orgId, who.personId]);
  await t.db.query('insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,$4)', [scope.orgId, scope.loopId, who.personId, role]);
};
async function world() {
  const owner = await person('owner@cornell.edu', 'Olga Owner');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', owner.subject);
  const club = async (name: string, namespace: string, mode: 'admit' | 'ask_first' | null = 'admit') => {
    const group = await createWorkspace(t.db, owner, { name, description: '', namespace }), scope = { orgId: group.orgId, loopId: group.loopId };
    if (mode) { await enableAccessRequests(t.db, owner, { ...scope, publicLabel: name }); await setJoinMode(t.db, owner, { ...scope, mode }); }
    return scope;
  };
  const ana = await person('ana@cornell.edu', 'Ana Alvarez');
  return { owner, ana, club };
}
const cornell = async () => (await findCampus(t.db, 'cornell'))!;

it('the migration is there in the test database', async () => { expect(await findReady(t.db)).toBe(true); });

describe('the input shape', () => {
  it('takes 1 to 15 short phrases of letters, digits and spaces', () => {
    expect(readPhrases(['climbing', ' board  games ', 'Climbing'])).toEqual(['climbing', 'board games']);
    expect(readPhrases([])).toBeNull();
    expect(readPhrases(Array.from({ length: 16 }, (_, n) => `p${n}`))).toBeNull();
    expect(readPhrases(['x'.repeat(41)])).toBeNull();
    expect(readPhrases(['x'.repeat(300)])).toBeNull();
    expect(readPhrases(['ana@cornell.edu'])).toBeNull();
    expect(readPhrases(['   '])).toBeNull();
    expect(readPhrases('climbing')).toBeNull();
  });
});

describe('listing a group', () => {
  it('lets an owner or organizer list and unlist on their own campus, and the line gives words', async () => {
    const { owner, ana, club } = await world(), climbers = await club('Roosevelt Island Climbers', 'ri-climbers');
    await listGroup(t.db, owner, { ...climbers, about: 'Bouldering on Thursdays' });
    expect(await groupListing(t.db, climbers)).toEqual({ campus: 'Cornell', about: 'Bouldering on Thursdays' });
    const { rows: [row] } = await t.db.query<{ words: string[] }>('select words from campus_group_listing');
    expect(row.words).toEqual(expect.arrayContaining(['bouldering', 'climb']));
    await join(climbers, ana, 'organizer');
    await listGroup(t.db, ana, { ...climbers, about: 'Climbing, mostly bouldering' });
    expect((await groupListing(t.db, climbers))?.about).toBe('Climbing, mostly bouldering');
    await unlistGroup(t.db, ana, climbers);
    expect(await groupListing(t.db, climbers)).toBeNull();
  });
  it('refuses a member, an assistant and someone with no campus', async () => {
    const { owner, ana, club } = await world(), climbers = await club('Climbers', 'climbers');
    await join(climbers, ana);
    await expect(listGroup(t.db, ana, { ...climbers, about: 'Climbing' })).rejects.toThrow('Only an owner or organizer');
    await expect(listGroup(t.db, { ...owner, clientId: 'some-assistant' }, { ...climbers, about: 'Climbing' })).rejects.toThrow('Only an owner or organizer');
    const gmail = await person('someone@gmail.com');
    await join(climbers, gmail, 'organizer');
    await expect(listGroup(t.db, gmail, { ...climbers, about: 'Climbing' })).rejects.toThrow('school email');
    expect(await groupListing(t.db, climbers)).toBeNull();
  });
  it('groupWords reads the same-word rows', () => {
    expect(groupWords('Island Run Crew', 'Saturday mornings')).toEqual(expect.arrayContaining(['run', 'exercise']));
  });
});

describe('groupsFound', () => {
  it('returns only listed groups on the person\'s own campus that fit a phrase', async () => {
    const { owner, ana, club } = await world(), campus = await cornell();
    const climbers = await club('Roosevelt Island Climbers', 'ri-climbers'); await club('Hidden Climbing Society', 'hidden-climbing');
    expect((await groupsFound(t.db, ana.personId, campus, ['climbing'], NOW)).groups).toEqual([]);
    await listGroup(t.db, owner, { ...climbers, about: 'Bouldering on Thursdays' });
    const found = await groupsFound(t.db, ana.personId, campus, ['climbing'], NOW);
    expect(found.groups.map(group => group.name)).toEqual(['Roosevelt Island Climbers']);
    // Another campus sees nothing.
    expect((await groupsFound(t.db, ana.personId, (await findCampus(t.db, 'columbia'))!, ['climbing'], NOW)).groups).toEqual([]);
    expect((await groupsFound(t.db, ana.personId, campus, ['falconry'], NOW))).toEqual({ groups: [], unmatched: ['falconry'] });
  });
  it('names known members, never strangers, counts members, and gives the next event and the join step', async () => {
    const { owner, ana, club } = await world(), campus = await cornell();
    const climbers = await club('Roosevelt Island Climbers', 'ri-climbers'), chess = await club('Chess Club', 'chess-club'), run = await club('Island Run Crew', 'run-crew', 'ask_first');
    for (const [scope, about] of [[climbers, 'Bouldering on Thursdays'], [chess, 'Blitz on Fridays'], [run, 'Running on Saturdays']] as const) await listGroup(t.db, owner, { ...scope, about });
    const dev = await person('dev@cornell.edu', 'Dev Patel'), noor = await person('noor@cornell.edu', 'Noor Haddad'), sam = await person('sam@cornell.edu', 'Sam Stranger');
    // Ana knows Dev and Noor from a group of their own, which the owner of the clubs is not in.
    const { rows: [studio] } = await t.db.query<{ id: string }>("insert into emba_organization(name) values('Studio 4') returning id");
    for (const who of [ana, dev, noor]) await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2)', [studio.id, who.personId]);
    for (const who of [dev, noor, sam]) await join(climbers, who);
    await join(chess, dev);
    // The team's clock is UTC: this is Thursday 7pm at Cornell.
    await addEvent(t.db, owner, { ...climbers, slug: 'thursday-climb', name: 'Thursday climb', startsAt: '2099-03-06T00:00', place: 'The Cliffs LIC' });
    const { groups } = await groupsFound(t.db, ana.personId, campus, ['climbing', 'running'], NOW);
    expect(groups.map(group => group.name)).toEqual(['Roosevelt Island Climbers', 'Island Run Crew']);
    const [climb, crew] = groups;
    expect(climb).toMatchObject({ members: 4, join: 'join', next: { title: 'Thursday climb', day: 'Thu', time: '7pm', place: 'The Cliffs LIC' } });
    expect([...climb.known].sort()).toEqual(['Dev', 'Noor']);
    expect(JSON.stringify(groups)).not.toMatch(/Sam|Olga/);
    expect(crew).toMatchObject({ join: 'ask', known: [], next: null });
    // Friends in the chess group do not bring it in without a fit.
    expect(groups.some(group => group.name === 'Chess Club')).toBe(false);
  });
  it('says when the person is already in, and leaves out a group nobody can join', async () => {
    const { owner, ana, club } = await world(), campus = await cornell();
    const run = await club('Island Run Crew', 'run-crew'), closed = await club('Closed Runners', 'closed-runners', null);
    await listGroup(t.db, owner, { ...run, about: 'Running' }); await listGroup(t.db, owner, { ...closed, about: 'Running' });
    await join(run, ana);
    expect((await groupsFound(t.db, ana.personId, campus, ['running'], NOW)).groups.map(group => [group.name, group.join])).toEqual([['Island Run Crew', 'in']]);
  });
  it('returns at most six', async () => {
    const { owner, ana, club } = await world(), campus = await cornell();
    for (let n = 0; n < 8; n++) await listGroup(t.db, owner, { ...await club(`Run Crew ${n}`, `run-crew-${n}`), about: 'Running' });
    expect((await groupsFound(t.db, ana.personId, campus, ['running'], NOW)).groups).toHaveLength(6);
  });
});

describe('the event row', () => {
  const item = (id: string, title: string, words: string[] = []): Findable => ({ id, title, host: null, place: null, source: null, words, pull: 0 });
  it('picks the event that fits best, and none when nothing fits', () => {
    const items = [item('a', 'Chess blitz'), item('b', 'Thursday trivia night', ['game']), item('c', 'Trivia at the Graduate')];
    expect(bestEvent(items, ['Thursday trivia'])?.id).toBe('b');
    expect(bestEvent(items, ['falconry'])).toBeNull();
  });
});

describe('wants', () => {
  it('returns nothing, and no error, before intents exist', async () => {
    expect(await wantsFound(t.db, (await cornell()).id, ['product design'])).toEqual([]);
  });
  it('returns up to two open intents that fit what no group fitted, with how many want each', async () => {
    const campus = await cornell(), [a, b, c] = [await makePerson(t.db), await makePerson(t.db), await makePerson(t.db)];
    await t.db.query('create table campus_intent(id uuid primary key default gen_random_uuid(),campus_id uuid not null,title text not null,words text[],closed_at timestamptz)');
    await t.db.query('create table campus_intent_member(intent_id uuid not null,person_id uuid not null)');
    try {
      const { rows: [design] } = await t.db.query<{ id: string }>("insert into campus_intent(campus_id,title,words) values($1,'Product design crit','{design}') returning id", [campus.id]);
      await t.db.query("insert into campus_intent(campus_id,title,words,closed_at) values($1,'Design jam','{design}',now())", [campus.id]);
      for (const who of [a, b, c]) await t.db.query('insert into campus_intent_member(intent_id,person_id) values($1,$2)', [design.id, who.id]);
      expect(await wantsFound(t.db, campus.id, ['product design'])).toEqual([{ title: 'Product design crit', count: 3 }]);
      expect(await wantsFound(t.db, campus.id, [])).toEqual([]);
    } finally { await t.db.query('drop table campus_intent_member'); await t.db.query('drop table campus_intent'); }
  });
});
