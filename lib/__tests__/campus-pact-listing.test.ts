// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { CampusError } from '@/lib/campus/errors';
import { goWith } from '@/lib/campus/intents';
import { findCampus } from '@/lib/campus/listings';
import { imIn } from '@/lib/campus/outings';
import { answerInvite, expirePacts, gatherInvites } from '@/lib/campus/pact';
import { drainPactMail } from '@/lib/campus/pact-send';
import { cantOnListing, cardPeople, inOnListing, mineOnListing, pickHandle, pickOnListing, readHandle } from '@/lib/campus/pact-listing';

// Spec: openspec/changes/im-in-if/specs/im-in-if ("Phase 2, three answers on the extension card", "Phase 2, a number and
// picked people must both hold"); design D5, D9, D10 (phase 2, any event Loopd lists).
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from campus_feed'); vi.unstubAllEnvs(); vi.stubEnv('SESSION_SECRET', 'a-test-secret-of-length'); vi.stubEnv('PACT_MAIL_WAIT_MINUTES', ''); });

const NOW = new Date('2026-11-17T17:00:00Z');
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60000);
const campus = async () => (await findCampus(t.db, 'cornell'))!;
async function person(name: string) {
  const { id } = await makePerson(t.db, name);
  await t.db.query('insert into campus_person(person_id,campus_id) values($1,$2)', [id, (await campus()).id]);
  return id;
}
/** Everyone in one group, so they know each other. */
async function group(ids: string[]) {
  const { rows: [org] } = await t.db.query<{ id: string }>("insert into emba_organization(name) values('Team 4') returning id");
  for (const id of ids) await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2)', [org.id, id]);
}
/** A feed event, tomorrow evening. */
async function event() {
  const here = await campus();
  const { rows: [feed] } = await t.db.query<{ id: string }>("insert into campus_feed(campus_id,source,url) values($1,'CampusGroups',$2) returning id", [here.id, `https://feeds.test/${Math.random()}.ics`]);
  return (await t.db.query<{ id: string }>(`insert into campus_listing(campus_id,origin,feed_id,feed_item_id,title,starts_at,ends_at) values($1,'feed',$2,'e1','Board games and cider',$3,$4) returning id`,
    [here.id, feed.id, '2026-11-18T23:00:00Z', '2026-11-19T01:00:00Z'])).rows[0].id;
}
const outingOf = async (listing: string, id: string) => (await t.db.query<{ o: string }>('select outing_id as o from campus_outing_member where listing_id=$1 and person_id=$2', [listing, id])).rows[0]?.o ?? null;
const refused = (work: Promise<unknown>, message?: RegExp) => message ? expect(work).rejects.toThrow(message) : expect(work).rejects.toBeInstanceOf(CampusError);
const mail = async () => (await t.db.query<{ kind: string; who: string }>(`select m.kind, coalesce(p.name,'?') as who from campus_pact_mail m join campus_pact_party p on p.id=m.party order by m.kind, p.name`)).rows.map(r => `${r.kind}:${r.who}`);
const matches = async (listing: string) => (await t.db.query<{ parties: { party: string; conditions: unknown[] }[] }>('select parties from campus_pact_match where event_key=$1 order by at', [`listing:${listing}`])).rows;

