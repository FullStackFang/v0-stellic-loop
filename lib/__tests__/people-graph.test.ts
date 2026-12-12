// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openTestDb, type TestDb } from '@/test/db';
import { seedPerson } from '@/test/team-seed';
import { createWorkspace } from '@/lib/emba/workspaces';
import { findCampus } from '@/lib/campus/listings';
import { goWith } from '@/lib/campus/intents';
import { callName, contactFor, contacts, forgetLinkTries, linkContact, pasteLinkedins, peopleReady, photoOf, setLinkedin, setNote, setPull } from '@/lib/people/contacts';
import { pairsOf, setTie, tieTable, tiesOf } from '@/lib/people/ties';
import { groupsOf, place, roster, unplace } from '@/lib/people/roster';
import { placeMap, tieMap } from '@/lib/people/tie-map';
import { gameDeck, guessTie, mayAnswer, pairOf, sayTie } from '@/lib/people/close-game';
import { createInnerGroup } from '@/lib/emba/group-tree';
import { derive, deriveProfile, profile, saveStated, type PlanFact } from '@/lib/people/group-profile';
import { answerCondition, assign, checkIn, correctedKinds, freezeForecasts, recordCondition, researchRows, toCsv } from '@/lib/people/research';
import { groupContext, openConditions, personContext } from '@/lib/people/context';

// Spec: openspec/changes/people-graph.
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => {
  await t.reset();
  for (const table of ['contact_photo', 'deal_checkin', 'turnout_forecast', 'assignment', 'stated_condition', 'group_profile', 'group_contact', 'contact_tie_mark', 'contact_tie', 'contact', 'deal_pledge']) await t.db.query(`delete from ${table}`);
  forgetLinkTries(); vi.unstubAllEnvs();
});

async function classmate(email: string, name: string, preferred: string | null = null) {
  const { rows: [row] } = await t.db.query<{ id: string }>(
    `insert into contact (email, name, preferred, cohort, source) values ($1, $2, $3, 'emba-nyc-2027', 'directory') returning id`, [email, name, preferred]);
  return row.id;
}
async function group(n: number, name: string) {
  const owner = await seedPerson(t.db, 900 + n, 'Owner');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', owner.subject);
  const made = await createWorkspace(t.db, owner, { name, description: '', namespace: `pg-test-${n}` });
  return { orgId: made.orgId, loopId: made.loopId, owner };
}

describe('contacts', () => {
  it('is ready, keeps one contact per email, and calls people by their preferred name', async () => {
    expect(await peopleReady(t.db)).toBe(true);
    const ann = await classmate('ab12@cornell.edu', 'Annabel Able', 'Ann');
    expect(await contactFor(t.db, '  AB12@Cornell.edu ', 'pledge')).toBe(ann);
    const [row] = await contacts(t.db, 'emba-nyc-2027');
    expect([row.name, row.source, callName(row)]).toEqual(['Annabel Able', 'directory', 'Ann Able']);
  });
  it('links an account only by a verified email, keeps the first account, and makes a contact for a new sign-in', async () => {
    const ann = await classmate('ab12@cornell.edu', 'Ann Able');
    const first = await seedPerson(t.db, 1, 'Ann'), second = await seedPerson(t.db, 2, 'Impostor');
    await linkContact(t.db, first.personId, 'AB12@cornell.edu');
    await linkContact(t.db, second.personId, 'ab12@cornell.edu');
    const { rows } = await t.db.query<{ id: string; person: string | null }>('select id, person_id as person from contact order by created_at');
    expect(rows.find(row => row.id === ann)?.person).toBe(first.personId);
    expect(rows.filter(row => row.person === second.personId)).toHaveLength(0);
    const third = await seedPerson(t.db, 3, 'New');
    await linkContact(t.db, third.personId, 'new@cornell.edu');
    expect((await t.db.query('select 1 from contact where email = $1 and person_id = $2 and source = $3', ['new@cornell.edu', third.personId, 'sign_in'])).rows).toHaveLength(1);
  });
  it('a typed pledge email links nobody', async () => {
    const id = await contactFor(t.db, 'cd34@cornell.edu', 'pledge');
    expect((await t.db.query<{ person: string | null }>('select person_id as person from contact where id = $1', [id])).rows[0].person).toBeNull();
  });
});

