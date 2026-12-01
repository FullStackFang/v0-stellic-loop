// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import type { Db } from '@/lib/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { createWorkspace } from '@/lib/emba/workspaces';
import { enableAccessRequests } from '@/lib/emba/access-requests';
import { addEvent } from '@/lib/emba/team-events';
import { toolsReady } from '@/lib/tools/core';
import { addRoster, readRoster, ROSTER, rosterPreview } from '@/lib/tools/roster';
import { csvCell, makeSheetAddress, sheetAddress, sheetFormula, sheetRows, stopSheetAddress, toCsv } from '@/lib/tools/sheet';
import { eventMessage, inviteLink, inviteMessage, makeInviteLink, nextEvent } from '@/lib/tools/whatsapp';
import { GET } from '@/app/api/sheet/[token]/route';

// Spec: openspec/changes/group-tools-shelf/specs/group-tools (sheet, roster, WhatsApp).
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from emba_deletion_tombstone'); emails.clear(); });
afterEach(() => { vi.unstubAllEnvs(); });

/** The sign-in provider's address book, which Loopd keeps no copy of. */
const emails = new Map<string, string>();
const emailsOf = async (_db: Db, ids: string[]) => Object.fromEntries(ids.filter(id => emails.has(id)).map(id => [id, emails.get(id)!]));
async function person(email: string, name = 'P') {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  emails.set(row.id, email);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2100-01-01'), verifiedEmail: email })))!;
}
async function world() {
  const owner = await person('olga@cornell.edu', 'Olga Owner');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', owner.subject);
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://loop.test');
  const group = await createWorkspace(t.db, owner, { name: 'Run Club', description: '', namespace: 'run-club' }), scope = { orgId: group.orgId, loopId: group.loopId };
  const join = async (who: Principal, role = 'member') => {
    await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2) on conflict do nothing', [scope.orgId, who.personId]);
    await t.db.query('insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,$4)', [scope.orgId, scope.loopId, who.personId, role]);
  };
  return { owner, scope, join };
}
const tokenOf = (address: string) => address.split('/').pop()!;

it('the migration is there in the test database', async () => { expect(await toolsReady(t.db)).toBe(true); });

