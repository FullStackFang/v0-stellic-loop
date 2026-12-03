// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { createWorkspace } from '@/lib/emba/workspaces';
import { createAsk, answerAsk } from '@/lib/emba/team-asks';
import { addEvent } from '@/lib/emba/team-events';
import { proposeIdea } from '@/lib/emba/team-ideas';
import { saveBrief } from '@/lib/emba/team-read';
import { markPaid, saidSent, setDues } from '@/lib/dues/dues';
import { homeNumbers, membersWant, needsYou, setupSteps, streak, weekNote, type HomeNumbers } from '@/lib/home/home';
import { joinIntent, postIntent } from '@/lib/campus/intents';
import { findCampus } from '@/lib/campus/listings';

// Spec: openspec/changes/organizer-home/specs/organizer-home.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); });

async function person(email: string, name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2100-01-01'), verifiedEmail: email })))!;
}
/** The same person, as their assistant would reach Loopd. */
const viaAssistant = (who: Principal) => authenticate(t.db, 'test', async () => ({ issuer: who.issuer, subject: who.subject, expiresAt: Date.parse('2100-01-01'), clientId: 'assistant' })).then(found => found!);
type Scope = { orgId: string; loopId: string };
const join = async (scope: Scope, who: Principal, role = 'member') => {
  await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2) on conflict do nothing', [scope.orgId, who.personId]);
  await t.db.query('insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,$4)', [scope.orgId, scope.loopId, who.personId, role]);
};
/** Maya leads the 6am Crew: Dev, Noor and Sam are members, Fay follows. Times are in UTC. */
async function world() {
  const maya = await person('maya@cornell.edu', 'Maya Lead');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', maya.subject);
  const group = await createWorkspace(t.db, maya, { name: '6am Crew', description: '', namespace: 'sixam' }), scope = { orgId: group.orgId, loopId: group.loopId };
  await saveBrief(t.db, maya, { ...scope, body: 'We run.', timezone: 'UTC', expectedVersion: 0 });
  const dev = await person('dev@cornell.edu', 'Dev Shah'), noor = await person('noor@cornell.edu', 'Noor Ali'), sam = await person('sam@cornell.edu', 'Sam Okafor'), fay = await person('fay@cornell.edu', 'Fay Follower');
  await join(scope, dev); await join(scope, noor); await join(scope, sam); await join(scope, fay, 'follower');
  return { maya, dev, noor, sam, fay, scope };
}
let tags = 0;
/** An event `days` from now (before now when negative), with these people in on it. */
async function event(scope: Scope, by: Principal, name: string, days: number, people: Principal[]) {
  const added = await addEvent(t.db, by, { ...scope, slug: `event-${++tags}`, name, startsAt: '2099-01-01T06:00' });
  if (!added.saved) throw new Error('event not saved');
  const { rows: [row] } = await t.db.query<{ id: string }>("update emba_team_event set starts_at=clock_timestamp()+$2::int*interval '1 day' where org_id=$1 and slug=$3 returning id", [scope.orgId, days, added.event.slug]);
  for (const who of people) await t.db.query("insert into emba_event_interest(event_id,org_id,loop_id,person_id,route) values($1,$2,$3,$4,'site')", [row.id, scope.orgId, scope.loopId, who.personId]);
  return row.id;
}
/** An event in the calendar week `weeks` before this one (its Wednesday, or an hour ago for this week), with these people in on it. */
async function met(scope: Scope, by: Principal, weeks: number, people: Principal[]) {
  const id = await event(scope, by, `Run ${weeks} back`, 0, people);
  await t.db.query(`update emba_team_event set starts_at=case when $2::int=0 then clock_timestamp()-interval '1 minute' else date_trunc('week',clock_timestamp() at time zone 'UTC') at time zone 'UTC'-$2::int*interval '7 days'+interval '2 days' end where id=$1`, [id, weeks]);
}
const keep = (who: Principal, ...phrases: string[]) => t.db.query('insert into campus_person_interest(person_id,phrase) select $1,unnest($2::text[])', [who.personId, phrases]);
const SPRING = { round: 'Spring 2027', amount: '10', covers: 'term', feeOn: 'member', venmo: 'sixam-crew', manual: true };
const away = async (table: string, run: () => Promise<void>) => {
  await t.db.query(`alter table ${table} rename to ${table}_away`);
  try { await run(); } finally { await t.db.query(`alter table ${table}_away rename to ${table}`); }
};

