// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { CampusError } from '@/lib/campus/errors';
import { findCampus } from '@/lib/campus/listings';
import { addPlan, answerPlan, cancelIntentPlan, closeIntentFor, intentPage, intentsOn, joinIntent, lapsePlans, leaveIntent, postIntent, setConditions, stayOnPlan } from '@/lib/campus/intents';
import { act, allowed, myActs, type Facts, type Limits } from '@/lib/campus/agent-acts';
import { postPlan } from '@/lib/campus/plans';
import { authenticate } from '@/lib/emba/access';
import { createWorkspace } from '@/lib/emba/workspaces';

// Spec: openspec/changes/conditional-intents/specs/conditional-intents and agent-limits.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); });

const NOW = new Date('2026-11-17T17:00:00Z'); // noon on Tuesday in New York
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60000);
const cornell = async () => (await findCampus(t.db, 'cornell'))!;
const person = async (name: string) => (await makePerson(t.db, name)).id;
async function principal(email: string) {
  const row = await makePerson(t.db, 'Owner');
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2100-01-01'), verifiedEmail: email })))!;
}
const WED = { starts: '2026-11-18T18:00', place: 'Southpoint Park' };
const want = async (by: string, over: Partial<Parameters<typeof postIntent>[3]> = {}) => (await postIntent(t.db, by, await cornell(), { title: 'Run the island', tags: ['running'], ...over }, NOW)).id;
const page = async (id: string, viewer: string | null, at = NOW) => (await intentPage(t.db, id, viewer, at))!;
const going = async (planId: string) => (await t.db.query<{ id: string }>('select m.person_id as id from campus_outing_member m join campus_intent_plan ip on ip.outing_id=m.outing_id where ip.id=$1 order by m.person_id', [planId])).rows.map(row => row.id).sort();
const refused = (work: Promise<unknown>) => expect(work).rejects.toBeInstanceOf(CampusError);

describe('posting a want', () => {
  it('has the poster in it and names nobody as its poster', async () => {
    const a = await person('Ana'), id = await want(a);
    const view = await page(id, a);
    expect(view).toMatchObject({ title: 'Run the island', tags: ['running'], count: 1, mine: true, terms: { minPeople: 2, maxCents: null } });
    expect(JSON.stringify(view)).not.toContain(a);
    expect(JSON.stringify(await intentsOn(t.db, (await cornell()).id, a, NOW))).not.toContain(a);
    expect(Object.keys(view)).not.toContain('arm');
  });
  it('refuses an empty line', async () => {
    await refused(postIntent(t.db, await person('Ana'), await cornell(), { title: '   ' }, NOW));
  });
  it('allows ten open wants a person posted, not eleven', async () => {
    const a = await person('Ana');
    for (let n = 0; n < 10; n++) await want(a, { title: `Want ${n}` });
    await refused(want(a, { title: 'One more' }));
  });
  it('makes the want and its first plan together when the line had everything', async () => {
    const a = await person('Ana'), made = await postIntent(t.db, a, await cornell(), { title: 'Run the island', plan: WED }, NOW);
    expect(made.planId).toBeTruthy();
    expect((await page(made.id, a)).plans).toHaveLength(1);
  });
});

describe('joining, conditions and leaving', () => {
  it('joins with conditions, or with 2 and no limit when nothing is said', async () => {
    const [a, b, c] = [await person('Ana'), await person('Ben'), await person('Cy')], id = await want(a);
    await joinIntent(t.db, b, id, { minPeople: 5, maxCents: 2000 }, 'typed', NOW);
    await joinIntent(t.db, c, id, {}, 'typed', NOW);
    expect((await page(id, b)).terms).toEqual({ minPeople: 5, maxCents: 2000 });
    expect((await page(id, c)).terms).toEqual({ minPeople: 2, maxCents: null });
    // Others see only the count.
    const seen = await page(id, a);
    expect(seen.count).toBe(3);
    expect(JSON.stringify(seen)).not.toContain('2000');
  });
  it('refuses a number out of range', async () => {
    const id = await want(await person('Ana'));
    await refused(joinIntent(t.db, await person('Ben'), id, { minPeople: 1 }, 'typed', NOW));
    await refused(joinIntent(t.db, await person('Cy'), id, { minPeople: 51 }, 'typed', NOW));
  });
  it('changing a number settles every plan ahead again', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a, { conditions: { minPeople: 3 } });
    await joinIntent(t.db, b, id, {}, 'typed', NOW);
    const plan = (await addPlan(t.db, b, id, WED, NOW)).id;
    await answerPlan(t.db, a, plan, 'can', later(1));
    expect(await going(plan)).toEqual([]);
    await setConditions(t.db, a, id, { minPeople: 2 }, 'typed', later(2));
    expect(await going(plan)).toEqual([a, b].sort());
  });
  it('leaving takes a person off every plan ahead; the last one out closes the want', async () => {
    const [a, b, c] = [await person('Ana'), await person('Ben'), await person('Cy')], id = await want(a);
    await joinIntent(t.db, b, id, {}, 'typed', NOW); await joinIntent(t.db, c, id, {}, 'typed', NOW);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', later(1));
    expect(await going(plan)).toEqual([a, b].sort());
    await leaveIntent(t.db, b, id, later(2));
    expect(await going(plan)).toEqual([a]);
    await leaveIntent(t.db, a, id, later(3)); await leaveIntent(t.db, c, id, later(4));
    expect(await intentsOn(t.db, (await cornell()).id, null, later(5))).toEqual([]);
  });
});