describe('linkedin and photos', () => {
  it('keeps a LinkedIn in one spelling, refuses a non-profile and one someone else has, and clears on empty', async () => {
    const ann = await classmate('ab12@cornell.edu', 'Annabel Able'), bo = await classmate('bc34@cornell.edu', 'Bo Baker');
    await setLinkedin(t.db, ann, 'linkedin.com/in/Annabel-Able/?utm=x');
    expect((await contacts(t.db, 'emba-nyc-2027')).find(row => row.id === ann)?.linkedin).toBe('https://www.linkedin.com/in/annabel-able');
    await expect(setLinkedin(t.db, bo, 'https://example.com/annabel')).rejects.toThrow(/not a LinkedIn/);
    await expect(setLinkedin(t.db, bo, 'https://www.linkedin.com/in/annabel-able')).rejects.toThrow(/Annabel Able already has/);
    await setLinkedin(t.db, ann, '');
    expect((await contacts(t.db, 'emba-nyc-2027')).find(row => row.id === ann)?.linkedin).toBeNull();
  });

  it('matches pasted lines by email or by a name only one person has, and hands back the rest', async () => {
    await classmate('ab12@cornell.edu', 'Annabel Able', 'Ann'); await classmate('jo1@cornell.edu', 'José Núñez');
    await classmate('s1@cornell.edu', 'Sam Smith'); await classmate('s2@cornell.edu', 'Sam Smith');
    const { set, left } = await pasteLinkedins(t.db, 'emba-nyc-2027', [
      'Ann Able - https://www.linkedin.com/in/ann-able', 'linkedin.com/in/jose-n, jose nunez', 's2@cornell.edu\tlinkedin.com/in/sam-two',
      'Sam Smith linkedin.com/in/sam-who', 'Nobody Here linkedin.com/in/nobody', 'Ann Able but no link', ''].join('\n'));
    expect(set).toBe(3);
    expect(left).toEqual(['Sam Smith linkedin.com/in/sam-who', 'Nobody Here linkedin.com/in/nobody', 'Ann Able but no link']);
    const byEmail = new Map((await contacts(t.db, 'emba-nyc-2027')).map(row => [row.email, row.linkedin]));
    expect([byEmail.get('ab12@cornell.edu'), byEmail.get('jo1@cornell.edu'), byEmail.get('s2@cornell.edu'), byEmail.get('s1@cornell.edu')])
      .toEqual(['https://www.linkedin.com/in/ann-able', 'https://www.linkedin.com/in/jose-n', 'https://www.linkedin.com/in/sam-two', null]);
  });

  it('serves a photo only for a contact that has one, and says so on the list', async () => {
    const ann = await classmate('ab12@cornell.edu', 'Annabel Able'), bo = await classmate('bc34@cornell.edu', 'Bo Baker');
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(200, 1)]);
    await t.db.query("insert into contact_photo (contact_id, image, source) values ($1, $2, 'directory')", [ann, jpeg]);
    expect((await photoOf(t.db, ann))?.equals(jpeg)).toBe(true);
    expect(await photoOf(t.db, bo)).toBeNull();
    expect(await photoOf(t.db, 'not-an-id')).toBeNull();
    expect(Object.fromEntries((await contacts(t.db, 'emba-nyc-2027')).map(row => [row.email, row.photo]))).toEqual({ 'ab12@cornell.edu': true, 'bc34@cornell.edu': false });
  });
});