describe('who', () => {
  it('a member, a follower and an assistant get nothing', async () => {
    const { maya, dev, fay, scope } = await world();
    for (const who of [dev, fay, await viaAssistant(maya)]) {
      expect(await homeNumbers(t.db, who, scope)).toBeNull();
      expect(await needsYou(t.db, who, scope)).toBeNull();
      expect(await membersWant(t.db, who, scope)).toBeNull();
      expect(await setupSteps(t.db, who, scope)).toBeNull();
    }
    expect(await homeNumbers(t.db, maya, scope)).not.toBeNull();
  });
});

describe('the four numbers', () => {
  it('going to the next event counts members only, and says when there is none', async () => {
    const { maya, dev, noor, fay, scope } = await world();
    expect((await homeNumbers(t.db, maya, scope))!.next).toBeNull();
    await event(scope, maya, 'Later run', 5, [dev]);
    await event(scope, maya, 'Tuesday run', 2, [maya, dev, noor, fay]);
    await event(scope, maya, 'Old run', -2, [dev, noor]);
    const next = (await homeNumbers(t.db, maya, scope))!.next!;
    expect(next).toMatchObject({ title: 'Tuesday run', going: 3 });
    expect(next.day).toBe(new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(Date.now() + 2 * 86_400_000));
  });
  it('members, and how many joined in the last 30 days', async () => {
    const { maya, dev, scope } = await world();
    expect((await homeNumbers(t.db, maya, scope))!.members).toEqual({ count: 4, joined: 4 });
    await t.db.query("update emba_membership set joined_at=now()-interval '40 days' where person_id=any($1::uuid[])", [[maya.personId, dev.personId]]);
    expect((await homeNumbers(t.db, maya, scope))!.members).toEqual({ count: 4, joined: 2 });
  });
  it('dues in, left out with no dues and before the dues tables exist', async () => {
    const { maya, dev, noor, scope } = await world();
    expect((await homeNumbers(t.db, maya, scope))!.dues).toBeNull();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await markPaid(t.db, maya, { ...scope, personId: dev.personId, way: 'manual' });
    await saidSent(t.db, noor, scope);
    expect((await homeNumbers(t.db, maya, scope))!.dues).toEqual({ round: 'Spring 2027', total: '$10', paid: 1, of: 4 });
    await away('group_dues', async () => { expect(await homeNumbers(t.db, maya, scope)).toMatchObject({ dues: null, members: { count: 4 } }); });
  });
  it('weeks running: three weeks in a row and none before is 3', async () => {
    const { maya, dev, noor, sam, scope } = await world();
    await met(scope, maya, 1, [dev, noor, sam]); await met(scope, maya, 2, [dev, noor]); await met(scope, maya, 3, [dev, noor]); await met(scope, maya, 5, [dev, noor]);
    expect((await homeNumbers(t.db, maya, scope))!.weeks).toEqual({ running: 3, lastWeek: 3, cameBack: 2 });
    // This week counts once the group has met in it.
    await met(scope, maya, 0, [dev, sam]);
    expect((await homeNumbers(t.db, maya, scope))!.weeks.running).toBe(4);
  });
  it('weeks running: a gap this week and last is 0, and one person is not a meeting', async () => {
    const { maya, dev, noor, fay, scope } = await world();
    await met(scope, maya, 2, [dev, noor]); await met(scope, maya, 3, [dev, noor]);
    // Last week only one member was in, with a follower.
    await met(scope, maya, 1, [dev, fay]);
    expect((await homeNumbers(t.db, maya, scope))!.weeks).toEqual({ running: 0, lastWeek: 0, cameBack: 0 });
  });
  it('the streak is counted from this week or last', () => {
    expect(streak([])).toBe(0);
    expect(streak([0, 1, 2, 4])).toBe(3);
    expect(streak([1, 2, 3])).toBe(3);
    expect(streak([2, 3])).toBe(0);
    expect(streak([0, 2])).toBe(1);
  });
});

