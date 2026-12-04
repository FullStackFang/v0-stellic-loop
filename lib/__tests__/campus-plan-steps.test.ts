// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { findCampus } from '@/lib/campus/listings';
import { addPlan, answerAgain, answerPlan, joinIntent, leaveIntent, postIntent, setConditions, stayOnPlan } from '@/lib/campus/intents';
import { checkIn, joinByToken, leave } from '@/lib/campus/outings';
import { postPlan } from '@/lib/campus/plans';
import { CampusError } from '@/lib/campus/errors';

// Spec: openspec/changes/plan-event-log/specs/plan-event-log. One test per scenario, then one per write path.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); });

const NOW = new Date('2026-11-17T17:00:00Z'); // noon on Tuesday in New York
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60000);
const WED = { starts: '2026-11-18T18:00', place: 'Southpoint Park' }, THU = { starts: '2026-11-19T18:00', place: 'Southpoint Park' };
const AT_WED = new Date('2026-11-18T23:05:00Z'), AFTER_WED = new Date('2026-11-19T12:00:00Z');
const cornell = async () => (await findCampus(t.db, 'cornell'))!;
const person = async (name: string) => (await makePerson(t.db, name)).id;
const want = async (by: string, conditions = {}) => (await postIntent(t.db, by, await cornell(), { title: 'Run the island', conditions }, NOW)).id;
const join = (who: string, id: string, conditions = {}) => joinIntent(t.db, who, id, conditions, 'typed', NOW);

type Row = { planId: string | null; kind: string; by: string; at: string; canCount: number | null; goingCount: number | null; inWant: number; minPeople: number | null; maxCents: number | null; answer: string | null };
async function steps(personId: string, planId?: string | null): Promise<Row[]> {
  const { rows } = await t.db.query<Row>(`select plan_id as "planId",kind,"by",at,can_count as "canCount",going_count as "goingCount",in_want as "inWant",min_people as "minPeople",max_cents as "maxCents",answer
    from campus_plan_step where person_id=$1 and ($2::uuid is null or plan_id=$2) order by id`, [personId, planId ?? null]);
  return rows;
}
const kinds = async (personId: string, planId?: string) => (await steps(personId, planId)).map(row => row.kind);
const listingOf = async (planId: string) => (await t.db.query<{ id: string }>('select listing_id as id from campus_intent_plan where id=$1', [planId])).rows[0].id;
const spotOf = async (planId: string) => {
  const { rows: [p] } = await t.db.query<{ lat: number | null; lon: number | null }>('select p.lat,p.lon from campus_intent_plan ip join campus_listing l on l.id=ip.listing_id left join campus_place p on p.id=l.place_id where ip.id=$1', [planId]);
  return p.lat === null ? null : { lat: p.lat, lon: p.lon!, accuracy: 10 };
};

describe('every step is logged once and never changed', () => {
  it('a change of mind keeps both answers', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await join(b, id);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', later(1));
    await answerPlan(t.db, b, plan, 'cant', later(2));
    await answerPlan(t.db, b, plan, 'can', later(3));
    const answers = (await steps(b, plan)).filter(row => row.kind === 'can' || row.kind === 'cant');
    expect(answers.map(row => row.kind)).toEqual(['can', 'cant', 'can']);
    expect(answers.map(row => new Date(row.at).toISOString())).toEqual([later(1), later(2), later(3)].map(at => at.toISOString()));
  });
  it('pressing Stay is logged', async () => {
    const [a, b, c] = [await person('Ana'), await person('Ben'), await person('Cy')], id = await want(a, { minPeople: 3 });
    await join(b, id); await join(c, id);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', later(1));
    await answerPlan(t.db, c, plan, 'can', later(2));
    await answerPlan(t.db, c, plan, 'cant', later(3));
    await stayOnPlan(t.db, a, plan, later(4));
    expect(await kinds(a, plan)).toContain('stay');
    expect((await steps(a, plan)).at(-1)).toMatchObject({ kind: 'stay', by: 'person', answer: 'can' });
  });
});