describe('ties', () => {
  async function pair() {
    const [p1, p2] = [await seedPerson(t.db, 11, 'Ann'), await seedPerson(t.db, 12, 'Bob')];
    const [a, b] = [await classmate('a@cornell.edu', 'Ann A'), await classmate('b@cornell.edu', 'Bob B')];
    await linkContact(t.db, p1.personId, 'a@cornell.edu'); await linkContact(t.db, p2.personId, 'b@cornell.edu');
    const out = async (events: number, weight: number) => {
      const [x, y] = [p1.personId, p2.personId].sort();
      await t.db.query('delete from campus_tie');
      await t.db.query('insert into campus_tie (a, b, a_person, b_person, events, weight, last_at) values ($1, $2, true, true, $3, $4, now())', [x, y, events, weight]);
    };
    return { a, b, out };
  }
  const level = async (from: string, to: string) => (await tieTable(t.db, [from, to], { minLevel: 0 })).find(row => row.from === from && row.to === to);

  it('sets a guess both ways in one press, one way at "comes for", clears it at 0, and refuses a tie to oneself', async () => {
    const [a, b] = [await classmate('a@cornell.edu', 'Ann A'), await classmate('b@cornell.edu', 'Bob B')];
    await setTie(t.db, b, a, 2);
    expect([(await level(a, b))?.level, (await level(b, a))?.level]).toEqual([2, 2]);
    await setTie(t.db, a, b, 3, 'from');
    expect([(await level(a, b))?.level, (await level(b, a))?.level, (await level(a, b))?.source]).toEqual([3, 2, 'guess']);
    expect((await pairsOf(t.db, b)).get(a)).toMatchObject({ guess: 3, follows: 'to' });
    expect((await pairsOf(t.db, a)).get(b)).toMatchObject({ guess: 3, follows: 'from' });
    await setTie(t.db, a, b, 0);
    expect((await pairsOf(t.db, a)).size).toBe(0);
    await expect(setTie(t.db, a, a, 1)).rejects.toThrow();
  });

  it('lets going out together raise a guess but never lower it, and one event counts for nothing', async () => {
    const { a, b, out } = await pair();
    await setTie(t.db, a, b, 1);
    await out(1, 1);
    expect([(await level(a, b))?.level, (await level(a, b))?.source]).toEqual([1, 'guess']);
    await out(3, 0.9);
    expect(await level(a, b)).toMatchObject({ level: 2, source: 'did', guess: 1, seenTogether: 3 });
    await setTie(t.db, a, b, 3);
    expect(await level(a, b)).toMatchObject({ level: 3, source: 'guess', seenTogether: 3 });
    await t.db.query('delete from contact_tie_mark');
    expect(await level(a, b)).toMatchObject({ level: 2, source: 'did', guess: null });
  });

  it('puts what a person said over the organizer guess', async () => {
    const { a, b } = await pair();
    await setTie(t.db, a, b, 3);
    await t.db.query("insert into contact_tie_mark (from_id, to_id, source, level) values ($1, $2, 'member', 2)", [a, b]);
    expect(await level(a, b)).toMatchObject({ level: 2, source: 'said', guess: 3 });
    expect(await level(b, a)).toMatchObject({ level: 3, source: 'guess' });
  });

  it('carries an old undirected mark over both ways as a guess, once', async () => {
    const [a, b] = [await classmate('a@cornell.edu', 'Ann A'), await classmate('b@cornell.edu', 'Bob B')];
    const [x, y] = [a, b].sort();
    await t.db.query('insert into contact_tie (a, b, strength) values ($1, $2, 3)', [x, y]);
    const carry = async () => {
      await t.db.query(`insert into contact_tie_mark (from_id, to_id, source, level, basis, updated_at)
        select v.f, v.t, 'organizer', ct.strength, 'v1:' || (array['know','friends','close'])[ct.strength], ct.updated_at
          from contact_tie ct cross join lateral (values (ct.a, ct.b), (ct.b, ct.a)) as v(f, t) where ct.carried_at is null
        on conflict (from_id, to_id, source) do nothing`);
      await t.db.query('update contact_tie set carried_at = now() where carried_at is null');
    };
    await carry();
    expect((await pairsOf(t.db, a)).get(b)).toMatchObject({ guess: 3, follows: 'both' });
    await setTie(t.db, a, b, 0); await carry();
    expect((await pairsOf(t.db, a)).size).toBe(0);
  });

  it('gives an agent only the slice it asks for, strongest first', async () => {
    const [a, b, c] = [await classmate('a@cornell.edu', 'Ann A'), await classmate('b@cornell.edu', 'Bob B'), await classmate('c@cornell.edu', 'Cy C')];
    await setTie(t.db, a, b, 3, 'from'); await setTie(t.db, a, c, 1);
    const rows = await tieTable(t.db, [a, b]);
    expect(rows.map(row => [row.from, row.to, row.level, row.means])).toEqual([[a, b, 3, 'would come because they are coming'], [b, a, 2, 'would chat at an event']]);
    expect((await tiesOf(t.db, a)).map(row => row.level)).toEqual([3, 2, 1, 1]);
  });
});

