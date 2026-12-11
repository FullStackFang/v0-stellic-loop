// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate } from '@/lib/emba/access';
import { findCampus } from '@/lib/campus/listings';
import { postIntent } from '@/lib/campus/intents';
import { makeClub } from '@/lib/clubs/official';
import { forgetLinkTries, linkContact } from '@/lib/people/contacts';
import { saveStated, profile } from '@/lib/people/group-profile';
import { dayOf, dayStart, hoursLeft, untilMidnight } from '@/lib/games/clock';
import { addQuestion, BIT, gamesReady, markPlayed, orEmpty, playedDays, recordAnswer, stopQuestion } from '@/lib/games/store';
import { streaks } from '@/lib/games/streak';
import { answerTot, splitOf, totQueue } from '@/lib/games/this-or-that';
import { answerGo, goQueue } from '@/lib/games/would-you-go';
import { today } from '@/lib/games/today';
import { settles, starterQuestions, unsureFields, writeByModel, writeClubQuestions } from '@/lib/games/questions';
import { sharedDay, shareToken } from '@/lib/games/share';
import { classMap, layout } from '@/lib/games/class-map';
import { createInnerGroup } from '@/lib/emba/group-tree';

// Spec: openspec/changes/club-games-nyt/specs/club-daily-games and game-questions.
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => {
  await t.reset();
  for (const table of ['game_day', 'game_answer', 'game_question', 'group_official', 'group_contact', 'group_profile', 'contact']) await t.db.query(`delete from ${table}`);
  forgetLinkTries(); vi.unstubAllEnvs();
});

const TZ = 'America/New_York';
const NOW = new Date('2026-12-11T17:00:00Z'); // noon on Friday in New York
const SINCE = dayStart(TZ, NOW), DAY = dayOf(TZ, NOW);

async function person(email: string) {
  const row = await makePerson(t.db, email.split('@')[0]);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2099-01-01'), verifiedEmail: email })))!;
}
/** EMBA NYC 2027 from a list of `n` classmates, every one joined. */
async function world(n = 6) {
  const owner = await person('owner@example.test');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', owner.subject);
  const emails = Array.from({ length: n }, (_, i) => `c${i}@cornell.edu`);
  for (const email of emails) await t.db.query("insert into contact (email, name, cohort, source) values ($1, $2, 'emba-nyc-2027', 'directory')", [email, `C${email[1]} Person`]);
  const club = await makeClub(t.db, { principal: owner, personId: owner.personId, admin: true }, { cohort: 'emba-nyc-2027', name: 'EMBA NYC 2027', namespace: 'emba-nyc-2027' });
  const people = [];
  for (const email of emails) {
    const p = await person(email);
    await linkContact(t.db, p.personId, email);
    await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2) on conflict do nothing', [club.orgId, p.personId]);
    await t.db.query("insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,'member')", [club.orgId, club.loopId, p.personId]);
    const { rows: [c] } = await t.db.query<{ id: string }>('select id from contact where email = $1', [email]);
    people.push({ personId: p.personId, contactId: c.id });
  }
  return { owner, club, people };
}
const tot = (club: { orgId: string; loopId: string }, words: string, at = NOW) => addQuestion(t.db, club, { kind: 'this_or_that', words, left: 'Left', right: 'Right', madeBy: 'starter', checks: { field: 'does', sure: 0 } }, at);

describe('the tables', () => {
  it('says ready once the migration has run, and reads as empty before', async () => {
    expect(await gamesReady(t.db)).toBe(true);
    const gone = async () => { throw Object.assign(new Error('relation "game_day" does not exist'), { code: '42P01' }); };
    expect(await orEmpty(gone, 'empty')).toBe('empty');
  });

  it('replaces an answer given again, and keeps the other games’ bits on a day', async () => {
    const { club, people: [a] } = await world(2);
    const id = (await tot(club, 'Dinner or drinks?'))!;
    await recordAnswer(t.db, id, a.personId, 'left', NOW);
    await recordAnswer(t.db, id, a.personId, 'right', NOW);
    expect((await t.db.query('select side from game_answer where question_id = $1', [id])).rows).toEqual([{ side: 'right' }]);
    await markPlayed(t.db, a.personId, club, DAY, BIT.close);
    await markPlayed(t.db, a.personId, club, DAY, BIT.go);
    expect(await playedDays(t.db, a.personId, club)).toEqual([{ day: DAY, played: BIT.close | BIT.go }]);
  });

  it('asks the same This or that words once in a club', async () => {
    const { club } = await world(2);
    expect(await tot(club, 'Dinner or drinks?')).toBeTruthy();
    expect(await tot(club, 'dinner or drinks?')).toBeNull();
  });
});

