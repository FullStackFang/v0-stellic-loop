// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { findCampus } from '@/lib/campus/listings';
import {
  checkIn, claimOwnCode, codeOf, consented, giveConsent, hideAttendance, knownByTies, laptopHash, lumaProfileId, membersGoing, ownWeek,
  recordAttendance, recordGuests, removeMe, serviceEventsSeen, tieWeight, titleLikeness, withdrawConsent,
} from '@/lib/campus/agent';
import { knownTo, timesOut } from '@/lib/campus/knows';

// Spec: openspec/changes/browser-agent-cross-service/specs (own-attendance, co-attendance-ties, attendance-consent,
// going-together).
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { process.env.LOOPD_GUEST_KEY = 'k'.repeat(40); t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from campus_listing'); await t.db.query('delete from campus_guest_refused'); });

const DAY = 86400000, now = new Date('2026-12-05T15:00:00Z');
const at = (days: number) => new Date(now.getTime() + days * DAY).toISOString();
async function person(name: string, consent = true) {
  const cornell = (await findCampus(t.db, 'cornell'))!;
  const { id } = await makePerson(t.db, name);
  await t.db.query('insert into campus_person(person_id,campus_id) values($1,$2)', [id, cornell.id]);
  if (consent) await giveConsent(t.db, id, now);
  return id;
}
const party = (over: object = {}) => ({ link: 'https://luma.com/xxt9r305', title: 'Cornell EMBA Holiday Party', starts: at(2), place: 'Old Ezra’s', host: 'Cornell EMBA (unofficial)', status: 'going', ...over });
const hashes = (ids: string[]) => ids.map(id => laptopHash('luma', id));
const statusOf = async (personId: string) => (await t.db.query<{ status: string }>('select status from campus_attendance where person_id=$1', [personId])).rows.map(row => row.status);

describe('own attendance', () => {
  it('arrives without entering it again, and a cancel is kept as a change', async () => {
    const ana = await person('Ana Lopez');
    expect(await recordAttendance(t.db, ana, [party()], now)).toBe(1);
    expect((await ownWeek(t.db, ana, now)).map(row => row.title)).toEqual(['Cornell EMBA Holiday Party']);
    await recordAttendance(t.db, ana, [party({ status: 'cancelled', link: 'https://lu.ma/xxt9r305' })], now);
    expect(await statusOf(ana)).toEqual(['cancelled']);
    expect(await ownWeek(t.db, ana, now)).toEqual([]);
    const { rows } = await t.db.query('select from_status,to_status from campus_attendance_change where person_id=$1 order by id', [ana]);
    expect(rows).toEqual([{ from_status: null, to_status: 'going' }, { from_status: 'going', to_status: 'cancelled' }]);
  });

  it('keeps nothing before the consent, or after it is withdrawn', async () => {
    const ana = await person('Ana Lopez', false);
    expect(await recordAttendance(t.db, ana, [party()], now)).toBe(0);
    await giveConsent(t.db, ana, now); expect(await consented(t.db, ana)).toBe(true);
    await withdrawConsent(t.db, ana, now);
    expect(await recordAttendance(t.db, ana, [party()], now)).toBe(0);
  });

  it('drops what is not an event page, has no title or start, or a status not on the list', async () => {
    const ana = await person('Ana Lopez');
    expect(await recordAttendance(t.db, ana, [party({ link: 'https://luma.com/home' }), party({ title: ' ' }), party({ starts: 'soon' }), party({ status: 'maybe' })], now)).toBe(0);
  });

  it('is one event under two links: the same party on CampusGroups and Luma', async () => {
    const ana = await person('Ana Lopez'), cornell = (await findCampus(t.db, 'cornell'))!;
    const { rows: [feed] } = await t.db.query<{ id: string }>("insert into campus_listing(campus_id,origin,feed_item_id,title,place_text,starts_at) values($1,'hand','x','EMBA Holiday Party 2027','Old Ezra’s',$2) returning id", [cornell.id, new Date(Date.parse(at(2)) + 10 * 60000).toISOString()]);
    await t.db.query("update campus_listing set title='Cornell EMBA Holiday Party' where id=$1", [feed.id]);
    await recordAttendance(t.db, ana, [party()], now);
    const { rows } = await t.db.query<{ listing_id: string; matched_by: string }>('select listing_id,matched_by from campus_event_link');
    expect(rows).toEqual([{ listing_id: feed.id, matched_by: 'match' }]);
  });

  it('keeps two events apart that start together with unrelated titles', async () => {
    const ana = await person('Ana Lopez'), cornell = (await findCampus(t.db, 'cornell'))!;
    await t.db.query("insert into campus_listing(campus_id,origin,title,starts_at) values($1,'hand','Robotics night',$2)", [cornell.id, at(2)]);
    await recordAttendance(t.db, ana, [party()], now);
    expect((await t.db.query("select matched_by from campus_event_link")).rows).toEqual([{ matched_by: 'new' }]);
    expect(titleLikeness('Robotics night', 'Cornell EMBA Holiday Party')).toBe(0);
  });

  it('shows an invitation-only dinner to the people going and those who know them, and to no one else', async () => {
    const ana = await person('Ana Lopez'), bea = await person('Bea Park'), cy = await person('Cy Moss'), cornell = (await findCampus(t.db, 'cornell'))!;
    await recordAttendance(t.db, ana, [party({ link: 'https://luma.com/dinner8', title: 'Founders dinner' })], now);
    const [dinner] = (await ownWeek(t.db, ana, now)).map(row => row.id);
    expect(await serviceEventsSeen(t.db, bea, [cornell.id], new Set([ana]), now)).toEqual([dinner]);
    expect(await serviceEventsSeen(t.db, cy, [cornell.id], new Set(), now)).toEqual([]);
    expect(await serviceEventsSeen(t.db, ana, [cornell.id], new Set(), now)).toEqual([dinner]);
  });

  it('Hide from Loopd: the row goes, nobody sees them on it, the next send does not bring it back, and an event only they brought is gone', async () => {
    const ana = await person('Ana Lopez'), cornell = (await findCampus(t.db, 'cornell'))!;
    await recordAttendance(t.db, ana, [party({ link: 'https://luma.com/dentist', title: 'Dentist' })], now);
    const [row] = await ownWeek(t.db, ana, now);
    await hideAttendance(t.db, ana, row.id, now);
    expect(await ownWeek(t.db, ana, now)).toEqual([]);
    expect((await membersGoing(t.db, [row.id])).get(row.id)).toBeUndefined();
    await recordAttendance(t.db, ana, [party({ link: 'https://luma.com/dentist', title: 'Dentist' })], now);
    expect(await ownWeek(t.db, ana, now)).toEqual([]);
    expect(await serviceEventsSeen(t.db, ana, [cornell.id], new Set(), now)).toEqual([]);
  });
});

describe('guests as codes, ties and who you know', () => {
  it('keeps codes, never the hash it received; a refused code is dropped', async () => {
    const ana = await person('Ana Lopez');
    await recordAttendance(t.db, ana, [party()], now);
    const sent = hashes(['usr-aaaaaaaa', 'usr-bbbbbbbb']);
    await removeMe(t.db, 'https://luma.com/user/usr-bbbbbbbb', now);
    expect(await recordGuests(t.db, ana, 'https://luma.com/xxt9r305', sent, now)).toBe(1);
    const { rows } = await t.db.query<{ code: string }>('select code from campus_guest_code');
    expect(rows).toEqual([{ code: codeOf(sent[0]) }]);
    const everything = JSON.stringify((await t.db.query('select * from campus_guest_code, campus_guest_refused')).rows);
    for (const hash of sent) expect(everything).not.toContain(hash);
  });

  it('takes guests only for the person’s own events', async () => {
    const ana = await person('Ana Lopez'), ben = await person('Ben Ito');
    await recordAttendance(t.db, ana, [party()], now);
    expect(await recordGuests(t.db, ben, 'https://luma.com/xxt9r305', hashes(['usr-aaaaaaaa']), now)).toBe(0);
  });

  it('weighs a dinner over a party, recent over old, and both checked in double', () => {
    expect(tieWeight(8, false, 0)).toBeGreaterThan(tieWeight(300, false, 0));
    expect(tieWeight(8, false, 7)).toBeGreaterThan(tieWeight(8, false, 365));
    expect(tieWeight(8, true, 0)).toBeCloseTo(2 * tieWeight(8, false, 0));
  });

  it('a code joins its person once: Abhi’s past events with Stephen are his when he connects; another account is refused', async () => {
    const stephen = await person('Stephen Fang'), abhi = await person('Abhi Rao'), eve = await person('Eve Hart');
    for (let n = 0; n < 4; n++) {
      const link = `https://luma.com/dinner${n}`;
      await recordAttendance(t.db, stephen, [party({ link, title: `Dinner number ${n}`, starts: at(-10 - n), guests: 8 })], now);
      await recordGuests(t.db, stephen, link, hashes(['usr-abhi0001']), now);
    }
    expect((await knownByTies(t.db, stephen)).has(abhi)).toBe(false);
    expect(await claimOwnCode(t.db, abhi, 'luma', laptopHash('luma', 'usr-abhi0001'), now)).toBe('joined');
    expect((await knownByTies(t.db, stephen)).has(abhi)).toBe(true);
    expect((await knownTo(t.db, stephen)).get(abhi)).toBe('Went to things with you');
    expect(await claimOwnCode(t.db, eve, 'luma', laptopHash('luma', 'usr-abhi0001'), now)).toBe('refused');
    expect((await t.db.query('select person_id from campus_code_claim_refused')).rows).toEqual([{ person_id: eve }]);
  });

  it('never shows a code: ties with someone who never joined are not among who you know', async () => {
    const ana = await person('Ana Lopez');
    for (let n = 0; n < 5; n++) {
      const link = `https://luma.com/run${n}`;
      await recordAttendance(t.db, ana, [party({ link, title: `Run ${n}`, starts: at(-3 - n), guests: 4 })], now);
      await recordGuests(t.db, ana, link, hashes(['usr-stranger1']), now);
    }
    expect([...(await knownTo(t.db, ana)).keys()]).toEqual([]);
    expect((await t.db.query('select count(*)::int as n from campus_tie')).rows[0].n).toBe(1);
  });

  it('Remove me deletes a code’s ties and refuses it for good, and says nothing either way', async () => {
    const ana = await person('Ana Lopez');
    await recordAttendance(t.db, ana, [party({ starts: at(-1) })], now);
    await recordGuests(t.db, ana, 'https://luma.com/xxt9r305', hashes(['usr-gone0001']), now);
    await removeMe(t.db, 'luma.com/user/usr-gone0001', now);
    expect((await t.db.query('select count(*)::int as n from campus_tie')).rows[0].n).toBe(0);
    expect((await t.db.query('select count(*)::int as n from campus_guest_code')).rows[0].n).toBe(0);
    await removeMe(t.db, 'https://luma.com/user/usr-never0001', now);
    expect(lumaProfileId('https://evil.test/user/usr-abc123')).toBeNull();
  });

  it('times out together counts a Luma event both checked in at', async () => {
    const ana = await person('Ana Lopez'), dev = await person('Dev Shah');
    for (const who of [ana, dev]) await recordAttendance(t.db, who, [party({ starts: at(-1) })], now);
    const [row] = await ownWeek(t.db, ana, now);
    expect((await timesOut(t.db, ana)).get(dev)).toBeUndefined();
    await checkIn(t.db, ana, row.id, now); await checkIn(t.db, dev, row.id, now);
    expect((await timesOut(t.db, ana)).get(dev)).toBe(1);
  });
});

describe('deletion', () => {
  it('deleting an account leaves none of its attendance, codes or ties', async () => {
    const ana = await person('Ana Lopez'), ben = await person('Ben Ito');
    for (const who of [ana, ben]) await recordAttendance(t.db, who, [party({ starts: at(-1) })], now);
    await claimOwnCode(t.db, ana, 'luma', laptopHash('luma', 'usr-ana00001'), now);
    const { applyDeletionTombstones } = await import('@/lib/emba/privacy');
    await applyDeletionTombstones(t.db, [ana]);
    for (const table of ['campus_attendance', 'campus_code_claim', 'campus_attendance_change']) expect((await t.db.query(`select count(*)::int as n from ${table} where person_id=$1`, [ana])).rows[0].n).toBe(0);
    expect((await t.db.query('select count(*)::int as n from campus_tie where a=$1 or b=$1', [ana])).rows[0].n).toBe(0);
  });
});

describe('suggested groups', () => {
  it('finds four classmates who keep going to things together, names it from the host, and shows each only the members they know', async () => {
    const { findSets, suggestGroups, suggestionsFor } = await import('@/lib/campus/suggest-groups');
    const people = await Promise.all(['Stephen Fang', 'Abhi Rao', 'Cara Lim', 'Josh Bell'].map(name => person(name)));
    const dana = await person('Dana Cole');
    for (let n = 0; n < 4; n++) for (const who of people)
      await recordAttendance(t.db, who, [party({ link: `https://luma.com/emba${n}`, title: `EMBA night ${n}`, starts: at(-5 - n * 7), guests: 20 })], now);
    expect(await suggestGroups(t.db, now)).toBe(1);
    expect(await suggestGroups(t.db, now)).toBe(0);
    const { rows: [made] } = await t.db.query<{ name: string }>('select name from campus_group_suggestion');
    expect(made.name).toBe('Cornell EMBA (unofficial)');
    const mine = await suggestionsFor(t.db, people[0], new Set([people[1]]));
    expect(mine).toEqual([expect.objectContaining({ name: 'Cornell EMBA (unofficial)', members: [people[1]] })]);
    expect(await suggestionsFor(t.db, dana, new Set(people))).toEqual([]);
    expect(findSets([{ a: 'x', b: 'y' }])).toEqual([]);
  });
});

describe('the campus list', () => {
  it('does not carry an event that came only from someone’s Luma', async () => {
    const { weekListings } = await import('@/lib/campus/listings');
    const ana = await person('Ana Lopez'), cornell = (await findCampus(t.db, 'cornell'))!;
    await recordAttendance(t.db, ana, [party({ starts: new Date(Date.now() + 2 * DAY).toISOString() })]);
    expect((await weekListings(t.db, cornell)).map(each => each.title)).not.toContain('Cornell EMBA Holiday Party');
  });
});