describe('going and dropping are logged whatever caused them', () => {
  it('the rule puts someone as going', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await join(b, id);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', later(1));
    expect((await steps(b, plan)).filter(row => row.kind === 'going')).toEqual([expect.objectContaining({ by: 'rule', answer: 'can' })]);
    expect((await steps(a, plan)).filter(row => row.kind === 'going')).toEqual([expect.objectContaining({ by: 'rule' })]);
  });
  it("can't while going drops the person", async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await join(b, id);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', later(1));
    await answerPlan(t.db, b, plan, 'cant', later(2));
    expect(await kinds(b, plan)).toEqual(['can', 'going', 'cant', 'dropped']);
    // The drop is seen after the answer changed and before the person left the outing.
    expect((await steps(b, plan)).at(-1)).toMatchObject({ answer: 'cant', goingCount: 2 });
  });
  it('leaving the want drops them from every plan ahead', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await join(b, id);
    const wed = (await addPlan(t.db, a, id, WED, NOW)).id, thu = (await addPlan(t.db, a, id, THU, NOW)).id;
    await answerPlan(t.db, b, wed, 'can', later(1));
    await answerPlan(t.db, b, thu, 'can', later(1));
    await leaveIntent(t.db, b, id, later(2));
    for (const plan of [wed, thu]) expect((await kinds(b, plan)).slice(-2)).toEqual(['left', 'dropped']);
  });
});

describe('each step records the group just before it', () => {
  it('answering into a group of three', async () => {
    const people = await Promise.all(['Ana', 'Ben', 'Cy', 'Dee', 'Eve'].map(person));
    const [a, b, c, d, e] = people, id = await want(a, { minPeople: 4 });
    for (const who of [b, c, d]) await join(who, id, { minPeople: 4 });
    await join(e, id, { minPeople: 2 });
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', later(1));
    // Two going by hand, so the count is what the scenario names; the rule would put nobody under these terms.
    await t.db.query('insert into campus_outing_member(outing_id,listing_id,person_id) select outing_id,listing_id,unnest($2::uuid[]) from campus_intent_plan where id=$1', [plan, [a, b]]);
    await answerPlan(t.db, c, plan, 'can', later(2));
    await answerPlan(t.db, d, plan, 'can', later(3));
    expect((await steps(d, plan)).find(row => row.kind === 'can')).toMatchObject({ canCount: 3, goingCount: 2, inWant: 5, minPeople: 4, maxCents: null, answer: null });
  });
});

describe('want-level steps are logged against each plan ahead', () => {
  it('changing terms with no plan ahead', async () => {
    const a = await person('Ana'), id = await want(a, { minPeople: 3 });
    await setConditions(t.db, a, id, { minPeople: 4 }, 'typed', later(1));
    expect((await steps(a)).filter(row => row.kind === 'terms')).toEqual([expect.objectContaining({ planId: null, minPeople: 3, canCount: null, goingCount: null, inWant: 1, by: 'person' })]);
  });
  it('changing terms with two plans ahead writes a row for each', async () => {
    const a = await person('Ana'), id = await want(a);
    const wed = (await addPlan(t.db, a, id, WED, NOW)).id, thu = (await addPlan(t.db, a, id, THU, NOW)).id;
    await setConditions(t.db, a, id, { minPeople: 5, maxCents: 1000 }, 'assistant', later(1));
    const terms = (await steps(a)).filter(row => row.kind === 'terms');
    expect(terms.map(row => row.planId).sort()).toEqual([wed, thu].sort());
    expect(terms.every(row => row.minPeople === 2 && row.by === 'assistant')).toBe(true);
  });
});