describe('the streak', () => {
  it('counts back from today or yesterday, and keeps the best run', () => {
    // Played Monday and Tuesday, skipped Wednesday, played Thursday.
    expect(streaks(['2026-12-08', '2026-12-09', '2026-12-11'], '2026-12-11')).toEqual({ streak: 1, best: 2 });
    expect(streaks(['2026-12-09', '2026-12-10'], '2026-12-11')).toEqual({ streak: 2, best: 2 });
    expect(streaks(['2026-12-08', '2026-12-09'], '2026-12-11')).toEqual({ streak: 0, best: 2 });
    expect(streaks([], '2026-12-11')).toEqual({ streak: 0, best: 0 });
  });

  it('turns the day over at midnight in the club’s timezone, not the server’s', () => {
    const lateNight = new Date('2026-12-12T04:30:00Z'); // 23:30 on the 11th in New York, already the 12th in UTC
    expect(dayOf(TZ, lateNight)).toBe('2026-12-11');
    expect(hoursLeft(untilMidnight(TZ, lateNight))).toBe('0h 30m');
    expect(hoursLeft(untilMidnight(TZ, NOW))).toBe('12h 0m');
  });
});

describe('This or that', () => {
  it('shows the split from five picks, "a few" under three a side, and never counts skips', () => {
    expect(splitOf(2, 2)).toBeNull();
    expect(splitOf(13, 7)).toEqual({ n: 20, left: 65, right: 35 });
    expect(splitOf(4, 2)).toEqual({ n: 6, left: 67, right: 'few' });
  });

  it('gives three a day, oldest first, never one answered, then marks the game played', async () => {
    const { club, people: [a] } = await world(2);
    for (const [i, words] of ['One?', 'Two?', 'Three?', 'Four?'].entries()) await tot(club, words, new Date(NOW.getTime() - (10 - i) * 60_000));
    const first = await totQueue(t.db, a.personId, club, SINCE);
    expect(first.cards.map(card => card.words)).toEqual(['One?', 'Two?', 'Three?']);
    for (const card of first.cards.slice(0, 2)) await answerTot(t.db, a.personId, club, { questionId: card.id, side: 'left', day: DAY, since: SINCE }, NOW);
    expect(await playedDays(t.db, a.personId, club)).toEqual([]);
    const last = await answerTot(t.db, a.personId, club, { questionId: first.cards[2].id, side: 'skip', day: DAY, since: SINCE }, NOW);
    expect(last.done).toBe(true);
    expect((await totQueue(t.db, a.personId, club, SINCE)).cards).toEqual([]);
    expect(await playedDays(t.db, a.personId, club)).toEqual([{ day: DAY, played: BIT.tot }]);
    const four = (await t.db.query<{ id: string }>("select id from game_question where words = 'Four?'")).rows[0].id;
    await expect(answerTot(t.db, a.personId, club, { questionId: four, side: 'left', day: DAY, since: SINCE }, NOW)).rejects.toThrow(/all for today/);
  });

  it('takes a stopped question out of every queue', async () => {
    const { club, people: [a] } = await world(2);
    const id = (await tot(club, 'Dinner or drinks?'))!;
    await stopQuestion(t.db, id, NOW);
    expect((await totQueue(t.db, a.personId, club, SINCE)).cards).toEqual([]);
  });
});

describe('Would you go', () => {
  it('offers open wants in the club the member did not post and is not in, two a day; I’m in joins via the game', async () => {
    const { club, people: [a, b] } = await world(3);
    const cornell = (await findCampus(t.db, 'cornell'))!;
    const posted = [];
    for (const title of ['Korean BBQ with a few of us', 'Run the bridge', 'Board games', 'Own want'])
      posted.push((await postIntent(t.db, title === 'Own want' ? a.personId : b.personId, cornell, { title, group: club }, NOW)).id);
    for (const [i, id] of posted.entries()) await addQuestion(t.db, club, { kind: 'would_you_go', words: 'x', intentId: id, madeBy: 'want' }, new Date(NOW.getTime() - (10 - i) * 60_000));
    const queue = await goQueue(t.db, a.personId, club, SINCE, NOW);
    expect(queue.cards.map(card => card.title)).toEqual(['Korean BBQ with a few of us', 'Run the bridge']);
    expect(JSON.stringify(queue)).not.toContain(b.personId);
    const joined = await answerGo(t.db, a.personId, club, { questionId: queue.cards[0].id, reply: 'in', day: DAY, since: SINCE }, NOW);
    expect(joined).toEqual({ count: 2, done: false });
    expect((await t.db.query('select via from campus_intent_member where intent_id = $1 and person_id = $2', [posted[0], a.personId])).rows).toEqual([{ via: 'game' }]);
    const maybe = await answerGo(t.db, a.personId, club, { questionId: queue.cards[1].id, reply: 'maybe', day: DAY, since: SINCE }, NOW);
    expect(maybe).toEqual({ count: 1, done: true });
    expect((await t.db.query('select 1 from campus_intent_member where intent_id = $1 and person_id = $2', [posted[1], a.personId])).rows).toHaveLength(0);
    expect(await playedDays(t.db, a.personId, club)).toEqual([{ day: DAY, played: BIT.go }]);
  });
});