describe('who’s close game', () => {
  /** A club holding the three classmates, plus a stranger placed only in another club. */
  async function club() {
    const [a, b, c, d] = [await classmate('a@cornell.edu', 'Ann A'), await classmate('b@cornell.edu', 'Bob B'), await classmate('c@cornell.edu', 'Cy C'), await classmate('d@cornell.edu', 'Di D')];
    const home = await group(1, 'EMBA NYC 2027'), other = await group(2, 'Wine club');
    for (const id of [a, b, c]) await place(t.db, { ...home, contactId: id });
    await place(t.db, { ...other, contactId: d });
    return { a, b, c, d, home, other };
  }

  it('gives the organizer the club’s placed people with what is already guessed, and saves a guess both ways', async () => {
    const { a, b, c, d, home } = await club();
    await guessTie(t.db, a, b, 3, null); await guessTie(t.db, d, c, 3, null);
    const deck = await gameDeck(t.db, home, null);
    expect([deck.mode, deck.me, deck.people.map(p => p.id).sort(), deck.possible, deck.known]).toEqual(['organizer', null, [a, b, c].sort(), 3, [pairOf(a, b)]]);
    expect((await level(b, a))?.level).toBe(3);
    await guessTie(t.db, a, c, 2, null);
    expect((await gameDeck(t.db, home, null)).known).toHaveLength(2);
  });

  it('shows only the club’s own inner groups in rounds', async () => {
    const { a, b, home, other } = await club();
    const crew = await createInnerGroup(t.db, home.owner, { orgId: home.orgId, parentLoopId: home.loopId, name: 'Running crew', description: '', slug: 'running-crew' });
    await place(t.db, { orgId: crew.orgId, loopId: crew.loopId, contactId: a }); await place(t.db, { orgId: crew.orgId, loopId: crew.loopId, contactId: b });
    await place(t.db, { ...other, contactId: a }); await place(t.db, { ...other, contactId: b });
    const deck = await gameDeck(t.db, home, null);
    expect(deck.groups).toEqual(['Running crew']);
  });

  it('lets a classmate answer only for themselves, about someone in the same club', async () => {
    const { a, b, d, home } = await club();
    const ann = await seedPerson(t.db, 21, 'Ann');
    await linkContact(t.db, ann.personId, 'a@cornell.edu');
    expect(await mayAnswer(t.db, home, ann.personId, a, b)).toBe(true);
    expect(await mayAnswer(t.db, home, ann.personId, a, d)).toBe(false);
    expect(await mayAnswer(t.db, home, ann.personId, b, a)).toBe(false);
  });

  it('lets a classmate say their own ties, one way, over the organizer guess, and take them back', async () => {
    const { a, b, c, home } = await club();
    await guessTie(t.db, a, b, 3, null);
    await sayTie(t.db, a, b, 2);
    expect(await level(a, b)).toMatchObject({ level: 2, source: 'said' });
    expect(await level(b, a)).toMatchObject({ level: 3, source: 'guess' });
    const deck = await gameDeck(t.db, home, a);
    expect([deck.mode, deck.me?.id, deck.people.map(p => p.id).sort(), deck.possible, deck.known]).toEqual(['member', a, [b, c].sort(), 2, [pairOf(a, b)]]);
    // An answer holds three weeks, then the pair comes back to be confirmed or changed.
    expect(deck.recent).toEqual([pairOf(a, b)]);
    expect((await gameDeck(t.db, home, a, new Date(Date.now() + 22 * 864e5))).recent).toEqual([]);
    expect(deck.people.every(p => p.face.startsWith('/animals/'))).toBe(true);
    await sayTie(t.db, a, b, 0);
    expect(await level(a, b)).toMatchObject({ level: 3, source: 'guess' });
    await expect(sayTie(t.db, a, a, 2)).rejects.toThrow();
  });
  const level = async (from: string, to: string) => (await tieTable(t.db, [from, to], { minLevel: 0 })).find(row => row.from === from && row.to === to);
});