describe('the sheet address', () => {
  it('is made by an owner or organizer only, and returns one row per current member', async () => {
    const { owner, scope, join } = await world();
    const ana = await person('ana@cornell.edu', 'Ana Alvarez'), org = await person('omar@cornell.edu', 'Omar Organizer'), fan = await person('fan@cornell.edu', 'Fay Follower'), gone = await person('gone@cornell.edu', 'Gus Gone');
    await join(ana); await join(org, 'organizer'); await join(fan, 'follower'); await join(gone);
    await t.db.query('update emba_role set revoked_at=now() where person_id=$1', [gone.personId]);
    await expect(makeSheetAddress(t.db, ana, scope)).rejects.toThrow('Only an owner or organizer');
    await expect(makeSheetAddress(t.db, { ...owner, clientId: 'some-assistant' }, scope)).rejects.toThrow('Only an owner or organizer');
    expect(await sheetAddress(t.db, scope)).toBeNull();
    const address = await makeSheetAddress(t.db, org, scope);
    expect(address).toMatch(/^https:\/\/loop\.test\/api\/sheet\/[A-Za-z0-9_-]{22}$/);
    expect(await sheetAddress(t.db, scope)).toBe(address);
    expect(sheetFormula(address)).toBe(`=IMPORTDATA("${address}")`);
    const rows = (await sheetRows(t.db, tokenOf(address), emailsOf))!;
    const today = new Date().toISOString().slice(0, 4);
    expect(rows[0]).toEqual(['Name', 'Email', 'Role', 'Joined']);
    expect(rows.slice(1).map(row => row.slice(0, 3))).toEqual([['Ana Alvarez', 'ana@cornell.edu', 'Member'], ['Olga Owner', 'olga@cornell.edu', 'Owner'], ['Omar Organizer', 'omar@cornell.edu', 'Organizer']]);
    expect(rows[1][3]).toMatch(new RegExp(`^${today}-\\d\\d-\\d\\d$`));
    // Followers and people who have left are not in it.
    expect(JSON.stringify(rows)).not.toMatch(/Fay|Gus/);
  });
  it('adds paid, way and date when the group has dues, and only a confirmed payment is paid', async () => {
    const { owner, scope, join } = await world();
    const ana = await person('ana@cornell.edu', 'Ana Alvarez'), ben = await person('ben@cornell.edu', 'Ben Brook'), cy = await person('cy@cornell.edu', 'Cy Cole');
    for (const who of [ana, ben, cy]) await join(who);
    const { rows: [round] } = await t.db.query<{ id: string }>("insert into group_dues(org_id,loop_id,round,amount_cents,covers,venmo) values($1,$2,'Spring',1000,'term','run-club') returning id", [scope.orgId, scope.loopId]);
    await t.db.query("insert into group_dues_payment(dues_id,person_id,way,state,amount_cents,paid_at) values($1,$2,'manual','paid',1000,'2099-02-03T12:00:00Z')", [round.id, ana.personId]);
    await t.db.query("insert into group_dues_payment(dues_id,person_id,way,state,amount_cents,paid_at) values($1,$2,'pay','paid',1089,'2099-02-04T12:00:00Z')", [round.id, owner.personId]);
    await t.db.query("insert into group_dues_payment(dues_id,person_id,way,state,amount_cents,said_at) values($1,$2,'venmo','said',1000,now())", [round.id, ben.personId]);
    const rows = (await sheetRows(t.db, tokenOf(await makeSheetAddress(t.db, owner, scope)), emailsOf))!;
    expect(rows[0]).toEqual(['Name', 'Email', 'Role', 'Joined', 'Paid', 'Way', 'Paid on']);
    expect(rows.slice(1).map(row => [row[0], ...row.slice(4)])).toEqual([['Ana Alvarez', 'Yes', 'Zelle or cash', '2099-02-03'], ['Ben Brook', 'No', '', ''], ['Cy Cole', 'No', '', ''], ['Olga Owner', 'Yes', 'Loopd Pay', '2099-02-04']]);
    // A round that has ended is not this round.
    await t.db.query('update group_dues set ended_at=now()');
    expect((await sheetRows(t.db, tokenOf((await sheetAddress(t.db, scope))!), emailsOf))![0]).toEqual(['Name', 'Email', 'Role', 'Joined']);
  });
  it('returns nothing for an unknown address, a replaced one, and one that was turned off', async () => {
    const { owner, scope } = await world();
    const first = await makeSheetAddress(t.db, owner, scope);
    expect(await sheetRows(t.db, 'A'.repeat(22), emailsOf)).toBeNull();
    expect(await sheetRows(t.db, 'not-a-token', emailsOf)).toBeNull();
    const second = await makeSheetAddress(t.db, owner, scope);
    expect(second).not.toBe(first);
    expect(await sheetRows(t.db, tokenOf(first), emailsOf)).toBeNull();
    expect(await sheetRows(t.db, tokenOf(second), emailsOf)).toHaveLength(2);
    await stopSheetAddress(t.db, owner, scope);
    expect(await sheetRows(t.db, tokenOf(second), emailsOf)).toBeNull();
    expect(await sheetAddress(t.db, scope)).toBeNull();
  });
  it('the route answers 404 with nothing about any group for a wrong address, and CSV for a right one', async () => {
    const { owner, scope } = await world();
    const wrong = await GET(new Request('https://loop.test/api/sheet/x'), { params: Promise.resolve({ token: 'B'.repeat(22) }) });
    expect(wrong.status).toBe(404);
    expect(await wrong.text()).toBe('Not found');
    const right = await GET(new Request('https://loop.test/api/sheet/x'), { params: Promise.resolve({ token: tokenOf(await makeSheetAddress(t.db, owner, scope)) }) });
    expect(right.status).toBe(200);
    expect(right.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(await right.text()).toMatch(/^"Name","Email","Role","Joined"\r\n"Olga Owner","","Owner","\d{4}-\d\d-\d\d"\r\n$/);
  });
  it('writes cells a sheet cannot run or split', () => {
    expect(csvCell('Alvarez, Ana')).toBe('"Alvarez, Ana"');
    expect(csvCell('Ana "Ace" Alvarez')).toBe('"Ana ""Ace"" Alvarez"');
    for (const start of ['=', '+', '-', '@']) expect(csvCell(`${start}HYPERLINK("https://evil.test")`)).toBe(`"'${start}HYPERLINK(""https://evil.test"")"`);
    expect(toCsv([['a', 'b'], ['=1+1', 'two\nlines']])).toBe('"a","b"\r\n"\'=1+1","two\nlines"\r\n');
  });
});

describe('a pasted roster', () => {
  it('finds addresses in a CSV export and in loose text, with the name beside each', () => {
    expect(readRoster('First Name,Last Name,Email,Year\nAna,Alvarez,Ana@Cornell.edu,2027\n"Brook, Ben",bb22@cornell.edu\ncy@cornell.edu,Cy Cole,Member\n')).toEqual([
      { email: 'ana@cornell.edu', name: 'Ana Alvarez' }, { email: 'bb22@cornell.edu', name: 'Brook Ben' }, { email: 'cy@cornell.edu', name: 'Cy Cole' }]);
    expect(readRoster('Dev Patel <dev@cornell.edu>; please add noor@cornell.edu and sam@cornell.edu\nana@cornell.edu\nana@cornell.edu')).toEqual([
      { email: 'dev@cornell.edu', name: null }, { email: 'noor@cornell.edu', name: null }, { email: 'sam@cornell.edu', name: null }, { email: 'ana@cornell.edu', name: null }]);
    expect(readRoster('Dev Patel <dev@cornell.edu>')).toEqual([{ email: 'dev@cornell.edu', name: 'Dev Patel' }]);
    expect(readRoster('No addresses here, only words.')).toEqual([]);
  });
  const clerk = () => {
    vi.stubEnv('LOOP_AUTH_PROVIDER', 'clerk'); vi.stubEnv('CLERK_SECRET_KEY', 'synthetic');
    vi.stubEnv('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'pk_test_' + Buffer.from('example.clerk.accounts.dev$').toString('base64'));
  };
  const accountFor = vi.fn(async (email: string) => `user_${email}`);
  it('shows who would be added, leaves out those already in, and adds nobody before the confirm', async () => {
    const { owner, scope, join } = await world();
    for (let n = 0; n < 5; n++) await join(await person(`in${n}@cornell.edu`, `In ${n}`));
    const text = ['Name,Email', ...Array.from({ length: 5 }, (_, n) => `In ${n},in${n}@cornell.edu`), ...Array.from({ length: 35 }, (_, n) => `New Person,new${n}@cornell.edu`)].join('\n');
    const before = (await t.db.query('select 1 from emba_role')).rows.length;
    const preview = await rosterPreview(t.db, owner, { ...scope, text }, { emailsOf });
    expect(preview).toMatchObject({ found: 40, already: 5, over: 0 });
    expect(preview.add).toHaveLength(35);
    expect(preview.add[0]).toEqual({ email: 'new0@cornell.edu', name: 'New Person' });
    expect((await t.db.query('select 1 from emba_role')).rows).toHaveLength(before);
    expect((await t.db.query('select 1 from emba_invitation')).rows).toEqual([]);
    // The confirm: the 35 are members.
    clerk(); accountFor.mockClear();
    expect(await addRoster(t.db, owner, { ...scope, text }, { emailsOf, accountFor })).toEqual({ added: 35, failed: 0, over: 0 });
    expect(accountFor).toHaveBeenCalledTimes(35);
    expect((await t.db.query("select 1 from emba_role where org_id=$1 and loop_id=$2 and role='member' and revoked_at is null", [scope.orgId, scope.loopId])).rows).toHaveLength(40);
  }, 60_000);
  it('says it found none, caps a paste at 200, and is for owners and organizers', async () => {
    const { owner, scope, join } = await world(), ana = await person('ana@cornell.edu', 'Ana Alvarez');
    await join(ana);
    expect(await rosterPreview(t.db, owner, { ...scope, text: 'nothing to see' }, { emailsOf })).toEqual({ found: 0, add: [], already: 0, over: 0 });
    clerk();
    expect(await addRoster(t.db, owner, { ...scope, text: 'nothing to see' }, { emailsOf, accountFor })).toEqual({ added: 0, failed: 0, over: 0 });
    const many = Array.from({ length: ROSTER.most + 12 }, (_, n) => `p${n}@cornell.edu`).join('\n');
    const preview = await rosterPreview(t.db, owner, { ...scope, text: many }, { emailsOf });
    expect(preview.add).toHaveLength(ROSTER.most);
    expect(preview.over).toBe(12);
    await expect(rosterPreview(t.db, ana, { ...scope, text: many }, { emailsOf })).rejects.toThrow('Only an owner or organizer');
    await expect(addRoster(t.db, ana, { ...scope, text: many }, { emailsOf, accountFor })).rejects.toThrow('Only an owner or organizer');
    await expect(addRoster(t.db, { ...owner, clientId: 'some-assistant' }, { ...scope, text: many }, { emailsOf, accountFor })).rejects.toThrow('Only an owner or organizer');
  });
  it('counts an address that cannot be added and goes on with the rest', async () => {
    const { owner, scope } = await world();
    clerk();
    const fussy = async (email: string) => { if (email.startsWith('bad')) throw new Error('That address is on an account that has not verified it.'); return `user_${email}`; };
    expect(await addRoster(t.db, owner, { ...scope, text: 'good@cornell.edu\nbad@cornell.edu\nfine@cornell.edu' }, { emailsOf, accountFor: fussy })).toEqual({ added: 2, failed: 1, over: 0 });
  });
});

describe('WhatsApp', () => {
  it('writes a short invite naming the group with its link, and the next event\'s facts', () => {
    expect(inviteMessage('Run Club', 'https://loop.test/groups/request#token=abc')).toBe('Join Run Club on Loopd. It is where we plan what is on and say who is in.\nhttps://loop.test/groups/request#token=abc');
    expect(eventMessage({ group: 'Run Club', title: 'Tuesday run', day: 'Tue, Mar 3', time: '6:00 AM', place: 'Arts Quad', link: 'https://loop.test/e/abc' })).toBe('Run Club: Tuesday run\nTue, Mar 3, 6:00 AM at Arts Quad\nSay you are in: https://loop.test/e/abc');
    expect(eventMessage({ group: 'Run Club', title: 'Tuesday run', day: 'Tue, Mar 3', time: '6:00 AM', place: null, link: 'x' })).toContain('Tue, Mar 3, 6:00 AM\n');
  });
  it('offers the next dated event, and none when nothing is coming', async () => {
    const { owner, scope } = await world();
    expect(await nextEvent(t.db, scope)).toBeNull();
    await addEvent(t.db, owner, { ...scope, slug: 'kit', name: 'Kit' });
    expect(await nextEvent(t.db, scope)).toBeNull();
    await addEvent(t.db, owner, { ...scope, slug: 'later', name: 'Later run', startsAt: '2099-04-01T06:00' });
    await addEvent(t.db, owner, { ...scope, slug: 'tuesday-run', name: 'Tuesday run', startsAt: '2099-03-03T06:00', place: 'Arts Quad' });
    expect(await nextEvent(t.db, scope)).toMatchObject({ title: 'Tuesday run', day: 'Tue, Mar 3', time: '6:00 AM', place: 'Arts Quad', link: expect.stringMatching(/^https:\/\/loop\.test\/e\/[0-9a-f]{32}$/) });
  });
  it('makes the join link when the group has none, and gives the same one again', async () => {
    const { owner, scope, join } = await world(), ana = await person('ana@cornell.edu', 'Ana Alvarez');
    await join(ana);
    expect(await inviteLink(t.db, scope)).toEqual({ state: 'off' });
    await expect(makeInviteLink(t.db, ana, scope)).rejects.toThrow('Only an owner or organizer');
    const link = await makeInviteLink(t.db, owner, scope);
    expect(link).toMatch(/^https:\/\/loop\.test\/groups\/request#token=[A-Za-z0-9_-]{22}$/);
    expect(await inviteLink(t.db, scope)).toEqual({ state: 'ready', link });
    expect(await makeInviteLink(t.db, owner, scope)).toBe(link);
  });
  it('never replaces a join link made elsewhere unless asked to', async () => {
    const { owner, scope } = await world();
    await enableAccessRequests(t.db, owner, { ...scope, publicLabel: '' });
    const { rows: [before] } = await t.db.query<{ hash: string }>('select token_hash as hash from emba_group_request_link');
    expect(await inviteLink(t.db, scope)).toEqual({ state: 'unknown' });
    await expect(makeInviteLink(t.db, owner, scope)).rejects.toThrow('keeps no copy');
    expect((await t.db.query<{ hash: string }>('select token_hash as hash from emba_group_request_link')).rows[0].hash).toBe(before.hash);
    const link = await makeInviteLink(t.db, owner, { ...scope, fresh: true });
    expect(await inviteLink(t.db, scope)).toEqual({ state: 'ready', link });
    expect((await t.db.query<{ hash: string }>('select token_hash as hash from emba_group_request_link')).rows[0].hash).not.toBe(before.hash);
  });
});
