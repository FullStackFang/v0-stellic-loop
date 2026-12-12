// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate } from '@/lib/emba/access';
import { makeClub } from '@/lib/clubs/official';
import { forgetLinkTries, linkContact } from '@/lib/people/contacts';
import { dayOf, hoursLeft, untilMidnight } from '@/lib/games/clock';
import { ALL, BIT, gamesReady, markPlayed, orEmpty, playedDays } from '@/lib/games/store';
import { streaks } from '@/lib/games/streak';
import { today } from '@/lib/games/today';
import { dailyWordGames } from '@/lib/games/word-games';
import { answerOf, candidatesOf, clueOf, crosswordOf, dailyCrossword, type Candidate, type Crossword } from '@/lib/games/crossword';
import { sharedDay, shareToken } from '@/lib/games/share';
import { classMap, layout } from '@/lib/games/class-map';
import { createInnerGroup } from '@/lib/emba/group-tree';

// Spec: openspec/changes/club-games-nyt/specs/club-daily-games; the class crossword: public/demo/mockups-class-crossword.html.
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
const DAY = dayOf(TZ, NOW);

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
/** Who the class list says the first classmates are: names that cross, with a title, an employer and a place. */
const CLASS = [['Tamir', 'Product lead', 'Halo Health', 'Brooklyn'], ['Priya', 'VP, Strategy', 'Pfizer', 'Hoboken'], ['Bhavani', 'Engineering manager', 'Datadog', 'Manhattan'],
  ['Kofi', 'Consultant', 'McKinsey', 'Queens'], ['Lena', 'Brand director', 'Coach', 'Manhattan'], ['Marco', 'Founder', 'Forno Group', 'Brooklyn'], ['Yuki', 'Data scientist', 'Netflix', 'Manhattan'], ['Dan', 'Owner', 'Ruiz Freight', 'Queens']];
async function named(people: { contactId: string }[]) {
  for (const [i, p] of people.entries()) {
    const [first, title, employer, location] = CLASS[i % CLASS.length];
    await t.db.query('update contact set name = $2, title = $3, employer = $4, location = $5 where id = $1', [p.contactId, `${first} Person`, title, employer, location]);
  }
}
/** Every run of two or more filled squares, across and down, is exactly one answer: no two names touch but where they cross. */
function wellFormed(x: Crossword) {
  const at = new Map<string, string>();
  for (const e of x.entries) for (let i = 0; i < e.answer.length; i++) {
    const k = e.across ? `${e.r},${e.c + i}` : `${e.r + i},${e.c}`;
    expect(at.get(k) ?? e.answer[i]).toBe(e.answer[i]);
    at.set(k, e.answer[i]);
  }
  const runs: string[] = [];
  for (const across of [true, false]) for (let a = 0; a < (across ? x.rows : x.cols); a++) {
    let run = '', start = 0;
    for (let b = 0; b <= (across ? x.cols : x.rows); b++) {
      const ch = at.get(across ? `${a},${b}` : `${b},${a}`);
      if (ch) { if (!run) start = b; run += ch; continue; }
      if (run.length > 1) runs.push(`${across ? 'A' : 'D'}${across ? a : start},${across ? start : a}:${run}`);
      run = '';
    }
  }
  expect(runs.sort()).toEqual(x.entries.map(e => `${e.across ? 'A' : 'D'}${e.r},${e.c}:${e.answer}`).sort());
  for (const e of x.entries) expect([e.r, e.c].every(v => v >= 0) && (e.across ? e.c + e.answer.length <= x.cols : e.r + e.answer.length <= x.rows)).toBe(true);
}