describe('needs you', () => {
  it('says nothing needs them when nothing does', async () => {
    const { maya, scope } = await world();
    expect(await needsYou(t.db, maya, scope)).toEqual([]);
  });
  it('a payment a member says they sent', async () => {
    const { maya, noor, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await saidSent(t.db, noor, scope);
    expect((await needsYou(t.db, maya, scope))![0]).toEqual({ kind: 'confirm', count: 1, personId: noor.personId, name: 'Noor Ali', amount: '$10' });
  });
  it('unpaid members, unless one was reminded in the last three days', async () => {
    const { maya, dev, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await markPaid(t.db, maya, { ...scope, personId: maya.personId, way: 'manual' });
    expect(await needsYou(t.db, maya, scope)).toEqual([{ kind: 'remind', count: 3, askedDaysAgo: null }]);
    const remind = (ago: string) => t.db.query(`insert into group_dues_reminder(dues_id,person_id,reminded_at) select id,$1,now()-interval '${ago}' from group_dues on conflict(dues_id,person_id) do update set reminded_at=excluded.reminded_at`, [dev.personId]);
    await remind('1 day');
    expect(await needsYou(t.db, maya, scope)).toEqual([]);
    await remind('6 days');
    expect(await needsYou(t.db, maya, scope)).toEqual([{ kind: 'remind', count: 3, askedDaysAgo: 6 }]);
  });
  it('people asking to join', async () => {
    const { maya, scope } = await world();
    const asker = await person('ola@cornell.edu', 'Ola Asks');
    await t.db.query("insert into emba_group_membership_request(org_id,loop_id,person_id,state) values($1,$2,$3,'pending')", [scope.orgId, scope.loopId, asker.personId]);
    expect(await needsYou(t.db, maya, scope)).toEqual([{ kind: 'join', count: 1 }]);
  });
  it('an idea within seven days that is short of its number, and not one further out', async () => {
    const { maya, dev, scope } = await world();
    const soon = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 16) + 'Z', far = new Date(Date.now() + 12 * 86_400_000).toISOString().slice(0, 16) + 'Z';
    expect((await proposeIdea(t.db, dev, { ...scope, name: 'Far run', needed: 6, startsAt: far })).saved).toBe(true);
    expect(await needsYou(t.db, maya, scope)).toEqual([]);
    expect((await proposeIdea(t.db, dev, { ...scope, name: 'Sunday long run', needed: 6, startsAt: soon })).saved).toBe(true);
    expect(await needsYou(t.db, maya, scope)).toEqual([{ kind: 'short', title: 'Sunday long run', day: expect.stringMatching(/day$/), going: 1, of: 6 }]);
  });
  it('an event within seven days that has fewer in than the group usually gets', async () => {
    const { maya, dev, noor, sam, scope } = await world();
    for (const days of [-3, -10, -17]) await event(scope, maya, `Past ${days}`, days, [maya, dev, noor, sam]);
    await event(scope, maya, 'Thursday run', 2, [dev]);
    expect(await needsYou(t.db, maya, scope)).toEqual([{ kind: 'short', title: 'Thursday run', day: expect.stringMatching(/day$/), going: 1, of: 4 }]);
  });
  it('an ask closing within 48 hours with under half answered', async () => {
    const { maya, dev, noor, scope } = await world();
    const closes = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString().slice(0, 19) + 'Z';
    const later = await createAsk(t.db, maya, { ...scope, question: 'Next term?', kind: 'one', options: ['Yes', 'No'], closesAt: closes(96) });
    const soon = await createAsk(t.db, maya, { ...scope, question: 'Boots or trainers?', kind: 'one', options: ['Boots', 'Trainers'], closesAt: closes(24) });
    if (!later.saved || !soon.saved) throw new Error('ask not saved');
    await answerAsk(t.db, dev, { ...scope, number: soon.ask.number, choices: ['Boots'] });
    expect(await needsYou(t.db, maya, scope)).toEqual([{ kind: 'ask', question: 'Boots or trainers?', answered: 1, expected: 4, path: expect.stringMatching(/^\/a\/[0-9a-f]{32}$/) }]);
    await answerAsk(t.db, noor, { ...scope, number: soon.ask.number, choices: ['Boots'] });
    expect(await needsYou(t.db, maya, scope)).toEqual([]);
  });
  it('all five, in the fixed order, and never more', async () => {
    const { maya, dev, noor, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await saidSent(t.db, noor, scope);
    const asker = await person('ola@cornell.edu', 'Ola Asks');
    await t.db.query("insert into emba_group_membership_request(org_id,loop_id,person_id,state) values($1,$2,$3,'pending')", [scope.orgId, scope.loopId, asker.personId]);
    await proposeIdea(t.db, dev, { ...scope, name: 'Sunday long run', needed: 6, startsAt: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 16) + 'Z' });
    await proposeIdea(t.db, dev, { ...scope, name: 'Monday swim', needed: 5, startsAt: new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 16) + 'Z' });
    for (const question of ['Boots or trainers?', 'Hats?']) await createAsk(t.db, maya, { ...scope, question, kind: 'one', options: ['Yes', 'No'], closesAt: new Date(Date.now() + 24 * 3_600_000).toISOString().slice(0, 19) + 'Z' });
    const needs = (await needsYou(t.db, maya, scope))!;
    expect(needs.map(need => need.kind)).toEqual(['confirm', 'remind', 'join', 'short', 'ask']);
    expect(needs[3]).toMatchObject({ title: 'Sunday long run' });
  });
  it('works before the dues tables exist', async () => {
    const { maya, scope } = await world();
    const asker = await person('ola@cornell.edu', 'Ola Asks');
    await t.db.query("insert into emba_group_membership_request(org_id,loop_id,person_id,state) values($1,$2,$3,'pending')", [scope.orgId, scope.loopId, asker.personId]);
    await away('group_dues', async () => { expect(await needsYou(t.db, maya, scope)).toEqual([{ kind: 'join', count: 1 }]); });
  });
});

