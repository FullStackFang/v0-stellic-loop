// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openTestDb, type TestDb } from '@/test/db';
import { seedPerson } from '@/test/team-seed';
import { createWorkspace } from '@/lib/emba/workspaces';
import { createInnerGroup } from '@/lib/emba/group-tree';
import { forgetLinkTries, linkContact } from '@/lib/people/contacts';
import { isOfficial, joinClub, makeClub, markClub, myClubs, officialClubs, shortName, unmarkClub } from '@/lib/clubs/official';

// Spec: openspec/changes/official-club/specs/official-club.
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => {
  await t.reset();
  for (const table of ['group_official', 'group_contact', 'contact']) await t.db.query(`delete from ${table}`);
  forgetLinkTries(); vi.unstubAllEnvs();
});

const COHORT = 'emba-nyc-2027';
async function classmate(email: string, name: string, cohort = COHORT) {
  const { rows: [row] } = await t.db.query<{ id: string }>(`insert into contact (email, name, cohort, source) values ($1, $2, $3, 'directory') returning id`, [email, name, cohort]);
  return row.id;
}
async function adminOf() {
  const principal = await seedPerson(t.db, 900, 'Admin');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', principal.subject);
  return { principal, personId: principal.personId, admin: true };
}
const placed = async (scope: { orgId: string; loopId: string }) =>
  (await t.db.query<{ id: string }>('select contact_id as id from group_contact where org_id = $1 and loop_id = $2', [scope.orgId, scope.loopId])).rows.length;

describe('the mark', () => {
  it('marks a top-level group for the admin, and refuses an inner group and anyone else, the owner included', async () => {
    const admin = await adminOf();
    const top = await createWorkspace(t.db, admin.principal, { name: 'Wine club', description: '', namespace: 'wine-club' });
    const inner = await createInnerGroup(t.db, admin.principal, { orgId: top.orgId, parentLoopId: top.loopId, name: 'Reds', description: '', slug: 'reds' });
    await expect(markClub(t.db, { personId: admin.personId, admin: false }, top)).rejects.toThrow(/Only the admin/);
    expect(await isOfficial(t.db, top)).toBe(false);
    await expect(markClub(t.db, admin, inner)).rejects.toThrow(/Only a top-level group/);
    expect(await isOfficial(t.db, inner)).toBe(false);
    await markClub(t.db, admin, top);
    expect(await isOfficial(t.db, top)).toBe(true);
    expect(await isOfficial(t.db, inner)).toBe(false);
  });

  it('taking the mark back leaves the members and the placements', async () => {
    const admin = await adminOf();
    await classmate('a@cornell.edu', 'Ann A');
    const club = await makeClub(t.db, admin, { cohort: COHORT, name: 'EMBA NYC 2027', namespace: 'emba-nyc-2027' });
    await expect(unmarkClub(t.db, { personId: admin.personId, admin: false }, club)).rejects.toThrow(/Only the admin/);
    await unmarkClub(t.db, admin, club);
    expect(await isOfficial(t.db, club)).toBe(false);
    expect(await placed(club)).toBe(1);
    expect((await t.db.query("select 1 from emba_role where org_id = $1 and loop_id = $2 and person_id = $3 and role = 'owner' and revoked_at is null", [club.orgId, club.loopId, admin.personId])).rows).toHaveLength(1);
  });

  it('says no club when the table is not there', async () => {
    const q = { query: async () => { throw Object.assign(new Error('relation "group_official" does not exist'), { code: '42P01' }); } };
    expect(await myClubs(q, 'x')).toEqual([]);
    expect(await isOfficial(q, { orgId: 'x', loopId: 'y' })).toBe(false);
    expect(await officialClubs(q)).toEqual([]);
  });

  it('drops the first word of a long name for the phone', () => {
    expect([shortName('EMBA NYC 2027'), shortName('Wine club'), shortName('Run')]).toEqual(['NYC 2027', 'Wine club', 'Run']);
  });
});