describe('the close want', () => {
  it('offers the want that shares an activity, with the most people in', async () => {
    const [a, b, me] = [await person('Ana'), await person('Ben'), await person('Me')], campus = await cornell();
    const run = await want(a, { title: 'Run the island', tags: ['running'] });
    await joinIntent(t.db, b, run, {}, 'typed', NOW);
    await want(a, { title: 'Morning jog', tags: [] });
    expect((await closeIntentFor(t.db, campus.id, me, 'jogging along the river'))?.id).toBe(run);
    expect(await closeIntentFor(t.db, campus.id, me, 'learn to knit')).toBeNull();
  });
});

describe('plans on a want', () => {
  it('needs a day, a time and a place, within 14 days, and the adder in the want', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await refused(addPlan(t.db, a, id, { starts: '2026-11-18T18:00', place: '' }, NOW));
    await refused(addPlan(t.db, a, id, { starts: '', place: 'Southpoint Park' }, NOW));
    await refused(addPlan(t.db, a, id, { starts: '2026-12-10T18:00', place: 'Southpoint Park' }, NOW));
    await refused(addPlan(t.db, b, id, WED, NOW));
  });
  it('names nobody as its adder on the page, and counts the adder as I can', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await joinIntent(t.db, b, id, {}, 'typed', NOW);
    await addPlan(t.db, b, id, { ...WED, costCents: 800 }, NOW);
    const view = await page(id, a);
    expect(view.plans[0]).toMatchObject({ place: 'Southpoint Park', cost: '$8', going: 0, standing: { kind: 'unanswered' } });
    expect(JSON.stringify(view)).not.toContain(b);
    expect((await page(id, b)).plans[0].standing).toEqual({ kind: 'waiting', more: 1 });
    const { rows: [listing] } = await t.db.query<{ postedBy: string | null }>('select posted_by as "postedBy" from campus_listing where id=$1', [view.plans[0].listingId]);
    expect(listing.postedBy).toBeNull();
  });
  it('shares the limit of three plans ahead with posted plans', async () => {
    const a = await person('Ana'), id = await want(a), campus = await cornell();
    await postPlan(t.db, a, campus, { title: 'Chess', starts: '2026-11-19T18:00', place: 'Willard Straight' }, NOW);
    await addPlan(t.db, a, id, WED, NOW);
    await addPlan(t.db, a, id, { ...WED, starts: '2026-11-20T18:00' }, NOW);
    await refused(addPlan(t.db, a, id, { ...WED, starts: '2026-11-21T18:00' }, NOW));
  });
  it('can be cancelled by its adder and the admin, not by others', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await joinIntent(t.db, b, id, {}, 'typed', NOW);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await refused(cancelIntentPlan(t.db, { personId: b }, plan, NOW));
    await cancelIntentPlan(t.db, { personId: b, admin: true }, plan, NOW);
    expect((await page(id, a)).plans).toEqual([]);
  });
  it('asks everyone else in the want once, and not a late joiner', async () => {
    const [a, b, late] = [await person('Ana'), await person('Ben'), await person('Late')], id = await want(a);
    await joinIntent(t.db, b, id, {}, 'typed', NOW);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await joinIntent(t.db, late, id, {}, 'typed', later(1));
    const { rows } = await t.db.query<{ id: string }>("select person_id as id from campus_intent_mail where plan_id=$1 and kind='asked'", [plan]);
    expect(rows.map(row => row.id)).toEqual([b]);
    expect((await page(id, late, later(2))).plans[0].standing).toEqual({ kind: 'unanswered' });
  });
});

