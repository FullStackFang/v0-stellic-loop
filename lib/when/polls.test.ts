// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { createPoll, myPolls, pollView, recordOpen, saveAnswer, updatePoll } from './polls';
import { pollIcs, sendPoll, shareMessage } from './send';
import { slotsOf } from './slots';

vi.mock('server-only', () => ({}));

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); });

const NOW = new Date('2026-11-22T12:00:00Z'), TUE7 = '2026-12-02T00:00:00.000Z', TUE8 = '2026-12-02T01:00:00.000Z', THU7 = '2026-12-04T00:00:00.000Z';
const BASE = { title: 'Problem set night', startDate: '2026-11-30', endDate: '2026-12-04', hourStart: 17, hourEnd: 22, timezone: 'America/New_York', expectedSize: 7, deadline: '2026-11-27T23:00:00.000Z', threshold: 'two_thirds' };
const who = async (name: string) => ({ personId: (await makePerson(t.db, name)).id });
const poll = async (maker: { personId: string }, over: Record<string, unknown> = {}) => (await createPoll(t.db, maker, { ...BASE, ...over }, NOW)).id;
const count = async (sql: string, values: unknown[] = []) => (await t.db.query<{ n: number }>(`select count(*)::int as n from ${sql}`, values)).rows[0].n;

it('makes a poll with a 12 character address, and shows it to its maker and to a visitor', async () => {
  const maya = await who('Maya'), id = await poll(maya);
  expect(id).toMatch(/^[A-Za-z0-9_-]{12}$/);
  const mine = await pollView(t.db, maya, id), theirs = await pollView(t.db, null, id);
  expect(mine).toMatchObject({ id, seriesId: id, title: 'Problem set night', status: 'open', ready: false, size: 7, needed: 5, answered: [], counts: {}, mine: null, best: [], chosen: null, isOrganizer: true, organizer: { name: 'Maya' }, deadline: '2026-11-27T23:00:00.000Z' });
  expect(mine!.frame).toEqual({ startDate: '2026-11-30', endDate: '2026-12-04', hourStart: 17, hourEnd: 22, timezone: 'America/New_York', weekends: true });
  expect(theirs!.isOrganizer).toBe(false);
  expect(await count(`when_event where kind='poll_created' and poll_id=$1`, [id])).toBe(1);
});

it('refuses a poll that makes no sense', async () => {
  const maya = await who('Maya');
  for (const bad of [{ title: '   ' }, { timezone: 'Mars/Olympus' }, { hourEnd: 17 }, { endDate: '2027-03-02' }, { endDate: '2026-11-29' }, { deadline: '2026-11-21T00:00:00.000Z' }, { deadline: 'soon' }, { deadline: '2027-12-01T00:00:00.000Z' }, { expectedSize: 1 }, { threshold: 'most' }, { startDate: '2026-13-01' }])
    await expect(poll(maya, bad)).rejects.toMatchObject({ code: 'invalid' });
  expect(await count('when_poll')).toBe(0);
});

it('takes a run of up to three months, and refuses more times than one answer can hold', async () => {
  const maya = await who('Maya'), id = await poll(maya, { endDate: '2027-03-01' });
  expect((await pollView(t.db, maya, id))!.frame).toMatchObject({ startDate: '2026-11-30', endDate: '2027-03-01' });
  await expect(poll(maya, { endDate: '2027-02-28', hourStart: 0, hourEnd: 24 })).rejects.toMatchObject({ code: 'long' });
});

it('takes a last day to answer up to a year away', async () => {
  const maya = await who('Maya'), id = await poll(maya, { startDate: '2027-11-15', endDate: '2027-11-19', deadline: '2027-11-14T23:00:00.000Z' });
  expect((await pollView(t.db, maya, id))!.deadline).toBe('2027-11-14T23:00:00.000Z');
});

it('lets one person make ten polls in a day and no more', async () => {
  const maya = await who('Maya');
  for (let i = 0; i < 10; i++) await poll(maya);
  await expect(poll(maya)).rejects.toMatchObject({ code: 'limit' });
  expect(await createPoll(t.db, maya, { ...BASE }, new Date(NOW.getTime() + 25 * 3_600_000))).toHaveProperty('id');
});

it('keeps a person\'s hours, and a later answer replaces the earlier one', async () => {
  const maya = await who('Maya'), josh = await who('Josh'), id = await poll(maya);
  expect(await saveAnswer(t.db, josh, { pollId: id, slots: [TUE7, TUE8] }, NOW)).toEqual({ ready: false });
  let view = await pollView(t.db, josh, id);
  expect(view).toMatchObject({ counts: { [TUE7]: 1, [TUE8]: 1 }, answered: [{ personId: josh.personId, name: 'Josh' }], mine: { slots: [TUE7, TUE8], draft: false } });
  await saveAnswer(t.db, josh, { pollId: id, slots: [THU7] }, NOW);
  view = await pollView(t.db, josh, id);
  expect(view!.counts).toEqual({ [THU7]: 1 });
  expect(view!.answered).toHaveLength(1);
  expect(await count('when_answer')).toBe(1);
});

