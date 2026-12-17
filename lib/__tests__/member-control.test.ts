// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { createWorkspace } from '@/lib/emba/workspaces';
import { grantLease } from '@/lib/emba/consent';
import { createTeamMcpServer } from '@/lib/emba/team-mcp';
import { listScopedRoles } from '@/lib/emba/roles';
import { grantOnJoin, myGroups, setGrant, visibleFields, type Group } from '@/lib/people/grants';
import { makeSheetAddress, sheetRows } from '@/lib/tools/sheet';

// Spec: openspec/changes/member-control/specs/member-control. Gladys runs Ezra Ventures, a group of the EMBA NYC 2027
// community; Marcus runs the AI club, outside it. Quinn is in both, and on the EMBA NYC 2027 class list.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); });

const PHONE = '+16465550142', LINKEDIN = 'https://www.linkedin.com/in/quinnalvarez';
const emailsOf = async (_q: unknown, ids: string[]) => Object.fromEntries(ids.map(id => [id, `${id.slice(0, 4)}@cornell.edu`]));
async function person(name: string, phone?: string) {
  const row = await makePerson(t.db, name, phone ? { phone } : {});
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2100-01-01'), verifiedEmail: `${row.id}@x.test` })))!;
}
const join = async (group: Group, who: Principal, role = 'member') => {
  await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2) on conflict do nothing', [group.orgId, who.personId]);
  await t.db.query('insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,$4)', [group.orgId, group.loopId, who.personId, role]);
};
async function world() {
  const gladys = await person('Gladys Ezra'), marcus = await person('Marcus Ai'), quinn = await person('Quinn Alvarez', PHONE);
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', `${gladys.subject},${marcus.subject}`);
  const ezraAt = await createWorkspace(t.db, gladys, { name: 'Ezra Ventures', description: '', namespace: 'ezra' }), ezra = { orgId: ezraAt.orgId, loopId: ezraAt.loopId };
  const aiAt = await createWorkspace(t.db, marcus, { name: 'AI club', description: '', namespace: 'aiclub' }), ai = { orgId: aiAt.orgId, loopId: aiAt.loopId };
  // Ezra's organization carries the class list: its club was made from the EMBA NYC 2027 cohort.
  await t.db.query("insert into group_official(org_id,loop_id,cohort) values($1,$2,'emba-nyc-2027')", [ezra.orgId, ezra.loopId]);
  await t.db.query("insert into contact(email,person_id,name,employer,title,cohort,source) values('quinn@cornell.edu',$1,'Quinn M. Alvarez','Stripe','Product lead, payments','emba-nyc-2027','directory')", [quinn.personId]);
  await t.db.query("insert into campus_linkedin(person_id,profile) values($1,$2)", [quinn.personId, LINKEDIN]);
  await join(ezra, quinn); await join(ai, quinn);
  return { gladys, marcus, quinn, ezra, ai };
}
const seen = async (viewer: Principal, group: Group, who: Principal) => (await visibleFields(t.db, viewer.personId, group, [who.personId], emailsOf)).get(who.personId);