describe('going only when the conditions hold', () => {
  async function five(min = 5) {
    const people = [];
    for (const name of ['A', 'B', 'C', 'D', 'E']) people.push(await person(name));
    const id = await want(people[0], { conditions: { minPeople: min } });
    for (const p of people.slice(1)) await joinIntent(t.db, p, id, { minPeople: min }, 'typed', NOW);
    const plan = (await addPlan(t.db, people[0], id, WED, NOW)).id;
    return { id, plan, people };
  }
  it('five who each want five: none going at four, all five at five', async () => {
    const { plan, people } = await five();
    for (const p of people.slice(1, 4)) await answerPlan(t.db, p, plan, 'can', later(1));
    expect(await going(plan)).toEqual([]);
    await answerPlan(t.db, people[4], plan, 'can', later(2));
    expect(await going(plan)).toEqual([...people].sort());
  });
  it('says how many more it takes for a waiting person', async () => {
    const { id, plan, people } = await five();
    await answerPlan(t.db, people[1], plan, 'can', later(1));
    await answerPlan(t.db, people[2], plan, 'can', later(1));
    expect((await page(id, people[1], later(2))).plans[0].standing).toEqual({ kind: 'waiting', more: 2 });
  });
  it('too dear: not going and not counted for anyone', async () => {
    const [a, b, c] = [await person('Ana'), await person('Ben'), await person('Cy')], id = await want(a, { conditions: { minPeople: 3 } });
    await joinIntent(t.db, b, id, { minPeople: 3 }, 'typed', NOW);
    await joinIntent(t.db, c, id, { maxCents: 2000 }, 'typed', NOW);
    const plan = (await addPlan(t.db, a, id, { ...WED, costCents: 2500 }, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', later(1)); await answerPlan(t.db, c, plan, 'can', later(1));
    expect(await going(plan)).toEqual([]);
    expect((await page(id, c, later(2))).plans[0].standing).toEqual({ kind: 'too_dear', said: 2000 });
  });
  it('going is kept when one of five drops; the others are asked Stay or Drop out once', async () => {
    const { id, plan, people } = await five();
    for (const p of people.slice(1)) await answerPlan(t.db, p, plan, 'can', later(1));
    await answerPlan(t.db, people[4], plan, 'cant', later(2));
    expect(await going(plan)).toEqual(people.slice(0, 4).sort());
    const mine = await page(id, people[1], later(3));
    expect(mine.plans[0]).toMatchObject({ going: 4, on: true, standing: { kind: 'fewer', going: 4, said: 5 } });
    await stayOnPlan(t.db, people[1], plan, later(4));
    expect((await page(id, people[1], later(5))).plans[0].standing).toEqual({ kind: 'going' });
    // Drop out is "Can't".
    await answerPlan(t.db, people[2], plan, 'cant', later(6));
    expect(await going(plan)).not.toContain(people[2]);
  });
  it('a waiting person fills a freed spot', async () => {
    const [a, b, c] = [await person('Ana'), await person('Ben'), await person('Cy')], id = await want(a);
    await joinIntent(t.db, b, id, {}, 'typed', NOW); await joinIntent(t.db, c, id, { minPeople: 3 }, 'typed', NOW);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', later(1));
    expect(await going(plan)).toEqual([a, b].sort());
    await answerPlan(t.db, c, plan, 'can', later(2));
    expect(await going(plan)).toEqual([a, b, c].sort());
  });
  it('a plan not on at its start is lapsed and says so', async () => {
    const a = await person('Ana'), id = await want(a), plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    const after = new Date('2026-11-18T23:30:00Z');
    expect(await lapsePlans(t.db, after)).toBe(1);
    expect((await page(id, a, after)).plans[0]).toMatchObject({ id: plan, on: false, lapsed: true });
  });
  it('refuses an answer after the start, and from someone not in the want', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a), plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await refused(answerPlan(t.db, b, plan, 'can', later(1)));
    await joinIntent(t.db, b, id, {}, 'typed', later(1));
    await refused(answerPlan(t.db, b, plan, 'can', new Date('2026-11-18T23:30:00Z')));
  });
});

