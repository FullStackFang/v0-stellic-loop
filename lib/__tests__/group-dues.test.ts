// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { createWorkspace } from '@/lib/emba/workspaces';
import { dollars, duesFor, duesList, duesReady, endRound, markPaid, readAmount, saidSent, setDues, undoPaid, venmoLink } from '@/lib/dues/dues';

// Spec: openspec/changes/group-dues/specs/group-dues.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); });

async function person(email: string, name: string, clientId?: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2100-01-01'), verifiedEmail: email, ...(clientId ? { clientId } : {}) })))!;
}
/** The same person, as their assistant would reach Loopd. */
const viaAssistant = (who: Principal) => authenticate(t.db, 'test', async () => ({ issuer: who.issuer, subject: who.subject, expiresAt: Date.parse('2100-01-01'), clientId: 'assistant' })).then(found => found!);
type Scope = { orgId: string; loopId: string };
const join = async (scope: Scope, who: Principal, role = 'member') => {
  await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2) on conflict do nothing', [scope.orgId, who.personId]);
  await t.db.query('insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,$4)', [scope.orgId, scope.loopId, who.personId, role]);
};
const leave = (scope: Scope, who: Principal) => t.db.query('update emba_role set revoked_at=now() where org_id=$1 and loop_id=$2 and person_id=$3', [scope.orgId, scope.loopId, who.personId]);
async function world() {
  const maya = await person('maya@cornell.edu', 'Maya Lead');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', maya.subject);
  const group = await createWorkspace(t.db, maya, { name: '6am Crew', description: '', namespace: 'sixam' }), scope = { orgId: group.orgId, loopId: group.loopId };
  const dev = await person('dev@cornell.edu', 'Dev Shah'), noor = await person('noor@cornell.edu', 'Noor Ali'), fay = await person('fay@cornell.edu', 'Fay Follower');
  await join(scope, dev); await join(scope, noor); await join(scope, fay, 'follower');
  return { maya, dev, noor, fay, scope };
}
const SPRING = { round: 'Spring 2027', amount: '10', covers: 'term', feeOn: 'member', venmo: 'sixam-crew', manual: true };

it('the migration is there in the test database', async () => { expect(await duesReady(t.db)).toBe(true); });

describe('small things', () => {
  it('reads an amount in dollars as cents', () => {
    expect(readAmount('10')).toBe(1000);
    expect(readAmount('$10.50')).toBe(1050);
    expect(readAmount(' 7.5 ')).toBe(750);
    expect(readAmount('0.50')).toBeNull();
    expect(readAmount('600')).toBeNull();
    expect(readAmount('ten')).toBeNull();
    expect(readAmount('10.999')).toBeNull();
  });
  it('writes cents as dollars', () => {
    expect(dollars(1000)).toBe('$10');
    expect(dollars(1050)).toBe('$10.50');
  });
  it('the Venmo link names the handle, the amount and a note with the group and the round', () => {
    const link = new URL(venmoLink('sixam-crew', 1000, '6am Crew', 'Spring 2027'));
    expect(link.origin).toBe('https://venmo.com');
    expect(link.pathname).toBe('/sixam-crew');
    expect(link.searchParams.get('txn')).toBe('pay');
    expect(link.searchParams.get('amount')).toBe('10.00');
    expect(link.searchParams.get('note')).toBe('6am Crew dues, Spring 2027');
  });
});