describe('visibleFields', () => {
  it('joining Ezra with LinkedIn unticked: name and email, no LinkedIn', async () => {
    const { gladys, quinn, ezra } = await world();
    await grantOnJoin(t.db, quinn.personId, ezra, ['photo']);
    const got = await seen(gladys, ezra, quinn);
    expect(got).toMatchObject({ name: 'Quinn Alvarez', email: expect.stringContaining('@cornell.edu'), photo: true, phone: null, linkedin: null });
  });
  it('inside its community a group sees the class list without a grant, labelled', async () => {
    const { gladys, quinn, ezra } = await world();
    expect((await seen(gladys, ezra, quinn))?.directory).toEqual({ source: 'EMBA NYC 2027 class list', name: 'Quinn M. Alvarez', employer: 'Stripe', title: 'Product lead, payments', cohort: 'emba-nyc-2027' });
  });
  it('outside its community a group sees no class-list facts unless granted', async () => {
    const { marcus, quinn, ai } = await world();
    expect((await seen(marcus, ai, quinn))?.directory).toBeNull();
    await grantOnJoin(t.db, quinn.personId, ai, ['directory']);
    expect((await seen(marcus, ai, quinn))?.directory?.employer).toBe('Stripe');
  });
  it('a granted field shows, and turning it off hides it from that moment', async () => {
    const { marcus, quinn, ai } = await world();
    await grantOnJoin(t.db, quinn.personId, ai, ['phone', 'linkedin']);
    expect(await seen(marcus, ai, quinn)).toMatchObject({ phone: PHONE, linkedin: LINKEDIN });
    await setGrant(t.db, quinn, { ...ai, field: 'phone', on: false });
    expect(await seen(marcus, ai, quinn)).toMatchObject({ phone: null, linkedin: LINKEDIN });
  });
  it('an organizer of one group sees nothing of a member through another group', async () => {
    const { gladys, quinn, ai } = await world();
    await grantOnJoin(t.db, quinn.personId, ai, ['phone', 'linkedin', 'photo']);
    expect(await seen(gladys, ai, quinn)).toBeUndefined();
  });
  it('a member, not an organizer, sees nothing', async () => {
    const { quinn, ezra } = await world();
    const other = await person('Other Member'); await join(ezra, other);
    expect(await seen(other, ezra, quinn)).toBeUndefined();
  });
  it('a person waiting out a deletion is hidden at once', async () => {
    const { gladys, quinn, ezra } = await world();
    await t.db.query("insert into deletion_request(person_id,purge_at) values($1,clock_timestamp()+interval '30 days')", [quinn.personId]);
    expect(await seen(gladys, ezra, quinn)).toBeUndefined();
  });
  it('only the member may change a grant, and only for a group they are in', async () => {
    const { gladys, quinn, ai } = await world();
    await expect(setGrant(t.db, gladys, { ...ai, field: 'phone', on: true })).rejects.toThrow('not in that group');
    await setGrant(t.db, quinn, { ...ai, field: 'phone', on: true });
    // Joining gave the picture, as groups saw pictures before grants (the migration's trigger).
    expect((await myGroups(t.db, quinn.personId)).find(group => group.loopId === ai.loopId)?.granted).toEqual(['phone', 'photo']);
  });
});

describe('sweep: organizer-facing reads', () => {
  const forbidden = (text: string, words: string[]) => { for (const word of words) expect(text, word).not.toContain(word); };
  it('the Members list and the Google Sheet carry no ungranted field and no other group', async () => {
    const { gladys, quinn, ezra } = await world();
    const roles = await listScopedRoles(t.db, gladys, ezra.orgId, ezra.loopId);
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://loopd.test');
    const address = await makeSheetAddress(t.db, gladys, ezra);
    const sheet = await sheetRows(t.db, address.split('/').pop()!, emailsOf as never);
    forbidden(JSON.stringify({ roles, sheet }), [PHONE, LINKEDIN, 'AI club', 'aiclub']);
    expect(roles.map(role => role.name)).toContain('Quinn Alvarez');
  });
  it("Gladys's assistant reads nothing of Quinn's other group or ungranted fields", async () => {
    const { gladys, quinn, ezra, ai } = await world();
    await grantOnJoin(t.db, quinn.personId, ai, ['phone', 'linkedin', 'photo', 'directory']);
    await grantLease(t.db, gladys, { ...ezra, clientId: 'claude', actions: ['plan:read'], expiresAt: '2099-01-01T00:00:00Z' });
    const agent = (await authenticate(t.db, 'test', async () => ({ issuer: gladys.issuer, subject: gladys.subject, clientId: 'claude', scopes: ['plan:read'], expiresAt: Date.parse('2099-01-01') })))!;
    const server = createTeamMcpServer(t.db, agent), client = new Client({ name: 'claude', version: '1' }), [a, b] = InMemoryTransport.createLinkedPair();
    await server.connect(b); await client.connect(a);
    const out: string[] = [];
    for (const [name, args] of [['team_brief', { team: '@ezra' }], ['team_state', { team: '@ezra' }], ['whats_new', { team: '@ezra' }], ['waiting', { team: '@ezra' }], ['events', { team: '@ezra' }],
      ['whats_on', {}], ['ask_results', { team: '@ezra' }], ['list_tags', {}], ['resolve_tag', { handle: '@quinn' }], ['arrivals', { team: '@ezra' }]] as const) {
      out.push(JSON.stringify(await client.callTool({ name, arguments: args }).catch(error => String(error))));
    }
    await client.close(); await server.close();
    expect(out.join('\n')).toContain('Ezra Ventures');
    forbidden(out.join('\n'), [PHONE, LINKEDIN, 'AI club', '@aiclub', 'Stripe']);
  });
});

