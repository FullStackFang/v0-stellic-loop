// @vitest-environment node
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { weekFor } from '@/lib/campus/ext-panel';
import { goWith } from '@/lib/campus/intents';
import { findCampus } from '@/lib/campus/listings';
import { rankPicks, type PickSignals } from '@/lib/campus/picks';

// Spec: openspec/changes/events-across-cornell/specs/weekly-picks (the server side) and specs/events-across-campuses.
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from campus_feed'); });

const NOW = new Date('2026-11-17T17:00:00Z');
const options = { base: 'https://loop.test', photos: async () => ({}) };
const campus = async (slug = 'cornell') => (await findCampus(t.db, slug))!;
async function person(name: string, slug = 'cornell') {
  const { id } = await makePerson(t.db, name);
  await t.db.query('insert into campus_person(person_id,campus_id) values($1,$2)', [id, (await campus(slug)).id]);
  return id;
}
let item = 0;
/** A feed event that shows, `days` from now, with the tags its reading gave. */
async function event(title: string, { slug = 'cornell', days = 1, tags = [] as string[] } = {}) {
  const here = await campus(slug);
  const { rows: [feed] } = await t.db.query<{ id: string }>("insert into campus_feed(campus_id,source,url) values($1,'CampusGroups',$2) returning id", [here.id, `https://feeds.test/${++item}.ics`]);
  const starts = new Date(NOW.getTime() + days * 86400000);
  const { rows: [row] } = await t.db.query<{ id: string }>(`insert into campus_listing(campus_id,origin,feed_id,feed_item_id,title,starts_at,source_url) values($1,'feed',$2,'e',$3,$4,$5) returning id`,
    [here.id, feed.id, title, starts.toISOString(), `https://cornell.campusgroups.com/rsvp?id=${item}`]);
  await t.db.query("insert into campus_listing_reading(listing_id,text_hash,tags,open,open_conf,model) values($1,repeat('0',64),$2,true,1,'test')", [row.id, tags]);
  return row.id;
}
/** Two people checked in on an outing together: they have gone out together. */
async function wentOut(a: string, b: string) {
  const old = await event('Last week', { days: -7 });
  const { rows: [outing] } = await t.db.query<{ id: string }>("insert into campus_outing(listing_id,token,started_by) values($1,$2,$3) returning id", [old, randomBytes(12).toString("base64url"), a]);
  for (const id of [a, b]) await t.db.query('insert into campus_outing_member(outing_id,listing_id,person_id,checked_in_at) values($1,$2,$3,$4)', [outing.id, old, id, new Date(NOW.getTime() - 7 * 86400000).toISOString()]);
}
const week = async (viewer: string) => { const got = await weekFor(t.db, viewer, NOW, options); if (got.state !== 'week') throw new Error('no week'); return got; };
const titles = async (viewer: string, ids: string[]) => { const got = await week(viewer); return ids.map(id => got.events.find(each => each.id === id)?.title); };

describe('three picks a week from a fixed score', () => {
  it('a runner who keeps @running, with two friends in, gets Sunday’s run', async () => {
    const [me, sam, priya] = [await person('Mo'), await person('Sam'), await person('Priya')];
    await t.db.query("insert into campus_person_interest(person_id,phrase) values($1,'running')", [me]);
    await wentOut(me, sam); await wentOut(me, priya);
    const run = await event('Sunday run', { days: 5, tags: ['running'] });
    for (let n = 0; n < 5; n++) await event(`Talk ${n}`, { tags: ['talk'] });
    await goWith(t.db, sam, run, null, NOW); await goWith(t.db, priya, run, null, NOW);
    const got = await week(me);
    expect(got.picks.slice(0, 3).map(pick => pick.id)).toContain(run);
    // The why names the two people, the largest part of the score, and no number about the person.
    expect(got.picks[0]).toEqual({ id: run, why: 'Sam and Priya are in' });
    expect(JSON.stringify(got.picks)).not.toMatch(/score|rank/i);
  });
  it('a new member gets the events at their own school that the most people would go to', async () => {
    const me = await person('New'), others = [await person('A'), await person('B'), await person('C')];
    const [one, two, three, quiet] = [await event('One'), await event('Two'), await event('Three'), await event('Quiet')];
    const away = await event('Tech mixer', { slug: 'cornell-tech' });
    for (const id of others) { await goWith(t.db, id, one, null, NOW); await goWith(t.db, id, away, null, NOW); }
    for (const id of others.slice(0, 2)) await goWith(t.db, id, two, null, NOW);
    await goWith(t.db, others[0], three, null, NOW);
    const got = await week(me);
    expect(got.picks.slice(0, 3).map(pick => pick.id)).toEqual([one, two, three]);
    expect(got.picks.map(pick => pick.id)).not.toContain(away);
    void quiet;
  });
  it('leaves out events the person pressed or hid', () => {
    const signals: PickSignals = { interests: ['running'], checkedIn: [], wentWith: new Map(), wants: [] };
    expect(rankPicks([{ id: 'a', campusId: 'c', startsAt: '2026-11-18', tags: ['jogging'], would: [] }], signals, 'c')).toEqual([{ id: 'a', why: 'You keep @jogging' }]);
  });
});

describe('Not for me', () => {
  it('hides the event from the picks for good and keeps it in the list', async () => {
    const me = await person('Mo');
    await t.db.query("insert into campus_person_interest(person_id,phrase) values($1,'ai')", [me]);
    const reading = await event('AI reading group', { tags: ['ai'] }), next = await event('AI mixer', { days: 2, tags: ['ai'] });
    await t.db.query('insert into campus_pick_hidden(person_id,listing_id) values($1,$2)', [me, reading]);
    const got = await week(me);
    expect(got.picks.map(pick => pick.id)).toEqual([next]);
    expect(got.events.map(each => each.id)).toContain(reading);
  });
});

describe('the week across the family', () => {
  it('a Cornell Tech student sees Ithaca, Cornell Tech and Weill events, each with its school', async () => {
    const me = await person('Tia', 'cornell-tech');
    const ids = [await event('Ithaca talk'), await event('Tech talk', { slug: 'cornell-tech' }), await event('Weill talk', { slug: 'weill-cornell' })];
    expect(await titles(me, ids)).toEqual(['Ithaca talk', 'Tech talk', 'Weill talk']);
    const got = await week(me);
    expect(got.events.map(each => each.school.slug).sort()).toEqual(['cornell', 'cornell-tech', 'weill-cornell']);
    expect(got.schools.map(each => each.slug)).toEqual(['cornell-tech', 'cornell', 'weill-cornell']);
  });
  it('a campus with no family shows only its own events', async () => {
    const me = await person('Nate', 'nyu'), mine = await event('NYU talk', { slug: 'nyu' });
    await event('Ithaca talk');
    expect((await week(me)).events.map(each => each.id)).toEqual([mine]);
  });
  it('shows how many would go and one friend’s name, never anyone’s number', async () => {
    const [me, jason, other] = [await person('Mo'), await person('Jason'), await person('Other')];
    await wentOut(me, jason);
    const mixer = await event('Mixer');
    await goWith(t.db, jason, mixer, 4, NOW); await goWith(t.db, other, mixer, 3, NOW);
    const row = (await week(me)).events.find(each => each.id === mixer)!;
    expect(row).toMatchObject({ would: 2, known: 'Jason', mine: null, link: { href: expect.stringContaining('campusgroups.com'), source: 'CampusGroups' } });
    expect(row.faces.map(face => face.first)[0]).toBe('Jason');
    expect(JSON.stringify(row)).not.toMatch(/minPeople|min_people|":[34][,}]/);
  });
});