describe('making a club from a class list', () => {
  it('starts the group, places the class and marks it; pressed again it places only the new ones', async () => {
    const admin = await adminOf();
    await classmate('a@cornell.edu', 'Ann A'); await classmate('b@cornell.edu', 'Bo B'); await classmate('z@other.edu', 'Zed', 'other-class');
    const first = await makeClub(t.db, admin, { cohort: COHORT, name: 'EMBA NYC 2027', namespace: 'emba-nyc-2027' });
    expect([first.made, first.placed, await placed(first), await isOfficial(t.db, first)]).toEqual([true, 2, 2, true]);
    expect((await officialClubs(t.db)).map(club => [club.namespace, club.name, club.cohort])).toEqual([['emba-nyc-2027', 'EMBA NYC 2027', COHORT]]);
    await classmate('c@cornell.edu', 'Cy C'); await classmate('d@cornell.edu', 'Di D');
    const again = await makeClub(t.db, admin, { cohort: COHORT, name: 'EMBA NYC 2027', namespace: 'emba-nyc-2027' });
    expect([again.made, again.placed, again.orgId, await placed(again)]).toEqual([false, 2, first.orgId, 4]);
    expect((await t.db.query('select 1 from emba_organization')).rows).toHaveLength(1);
  });

  it('reuses the class group made before clubs existed', async () => {
    const admin = await adminOf();
    const old = await createWorkspace(t.db, admin.principal, { name: 'EMBA NYC 2027', description: '', namespace: 'emba-nyc-2027' });
    await classmate('a@cornell.edu', 'Ann A');
    const club = await makeClub(t.db, admin, { cohort: COHORT, name: 'EMBA NYC 2027', namespace: 'emba-nyc-2027' });
    expect([club.made, club.orgId, await isOfficial(t.db, old)]).toEqual([false, old.orgId, true]);
  });

  it('leaves no group and no mark when a step fails, and refuses anyone but the admin', async () => {
    const admin = await adminOf();
    await classmate('a@cornell.edu', 'Ann A');
    // The mark, the last step, fails: the group started and the placements made before it must go with it.
    await t.db.query(`create or replace function fail_mark() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$`);
    await t.db.query('create trigger fail_mark before insert on group_official for each row execute function fail_mark()');
    try {
      await expect(makeClub(t.db, admin, { cohort: COHORT, name: 'EMBA NYC 2027', namespace: 'emba-nyc-2027' })).rejects.toThrow(/boom/);
      expect((await t.db.query("select 1 from emba_group_address where namespace = 'emba-nyc-2027'")).rows).toHaveLength(0);
      expect((await t.db.query('select 1 from group_contact')).rows).toHaveLength(0);
    } finally { await t.db.query('drop trigger fail_mark on group_official'); }
    await expect(makeClub(t.db, { ...admin, admin: false }, { cohort: COHORT, name: 'EMBA NYC 2027', namespace: 'emba-nyc-2027' })).rejects.toThrow(/Only the admin/);
  });
});

describe('your clubs and joining', () => {
  async function club() {
    const admin = await adminOf();
    const ann = await seedPerson(t.db, 1, 'Ann'), out = await seedPerson(t.db, 2, 'Out');
    await classmate('a@cornell.edu', 'Ann A'); await linkContact(t.db, ann.personId, 'a@cornell.edu');
    const made = await makeClub(t.db, admin, { cohort: COHORT, name: 'EMBA NYC 2027', namespace: 'emba-nyc-2027' });
    return { admin, ann, out, made };
  }

  it('lists the clubs a person is placed in or a member of, the last opened first, and none for anyone else', async () => {
    const { admin, ann, out } = await club();
    const wine = await createWorkspace(t.db, admin.principal, { name: 'Wine club', description: '', namespace: 'wine-club' });
    await markClub(t.db, admin, wine);
    expect((await myClubs(t.db, ann.personId)).map(each => [each.namespace, each.member])).toEqual([['emba-nyc-2027', false]]);
    expect(await myClubs(t.db, out.personId)).toEqual([]);
    expect((await myClubs(t.db, admin.personId)).map(each => each.namespace)).toEqual(['emba-nyc-2027', 'wine-club']);
    expect((await myClubs(t.db, admin.personId, 'wine-club')).map(each => each.namespace)).toEqual(['wine-club', 'emba-nyc-2027']);
    expect((await myClubs(t.db, admin.personId))[0]).toMatchObject({ name: 'EMBA NYC 2027', member: true, picture: null });
  });

  it('placement alone joins nobody; one press joins a placed classmate, and pressing again changes nothing', async () => {
    const { ann, made } = await club();
    const role = async () => (await t.db.query("select 1 from emba_role where org_id = $1 and loop_id = $2 and person_id = $3 and revoked_at is null and role = 'member'", [made.orgId, made.loopId, ann.personId])).rows.length;
    expect(await role()).toBe(0);
    expect(await joinClub(t.db, ann, made)).toBe('joined');
    expect(await role()).toBe(1);
    expect((await myClubs(t.db, ann.personId))[0].member).toBe(true);
    expect(await joinClub(t.db, ann, made)).toBe('already');
    expect(await role()).toBe(1);
  });

  it('refuses someone not placed, and a group that is not a club', async () => {
    const { admin, ann, out, made } = await club();
    await expect(joinClub(t.db, out, made)).rejects.toThrow(/on the club’s list/);
    expect((await t.db.query('select 1 from emba_role where person_id = $1', [out.personId])).rows).toHaveLength(0);
    await unmarkClub(t.db, admin, made);
    await expect(joinClub(t.db, ann, made)).rejects.toThrow(/not an official club/);
  });
});
