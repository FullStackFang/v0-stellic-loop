// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { CampusError } from '@/lib/campus/errors';
import { findCampus } from '@/lib/campus/listings';
import { addPlan, answerAgain, answerPlan, askAgain, asksFor, joinIntent, postIntent } from '@/lib/campus/intents';
import { imIn } from '@/lib/campus/outings';
import { campusScreen } from '@/lib/campus/screen';
import { matchesWant } from '@/components/campus/wants';

// Spec: openspec/changes/conditional-intents (screens: design D11, "Finding, joining and leaving a want", "Same time next week").
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); });

const NOW = new Date('2026-11-17T17:00:00Z'); // noon on Tuesday in New York
const at = (hours: number) => new Date(NOW.getTime() + hours * 3600000);
const cornell = async () => (await findCampus(t.db, 'cornell'))!;
const person = async (name: string) => (await makePerson(t.db, name)).id;
const WED = { starts: '2026-11-18T18:00', place: 'Southpoint Park' };
const listingOf = async (planId: string) => (await t.db.query<{ id: string }>('select listing_id as id from campus_intent_plan where id=$1', [planId])).rows[0].id;
const screenIds = async (viewer: string | null, now = NOW) => (await campusScreen(t.db, await cornell(), viewer ? { personId: viewer, admin: false, groups: [] } : null, { now, photos: async () => ({}) })).tickets.map(ticket => ticket.id);

describe('a plan on a want, on the campus list', () => {
  it('shows only to the people going, and "I\'m in" on it is refused', async () => {
    const [a, b, c] = [await person('Ana'), await person('Ben'), await person('Cy')];
    const id = (await postIntent(t.db, a, await cornell(), { title: 'Run the island' }, NOW)).id;
    await joinIntent(t.db, b, id, {}, 'typed', NOW);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id, listing = await listingOf(plan);
    // Nobody going yet: nobody sees it on the list.
    expect(await screenIds(a)).not.toContain(listing);
    await answerPlan(t.db, b, plan, 'can', NOW);
    expect(await screenIds(a)).toContain(listing);
    expect(await screenIds(b)).toContain(listing);
    expect(await screenIds(c)).not.toContain(listing);
    expect(await screenIds(null)).not.toContain(listing);
    await expect(imIn(t.db, c, listing, NOW)).rejects.toBeInstanceOf(CampusError);
    // Pressing it again as someone going changes nothing and is not refused.
    expect(await imIn(t.db, a, listing, NOW)).toMatchObject({ joined: false });
  });
});

describe('the asks', () => {
  it('"Can you?" for each plan ahead the viewer has not answered, and none once answered', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], campus = await cornell();
    const id = (await postIntent(t.db, a, campus, { title: 'Run the island' }, NOW)).id;
    await joinIntent(t.db, b, id, {}, 'typed', NOW);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    expect(await asksFor(t.db, campus.id, a, NOW)).toEqual([]);
    const asks = await asksFor(t.db, campus.id, b, NOW);
    expect(asks).toEqual([expect.objectContaining({ kind: 'ask', intentId: id, title: 'Run the island', plan: expect.objectContaining({ id: plan, place: 'Southpoint Park' }) })]);
    await answerPlan(t.db, b, plan, 'cant', NOW);
    expect(await asksFor(t.db, campus.id, b, NOW)).toEqual([]);
  });
  it('"Same time next week?" after a plan that happened, until answered', async () => {
    const [a, b] = [await person('Ana'), await person('Ben')], campus = await cornell();
    const id = (await postIntent(t.db, a, campus, { title: 'Run the island' }, NOW)).id;
    await joinIntent(t.db, b, id, {}, 'typed', NOW);
    const plan = (await addPlan(t.db, a, id, WED, NOW)).id;
    await answerPlan(t.db, b, plan, 'can', NOW);
    const after = at(25 + 12);   // Wednesday 6pm plus 12 hours
    await t.db.tx(q => askAgain(q, after));
    expect((await asksFor(t.db, campus.id, b, after)).map(ask => ask.kind)).toEqual(['again']);
    const next = await answerAgain(t.db, b, plan, true, after);
    // Answered: the again card goes; next week's plan is "I can" for them, so it asks nothing of them.
    expect((await asksFor(t.db, campus.id, b, after)).filter(ask => ask.kind === 'again')).toEqual([]);
    expect((await asksFor(t.db, campus.id, a, after)).map(ask => [ask.kind, ask.plan.id])).toEqual([['again', plan], ['ask', next]]);
  });
});

describe('search', () => {
  it('finds a want by every word in its title or tags', () => {
    const row = { title: 'Run the island before class', tags: ['running'] };
    expect(matchesWant(row, 'island')).toBe(true);
    expect(matchesWant(row, '@running')).toBe(true);
    expect(matchesWant(row, 'run class')).toBe(true);
    expect(matchesWant(row, 'swim')).toBe(false);
  });
});