describe('tie map', () => {
  it('gives every classmate a still place, one row per direction, and bigger blots to those people come for', async () => {
    const [a, b, c] = [await classmate('a@cornell.edu', 'Ann A'), await classmate('b@cornell.edu', 'Bob B'), await classmate('c@cornell.edu', 'Cy C')];
    await setTie(t.db, b, a, 3, 'from'); await setTie(t.db, c, a, 3, 'from');
    const map = await tieMap(t.db, 'emba-nyc-2027'), at = (id: string) => map.people.findIndex(person => person.id === id);
    expect(map.people).toHaveLength(3);
    expect(map.ties).toHaveLength(4);
    expect(map.ties).toEqual(expect.arrayContaining([{ a: at(b), b: at(a), l: 3, s: 'guess', g: 3, n: null }, { a: at(a), b: at(b), l: 2, s: 'guess', g: 2, n: null }]));
    expect(map.people[at(a)].r).toBeGreaterThan(map.people[at(b)].r);
    expect(map.people.every(person => Number.isFinite(person.x) && Number.isFinite(person.y))).toBe(true);
    expect((await tieMap(t.db, 'emba-nyc-2027')).people.map(person => [person.x, person.y])).toEqual(map.people.map(person => [person.x, person.y]));
  });

  it('keeps blots from sitting on each other and pulls tied people closer than strangers', () => {
    const r = Array.from({ length: 12 }, () => 15), { x, y } = placeMap(r, r.map(() => -1), 0, [{ a: 0, b: 1, l: 3 }, { a: 1, b: 0, l: 3 }]);
    const far = (i: number, j: number) => Math.hypot(x[i] - x[j], y[i] - y[j]);
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) expect(far(i, j)).toBeGreaterThan(30);
    const others = Array.from({ length: 10 }, (_, k) => far(0, k + 2));
    expect(far(0, 1)).toBeLessThan(others.reduce((s, v) => s + v) / others.length);
  });
});

describe('group roster', () => {
  it('places a contact with no account, grants no membership, and lists a joined + placed person once', async () => {
    const run = await group(1, 'Thursday run');
    const ann = await classmate('a@cornell.edu', 'Ann A');
    await place(t.db, { ...run, contactId: ann, role: 'lead', by: run.owner.personId });
    const before = await roster(t.db, run.orgId, run.loopId);
    expect(before.rows.find(row => row.contactId === ann)).toMatchObject({ placed: true, member: false, role: 'lead' });
    // The owner joined; placing them too shows them once.
    await linkContact(t.db, run.owner.personId, 'owner@cornell.edu');
    const { rows: [owner] } = await t.db.query<{ id: string }>('select id from contact where person_id = $1', [run.owner.personId]);
    await place(t.db, { ...run, contactId: owner.id });
    const after = await roster(t.db, run.orgId, run.loopId);
    expect(after.rows.filter(row => row.personId === run.owner.personId)).toEqual([expect.objectContaining({ member: true, placed: true })]);
    // Ann signs in: still not a member.
    const p = await seedPerson(t.db, 21, 'Ann');
    await linkContact(t.db, p.personId, 'a@cornell.edu');
    expect((await t.db.query('select 1 from emba_membership where person_id = $1', [p.personId])).rows).toHaveLength(0);
    expect((await groupsOf(t.db, ann)).map(each => [each.name, each.placed, each.member])).toEqual([['Thursday run', true, false]]);
    await unplace(t.db, { ...run, contactId: ann });
    expect(await groupsOf(t.db, ann)).toEqual([]);
  });
});