describe('what members want', () => {
  it('open ideas with how many are in, most wanted first', async () => {
    const { maya, dev, noor, sam, scope } = await world();
    await proposeIdea(t.db, dev, { ...scope, name: 'Breakfast after', needed: 6 });
    const run = await proposeIdea(t.db, noor, { ...scope, name: 'A Sunday long run', needed: 6 });
    if (!run.saved) throw new Error('idea not saved');
    for (const who of [dev, sam]) await t.db.query("insert into emba_event_interest(event_id,org_id,loop_id,person_id,route) select id,org_id,loop_id,$2,'site' from emba_team_event where org_id=$1 and slug=$3", [scope.orgId, who.personId, run.event.slug]);
    expect(await membersWant(t.db, maya, scope)).toEqual([{ title: 'A Sunday long run', count: 3 }, { title: 'Breakfast after', count: 1 }]);
  });
  it('a phrase two members kept is not shown; a third member shows it with the count 3 and no names', async () => {
    const { maya, dev, noor, sam, fay, scope } = await world();
    await keep(dev, 'trail running'); await keep(noor, 'Trail Running');
    // A follower and someone outside the group do not count.
    await keep(fay, 'trail running'); await keep(await person('out@cornell.edu', 'Otto Outside'), 'trail running');
    expect(await membersWant(t.db, maya, scope)).toEqual([]);
    await keep(sam, 'trail running', 'chess');
    const wants = (await membersWant(t.db, maya, scope))!;
    expect(wants).toEqual([{ title: expect.stringMatching(/^trail running$/i), count: 3 }]);
    expect(JSON.stringify(wants)).not.toMatch(/Dev|Noor|Sam|Shah|Ali|Okafor|[0-9a-f]{8}-[0-9a-f]{4}/);
  });
  it('lists five at most', async () => {
    const { maya, dev, noor, sam, scope } = await world();
    for (const name of ['One', 'Two', 'Three']) await proposeIdea(t.db, dev, { ...scope, name, needed: 6 });
    for (const who of [dev, noor, sam]) await keep(who, 'climbing', 'chess', 'hiking');
    const wants = (await membersWant(t.db, maya, scope))!;
    expect(wants).toHaveLength(5);
    expect(wants.slice(0, 3).map(want => want.count)).toEqual([3, 3, 3]);
  });
  it('counts the group\'s own wants with how many are in, and no names (openspec conditional-intents, D11)', async () => {
    const { maya, dev, noor, scope } = await world(), campus = (await findCampus(t.db, 'cornell'))!;
    const id = (await postIntent(t.db, dev.personId, campus, { title: 'Hill repeats', group: scope })).id;
    await joinIntent(t.db, noor.personId, id);
    await postIntent(t.db, dev.personId, campus, { title: 'Campus-wide swim' });
    const wants = (await membersWant(t.db, maya, scope))!;
    expect(wants).toEqual([{ title: 'Hill repeats', count: 2 }]);
  });
  it('before the kept-phrase table exists, the ideas are still listed', async () => {
    const { maya, dev, scope } = await world();
    await proposeIdea(t.db, dev, { ...scope, name: 'Breakfast after', needed: 6 });
    await away('campus_person_interest', async () => { expect(await membersWant(t.db, maya, scope)).toEqual([{ title: 'Breakfast after', count: 1 }]); });
  });
});