describe('floor and condition totals', () => {
  it('2 members sharing "at least 5" give no line; at 3 they give "3 people need at least 5"', async () => {
    const { conditionTotals } = await import('@/lib/home/home');
    const { postIntent } = await import('@/lib/campus/intents');
    const { findCampus } = await import('@/lib/campus/listings');
    const { gladys, quinn, ezra } = await world(), campus = (await findCampus(t.db, 'cornell'))!;
    const a = await person('Ann Two'), b = await person('Ben Three');
    await join(ezra, a); await join(ezra, b);
    const id = (await postIntent(t.db, gladys.personId, campus, { title: 'Pitch practice', group: ezra })).id;
    const need = (who: Principal) => t.db.query('insert into campus_intent_member(intent_id,person_id,min_people) values($1,$2,5) on conflict(intent_id,person_id) do update set min_people=5', [id, who.personId]);
    await need(quinn); await need(a);
    expect(await conditionTotals(t.db, gladys, ezra)).toEqual([]);
    await need(b);
    expect(await conditionTotals(t.db, gladys, ezra)).toEqual([{ people: 3, line: 'need at least 5 people going' }]);
    expect(await conditionTotals(t.db, quinn, ezra)).toBeNull();
  });
});

describe('who looked', () => {
  it('a roster export shows the group and role, never who; a sheet is written once a day', async () => {
    const { recordViews, whoLooked } = await import('@/lib/people/my-information');
    const { quinn, ai } = await world();
    await recordViews(t.db, ai, 'organizer', 'roster_export', [quinn.personId]);
    await recordViews(t.db, ai, 'organizer', 'sheet', [quinn.personId]);
    await recordViews(t.db, ai, 'organizer', 'sheet', [quinn.personId]);
    const looks = await whoLooked(t.db, quinn.personId);
    expect(looks.map(look => [look.group, look.role, look.kind])).toEqual(expect.arrayContaining([['AI club', 'organizer', 'roster_export'], ['AI club', 'organizer', 'sheet']]));
    expect(looks).toHaveLength(2);
    expect(JSON.stringify(looks)).not.toContain('Marcus');
  });
});