it('refuses an hour the poll does not have, the same hour twice, and a poll that is not there', async () => {
  const maya = await who('Maya'), id = await poll(maya);
  await expect(saveAnswer(t.db, maya, { pollId: id, slots: ['2026-12-01T10:00:00.000Z'] }, NOW)).rejects.toMatchObject({ code: 'invalid' });
  await expect(saveAnswer(t.db, maya, { pollId: id, slots: [TUE7, TUE7] }, NOW)).rejects.toMatchObject({ code: 'invalid' });
  await expect(saveAnswer(t.db, maya, { pollId: id, slots: 'all' }, NOW)).rejects.toMatchObject({ code: 'invalid' });
  await expect(saveAnswer(t.db, maya, { pollId: 'AAAAAAAAAAAA', slots: [] }, NOW)).rejects.toMatchObject({ code: 'not_found' });
  expect(await count('when_answer')).toBe(0);
});

it('has nothing to show for an address that is malformed or unknown', async () => {
  expect(await pollView(t.db, null, 'nope')).toBeNull();
  expect(await pollView(t.db, null, 'x'.repeat(12))).toBeNull();
  expect(await pollView(t.db, null, "x'; drop table")).toBeNull();
});

it('tells the organizer once, when the third answer gives a time enough people', async () => {
  const maya = await who('Maya'), people = [await who('Josh'), await who('Priya'), await who('Leo'), await who('Dana')], id = await poll(maya, { expectedSize: 4, threshold: 'majority' });
  expect(await saveAnswer(t.db, people[0], { pollId: id, slots: [TUE7] }, NOW)).toEqual({ ready: false });
  expect(await saveAnswer(t.db, people[1], { pollId: id, slots: [TUE7, TUE8] }, NOW)).toEqual({ ready: false });
  expect(await saveAnswer(t.db, people[2], { pollId: id, slots: [TUE7] }, NOW)).toEqual({ ready: true });
  expect(await saveAnswer(t.db, people[3], { pollId: id, slots: [TUE7] }, NOW)).toEqual({ ready: false });
  const view = await pollView(t.db, maya, id);
  expect(view).toMatchObject({ ready: true, status: 'open', size: 4, needed: 3 });
  expect(view!.best[0]).toMatchObject({ at: TUE7 });
  expect(view!.best[0].people.map(each => each.name).sort()).toEqual(['Dana', 'Josh', 'Leo', 'Priya']);
  expect((await t.db.query('select ready_met from when_poll where id=$1', [id])).rows).toEqual([{ ready_met: true }]);
  expect((await t.db.query('select person_id,kind,state from when_message')).rows).toEqual([{ person_id: maya.personId, kind: 'ready', state: 'queued' }]);
  expect(await count(`when_event where kind='poll_ready'`)).toBe(1);
});

it('tells the organizer once when two answers arrive together', async () => {
  const maya = await who('Maya'), people = [await who('Josh'), await who('Priya'), await who('Leo'), await who('Dana')], id = await poll(maya, { expectedSize: 4, threshold: 'majority' });
  await saveAnswer(t.db, people[0], { pollId: id, slots: [TUE7] }, NOW);
  await saveAnswer(t.db, people[1], { pollId: id, slots: [TUE7] }, NOW);
  const both = await Promise.all([saveAnswer(t.db, people[2], { pollId: id, slots: [TUE7] }, NOW), saveAnswer(t.db, people[3], { pollId: id, slots: [TUE7] }, NOW)]);
  expect(both.filter(each => each.ready)).toHaveLength(1);
  expect(await count('when_message')).toBe(1);
});

it('counts a browser that opens a poll once, however often it comes back', async () => {
  const id = await poll(await who('Maya')), a = 'a'.repeat(32), b = 'b'.repeat(32);
  await recordOpen(t.db, id, a); await recordOpen(t.db, id, a); await recordOpen(t.db, id, b);
  await recordOpen(t.db, id, 'not a visitor'); await recordOpen(t.db, 'AAAAAAAAAAAA', a);
  expect(await count(`when_event where kind='poll_opened'`)).toBe(2);
});

it('lets a deleted account take its polls and answers with it', async () => {
  const maya = await who('Maya'), josh = await who('Josh'), id = await poll(maya), other = await poll(josh);
  await saveAnswer(t.db, josh, { pollId: id, slots: [TUE7] }, NOW);
  await t.db.query('delete from person where id=$1', [josh.personId]);
  expect((await pollView(t.db, maya, id))!.answered).toEqual([]);
  expect(await pollView(t.db, maya, other)).toBeNull();
});