describe('Maybe on a listed event', () => {
  it('a pick who then says I’m in makes it on: both in one outing, the match says it was the people, from the card', async () => {
    const [ana, ben] = [await person('Ana Lopez'), await person('Ben Ito')], mixer = await event();
    await pickOnListing(t.db, { me: ana, listingId: mixer, answer: 'maybe', people: [ben], typed: [], now: NOW });
    expect(await outingOf(mixer, ana)).toBeNull();
    expect((await mineOnListing(t.db, ana, mixer))).toMatchObject({ last: 'maybe', picks: [{ personId: ben, name: 'Ben', status: 'pending' }] });
    await inOnListing(t.db, ben, mixer, later(5));
    expect(await outingOf(mixer, ana)).toBe(await outingOf(mixer, ben));
    expect((await mineOnListing(t.db, ana, mixer))!.with).toEqual(['Ben']);
    expect((await matches(mixer))[0].parties).toEqual([expect.objectContaining({ conditions: [{ kind: 'people', source: 'card' }] })]);
    // Ben was in already when the pick turned yes: he is sent nothing.
    expect(await mail()).toEqual(['on:Ana']);
  });
  it('a person with an account is invited at their own address, asked for only when the email goes, and not named', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://loop.test');
    const [ana, ben] = [await person('Ana Lopez'), await person('Ben Ito')], mixer = await event();
    await pickOnListing(t.db, { me: ana, listingId: mixer, answer: 'maybe', people: [ben], typed: [], now: NOW });
    const sent: { to: string; text: string }[] = [], address = vi.fn(async (id: string) => id === ben ? 'ben@cornell.edu' : null);
    const run = await drainPactMail(t.db, { email: async mail => { sent.push(mail); return { ok: true, providerId: null }; }, from: 'Loopd <hi@loop.test>', address }, { now: later(120) });
    expect(run).toMatchObject({ gathered: 1, sent: 1 });
    expect(address).toHaveBeenCalledWith(ben);
    expect(sent.map(m => m.to)).toEqual(['ben@cornell.edu']);
    expect(sent[0].text).toContain('Board games and cider');
    expect(sent[0].text).not.toContain('Ana');
  });
  it('picking someone already in puts you in now', async () => {
    const [ana, ben] = [await person('Ana Lopez'), await person('Ben Ito')], mixer = await event();
    await imIn(t.db, ben, mixer, NOW);
    await pickOnListing(t.db, { me: ana, listingId: mixer, answer: 'maybe', people: [ben], typed: [], now: NOW });
    expect(await outingOf(mixer, ana)).toBe(await outingOf(mixer, ben));
  });
  it('a typed friend: invited after the wait, and their yes makes it on; they are in the match only', async () => {
    const ana = await person('Ana Lopez'), mixer = await event();
    await pickOnListing(t.db, { me: ana, listingId: mixer, answer: 'maybe', people: [], typed: [{ name: 'Jordan', email: 'Jordan.Lee@Gmail.com' }], now: NOW });
    expect(await gatherInvites(t.db, later(119))).toBe(0);
    expect(await gatherInvites(t.db, later(120))).toBe(1);
    const { rows: [jordan] } = await t.db.query<{ id: string }>("select id from campus_pact_party where email='jordan.lee@gmail.com'");
    await answerInvite(t.db, jordan.id, true, later(200));
    expect(await outingOf(mixer, ana)).not.toBeNull();
    expect((await matches(mixer)).flatMap(m => m.parties.map(p => p.party))).toContain(jordan.id);
    expect(await mail()).toEqual(['invite:Jordan', 'on:Ana', 'on:Jordan']);
  });
  it('three is the most; a fourth name is refused, and so is a bad address', async () => {
    const [ana, ...four] = [await person('Ana Lopez'), await person('B One'), await person('C Two'), await person('D Three'), await person('E Four')], mixer = await event();
    await refused(pickOnListing(t.db, { me: ana, listingId: mixer, answer: 'maybe', people: four, typed: [], now: NOW }), /Three is the most/);
    await pickOnListing(t.db, { me: ana, listingId: mixer, answer: 'maybe', people: four.slice(0, 3), typed: [], now: NOW });
    await refused(pickOnListing(t.db, { me: ana, listingId: mixer, answer: 'maybe', people: [four[3]], typed: [], now: NOW }), /Three is the most/);
    await refused(pickOnListing(t.db, { me: ana, listingId: mixer, answer: 'maybe', people: [], typed: [{ name: 'Jo', email: 'not an address' }], now: NOW }), /first name and an email/);
  });
  it('ten typed addresses a day, across events', async () => {
    const ana = await person('Ana Lopez');
    for (let n = 0; n < 5; n++)
      await pickOnListing(t.db, { me: ana, listingId: await event(), answer: 'maybe', people: [], typed: [{ name: 'A', email: `a${n}@x.org` }, { name: 'B', email: `b${n}@x.org` }], now: NOW });
    await refused(pickOnListing(t.db, { me: ana, listingId: await event(), answer: 'maybe', people: [], typed: [{ name: 'C', email: 'c@x.org' }], now: later(60) }), /10 new addresses a day/);
    await pickOnListing(t.db, { me: ana, listingId: await event(), answer: 'maybe', people: [], typed: [{ name: 'C', email: 'c@x.org' }], now: later(24 * 60 + 1) });
  });
  it('an unanswered typed address is deleted when the pick expires, and nothing was kept of it', async () => {
    const ana = await person('Ana Lopez'), mixer = await event();
    await pickOnListing(t.db, { me: ana, listingId: mixer, answer: 'maybe', people: [], typed: [{ name: 'Jordan', email: 'jordan@x.org' }], now: NOW });
    expect(await expirePacts(t.db, new Date('2026-11-18T20:00:00Z'))).toBe(1);
    expect((await t.db.query("select 1 from campus_pact_party where email='jordan@x.org' or name='Jordan'")).rows).toHaveLength(0);
    expect(await mail()).toEqual(['expired:Ana']);
  });
  it('Can’t takes you out and takes your picks back', async () => {
    const [ana, ben] = [await person('Ana Lopez'), await person('Ben Ito')], mixer = await event();
    await inOnListing(t.db, ana, mixer, NOW);
    await pickOnListing(t.db, { me: ana, listingId: mixer, answer: 'in', people: [ben], typed: [], now: NOW });
    await cantOnListing(t.db, ana, mixer, later(1));
    expect(await outingOf(mixer, ana)).toBeNull();
    expect(await mineOnListing(t.db, ana, mixer)).toMatchObject({ last: 'cant', picks: [] });
  });
});