describe('download and delete', () => {
  const fresh = (who: Principal) => authenticate(t.db, 'test', async () => ({ issuer: who.issuer, subject: who.subject, expiresAt: Date.parse('2100-01-01'), verifiedEmail: who.verifiedEmail ?? undefined, authenticatedAt: Date.now() })).then(found => found!);
  it('the download holds their fields by source and their groups, and no other member', async () => {
    const { exportPersonalData } = await import('@/lib/emba/privacy');
    const { quinn } = await world();
    const data = await exportPersonalData(t.db, await fresh(quinn));
    expect(data.classList).toEqual([expect.objectContaining({ employer: 'Stripe', cohort: 'emba-nyc-2027' })]);
    expect(data.linkedin).toEqual([expect.objectContaining({ profile: LINKEDIN })]);
    expect(data.groups.map(group => group.group_name)).toEqual(expect.arrayContaining(['Ezra Ventures', 'AI club']));
    expect(JSON.stringify(data)).not.toMatch(/Gladys|Marcus/);
    expect(JSON.stringify(data)).not.toContain('pull');
  });
  it('deleting hides at once, undo on sign-in brings it back, and day 30 purges every group', async () => {
    const { requestDeletion, undoDeletion, purgeDueDeletions } = await import('@/lib/emba/privacy');
    const { gladys, marcus, quinn, ezra, ai } = await world();
    await grantLease(t.db, quinn, { ...ezra, clientId: 'claude', actions: ['plan:read'], expiresAt: '2099-01-01T00:00:00Z' });
    await requestDeletion(t.db, await fresh(quinn));
    expect(await seen(gladys, ezra, quinn)).toBeUndefined();
    expect((await t.db.query('select 1 from emba_lease where person_id=$1 and revoked_at is null', [quinn.personId])).rows).toHaveLength(0);
    expect((await listScopedRoles(t.db, gladys, ezra.orgId, ezra.loopId)).map(role => role.name)).not.toContain('Quinn Alvarez');
    // Signing back in before the 30 days are up undoes it.
    expect(await t.db.tx(q => undoDeletion(q, quinn.personId))).toBe(true);
    expect((await seen(gladys, ezra, quinn))?.name).toBe('Quinn Alvarez');
    // Delete again, and let the 30 days pass.
    await requestDeletion(t.db, await fresh(quinn));
    await t.db.query("update deletion_request set requested_at=clock_timestamp()-interval '31 days',purge_at=clock_timestamp()-interval '1 day' where person_id=$1", [quinn.personId]);
    expect(await purgeDueDeletions(t.db)).toBe(1);
    for (const [viewer, group] of [[gladys, ezra], [marcus, ai]] as const) expect(await seen(viewer, group, quinn)).toBeUndefined();
    expect((await t.db.query('select name,phone from person where id=$1', [quinn.personId])).rows[0]).toEqual({ name: 'Member', phone: null });
    // The class list keeps its own entry, linked to nothing.
    expect((await t.db.query("select person_id,employer from contact where email='quinn@cornell.edu'")).rows[0]).toEqual({ person_id: null, employer: 'Stripe' });
    expect((await t.db.query('select count(*)::int as n from person_grant where person_id=$1', [quinn.personId])).rows[0].n).toBe(0);
    expect(await t.db.tx(q => undoDeletion(q, quinn.personId))).toBe(false);
  });
  it('raw condition words go 90 days after the plan closes; the parsed terms stay; standing ones stay', async () => {
    const { purgeConditionWords } = await import('@/lib/emba/privacy');
    await world();
    const { rows: [contact] } = await t.db.query<{ id: string }>("select id from contact where email='quinn@cornell.edu'");
    const say = (key: string | null, days: number) => t.db.query("insert into stated_condition(contact_id,plan_key,words,terms,parsed_by,shown_at) values($1,$2,'if 5 go','[{\"min\":5}]','test',clock_timestamp()-$3::int*interval '1 day')", [contact.id, key, days]);
    await say('deal:old-one', 91); await say('deal:new-one', 10); await say(null, 400);
    expect(await purgeConditionWords(t.db)).toBe(1);
    const { rows } = await t.db.query<{ plan_key: string | null; words: string | null; terms: unknown }>('select plan_key,words,terms from stated_condition order by plan_key nulls last');
    expect(rows).toEqual([{ plan_key: 'deal:new-one', words: 'if 5 go', terms: [{ min: 5 }] }, { plan_key: 'deal:old-one', words: null, terms: [{ min: 5 }] }, { plan_key: null, words: 'if 5 go', terms: [{ min: 5 }] }]);
  });
});