describe('group profile', () => {
  const plan = (startsAt: string, over: Partial<PlanFact> = {}): PlanFact => ({ startsAt, dow: new Date(startsAt).getUTCDay(), hour: '19:00', placeId: 'p1', costCents: 1500, on: true, lapsed: false, checkedIn: ['a', 'b', 'c', 'd'], interested: 6, startedBy: 'a', ...over });
  const NOW = new Date('2026-12-10T12:00:00Z');
  it('has every field empty for a group with nothing done', () => {
    const empty = derive([], [], NOW);
    expect([empty.cadence, empty.size, empty.when, empty.places, empty.budget_cents, empty.threshold, empty.leads, empty.health.formation]).toEqual([null, null, null, null, null, null, null, null]);
  });
  it('derives weekly Thursday 19:00 from five plans six to eight days apart', () => {
    const days = ['2026-11-05', '2026-11-11', '2026-11-18', '2026-11-25', '2026-12-03'].map(day => plan(`${day}T19:00:00Z`, { dow: 4 }));
    const got = derive(days, [4, 5, 5], NOW);
    expect(got.cadence).toEqual({ value: 'weekly', n: 5 });
    expect(got.when).toEqual({ value: [{ dow: 4, start: '19:00', times: 5 }], n: 5 });
    expect(got.budget_cents).toEqual({ value: 1500, n: 5 });
    expect(got.threshold).toEqual({ value: 5, n: 3 });
    expect(got.health.secondMeeting?.value).toBe(1);
  });
  it('says nothing about habits from two outings, and counts a lapsed plan in formation and interest', () => {
    const got = derive([plan('2026-11-05T19:00:00Z'), plan('2026-11-12T19:00:00Z'), plan('2026-11-19T19:00:00Z', { on: false, lapsed: true, checkedIn: [], interested: 6 })], [], NOW);
    expect(got.cadence).toBeNull();
    expect(got.health.formation).toEqual({ value: 2 / 3, n: 3 });
    expect(got.health.attendancePerInterested).toEqual({ value: 8 / 18, n: 18 });
  });
  it('refuses a stated value out of shape, keeps a good one, and returns it beside the derived half', async () => {
    const run = await group(2, 'Supper club');
    await expect(saveStated(t.db, run.orgId, run.loopId, { cadence: 'sometimes' }, null)).rejects.toThrow(/cadence/);
    await saveStated(t.db, run.orgId, run.loopId, { job: 'Decompress after Friday class', cadence: 'weekly', decides: 'first_to_n', threshold: 4 }, null);
    await deriveProfile(t.db, run.orgId, run.loopId, NOW);
    const got = await profile(t.db, run.orgId, run.loopId);
    expect(got.stated).toEqual({ job: 'Decompress after Friday class', cadence: 'weekly', decides: 'first_to_n', threshold: 4 });
    expect(got.derived?.cadence).toBeNull();
    expect(got.derivedAt).not.toBeNull();
  });
});

describe('field-test data', () => {
  it('keeps the words, the parse and one correction, and names which kinds changed', async () => {
    const ann = await classmate('a@cornell.edu', 'Ann A');
    const id = await recordCondition(t.db, { contactId: ann, planKey: 'deal:granny-annies', words: "if five go and it's under 20", terms: [{ kind: 'at_least', n: 5 }, { kind: 'at_most_cents', n: 20000 }], parsedBy: 'rule-v1' });
    expect(await answerCondition(t.db, id, 'corrected', [{ kind: 'at_least', n: 5 }, { kind: 'at_most_cents', n: 2000 }])).toBe(true);
    expect(await answerCondition(t.db, id, 'confirmed')).toBe(false);
    const { rows: [row] } = await t.db.query<{ terms: never; corrected: never; answer: string }>('select terms, corrected, answer from stated_condition where id = $1', [id]);
    expect(row.answer).toBe('corrected');
    expect(correctedKinds(row.terms, row.corrected)).toEqual(['at_most_cents']);
  });
  it('draws no arm while research is off, then one arm that never changes', async () => {
    expect(await assign(t.db, 'threshold-v1', 'plan:x', ['threshold', 'open'], 'g1')).toBeNull();
    vi.stubEnv('RESEARCH_ON', '1');
    const first = await assign(t.db, 'threshold-v1', 'plan:x', ['threshold', 'open'], 'g1');
    for (let i = 0; i < 5; i++) expect(await assign(t.db, 'threshold-v1', 'plan:x', ['threshold', 'open'], 'g1')).toBe(first);
    expect((await t.db.query<{ stratum: string }>('select stratum from assignment')).rows).toEqual([{ stratum: 'g1' }]);
  });
  it('freezes the deal forecasts once before the start, and a door tap shows in attendance and the export', async () => {
    const ann = await classmate('a@cornell.edu', 'Ann A');
    await t.db.query(`insert into deal_pledge (slug, email) values ('granny-annies', 'a@cornell.edu'), ('granny-annies', 'b@cornell.edu')`);
    const dayBefore = new Date('2026-12-11T23:00:00Z');
    expect(await freezeForecasts(t.db, dayBefore)).toBe(2);
    await t.db.query(`insert into deal_pledge (slug, email) values ('granny-annies', 'c@cornell.edu')`);
    expect(await freezeForecasts(t.db, new Date('2026-12-12T10:00:00Z'))).toBe(0);
    const { rows } = await t.db.query<{ method: string; predicted: number }>('select method, predicted from turnout_forecast order by method');
    expect(rows).toEqual([{ method: 'conditions', predicted: 0 }, { method: 'rsvp', predicted: 2 }]);
    await checkIn(t.db, 'granny-annies', 'A@cornell.edu', 'tap', null);
    expect((await t.db.query('select 1 from attendance_v where plan_key = $1 and contact_id = $2', ['deal:granny-annies', ann])).rows).toHaveLength(1);
    const csv = toCsv(await researchRows(t.db));
    expect(csv).toContain(`deal:granny-annies,,${ann},`);
    expect(csv).not.toMatch(/@|Ann/);
  });
});