describe('a Go with number and picked people must both hold', () => {
  async function story(order: 'panel first' | 'card first') {
    const [a, b, c, d] = [await person('Ana Lopez'), await person('Ben Ito'), await person('Cy Ode'), await person('Dee Park')], mixer = await event();
    if (order === 'panel first') { await goWith(t.db, a, mixer, 4, NOW); await pickOnListing(t.db, { me: a, listingId: mixer, answer: 'maybe', people: [b], typed: [], now: later(1) }); }
    else { await pickOnListing(t.db, { me: a, listingId: mixer, answer: 'maybe', people: [b], typed: [], now: NOW }); await goWith(t.db, a, mixer, 4, later(1)); }
    await inOnListing(t.db, b, mixer, later(2));
    // B is in, but only two would go: A holds at least 4.
    expect(await outingOf(mixer, a)).toBeNull();
    await goWith(t.db, c, mixer, 2, later(3));
    await goWith(t.db, d, mixer, 2, later(4));
    expect(await outingOf(mixer, a)).not.toBeNull();
    const { rows: [mine] } = await t.db.query<{ id: string }>('select id from campus_pact_party where event_key=$1 and person_id=$2', [`listing:${mixer}`, a]);
    expect((await matches(mixer)).flatMap(m => m.parties).find(p => p.party === mine.id)!.conditions).toEqual([{ kind: 'people', source: 'card' }, { kind: 'count', n: 4, source: 'panel' }]);
  }
  it('number from the panel first, then picks', () => story('panel first'));
  it('picks first, then the number', () => story('card first'));
});

describe('the card’s list', () => {
  it('people you know, most-seen first, at most eight, by a handle only you can use on this event', async () => {
    const ana = await person('Ana Lopez'), others = [];
    for (let n = 0; n < 10; n++) others.push(await person(`P${n} X`));
    await group([ana, ...others]);
    const mixer = await event(), people = await cardPeople(t.db, ana, mixer);
    expect(people).toHaveLength(8);
    expect(people.map(p => p.personId)).not.toContain(ana);
    const handle = pickHandle(ana, mixer, people[0].personId);
    expect(readHandle(ana, mixer, handle)).toBe(people[0].personId);
    expect(readHandle(others[0], mixer, handle)).toBeNull();
    expect(readHandle(ana, await event(), handle)).toBeNull();
  });
  it('Bring someone offers only the people who said Maybe and are not in', async () => {
    const [ana, ben, cy] = [await person('Ana Lopez'), await person('Ben Ito'), await person('Cy Ode')], mixer = await event();
    await group([ana, ben, cy]);
    await pickOnListing(t.db, { me: ben, listingId: mixer, answer: 'maybe', people: [cy], typed: [], now: NOW });
    expect((await cardPeople(t.db, ana, mixer, 'maybe')).map(p => p.personId)).toEqual([ben]);
  });
});
