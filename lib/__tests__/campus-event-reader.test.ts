// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { clearSeen, fixedCheck, readingsOf, seePlace } from '@/lib/campus/event-reader';
import { readFeeds } from '@/lib/campus/import';
import type { ModelCall } from '@/lib/campus/intent-reader';
import { findCampus } from '@/lib/campus/listings';
import { addFeed, reviewListing } from '@/lib/campus/manage';
import { tagFor } from '@/lib/campus/tags';

// Spec: openspec/changes/events-across-cornell/specs/event-reading.
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from campus_feed'); vi.unstubAllEnvs(); vi.stubEnv('EVENT_READER_MODEL', 'on'); });

const NOW = new Date('2026-11-17T17:00:00Z');
const cornell = async () => (await findCampus(t.db, 'cornell'))!;
/** A place on Cornell's list, made if the seed does not have it. */
async function place(name: string, otherNames: string[] = []) {
  const campus = await cornell(), { rows: [had] } = await t.db.query<{ id: string }>('select id from campus_place where campus_id=$1 and name=$2', [campus.id, name]);
  return had?.id ?? (await t.db.query<{ id: string }>('insert into campus_place(campus_id,name,other_names,lat,lon) values($1,$2,$3,42.45,-76.48) returning id', [campus.id, name, otherNames])).rows[0].id;
}
const calendar = (...events: { uid: string; title: string; about?: string; location?: string; url?: string }[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0',
  ...events.flatMap(event => ['BEGIN:VEVENT', `UID:${event.uid}`, `SUMMARY:${event.title}`, 'DTSTART:20261118T233000Z', 'DTEND:20261119T013000Z',
    ...event.about ? [`DESCRIPTION:${event.about}`] : [], `LOCATION:${event.location ?? 'Sign in to download the location'}`, ...event.url ? [`URL:${event.url}`] : [], 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
/** A CampusGroups feed with review on, as every new one is added (design D2). */
const feed = async () => (await addFeed(t.db, { campusId: (await cornell()).id, source: 'CampusGroups', url: 'https://feeds.test/cg.ics', review: true })).id;
const read = (text: string, call?: ModelCall) => readFeeds(t.db, { now: NOW, fetch: async () => text, read: call });
const model = (answer: object) => vi.fn<ModelCall>(async () => JSON.stringify(answer));
const listing = async (title: string) => (await t.db.query<{ id: string; waiting: boolean; hidden: boolean; placeId: string | null }>(
  'select id,waiting,hidden_at is not null as hidden,place_id as "placeId" from campus_listing where title=$1', [title])).rows[0];
const reading = async (id: string) => (await t.db.query('select kind,tags,open,open_conf as "openConf",place_id as "placeId",place_conf as "placeConf",place_why as "placeWhy",model,read_at as "readAt" from campus_listing_reading where listing_id=$1', [id])).rows[0];

describe('each new or changed feed event is read once', () => {
  it('reads a new CampusGroups event into a kind, a tag, open and a place from the list, with its reason', async () => {
    const straight = await place('Willard Straight Hall'), { id: ana } = await makePerson(t.db, 'Ana');
    await tagFor(t.db, (await cornell()).id, 'games', ana);
    await feed();
    const call = model({ kind: 'social', tags: ['board games'], open: true, open_conf: 0.95, open_why: 'All are welcome.', place: 'Willard Straight Hall', place_conf: 0.9, place_why: 'It says "in the Straight".' });
    await read(calendar({ uid: 'e1', title: 'Board games and cider', about: 'Come play, in the Straight.' }), call);
    const event = await listing('Board games and cider');
    expect(await reading(event.id)).toMatchObject({ kind: 'social', tags: ['games'], open: true, placeId: straight, placeWhy: expect.stringContaining('the Straight'), model: expect.any(String), readAt: expect.anything() });
    // Only the event's text and the campus's places go to the model: nothing about a person.
    expect(call.mock.calls[0][0].prompt).toContain('Willard Straight Hall');
  });
  it('does not ask again when the title and about text are the same, and does when they change', async () => {
    await feed();
    const call = model({ kind: 'talk', tags: [], open: true, open_conf: 0.5, open_why: null, place: null, place_conf: null, place_why: null });
    await read(calendar({ uid: 'e1', title: 'Robotics talk', about: 'Bring a friend.' }), call);
    await read(calendar({ uid: 'e1', title: 'Robotics talk', about: 'Bring a friend.' }), call);
    expect(call).toHaveBeenCalledTimes(1);
    await read(calendar({ uid: 'e1', title: 'Robotics talk', about: 'Now with pizza.' }), call);
    expect(call).toHaveBeenCalledTimes(2);
  });
});

describe('sure readings show; unsure ones wait', () => {
  it('shows a sure event at its guessed place without the founder', async () => {
    const bagels = await place('Collegetown Bagels');
    await feed();
    await read(calendar({ uid: 'e1', title: 'Bagel brunch' }), model({ kind: 'food', tags: [], open: true, open_conf: 0.93, open_why: 'Open to all.', place: 'Collegetown Bagels', place_conf: 0.9, place_why: 'Named.' }));
    expect(await listing('Bagel brunch')).toMatchObject({ waiting: false, hidden: false, placeId: bagels });
    // The next hourly read, whose feed still hides the place, keeps it.
    await read(calendar({ uid: 'e1', title: 'Bagel brunch' }));
    expect(await listing('Bagel brunch')).toMatchObject({ waiting: false, placeId: bagels });
  });
  it('keeps an unsure event waiting, with the guess and its reason for the founder', async () => {
    await place('Weill auditorium');
    await feed();
    await read(calendar({ uid: 'e1', title: 'Grand rounds' }), model({ kind: 'talk', tags: [], open: true, open_conf: 0.9, open_why: 'Open.', place: 'Weill auditorium', place_conf: 0.62, place_why: 'Usually there.' }));
    const event = await listing('Grand rounds');
    expect(event).toMatchObject({ waiting: true, hidden: true, placeId: null });
    expect((await readingsOf(t.db, [event.id])).get(event.id)).toMatchObject({ place: 'Weill auditorium', placeConf: expect.closeTo(0.62, 2), placeWhy: 'Usually there.' });
  });
});

describe('events not open to everyone', () => {
  it('reads a members-only title as not open without asking the model, and keeps it hidden', async () => {
    expect(fixedCheck('Members-only planning meeting')).toMatchObject({ open: false, model: 'rules' });
    expect(fixedCheck('Board games and cider')).toBeNull();
    await feed();
    const call = model({});
    await read(calendar({ uid: 'e1', title: 'Members-only planning meeting' }), call);
    expect(call).not.toHaveBeenCalled();
    const event = await listing('Members-only planning meeting');
    expect(await reading(event.id)).toMatchObject({ open: false, model: 'rules' });
    expect(event).toMatchObject({ waiting: true, hidden: true });
  });
});

describe('the app works the same with the reader off', () => {
  it('a model that does not answer in time leaves the event waiting with no reading, and the next read tries again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      await feed();
      const late = vi.fn<ModelCall>(() => new Promise(() => {}));
      const done = read(calendar({ uid: 'e1', title: 'Robotics talk' }), late);
      await vi.advanceTimersByTimeAsync(7000);
      await done;
      const event = await listing('Robotics talk');
      expect(event).toMatchObject({ waiting: true });
      expect(await reading(event.id)).toBeUndefined();
    } finally { vi.useRealTimers(); }
    const call = model({ kind: 'talk', tags: [], open: true, open_conf: 0.4, open_why: null, place: null, place_conf: null, place_why: null });
    await read(calendar({ uid: 'e1', title: 'Robotics talk' }), call);
    expect(call).toHaveBeenCalledTimes(1);
  });
  it('with the switch off nothing is asked and events wait as before', async () => {
    vi.stubEnv('EVENT_READER_MODEL', '');
    await feed();
    const call = model({});
    await read(calendar({ uid: 'e1', title: 'Robotics talk' }), call);
    expect(call).not.toHaveBeenCalled();
    expect(await listing('Robotics talk')).toMatchObject({ waiting: true, hidden: true });
  });
});

describe('rooms read from logged-in CampusGroups pages', () => {
  const open = { kind: 'talk', tags: [], open: true, open_conf: 0.95, open_why: 'Open.', place: null, place_conf: null, place_why: null };
  it('a hidden room becomes known for everyone, without the founder, and the first match wins', async () => {
    const bloomberg = await place('Bloomberg Center'), straight = await place('Willard Straight Hall'), { id: ana } = await makePerson(t.db, 'Ana'), { id: ben } = await makePerson(t.db, 'Ben');
    await feed();
    await read(calendar({ uid: 'e1', title: 'Founders night' }), model(open));
    const event = await listing('Founders night');
    expect(event.waiting).toBe(true);
    expect(await seePlace(t.db, ana, event.id, 'Bloomberg Center 091', NOW)).toBe('placed');
    expect(await listing('Founders night')).toMatchObject({ waiting: false, hidden: false, placeId: bloomberg });
    expect(await seePlace(t.db, ben, event.id, 'Willard Straight Hall', NOW)).toBe('kept');
    expect((await listing('Founders night')).placeId).toBe(bloomberg);
    // The founder clears it, and the next report counts.
    await clearSeen(t.db, event.id);
    expect(await seePlace(t.db, ben, event.id, 'Willard Straight Hall', NOW)).toBe('placed');
    expect((await listing('Founders night')).placeId).toBe(straight);
  });
  it('keeps text that matches no place as seen text for the founder', async () => {
    const { id: ana } = await makePerson(t.db, 'Ana');
    await feed();
    await read(calendar({ uid: 'e1', title: 'Founders night' }), model(open));
    const event = await listing('Founders night');
    expect(await seePlace(t.db, ana, event.id, 'Room 4B, the loft', NOW)).toBe('seen');
    expect((await readingsOf(t.db, [event.id])).get(event.id)?.seen).toBe('Room 4B, the loft');
    expect(await listing('Founders night')).toMatchObject({ waiting: true, placeId: null });
  });
  it('keeps a place the founder set by hand', async () => {
    const straight = await place('Willard Straight Hall'), bloomberg = await place('Bloomberg Center'), { id: ana } = await makePerson(t.db, 'Ana');
    await feed();
    await read(calendar({ uid: 'e1', title: 'Founders night' }), model(open));
    const event = await listing('Founders night');
    await reviewListing(t.db, (await cornell()).id, event.id, { placeId: straight, placeText: null, show: true });
    expect(await seePlace(t.db, ana, event.id, 'Bloomberg Center 091', NOW)).toBe('kept');
    expect((await listing('Founders night')).placeId).toBe(straight);
    void bloomberg;
  });
});