describe('the tables', () => {
  it('says ready once the migration has run, and reads as empty before', async () => {
    expect(await gamesReady(t.db)).toBe(true);
    const gone = async () => { throw Object.assign(new Error('relation "game_day" does not exist'), { code: '42P01' }); };
    expect(await orEmpty(gone, 'empty')).toBe('empty');
  });

  it('keeps the other games’ bits on a day', async () => {
    const { club, people: [a] } = await world(2);
    await markPlayed(t.db, a.personId, club, DAY, BIT.close);
    await markPlayed(t.db, a.personId, club, DAY, BIT.xw);
    expect(await playedDays(t.db, a.personId, club)).toEqual([{ day: DAY, played: BIT.close | BIT.xw }]);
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

describe('the class crossword', () => {
  const people: Candidate[] = CLASS.map(([first, title, employer, location]) => ({ word: answerOf(first)!, clue: clueOf({ title, employer, location })!, name: first, face: '/animals/x.webp' }));

  it('crosses five or six names on a grid that fits a phone, the same all day for the class and new the next day', () => {
    const x = crosswordOf(people, 'club:2026-12-11')!;
    expect(x.entries.length).toBeGreaterThanOrEqual(5);
    expect(x.entries.length).toBeLessThanOrEqual(6);
    expect(Math.max(x.rows, x.cols)).toBeLessThanOrEqual(9);
    wellFormed(x);
    expect(crosswordOf(people, 'club:2026-12-11')).toEqual(x);
    const days = ['2026-12-12', '2026-12-13', '2026-12-14'].map(day => crosswordOf(people, `club:${day}`)!);
    for (const other of days) wellFormed(other);
    expect(days.some(other => JSON.stringify(other) !== JSON.stringify(x))).toBe(true);
    // Numbered in reading order, across first.
    const starts = x.entries.map(e => e.r * 100 + e.c), ns = x.entries.map(e => e.n);
    for (const [i, e] of x.entries.entries()) expect(x.entries.filter(o => starts[x.entries.indexOf(o)] < e.r * 100 + e.c).every(o => o.n < ns[i])).toBe(true);
  });

  it('gives no puzzle when too few names cross', () => {
    expect(crosswordOf(people.slice(0, 2), 'x')).toBeNull();
    expect(crosswordOf([], 'x')).toBeNull();
  });

  it('takes first names of three to eight letters, accents dropped, and clues them from the class list', () => {
    expect([answerOf('José'), answerOf('Jean-Luc'), answerOf('O’Neil'), answerOf('Al'), answerOf('Bartholomew'), answerOf('J.'), answerOf('李')]).toEqual(['JOSE', 'JEANLUC', 'ONEIL', null, null, null, null]);
    expect(clueOf({ title: 'VP, Strategy', employer: 'Pfizer', location: 'Hoboken' })).toBe('VP, Strategy at Pfizer · based in Hoboken');
    expect(clueOf({ title: 'Partner, McKinsey', employer: 'McKinsey', location: null })).toBe('Partner, McKinsey');
    expect(clueOf({ title: null, employer: null, location: 'Queens' })).toBe('Based in Queens');
    expect(clueOf({ title: ' ', employer: null, location: null })).toBeNull();
    // A clue that gives the name away is left out.
    const left = candidatesOf([{ id: 'c1', personId: null, name: 'Tamir Person', preferred: null, title: 'Founder', employer: 'Tamir Labs', location: null } as never]);
    expect(left).toEqual([]);
  });

  it('builds the club’s puzzle for the day from its class list, with animal faces and first names only', async () => {
    const { club, people: list } = await world(8);
    await named(list);
    const x = (await dailyCrossword(t.db, club, DAY))!;
    expect(x.entries.length).toBeGreaterThanOrEqual(4);
    wellFormed(x);
    expect(await dailyCrossword(t.db, club, DAY)).toEqual(x);
    const sent = JSON.stringify(x);
    for (const p of list) { expect(sent).not.toContain(p.contactId); expect(sent).not.toContain(p.personId); }
    expect(sent).not.toMatch(/Person|@/);
    for (const e of x.entries) expect(e.face).toMatch(/^\/animals\//);
  });
});

describe('Today', () => {
  it('lists every game, with faces of classmates who played, and the results once all are done', async () => {
    const { club, people: [a, b, ...rest] } = await world(8);
    await named([a, b, ...rest]);
    await markPlayed(t.db, b.personId, club, DAY, BIT.xw);
    const view = await today(t.db, { personId: a.personId, contactId: a.contactId, club, tz: TZ, placed: 8 }, NOW);
    expect(Object.keys(view.games).sort()).toEqual(['bee', 'close', 'fours', 'strands', 'team', 'xw']);
    expect(view.games.xw).toMatchObject({ state: 'new', played: 1 });
    expect(view.games.xw.faces).toHaveLength(1);
    expect(view.games.xw.faces[0]).toMatch(/^\/animals\//);
    expect(view.games.close.state).toBe('new');
    expect(view.allDone).toBe(false);
    expect(view.date).toBe('Friday, December 11');
    await markPlayed(t.db, a.personId, club, DAY, BIT.xw);
    await markPlayed(t.db, a.personId, club, DAY, BIT.close);
    const words = await dailyWordGames(t.db, club, DAY);
    const most = await today(t.db, { personId: a.personId, contactId: a.contactId, club, tz: TZ, placed: 8 }, NOW);
    // The word games the list can make today are still to play; one it cannot make waits on nothing.
    expect(most.allDone).toBe(!(words.bee || words.strands || words.fours || words.team));
    await markPlayed(t.db, a.personId, club, DAY, ALL);
    const done = await today(t.db, { personId: a.personId, contactId: a.contactId, club, tz: TZ, placed: 8 }, NOW);
    expect(done.allDone).toBe(true);
    if (words.bee) expect(done.grid.bee).toHaveLength(words.bee.names.length);
    if (words.team) expect(done.grid.team).toHaveLength(5);
    expect([done.streak, done.best, done.days]).toEqual([1, 1, 1]);
    expect(done.grid.xw).toHaveLength((await dailyCrossword(t.db, club, DAY))!.entries.length);
    expect(done.grid.close).toEqual([true]);
  });

  it('has no crossword for a class of three', async () => {
    const { club, people: [a] } = await world(3);
    expect((await today(t.db, { personId: a.personId, contactId: a.contactId, club, tz: TZ, placed: 3 }, NOW)).games.xw.state).toBe('empty');
  });
});

describe('sharing a day', () => {
  it('opens that member’s squares for that day only; the token cannot be moved to another person or day, and holds no answers', async () => {
    vi.stubEnv('SESSION_SECRET', 'a-test-secret-of-enough-length');
    const { club, people: [a, b] } = await world(3);
    await markPlayed(t.db, a.personId, club, DAY, BIT.xw);
    await markPlayed(t.db, b.personId, club, DAY, BIT.close);
    const token = shareToken('emba-nyc-2027', DAY, a.personId);
    expect(token).not.toContain(a.personId);
    const shared = await sharedDay(t.db, 'emba-nyc-2027', token);
    expect(shared).toEqual({ club: 'emba-nyc-2027', name: 'EMBA NYC 2027', day: DAY, grid: { close: [], xw: [true], bee: [], strands: [], fours: [], team: [] } });
    expect(JSON.stringify(shared)).not.toContain(a.personId);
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