it('leaves weekends out of a poll when asked, and refuses a poll with no days left', async () => {
  const maya = { personId: (await makePerson(t.db, 'Maya')).id }, base = { title: 'Lunch', hourStart: 12, hourEnd: 13, timezone: 'America/New_York', expectedSize: 3, deadline: '2026-11-25T23:00:00.000Z', threshold: 'majority', weekends: '0' };
  const { id } = await createPoll(t.db, maya, { ...base, startDate: '2026-11-27', endDate: '2026-11-30' }, new Date('2026-11-22T12:00:00Z'));
  expect((await pollView(t.db, maya, id))!.frame.weekends).toBe(false);
  await expect(saveAnswer(t.db, maya, { pollId: id, slots: ['2026-11-28T17:00:00.000Z'] })).rejects.toMatchObject({ code: 'invalid' });
  await expect(createPoll(t.db, maya, { ...base, startDate: '2026-11-28', endDate: '2026-11-29' }, new Date('2026-11-22T12:00:00Z'))).rejects.toMatchObject({ code: 'invalid' });
});

it('keeps how long the meeting runs, an hour unless said', async () => {
  const maya = await who('Maya');
  expect((await pollView(t.db, maya, await poll(maya)))!.minutes).toBe(60);
  expect((await pollView(t.db, maya, await poll(maya, { duration: '45' })))!.minutes).toBe(45);
  await expect(poll(maya, { duration: 50 })).rejects.toMatchObject({ code: 'invalid' });
});

it('lets the organizer change an open poll, and drops only the hours the new plan no longer has', async () => {
  const maya = await who('Maya'), josh = await who('Josh'), id = await poll(maya);
  await saveAnswer(t.db, josh, { pollId: id, slots: [TUE7, TUE8, THU7] }, NOW);
  const next = { pollId: id, title: 'Pitch practice', startDate: '2026-11-30', endDate: '2026-12-02', hourStart: 19, hourEnd: 20, expectedSize: 4, deadline: '2026-11-28T23:00:00.000Z', threshold: 'majority', weekends: '0', duration: 90 };
  await expect(updatePoll(t.db, josh, next, NOW)).rejects.toMatchObject({ code: 'forbidden' });
  await expect(updatePoll(t.db, maya, { ...next, endDate: '2026-11-29' }, NOW)).rejects.toMatchObject({ code: 'invalid' });
  await expect(updatePoll(t.db, maya, { ...next, pollId: 'AAAAAAAAAAAA' }, NOW)).rejects.toMatchObject({ code: 'not_found' });
  await updatePoll(t.db, maya, next, NOW);
  const view = await pollView(t.db, josh, id);
  expect(view).toMatchObject({ id, title: 'Pitch practice', size: 4, needed: 3, minutes: 90, threshold: 'majority', deadline: '2026-11-28T23:00:00.000Z', mine: { slots: [TUE7], draft: false }, counts: { [TUE7]: 1 } });
  expect(view!.frame).toEqual({ startDate: '2026-11-30', endDate: '2026-12-02', hourStart: 19, hourEnd: 20, timezone: 'America/New_York', weekends: false });
});

it('does not change a poll whose time is set', async () => {
  const maya = await who('Maya'), id = await poll(maya);
  await saveAnswer(t.db, maya, { pollId: id, slots: [TUE7] }, NOW);
  await sendPoll(t.db, maya, { pollId: id, slot: TUE7 }, NOW);
  await expect(updatePoll(t.db, maya, { ...BASE, pollId: id, title: 'Other' }, NOW)).rejects.toMatchObject({ code: 'sent' });
});

it('lists the polls a person made or answered, the newest first', async () => {
  const maya = await who('Maya'), josh = await who('Josh'), dana = await who('Dana');
  const first = (await createPoll(t.db, maya, { ...BASE }, NOW)).id, second = (await createPoll(t.db, maya, { ...BASE, title: 'Second' }, new Date(NOW.getTime() + 1000))).id;
  await saveAnswer(t.db, josh, { pollId: first, slots: [TUE7] }, NOW);
  expect((await myPolls(t.db, maya)).map(each => each.id)).toEqual([second, first]);
  expect(await myPolls(t.db, josh)).toMatchObject([{ id: first, title: 'Problem set night', status: 'open', ready: false, isOrganizer: false, organizerName: 'Maya', answered: 1, size: 7, mine: true, chosenSlot: null, durationMin: 60 }]);
  expect(await myPolls(t.db, dana)).toEqual([]);
});