describe('agent context', () => {
  it('gives an agent one labelled read of a person, with a Go with condition in the shared shape', async () => {
    const cornell = (await findCampus(t.db, 'cornell'))!;
    const p = await seedPerson(t.db, 31, 'Ann');
    await t.db.query('insert into campus_person(person_id, campus_id) values ($1, $2)', [p.personId, cornell.id]);
    const ann = await classmate('a@cornell.edu', 'Annabel A', 'Ann'), bob = await classmate('b@cornell.edu', 'Bob B');
    await linkContact(t.db, p.personId, 'a@cornell.edu');
    await setPull(t.db, ann, 3); await setNote(t.db, ann, 'Sits with Bob'); await setTie(t.db, ann, bob, 2);
    const { rows: [feed] } = await t.db.query<{ id: string }>("insert into campus_feed(campus_id,source,url) values($1,'CampusGroups','https://feeds.test/pg.ics') returning id", [cornell.id]);
    const { rows: [listing] } = await t.db.query<{ id: string }>(`insert into campus_listing(campus_id,origin,feed_id,feed_item_id,title,starts_at,ends_at) values($1,'feed',$2,'pg1','Trivia',$3,$4) returning id`, [cornell.id, feed.id, '2099-01-01T23:00:00Z', '2099-01-02T01:00:00Z']);
    const made = await goWith(t.db, p.personId, listing.id, 4, new Date('2098-12-31T12:00:00Z'));
    const got = (await personContext(t.db, ann))!;
    expect(got.contact).toMatchObject({ name: 'Ann A', hasAccount: true });
    expect(got.pull).toEqual({ value: 3, label: 'Pulls people in', source: 'stated' });
    expect(got.ties).toHaveLength(2);
    expect(got.ties).toEqual(expect.arrayContaining([
      expect.objectContaining({ contactId: bob, from: 'Ann A', to: 'Bob B', level: 2, means: 'would chat at an event', source: 'guess', organizerGuess: 2 }),
      expect.objectContaining({ contactId: bob, from: 'Bob B', to: 'Ann A', level: 2, source: 'guess' })]));
    expect(got.conditions).toContainEqual(expect.objectContaining({ planKey: `plan:${made.planId}`, kind: 'at_least', n: 4, source: 'go_with' }));
    expect(await openConditions(t.db, { planKey: `plan:${made.planId}` })).toHaveLength(1);
    expect(await personContext(t.db, '00000000-0000-4000-8000-000000000000')).toBeNull();
  });
  it('caps a big roster and says so', async () => {
    const run = await group(3, 'Big club');
    await t.db.query(`insert into contact (email, source) select 'p' || g || '@cornell.edu', 'directory' from generate_series(1, 210) g`);
    await t.db.query(`insert into group_contact (org_id, loop_id, contact_id) select $1, $2, id from contact where email like 'p%@cornell.edu'`, [run.orgId, run.loopId]);
    const got = (await groupContext(t.db, run.orgId, run.loopId))!;
    expect(got.group.name).toBe('Big club');
    expect([got.roster.people.length, got.roster.cut]).toEqual([200, true]);
    expect(got.roster.total).toBeGreaterThan(200);
  });
});
