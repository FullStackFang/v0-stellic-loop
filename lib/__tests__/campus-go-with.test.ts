// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { CampusError } from '@/lib/campus/errors';
import { askAgain, cantGoWith, closeEventWants, goStates, goWith, intentsOn } from '@/lib/campus/intents';
import { findCampus } from '@/lib/campus/listings';
import { imIn, outingsOn } from '@/lib/campus/outings';
import { weekListings } from '@/lib/campus/listings';
import { withoutOthersWantPlans } from '@/lib/campus/want-plans';

// Spec: openspec/changes/events-across-cornell/specs/go-with-people.
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from campus_feed'); vi.unstubAllEnvs(); });

const NOW = new Date('2026-11-17T17:00:00Z');
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60000);
const campus = async (slug = 'cornell') => (await findCampus(t.db, slug))!;
async function person(name: string, slug: string | null = 'cornell') {
  const { id } = await makePerson(t.db, name);
  if (slug) await t.db.query('insert into campus_person(person_id,campus_id) values($1,$2)', [id, (await campus(slug)).id]);
  return id;
}
/** A feed event that shows, tomorrow evening. */
async function event(title = 'Board games and cider', slug = 'cornell') {
  const here = await campus(slug);
  const { rows: [feed] } = await t.db.query<{ id: string }>("insert into campus_feed(campus_id,source,url) values($1,'CampusGroups',$2) returning id", [here.id, `https://feeds.test/${Math.random()}.ics`]);
  return (await t.db.query<{ id: string }>(`insert into campus_listing(campus_id,origin,feed_id,feed_item_id,title,starts_at,ends_at) values($1,'feed',$2,'e1',$3,$4,$5) returning id`,
    [here.id, feed.id, title, '2026-11-18T23:00:00Z', '2026-11-19T01:00:00Z'])).rows[0].id;
}
const wants = async (listing: string) => (await t.db.query<{ id: string; createdBy: string | null }>('select id,created_by as "createdBy" from campus_intent where from_listing=$1', [listing])).rows;
const terms = async (listing: string) => (await t.db.query<{ person: string; min: number; answer: string }>(`select m.person_id as person,m.min_people as min,a.answer from campus_intent i
  join campus_intent_member m on m.intent_id=i.id join campus_intent_plan ip on ip.intent_id=i.id left join campus_plan_answer a on a.plan_id=ip.id and a.person_id=m.person_id
  where i.from_listing=$1 order by m.joined_at`, [listing])).rows;
const going = async (listing: string) => (await t.db.query<{ id: string }>('select m.person_id as id from campus_outing_member m join campus_intent_plan ip on ip.outing_id=m.outing_id where ip.listing_id=$1', [listing])).rows.map(row => row.id).sort();
const refused = (work: Promise<unknown>) => expect(work).rejects.toBeInstanceOf(CampusError);

describe('Go with people puts an event on the threshold engine', () => {
  it('the first press makes one want and one plan on the event, with the person in at their number and "I can"', async () => {
    const ana = await person('Ana'), mixer = await event();
    const made = await goWith(t.db, ana, mixer, 3, NOW);
    expect(await wants(mixer)).toEqual([{ id: made.intentId, createdBy: null }]);
    const { rows: [plan] } = await t.db.query<{ listingId: string }>('select listing_id as "listingId" from campus_intent_plan where id=$1', [made.planId]);
    expect(plan.listingId).toBe(mixer);
    expect(await terms(mixer)).toEqual([{ person: ana, min: 3, answer: 'can' }]);
  });
  it('a second person joins the same want and plan', async () => {
    const [ana, ben] = [await person('Ana'), await person('Ben')], mixer = await event();
    const first = await goWith(t.db, ana, mixer, null, NOW), second = await goWith(t.db, ben, mixer, null, later(1));
    expect(second).toEqual(first);
    expect(await wants(mixer)).toHaveLength(1);
    expect((await terms(mixer)).map(row => row.min)).toEqual([2, 2]);
    expect(await going(mixer)).toEqual([ana, ben].sort());
  });
  it('counts against nobody’s limit of open wants', async () => {
    const ana = await person('Ana');
    for (let n = 0; n < 11; n++) await goWith(t.db, ana, await event(`Event ${n}`), null, NOW);
    expect((await t.db.query('select 1 from campus_intent where created_by=$1', [ana])).rows).toHaveLength(0);
  });
  it('is open across the family: a Cornell Tech student goes with an Ithaca event, someone at no school cannot', async () => {
    const tech = await person('Tia', 'cornell-tech'), nobody = await person('Nia', null), mixer = await event();
    await goWith(t.db, tech, mixer, null, NOW);
    await refused(goWith(t.db, nobody, mixer, null, NOW));
    await refused(goWith(t.db, tech, mixer, 1, NOW));
  });
});