describe('wants inside a group', () => {
  it('are seen only by its members', async () => {
    const owner = await principal('owner@cornell.edu');
    vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', owner.subject);
    const club = await createWorkspace(t.db, owner, { name: 'Run club', description: '', namespace: 'runclub' }), scope = { orgId: club.orgId, loopId: club.loopId };
    const [a, outsider] = [await person('Ana'), await person('Out')];
    await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2)', [scope.orgId, a]);
    await t.db.query("insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,'member')", [scope.orgId, scope.loopId, a]);
    await refused(postIntent(t.db, outsider, await cornell(), { title: 'Club run', group: scope }, NOW));
    const id = (await postIntent(t.db, a, await cornell(), { title: 'Club run', group: scope }, NOW)).id;
    expect((await intentsOn(t.db, (await cornell()).id, a, NOW)).map(row => row.id)).toContain(id);
    expect((await intentsOn(t.db, (await cornell()).id, outsider, NOW)).map(row => row.id)).not.toContain(id);
    expect(await intentPage(t.db, id, outsider, NOW)).toBeNull();
  });
});

describe('limits and the log', () => {
  const L: Limits = { in: true, minPeople: 5, maxCents: 2000, arm: 'threshold' };
  const F: Facts = { answer: 'can', cost: 1000, count: 5, sent: false };
  it('allows each kind inside the limits and refuses outside them', () => {
    expect(allowed('confirm', L, F)).toEqual({ ok: true });
    expect(allowed('confirm', L, { ...F, count: 4 })).toMatchObject({ ok: false });
    expect(allowed('confirm', L, { ...F, cost: 2500 })).toMatchObject({ ok: false });
    expect(allowed('confirm', L, { ...F, answer: 'cant' })).toMatchObject({ ok: false });
    expect(allowed('confirm', { ...L, arm: 'open' }, { ...F, count: 1 })).toEqual({ ok: true });
    expect(allowed('offer_spot', L, { ...F, count: 1 })).toEqual({ ok: true });
    for (const kind of ['tell_on', 'ask', 'ask_again'] as const) {
      expect(allowed(kind, L, F)).toEqual({ ok: true });
      expect(allowed(kind, L, { ...F, sent: true })).toMatchObject({ ok: false });
    }
    for (const kind of ['confirm', 'tell_on', 'ask', 'ask_again', 'offer_spot'] as const) expect(allowed(kind, { ...L, in: false }, F)).toMatchObject({ ok: false });
  });
  it('a refused act does nothing and is logged with its reason; a person who left gets no act', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await joinIntent(t.db, b, id, { maxCents: 500 }, 'typed', NOW);
    let ran = 0;
    expect(await act(t.db, { personId: b, intentId: id, planId: null, kind: 'confirm' }, { ...F, cost: 900 }, async () => { ran++; }, NOW)).toBe(false);
    await leaveIntent(t.db, b, id, later(1));
    expect(await act(t.db, { personId: b, intentId: id, planId: null, kind: 'ask' }, F, async () => { ran++; }, later(2))).toBe(false);
    expect(ran).toBe(0);
    const { rows } = await t.db.query<{ outcome: string; reason: string }>('select outcome,reason from campus_agent_act where person_id=$1 order by at', [b]);
    expect(rows).toEqual([{ outcome: 'refused', reason: 'it costs $9, you said up to $5' }, { outcome: 'refused', reason: 'you are not in this want' }]);
  });
  it('logs each act with the limits as they were, and shows the person their own in plain words', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await joinIntent(t.db, b, id, { maxCents: 2000 }, 'typed', NOW);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', later(1));
    await setConditions(t.db, b, id, { minPeople: 9 }, 'typed', later(2));
    const { rows } = await t.db.query<{ kind: string; outcome: string; limits: { maxCents: number | null; minPeople: number } }>("select kind,outcome,limits from campus_agent_act where person_id=$1 and kind='confirm'", [b]);
    expect(rows).toEqual([{ kind: 'confirm', outcome: 'done', limits: expect.objectContaining({ maxCents: 2000, minPeople: 2 }) }]);
    const words = await myActs(t.db, id, b);
    expect(words.map(row => row.lead)).toEqual(expect.arrayContaining(['Put you as going', 'Asked you', 'Told you it’s on']));
    expect(JSON.stringify(words)).not.toContain(a);
  });
});