describe('the log stays private', () => {
  it('no page or member can read it', async () => {
    const { rows } = await t.db.query<{ granted: boolean }>("select has_table_privilege('anon','campus_plan_step','select') or has_table_privilege('authenticated','campus_plan_step','select') as granted");
    expect(rows[0].granted).toBe(false);
  });
  it('deleting a person deletes their steps', async () => {
    const a = await person('Ana'), id = await want(a);
    await addPlan(t.db, a, id, WED, NOW);
    expect((await steps(a)).length).toBeGreaterThan(0);
    await t.db.query('delete from person where id=$1', [a]);
    expect(await steps(a)).toEqual([]);
  });
});

describe('the app works the same before the log exists', () => {
  it('answering before the migration', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await join(b, id);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await t.db.query('alter table campus_plan_step rename to campus_plan_step_away');
    try {
      await answerPlan(t.db, b, plan, 'can', later(1));
      const { rows } = await t.db.query('select 1 from campus_outing_member m join campus_intent_plan ip on ip.outing_id=m.outing_id where ip.id=$1', [plan]);
      expect(rows).toHaveLength(2);
    } finally {
      await t.db.query('alter table campus_plan_step_away rename to campus_plan_step');
    }
  });
});

describe('each write path writes its row', () => {
  it('posting and joining a want: joined; joining again: terms', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await joinIntent(t.db, b, id, {}, 'assistant', NOW);
    await join(b, id, { minPeople: 3 });
    expect(await kinds(a)).toEqual(['joined']);
    expect((await steps(b)).map(row => [row.kind, row.by])).toEqual([['joined', 'assistant'], ['terms', 'person']]);
    expect((await steps(b))[0]).toMatchObject({ inWant: 1, minPeople: null, planId: null });
  });
  it('adding a plan: the adder can', async () => {
    const a = await person('Ana'), id = await want(a), plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    expect(await kinds(a, plan)).toEqual(['can']);
  });
  it('a refused step writes nothing', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await expect(setConditions(t.db, b, id, { minPeople: 3 }, 'typed', NOW)).rejects.toBeInstanceOf(CampusError);
    await leaveIntent(t.db, b, id, NOW);
    expect(await steps(b)).toEqual([]);
  });
  it('same time next week: again_yes and again_no, and can on next week’s plan', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await join(b, id);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', later(1));
    const next = (await answerAgain(t.db, a, plan, true, AFTER_WED))!;
    await answerAgain(t.db, b, plan, false, AFTER_WED);
    expect((await kinds(a, plan)).at(-1)).toBe('again_yes');
    expect((await kinds(b, plan)).at(-1)).toBe('again_no');
    expect(await kinds(a, next)).toEqual(['can']);
  });
  it('checking in on a want’s plan, once', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await join(b, id);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', later(1));
    const listing = await listingOf(plan), spot = await spotOf(plan);
    await checkIn(t.db, b, listing, AT_WED, spot);
    await checkIn(t.db, b, listing, AT_WED, spot);
    expect((await kinds(b, plan)).filter(kind => kind === 'checked_in')).toHaveLength(1);
  });
  it('leaving the outing of a want’s plan: dropped', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await join(b, id);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', later(1));
    await leave(t.db, b, await listingOf(plan), later(2));
    expect((await steps(b, plan)).at(-1)).toMatchObject({ kind: 'dropped', goingCount: 2 });
  });
  it('moving to another outing of a want’s plan by its link: dropped, then going', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], id = await want(a);
    await join(b, id);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id, listing = await listingOf(plan);
    await answerPlan(t.db, b, plan, 'can', later(1));
    await t.db.query("insert into campus_outing(listing_id,token,started_by) values($1,'another-outing-token-1',null)", [listing]);
    await joinByToken(t.db, b, 'another-outing-token-1', later(2));
    expect((await kinds(b, plan)).slice(-2)).toEqual(['dropped', 'going']);
  });
  it('an ordinary plan writes nothing', async () => {
    const a = await person('Ana'), campus = await cornell();
    const posted = await postPlan(t.db, a, campus, { title: 'Chess', starts: '2026-11-18T18:00', place: 'Willard Straight' }, NOW);
    await leave(t.db, a, posted.id, later(1));
    expect(await steps(a)).toEqual([]);
  });
});