describe('each person’s number stays private', () => {
  it('someone who has not pressed sees three would go, and no number', async () => {
    const [a, b, c, viewer] = [await person('Ana'), await person('Ben'), await person('Cy'), await person('Dee')], mixer = await event();
    await goWith(t.db, a, mixer, 2, NOW); await goWith(t.db, b, mixer, 3, NOW); await goWith(t.db, c, mixer, 4, NOW);
    const seen = (await goStates(t.db, viewer, [mixer])).get(mixer)!;
    expect(seen.would).toHaveLength(3);
    expect(seen.mine).toBeNull();
    expect((await goStates(t.db, b, [mixer])).get(mixer)!.mine).toBe(3);
  });
});

describe('going works as for any plan on a want', () => {
  it('the fourth press puts all four going when every number is 4 or less, and each hears once', async () => {
    const people = [await person('Ana'), await person('Ben'), await person('Cy'), await person('Dee')], mixer = await event();
    for (const [n, id] of people.entries()) await goWith(t.db, id, mixer, 4, later(n));
    expect(await going(mixer)).toEqual([...people].sort());
    const { rows } = await t.db.query<{ person: string; count: number }>("select m.person_id as person,count(*)::int as count from campus_intent_mail m join campus_intent_plan ip on ip.id=m.plan_id where ip.listing_id=$1 and m.kind='on' group by 1", [mixer]);
    expect(rows.map(row => row.count)).toEqual([1, 1, 1, 1]);
  });
  it('Can’t takes the person off the plan and keeps them in the want', async () => {
    const [ana, ben] = [await person('Ana'), await person('Ben')], mixer = await event();
    await goWith(t.db, ana, mixer, null, NOW); await goWith(t.db, ben, mixer, null, NOW);
    await cantGoWith(t.db, ben, mixer, later(1));
    expect(await going(mixer)).toEqual([ana]);
    expect((await terms(mixer)).find(row => row.person === ben)?.answer).toBe('cant');
  });
  it('never asks "same time next week", and the want closes when its event ends', async () => {
    const [ana, ben] = [await person('Ana'), await person('Ben')], mixer = await event();
    await goWith(t.db, ana, mixer, null, NOW); await goWith(t.db, ben, mixer, null, NOW);
    await t.db.query('update campus_outing_member set checked_in_at=$2 where listing_id=$1', [mixer, '2026-11-18T23:05:00Z']);
    const after = new Date('2026-11-19T08:00:00Z');
    expect(await askAgain(t.db, after)).toBe(0);
    expect(await closeEventWants(t.db, after)).toBe(1);
    expect((await t.db.query('select 1 from campus_intent where from_listing=$1 and closed_at is not null', [mixer])).rows).toHaveLength(1);
  });
});

describe('event wants live with their events', () => {
  it('leaves them off the Wants list, and keeps the event on the campus list for everyone', async () => {
    const [ana, ben, viewer] = [await person('Ana'), await person('Ben'), await person('Cy')], mixer = await event();
    await goWith(t.db, ana, mixer, null, NOW); await goWith(t.db, ben, mixer, null, NOW);
    expect(await intentsOn(t.db, (await campus()).id, ana, NOW)).toEqual([]);
    const week = await weekListings(t.db, await campus(), NOW);
    expect((await withoutOthersWantPlans(t.db, week, new Set())).map(listing => listing.id)).toContain(mixer);
    void viewer;
  });
});

describe('old "I\'m in" on feed events moves to Go with', () => {
  it('moves a person in an older outing into the plan’s outing', async () => {
    const [ana, ben] = [await person('Ana'), await person('Ben')], mixer = await event();
    await imIn(t.db, ana, mixer, NOW);
    const older = (await outingsOn(t.db, [mixer]))[0].id;
    await goWith(t.db, ben, mixer, null, NOW);
    await goWith(t.db, ana, mixer, null, later(1));
    expect(await going(mixer)).toEqual([ana, ben].sort());
    expect((await t.db.query('select 1 from campus_outing_member where outing_id=$1', [older])).rows).toHaveLength(0);
    // And "I'm in" is now refused on it: Go with is the way in.
    await refused(imIn(t.db, await person('Cy'), mixer, later(2)));
  });
});