describe('setting dues', () => {
  it('an organizer sets them and every member sees them', async () => {
    const { maya, dev, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    const seen = await duesFor(t.db, dev, scope);
    expect(seen?.dues).toMatchObject({ round: 'Spring 2027', cents: 1000, covers: 'term', venmo: true, manual: true, pay: false });
    expect(seen?.mine).toEqual({ state: 'none', way: null });
    expect(seen?.manager).toBe(false);
  });
  it('a group has no dues until then', async () => {
    const { dev, scope } = await world();
    expect((await duesFor(t.db, dev, scope))?.dues).toBeNull();
  });
  it('a member, a follower and an assistant cannot set them', async () => {
    const { maya, dev, fay, scope } = await world();
    await expect(setDues(t.db, dev, { ...scope, ...SPRING })).rejects.toThrow(/owner or organizer/);
    await expect(setDues(t.db, fay, { ...scope, ...SPRING })).rejects.toThrow(/owner or organizer/);
    await expect(setDues(t.db, await viaAssistant(maya), { ...scope, ...SPRING })).rejects.toThrow(/owner or organizer/);
    expect((await duesFor(t.db, dev, scope))?.dues).toBeNull();
  });
  it('refuses an amount out of range and a bad Venmo handle', async () => {
    const { maya, scope } = await world();
    await expect(setDues(t.db, maya, { ...scope, ...SPRING, amount: '0.50' })).rejects.toThrow(/\$1 and \$500/);
    await expect(setDues(t.db, maya, { ...scope, ...SPRING, amount: '600' })).rejects.toThrow(/\$1 and \$500/);
    await expect(setDues(t.db, maya, { ...scope, ...SPRING, venmo: 'six am/crew' })).rejects.toThrow(/Venmo/);
  });
  it('takes the handle with or without its @, and none turns Venmo off', async () => {
    const { maya, dev, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING, venmo: '@sixam-crew' });
    expect((await duesList(t.db, maya, scope))?.dues?.venmoHandle).toBe('sixam-crew');
    await setDues(t.db, maya, { ...scope, ...SPRING, venmo: '' });
    expect((await duesFor(t.db, dev, scope))?.dues?.venmo).toBe(false);
  });
  it('the amount holds once someone has paid; other settings still change', async () => {
    const { maya, dev, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await setDues(t.db, maya, { ...scope, ...SPRING, amount: '12' });
    expect((await duesFor(t.db, dev, scope))?.dues?.cents).toBe(1200);
    await markPaid(t.db, maya, { ...scope, personId: dev.personId, way: 'manual' });
    await expect(setDues(t.db, maya, { ...scope, ...SPRING, amount: '15' })).rejects.toThrow(/new round/);
    await setDues(t.db, maya, { ...scope, ...SPRING, amount: '12', manual: false });
    expect((await duesFor(t.db, dev, scope))?.dues).toMatchObject({ cents: 1200, manual: false });
  });
  it('a new round starts an empty list and keeps the old one', async () => {
    const { maya, dev, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await markPaid(t.db, maya, { ...scope, personId: dev.personId, way: 'manual' });
    await endRound(t.db, maya, scope);
    expect((await duesFor(t.db, dev, scope))?.dues).toBeNull();
    await setDues(t.db, maya, { ...scope, ...SPRING, round: 'Fall 2027' });
    expect((await duesFor(t.db, dev, scope))?.mine.state).toBe('none');
    expect((await t.db.query('select 1 from group_dues_payment')).rows).toHaveLength(1);
    await endRound(t.db, maya, scope);
    await expect(setDues(t.db, maya, { ...scope, ...SPRING, round: 'spring 2027' })).rejects.toThrow(/already had a round/);
  });
});

describe('paying with Venmo', () => {
  it('"I sent it" is said, not paid, and only when Venmo is on', async () => {
    const { maya, dev, noor, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await saidSent(t.db, dev, scope);
    expect((await duesFor(t.db, dev, scope))?.mine).toEqual({ state: 'said', way: 'venmo' });
    expect((await duesList(t.db, maya, scope))?.paid).toBe(0);
    await setDues(t.db, maya, { ...scope, ...SPRING, venmo: '' });
    await expect(saidSent(t.db, noor, scope)).rejects.toThrow(/Venmo/);
  });
  it('saying it twice changes nothing, and a follower cannot', async () => {
    const { maya, dev, fay, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await saidSent(t.db, dev, scope); await saidSent(t.db, dev, scope);
    expect((await t.db.query('select 1 from group_dues_payment')).rows).toHaveLength(1);
    await expect(saidSent(t.db, fay, scope)).rejects.toThrow();
  });
});

describe('confirming and marking', () => {
  it('an organizer confirms Venmo, marks cash, and undoes either', async () => {
    const { maya, dev, noor, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await saidSent(t.db, dev, scope);
    await markPaid(t.db, maya, { ...scope, personId: dev.personId, way: 'venmo' });
    await markPaid(t.db, maya, { ...scope, personId: noor.personId, way: 'manual' });
    expect((await duesFor(t.db, dev, scope))?.mine).toEqual({ state: 'paid', way: 'venmo' });
    expect((await duesFor(t.db, noor, scope))?.mine).toEqual({ state: 'paid', way: 'manual' });
    const { rows: [row] } = await t.db.query<{ marked_by: string; paid_at: string | null }>('select marked_by,paid_at from group_dues_payment where person_id=$1', [noor.personId]);
    expect(row.marked_by).toBe(maya.personId); expect(row.paid_at).not.toBeNull();
    await undoPaid(t.db, maya, { ...scope, personId: noor.personId });
    expect((await duesFor(t.db, noor, scope))?.mine.state).toBe('none');
  });
  it('a member cannot confirm themselves, and nor can an assistant for the organizer', async () => {
    const { maya, dev, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await saidSent(t.db, dev, scope);
    await expect(markPaid(t.db, dev, { ...scope, personId: dev.personId, way: 'venmo' })).rejects.toThrow(/owner or organizer/);
    await expect(markPaid(t.db, await viaAssistant(maya), { ...scope, personId: dev.personId, way: 'venmo' })).rejects.toThrow(/owner or organizer/);
    await expect(saidSent(t.db, await viaAssistant(dev), scope)).rejects.toThrow();
    expect((await duesFor(t.db, dev, scope))?.mine.state).toBe('said');
  });
  it('only someone in the group can be marked, and a card payment is not undone by hand', async () => {
    const { maya, dev, scope } = await world();
    const stranger = await person('sam@cornell.edu', 'Sam Else');
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await expect(markPaid(t.db, maya, { ...scope, personId: stranger.personId, way: 'manual' })).rejects.toThrow(/not in this group/);
    const { rows: [dues] } = await t.db.query<{ id: string }>('select id from group_dues');
    await t.db.query("insert into group_dues_payment(dues_id,person_id,way,state,amount_cents,paid_at) values($1,$2,'pay','paid',1000,now())", [dues.id, dev.personId]);
    await expect(undoPaid(t.db, maya, { ...scope, personId: dev.personId })).rejects.toThrow(/refund/i);
  });
});

describe('who sees what', () => {
  it('a member sees their own state and nothing of anyone else', async () => {
    const { maya, dev, noor, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await markPaid(t.db, maya, { ...scope, personId: noor.personId, way: 'manual' });
    const seen = await duesFor(t.db, dev, scope);
    expect(JSON.stringify(seen)).not.toContain('Noor');
    expect(seen).not.toHaveProperty('people');
    expect(await duesList(t.db, dev, scope)).toBeNull();
  });
  it('the handle is kept from the member view; only the pay link carries it', async () => {
    const { maya, dev, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    const seen = await duesFor(t.db, dev, scope);
    expect(seen?.dues).not.toHaveProperty('venmoHandle');
    expect(seen?.venmoLink).toContain('venmo.com/sixam-crew');
  });
  it('an organizer sees every member, each state and way, the count and the total', async () => {
    const { maya, dev, noor, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await saidSent(t.db, dev, scope);
    await markPaid(t.db, maya, { ...scope, personId: noor.personId, way: 'manual' });
    const list = (await duesList(t.db, maya, scope))!;
    expect(list.people.map(each => [each.name, each.state, each.way])).toEqual([['Dev Shah', 'said', 'venmo'], ['Maya Lead', 'none', null], ['Noor Ali', 'paid', 'manual']]);
    expect([list.paid, list.of, list.totalCents]).toEqual([1, 3, 1000]);
  });
  it('a follower sees nothing about dues', async () => {
    const { maya, fay, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    expect(await duesFor(t.db, fay, scope)).toBeNull();
  });
  it('someone who left is not in the list, and their payment stays in the total', async () => {
    const { maya, dev, scope } = await world();
    await setDues(t.db, maya, { ...scope, ...SPRING });
    await markPaid(t.db, maya, { ...scope, personId: dev.personId, way: 'manual' });
    await leave(scope, dev);
    const list = (await duesList(t.db, maya, scope))!;
    expect(list.people.map(each => each.name)).toEqual(['Maya Lead', 'Noor Ali']);
    expect([list.paid, list.of, list.totalCents]).toEqual([0, 2, 1000]);
  });
});