describe('Today', () => {
  it('reads "1 of 2 done" with Finish for a part-played game, faces of classmates who played, and the results once all are done', async () => {
    const { club, people: [a, b, c] } = await world(4);
    const cornell = (await findCampus(t.db, 'cornell'))!;
    for (const title of ['Tacos', 'Pool'])
      await addQuestion(t.db, club, { kind: 'would_you_go', words: 'x', intentId: (await postIntent(t.db, c.personId, cornell, { title, group: club }, NOW)).id, madeBy: 'want' }, NOW);
    await markPlayed(t.db, b.personId, club, DAY, BIT.go);
    const [card] = (await goQueue(t.db, a.personId, club, SINCE, NOW)).cards;
    await answerGo(t.db, a.personId, club, { questionId: card.id, reply: 'no', day: DAY, since: SINCE }, NOW);
    const view = await today(t.db, { personId: a.personId, contactId: a.contactId, club, tz: TZ, placed: 4 }, NOW);
    expect(view.games.go).toMatchObject({ state: 'part', done: 1, of: 2, played: 1 });
    expect(view.games.go.faces).toHaveLength(1);
    expect(view.games.go.faces[0]).toMatch(/^\/animals\//);
    expect(view.games.tot.state).toBe('empty');
    expect(view.allDone).toBe(false);
    expect(view.date).toBe('Friday, December 11');
    const [rest] = (await goQueue(t.db, a.personId, club, SINCE, NOW)).cards;
    await answerGo(t.db, a.personId, club, { questionId: rest.id, reply: 'in', day: DAY, since: SINCE }, NOW);
    await markPlayed(t.db, a.personId, club, DAY, BIT.close);
    const done = await today(t.db, { personId: a.personId, contactId: a.contactId, club, tz: TZ, placed: 4 }, NOW);
    expect(done.allDone).toBe(true);
    expect([done.streak, done.best, done.days]).toEqual([1, 1, 1]);
    expect(done.grid.go).toEqual([true, true]);
    expect(JSON.stringify(done)).not.toMatch(/"(in|no|maybe|left|right)"/);
  });
});

describe('questions from the agent', () => {
  it('asks "Dinner or drinks?" from the starter set when the switch is off, and calls no model', async () => {
    const { club } = await world(2);
    const call = vi.fn();
    const made = await writeClubQuestions(t.db, club, NOW, call);
    expect(call).not.toHaveBeenCalled();
    const { rows } = await t.db.query<{ words: string; made_by: string }>("select words, made_by from game_question where kind = 'this_or_that' order by words");
    expect(rows.map(row => row.words)).toContain('Dinner or drinks?');
    expect(rows.every(row => row.made_by === 'starter')).toBe(true);
    expect(made.tot).toBe(rows.length);
    // The next night asks nothing twice: only `when`'s second starter question is new.
    await writeClubQuestions(t.db, club, NOW, call);
    const { rows: after } = await t.db.query<{ words: string }>("select words from game_question where kind = 'this_or_that' order by words");
    expect(after.map(row => row.words)).toEqual([...rows.map(row => row.words), 'Early or late?'].sort());
  });

  it('caps a club at six live This or that questions', async () => {
    const { club } = await world(2);
    for (const words of ['A?', 'B?', 'C?', 'D?', 'E?']) await tot(club, words);
    expect((await writeClubQuestions(t.db, club, NOW)).tot).toBe(1);
  });

  it('finds unsure fields: thin derived values, and stated against derived', () => {
    const fields = unsureFields({ stated: { budget_cents: 2000 }, derived: { budget_cents: { value: 6000, n: 5 }, when: { value: [{ dow: 4, start: '19:00', times: 3 }], n: 4 }, size: null } as never });
    expect(fields.map(each => each.field)).toEqual(['budget_cents', 'does', 'size']);
    expect(fields[0]).toMatchObject({ guess: '$60', sure: 0.42 });
    expect(starterQuestions(fields, new Set(['dinner or drinks?'])).map(each => each.words)).toEqual(['Under $25 or treat yourself?', 'A few of us or a big table?']);
  });

  it('drops a model question with a side over 24 letters, off-field or repeated, keeps the rest, and gives null on a failed call', async () => {
    const unsure = [{ field: 'does' as const, guess: null, sure: 0 }];
    const reply = JSON.stringify([
      { words: 'Karaoke or quiz night?', left: 'Karaoke', right: 'Quiz night', field: 'does' },
      { words: 'Bowling or something much longer?', left: 'Bowling', right: 'Something much much longer than this', field: 'does' },
      { words: 'Early or late?', left: 'Early', right: 'Late', field: 'when' },
      { words: 'Dinner or drinks?', left: 'Dinner', right: 'Drinks', field: 'does' },
    ]);
    const got = await writeByModel(unsure, ['Tacos'], new Set(['dinner or drinks?']), async () => reply);
    expect(got?.map(each => each.words)).toEqual(['Karaoke or quiz night?']);
    expect(await writeByModel(unsure, [], new Set(), async () => { throw new Error('down'); })).toBeNull();
    expect(await writeByModel(unsure, [], new Set(), async () => 'not json')).toBeNull();
  });

  it('uses the model behind the switch, and falls back to the starter set when it fails', async () => {
    vi.stubEnv('GAME_QUESTION_MODEL', 'on');
    const { club } = await world(2);
    await writeClubQuestions(t.db, club, NOW, async () => { throw new Error('down'); });
    expect((await t.db.query("select 1 from game_question where words = 'Dinner or drinks?'")).rows).toHaveLength(1);
  });

  it('settles at 70% with 12 answers or after 14 days, and adds the answer to the profile', async () => {
    expect(settles(13, 3, 1)).toEqual({ side: 'left', share: 0.81 });
    expect(settles(7, 4, 3)).toBeNull();
    expect(settles(3, 3, 14)).toEqual({ side: null, share: 0.5 });
    const { club, people } = await world(16);
    await saveStated(t.db, club.orgId, club.loopId, {}, null);
    const id = (await addQuestion(t.db, club, { kind: 'this_or_that', words: 'Weeknight or weekend?', left: 'Weeknight', right: 'Weekend', madeBy: 'starter', checks: { field: 'when', sure: 0.33 } }, NOW))!;
    for (const [i, p] of people.entries()) await recordAnswer(t.db, id, p.personId, i < 13 ? 'left' : 'right', NOW);
    await writeClubQuestions(t.db, club, NOW);
    const { rows: [q] } = await t.db.query<{ state: string; checks: { after: number; value: string } }>('select state, checks from game_question where id = $1', [id]);
    expect(q).toMatchObject({ state: 'settled', checks: { after: 0.81, value: 'weeknight' } });
    expect((await profile(t.db, club.orgId, club.loopId)).answered.when).toMatchObject({ value: 'weeknight', n: 16, source: 'answered', sure: { before: 0.33, after: 0.81 } });
  });
});

describe('sharing a day', () => {
  it('opens that member’s squares for that day only; the token cannot be moved to another person or day, and holds no answers', async () => {
    vi.stubEnv('SESSION_SECRET', 'a-test-secret-of-enough-length');
    const { club, people: [a, b] } = await world(3);
    const id = (await tot(club, 'Dinner or drinks?'))!;
    await recordAnswer(t.db, id, a.personId, 'left', NOW);
    await markPlayed(t.db, a.personId, club, DAY, BIT.tot);
    await markPlayed(t.db, b.personId, club, DAY, BIT.close);
    const token = shareToken('emba-nyc-2027', DAY, a.personId);
    expect(token).not.toContain(a.personId);
    const shared = await sharedDay(t.db, 'emba-nyc-2027', token);
    expect(shared).toEqual({ club: 'emba-nyc-2027', name: 'EMBA NYC 2027', day: DAY, grid: { close: [], tot: [true], go: [] } });
    expect(JSON.stringify(shared)).not.toMatch(/left|right|Dinner|Drinks/);
    const [, sig] = token.split('.');
    expect(await sharedDay(t.db, 'emba-nyc-2027', `2026-12-10.${sig}`)).toBeNull();
    expect(await sharedDay(t.db, 'emba-nyc-2027', shareToken('emba-nyc-2027', DAY, b.personId).replace(/.$/, c => c === 'A' ? 'B' : 'A'))).toBeNull();
    expect(await sharedDay(t.db, 'other-club', token)).toBeNull();
    expect((await sharedDay(t.db, 'emba-nyc-2027', shareToken('emba-nyc-2027', DAY, b.personId)))?.grid.close).toEqual([true]);
  });
});

describe('the class map', () => {
  it('sends dots, crowds and only the viewer’s own said ties with faces and first names; no other ids or names', async () => {
    const { owner, club, people } = await world(10);
    const [me, mei, ...rest] = people;
    // An inner group of five (named) and one of two (too small: merged into Everyone else).
    const run = await createInnerGroup(t.db, owner, { orgId: club.orgId, parentLoopId: club.loopId, name: 'Running crew', description: '', slug: 'running-crew' });
    const duo = await createInnerGroup(t.db, owner, { orgId: club.orgId, parentLoopId: club.loopId, name: 'Duo', description: '', slug: 'duo' });
    for (const p of rest.slice(0, 5)) await t.db.query('insert into group_contact (org_id, loop_id, contact_id) values ($1, $2, $3)', [club.orgId, run.loopId, p.contactId]);
    for (const p of rest.slice(5, 7)) await t.db.query('insert into group_contact (org_id, loop_id, contact_id) values ($1, $2, $3)', [club.orgId, duo.loopId, p.contactId]);
    await t.db.query(`insert into contact_tie_mark (from_id, to_id, source, level) values ($1, $2, 'member', 3), ($3, $4, 'member', 3)`, [me.contactId, mei.contactId, rest[0].contactId, rest[1].contactId]);
    const map = await classMap(t.db, club, me.contactId, DAY);
    expect(map.dots).toHaveLength(10);
    // Duo is under four, so it joins Everyone else.
    expect(map.crowds.map(c => c.name)).toEqual(['Running crew', null]);
    expect(map.bridges).toEqual([]);
    expect(map.you).toMatchObject({ dot: 0, face: expect.stringMatching(/^\/animals\//) });
    expect(map.ties).toEqual([{ dot: expect.any(Number), face: expect.stringMatching(/^\/animals\//), name: 'C1', level: 3, crowd: null }]);
    const sent = JSON.stringify(map);
    for (const p of people) { expect(sent).not.toContain(p.contactId); expect(sent).not.toContain(p.personId); }
    for (const n of [0, 2, 3, 4, 5, 6, 7, 8, 9]) expect(sent).not.toContain(`C${n}`);
    expect(sent).not.toContain('Duo');
    // The same all day.
    expect(await classMap(t.db, club, me.contactId, DAY)).toEqual(map);
    expect(map.map).toBe(11);
  });

  it('bleeds neighbouring crowds that share two ties or more, and never draws a single tie across', () => {
    const people = Array.from({ length: 21 }, (_, i) => `p${i}`), a = people.slice(1, 11), b = people.slice(11, 21);
    const groups = [{ name: 'Alpha', ids: a }, { name: 'Beta', ids: b }];
    const one = layout({ people, groups, knows: [['p1', 'p11']], viewer: 'p0', said: [], seed: 'x' });
    expect(one.bridges).toEqual([]);
    const three = layout({ people, groups, knows: [['p1', 'p11'], ['p2', 'p12'], ['p3', 'p11'], ['p4', 'p5']], viewer: 'p0', said: [], seed: 'x' });
    expect(three.bridges).toHaveLength(1);
    const [bridge] = three.bridges, ends = [three.dots[bridge.a], three.dots[bridge.b]];
    expect(bridge.n).toBe(3);
    expect(ends.map(d => three.crowds[d.c].name).sort()).toEqual(['Alpha', 'Beta']);
    // The viewer's ties sit at the near edge: the said one is the first of its crowd, nearest the middle.
    const said = layout({ people, groups, knows: [], viewer: 'p0', said: ['p17'], seed: 'x' }), p17 = said.dots.find(d => d.id === 'p17')!;
    expect(said.crowds[p17.c].name).toBe('Beta');
    expect(Math.min(...said.dots.filter(d => d.c === p17.c).map(d => Math.hypot(d.x, d.y)))).toBeGreaterThanOrEqual(Math.hypot(p17.x, p17.y) - 30);
  });
});