describe('setup steps', () => {
  it('a new group has Claim done and the other four not', async () => {
    const maya = await person('maya@cornell.edu', 'Maya Lead');
    vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', maya.subject);
    const group = await createWorkspace(t.db, maya, { name: '6am Crew', description: '', namespace: 'sixam' });
    expect(await setupSteps(t.db, maya, { orgId: group.orgId, loopId: group.loopId })).toEqual([
      { key: 'claim', done: true }, { key: 'members', done: false }, { key: 'money', done: false }, { key: 'tools', done: false }, { key: 'live', done: false }]);
  });
  it('each step is done from the group\'s own state', async () => {
    const { maya, scope } = await world();
    const done = async () => (await setupSteps(t.db, maya, scope))!.filter(step => step.done).map(step => step.key);
    expect(await done()).toEqual(['claim', 'members']);
    await setDues(t.db, maya, { ...scope, ...SPRING });
    expect(await done()).toEqual(['claim', 'members', 'money']);
    await t.db.query("insert into group_tool(org_id,loop_id,tool,secret,connected_by) values($1,$2,'invite','https://loop.test/join',$3)", [scope.orgId, scope.loopId, maya.personId]);
    expect(await done()).toEqual(['claim', 'members', 'money', 'tools']);
    await t.db.query("insert into emba_group_request_link(org_id,loop_id,token_hash,public_label,join_mode) values($1,$2,$3,'6am Crew','ask_first')", [scope.orgId, scope.loopId, 'a'.repeat(64)]);
    expect(await done()).toEqual(['claim', 'members', 'money', 'tools']);
    await t.db.query("update emba_group_request_link set join_mode='admit' where org_id=$1", [scope.orgId]);
    expect(await done()).toEqual(['claim', 'members', 'money', 'tools', 'live']);
  });
  it('an organizer who did not start the group has Claim done once a club claim of the group\'s is approved', async () => {
    const { maya, dev, scope } = await world();
    await t.db.query("update emba_role set role='organizer' where person_id=$1", [dev.personId]);
    expect((await setupSteps(t.db, dev, scope))![0]).toEqual({ key: 'claim', done: false });
    await t.db.query("insert into campus_club_claim(person_id,club_url,club_name,state,how) values($1,'https://cornell.campusgroups.com/sixam','6am Crew','approved','admin')", [maya.personId]);
    expect((await setupSteps(t.db, dev, scope))![0]).toEqual({ key: 'claim', done: true });
  });
  it('a step whose table is not there yet is left out', async () => {
    const { maya, scope } = await world();
    await away('group_dues', () => away('group_tool', () => away('campus_group_listing', async () => {
      expect((await setupSteps(t.db, maya, scope))!.map(step => step.key)).toEqual(['claim', 'members', 'live']);
    })));
  });
});

describe('the week\'s note', () => {
  const numbers: HomeNumbers = { next: { title: 'Tuesday run', going: 8, day: 'Tuesday', time: '6:00 AM' }, members: { count: 12, joined: 2 }, dues: { round: 'Spring 2027', total: '$90', paid: 9, of: 12 }, weeks: { running: 7, lastWeek: 6, cameBack: 5 } };
  it('is at most four sentences and states only what it was given', () => {
    const note = weekNote({ numbers, needs: [{ kind: 'short', title: 'Sunday long run', day: 'Sunday', going: 4, of: 6 }], wants: [{ title: 'A Sunday long run', count: 5 }, { title: 'Breakfast after', count: 3 }] });
    expect(note.length).toBeGreaterThan(0);
    expect(note.length).toBeLessThanOrEqual(4);
    const text = note.join(' ');
    expect(text).toContain('8 are going to Tuesday run on Tuesday.');
    expect(text).toContain('Sunday long run has 4 of 6');
    expect(text).toContain('A Sunday long run');
    // Every number in the note is one of the numbers it was given.
    for (const found of text.match(/\d+/g) ?? []) expect(['8', '7', '4', '6', '5', '12', '9', '2', '3']).toContain(found);
    expect(text).not.toMatch(/Breakfast/);
  });
  it('for a group with nothing yet, says so and suggests one thing', () => {
    const note = weekNote({ numbers: { next: null, members: { count: 1, joined: 1 }, dues: null, weeks: { running: 0, lastWeek: 0, cameBack: 0 } }, needs: [], wants: [] });
    expect(note).toEqual(['No event is planned.', 'Plan one and see who is in.']);
  });
  it('names no member', () => {
    const note = weekNote({ numbers, needs: [{ kind: 'confirm', count: 1, personId: 'x', name: 'Noor Ali', amount: '$10' }, { kind: 'remind', count: 3, askedDaysAgo: 6 }], wants: [] });
    expect(note.join(' ')).not.toMatch(/Noor/);
    expect(note.join(' ')).toContain('3 have not paid');
  });
});