it('paints a half-hour meeting in half hours, and carries answers when the length changes', async () => {
  const maya = await who('Maya'), sam = await who('Sam'), id = await poll(maya, { duration: 30 });
  expect((await pollView(t.db, maya, id))!.frame.step).toBe(30);
  const HALF = '2026-12-02T00:30:00.000Z', LATER = '2026-12-02T01:30:00.000Z';
  await saveAnswer(t.db, sam, { pollId: id, slots: [TUE7, HALF, LATER] }, NOW);
  // Longer squares: 7 pm was painted in full, 8 pm only in its second half.
  await updatePoll(t.db, maya, { ...BASE, pollId: id, duration: 60 }, NOW);
  let view = await pollView(t.db, sam, id);
  expect(view!.frame.step).toBeUndefined();
  expect(view!.mine!.slots).toEqual([TUE7]);
  await expect(saveAnswer(t.db, sam, { pollId: id, slots: [HALF] }, NOW)).rejects.toMatchObject({ code: 'invalid' });
  // Shorter squares: the hour becomes its quarters.
  await updatePoll(t.db, maya, { ...BASE, pollId: id, duration: 15 }, NOW);
  view = await pollView(t.db, sam, id);
  expect(view!.frame.step).toBe(15);
  expect(view!.mine!.slots).toEqual([TUE7, '2026-12-02T00:15:00.000Z', HALF, '2026-12-02T00:45:00.000Z']);
});

it('lets a poll say where it is: kept tidy, changed by an edit, and passed on in the words and the calendar file', async () => {
  const maya = await who('Maya');
  expect((await pollView(t.db, maya, await poll(maya)))!.place).toBeNull();
  expect((await pollView(t.db, maya, await poll(maya, { place: '   ' })))!.place).toBeNull();
  await expect(poll(maya, { place: 'x'.repeat(121) })).rejects.toMatchObject({ code: 'invalid' });
  const id = await poll(maya, { place: '  City   Hops ' });
  let view = (await pollView(t.db, maya, id))!;
  expect(view.place).toBe('City Hops');
  expect(shareMessage(view).split('\n')[0]).toBe('Problem set night at City Hops');
  const plan = { pollId: id, title: BASE.title, startDate: BASE.startDate, endDate: BASE.endDate, hourStart: 17, hourEnd: 22, expectedSize: 7, deadline: BASE.deadline, threshold: 'two_thirds' };
  await updatePoll(t.db, maya, { ...plan, place: 'Olin Library' }, NOW);
  expect((await pollView(t.db, maya, id))!.place).toBe('Olin Library');
  await saveAnswer(t.db, maya, { pollId: id, slots: [TUE7] }, NOW);
  await sendPoll(t.db, maya, { pollId: id, slot: TUE7 }, NOW);
  view = (await pollView(t.db, maya, id))!;
  expect(pollIcs(view)).toContain('LOCATION:Olin Library');
  expect(shareMessage(view)).toContain('7 to 8 pm, at Olin Library.');
  // An edit that leaves the place empty takes it away.
  const other = await poll(maya, { place: 'City Hops' });
  await updatePoll(t.db, maya, { ...plan, pollId: other, place: '' }, NOW);
  expect((await pollView(t.db, maya, other))!.place).toBeNull();
});

it('keeps the days a poll was given one by one: only those have times, and a change can add and drop them', async () => {
  const maya = await who('Maya'), id = await poll(maya, { days: '2026-12-04,2026-11-30,2026-12-02' });
  const view = (await pollView(t.db, maya, id))!, days = (frame: typeof view.frame) => [...new Set(slotsOf(frame).map(slot => slot.day))];
  // in order, with the first and last day theirs; the days between that were not picked have no times
  expect([view.frame.startDate, view.frame.endDate, days(view.frame)]).toEqual(['2026-11-30', '2026-12-04', ['2026-11-30', '2026-12-02', '2026-12-04']]);
  const at = (day: string) => slotsOf(view.frame).find(slot => slot.day === day)!.at;
  await saveAnswer(t.db, maya, { pollId: id, slots: [at('2026-12-02'), at('2026-12-04')] }, NOW);
  await updatePoll(t.db, maya, { pollId: id, title: BASE.title, startDate: BASE.startDate, endDate: BASE.endDate, hourStart: 17, hourEnd: 22, expectedSize: 7, deadline: BASE.deadline, threshold: 'two_thirds', days: ['2026-12-02', '2026-12-05'] }, NOW);
  const next = (await pollView(t.db, maya, id))!;
  // the time on the day kept stays; the day dropped takes its time with it. A Saturday is in when it is picked.
  expect([days(next.frame), next.mine?.slots]).toEqual([['2026-12-02', '2026-12-05'], [at('2026-12-02')]]);
  // every day of a run is kept as polls always were, with no list
  const run = await poll(maya, { title: 'Run', days: '2026-11-30,2026-12-01,2026-12-02' });
  expect((await pollView(t.db, maya, run))!.frame.days).toBeUndefined();
});
