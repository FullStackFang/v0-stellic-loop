// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { findCampus } from '@/lib/campus/listings';
import { addPlan, answerPlan, intentPage, intentsOn, joinIntent, postIntent, setConditions } from '@/lib/campus/intents';
import { setTrial, trialCounts } from '@/lib/campus/intent-trial';

// Spec: openspec/changes/conditional-intents/specs/intent-trial; design D4, D9.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const NOW = new Date('2026-11-17T17:00:00Z');
const WED = { starts: '2026-11-18T18:00', place: 'Southpoint Park' };
const person = async (name: string) => (await makePerson(t.db, name)).id;
const post = async (by: string, title = 'Run the island') => (await postIntent(t.db, by, (await findCampus(t.db, 'cornell'))!, { title, conditions: { minPeople: 5 } }, NOW)).id;
const armOf = async (id: string) => (await t.db.query<{ arm: string }>('select arm from campus_intent where id=$1', [id])).rows[0].arm;
const going = async (planId: string) => (await t.db.query('select 1 from campus_outing_member m join campus_intent_plan ip on ip.outing_id=m.outing_id where ip.id=$1', [planId])).rows.length;

describe('the arms', () => {
  it('are assigned only with INTENT_ARMS on, and kept for life', async () => {
    const a = await person('Ana');
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const off = await post(a, 'One');
    expect(await armOf(off)).toBe('threshold');
    vi.stubEnv('INTENT_ARMS', 'on');
    const on = await post(a, 'Two');
    expect(await armOf(on)).toBe('open');
    await setConditions(t.db, a, on, { minPeople: 3 }, 'typed', NOW);
    vi.stubEnv('INTENT_ARMS', 'off');
    expect(await armOf(on)).toBe('open');
  });
  it('the open arm: going at once, no fewest-people number asked, the cost limit still applies', async () => {
    vi.stubEnv('INTENT_ARMS', 'on');
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const [a, b] = [await person('Ana'), await person('Ben')], id = await post(a);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    expect(await going(plan)).toBe(1);
    expect((await intentPage(t.db, id, a, NOW))!.asksFewest).toBe(false);
    await joinIntent(t.db, b, id, { maxCents: 500 }, 'typed', NOW);
    const dear = (await addPlan(t.db, a, id, { ...WED, starts: '2026-11-19T18:00', costCents: 900 }, NOW)).id;
    await answerPlan(t.db, b, dear, 'can', NOW);
    expect(await going(dear)).toBe(1);
  });
  it('the threshold arm asks the fewest-people number and holds people until it is met', async () => {
    const a = await person('Ana'), id = await post(a);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    expect(await going(plan)).toBe(0);
    expect((await intentPage(t.db, id, a, NOW))!.asksFewest).toBe(true);
  });
  it('is never in a member page model', async () => {
    const a = await person('Ana'), id = await post(a);
    for (const model of [await intentPage(t.db, id, a, NOW), await intentPage(t.db, id, null, NOW), await intentsOn(t.db, (await findCampus(t.db, 'cornell'))!.id, a, NOW)])
      expect(JSON.stringify(model)).not.toMatch(/threshold|"open"|"arm"/);
  });
});

describe('the counts', () => {
  it('count by arm and leave out wants marked as test', async () => {
    vi.stubEnv('INTENT_ARMS', 'on');
    const [a, b] = [await person('Ana'), await person('Ben')];
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const kept = await post(a, 'Kept');
    await joinIntent(t.db, b, kept, { minPeople: 5 }, 'typed', NOW);
    const plan = (await addPlan(t.db, a, kept, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', NOW);
    const test = await post(a, 'Test');
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    await post(a, 'Open one');
    expect(await setTrial(t.db, test, false)).toBe(true);
    const counts = (await trialCounts(t.db))!;
    expect(counts.leftOut).toBe(1);
    expect(counts.arms.find(row => row.arm === 'threshold')).toMatchObject({ wants: 1, withPlan: 1, plansOn: 0, going: 0, actsRefused: 0 });
    expect(counts.arms.find(row => row.arm === 'open')).toMatchObject({ wants: 1, withPlan: 0 });
    expect(JSON.stringify(counts)).not.toContain(a);
  });
});
