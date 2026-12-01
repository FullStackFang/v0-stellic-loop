// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { openTestDb, type TestDb } from '@/test/db';
import { seedEmbaFixture } from '@/test/emba-fixture';
import type { Principal } from '@/lib/emba/access';
import { registerGroupAddress } from '@/lib/emba/groups';
import { setReachChoice } from '@/lib/emba/reach';
import { drainReach, type Carrier } from '@/lib/emba/reach-send';
import { saveBrief } from '@/lib/emba/team-read';
import { markPaid, saidSent, setDues } from '@/lib/dues/dues';
import { remindReady, remindUnpaid } from '@/lib/dues/remind';

// Spec: openspec/changes/group-dues/specs/group-dues, "Reminders" (design D5).
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); }); afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from emba_deletion_tombstone'); });
afterEach(() => { vi.unstubAllEnvs(); });
const on = () => { vi.stubEnv('LOOP_REACH_SENDING', 'on'); vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://loop.test'); };
/** A timezone in which it is now about noon, so no test stands in the quiet hours. */
const noon = () => { let offset = 12 - new Date().getUTCHours(); if (offset > 12) offset -= 24; if (offset < -11) offset += 24; return offset >= 0 ? `Etc/GMT-${offset}` : `Etc/GMT+${-offset}`; };

async function fixture() {
  const f = await seedEmbaFixture(t.db); await t.db.query("update emba_role set role='owner' where person_id=$1", [f.organizer.personId]);
  const root = { orgId: f.orgId, loopId: f.rootId };
  await registerGroupAddress(t.db, f.organizer, { ...root, namespace: 'club', slug: 'workspace' });
  await saveBrief(t.db, f.organizer, { ...root, body: 'Wine club.', timezone: 'UTC', expectedVersion: 0 });
  await t.db.query('update emba_team_state set timezone=$1', [noon()]);
  await setDues(t.db, f.organizer, { ...root, round: 'Spring 2027', amount: '10', covers: 'term', venmo: 'wine-club', manual: true });
  const { rows } = await t.db.query<{ id: string }>("select m.person_id as id from emba_membership m join emba_role r on r.org_id=m.org_id and r.person_id=m.person_id and r.loop_id=$2 where m.org_id=$1 and m.revoked_at is null and r.role in ('owner','organizer','member') and m.person_id<>$3", [f.orgId, f.rootId, f.organizer.personId]);
  return { ...f, root, others: rows.map(row => row.id) };
}
type Sent = Parameters<Carrier['email']>[0];
function carrier() {
  const sent: Sent[] = [], address = (personId: string) => `${personId.slice(-6)}@example.test`;
  const it: Carrier = { address: async personId => address(personId), email: async message => { sent.push(message); return { ok: true, providerId: 'p-1' }; } };
  return { it, sent, to: (personId: string) => sent.filter(message => message.to === address(personId)) };
}
const queued = async () => (await t.db.query<{ personId: string; state: string }>('select person_id as "personId",state from emba_reach_message where kind=\'dues_reminder\' order by person_id')).rows;

it('reminds each member who has not paid, by email, with the amount and the way to the Money page', async () => {
  on(); const f = await fixture(), c = carrier();
  expect(f.others.length).toBeGreaterThan(1);
  const [paid, ...unpaid] = f.others;
  await markPaid(t.db, f.organizer, { ...f.root, personId: paid, way: 'manual' });
  expect(await remindUnpaid(t.db, f.organizer, f.root)).toEqual({ reminded: unpaid.length });
  expect((await queued()).map(row => row.personId).sort()).toEqual([...unpaid].sort());
  expect(await drainReach(t.db, c.it)).toMatchObject({ sent: unpaid.length });
  expect(c.to(paid)).toEqual([]);
  const [message] = c.to(unpaid[0]);
  expect(message.subject).toBe('Dues · Synthetic EMBA: $10 for Spring 2027');
  expect(message.text).toMatch(/Pay or see how: https:\/\/loop\.test\/groups\/club(\/in\/workspace)?\/money\n/);
  expect(message.text).toContain('Stop messages from Synthetic EMBA');
  // Nobody else's name or state is in it.
  expect(message.text).not.toMatch(/paid by|has paid/);
});

it('leaves out the person pressing, a member who says they sent it, and a follower', async () => {
  on(); const f = await fixture();
  const who: Principal = f.memberA;
  await saidSent(t.db, who, f.root);
  await t.db.query("update emba_role set role='follower' where person_id=$1 and loop_id=$2", [f.others.find(id => id !== who.personId), f.rootId]);
  const { reminded } = await remindUnpaid(t.db, f.organizer, f.root);
  const people = (await queued()).map(row => row.personId);
  expect(people).not.toContain(f.organizer.personId); expect(people).not.toContain(who.personId);
  expect(reminded).toBe(people.length);
  for (const id of people) expect((await t.db.query<{ role: string }>('select role from emba_role where person_id=$1 and loop_id=$2', [id, f.rootId])).rows[0]?.role).not.toBe('follower');
});

it('reminds a member at most once in three days', async () => {
  on(); const f = await fixture(), c = carrier();
  const first = await remindUnpaid(t.db, f.organizer, f.root);
  await drainReach(t.db, c.it);
  await expect(remindUnpaid(t.db, f.organizer, f.root)).rejects.toThrow('Everyone who has not paid was reminded in the last three days.');
  await t.db.query("update emba_reach_message set created_at=created_at-interval '4 days' where kind='dues_reminder'");
  expect(await remindUnpaid(t.db, f.organizer, f.root)).toEqual(first);
  expect((await queued()).every(row => row.state === 'queued')).toBe(true);
});

it('sends nothing to a member who paid, or whose round ended, after the reminder was queued', async () => {
  on(); const f = await fixture(), c = carrier();
  await remindUnpaid(t.db, f.organizer, f.root);
  await markPaid(t.db, f.organizer, { ...f.root, personId: f.others[0], way: 'venmo' });
  await drainReach(t.db, c.it);
  expect(c.to(f.others[0])).toEqual([]);
  expect(c.sent.length).toBe(f.others.length - 1);
});

it('respects a member who chose no messages from the group', async () => {
  on(); const f = await fixture(), c = carrier();
  expect(await setReachChoice(t.db, f.memberA, { ...f.root, way: 'none' })).toMatchObject({ saved: true });
  await remindUnpaid(t.db, f.organizer, f.root);
  await drainReach(t.db, c.it);
  expect(c.to(f.memberA.personId)).toEqual([]);
});

it('is for owners and organizers, and says so when Loopd is not sending', async () => {
  const f = await fixture();
  expect(await remindReady(t.db)).toBe(false);
  await expect(remindUnpaid(t.db, f.organizer, f.root)).rejects.toThrow('Loopd is not sending messages yet. Copy the reminder instead.');
  on();
  expect(await remindReady(t.db)).toBe(true);
  await expect(remindUnpaid(t.db, f.memberA, f.root)).rejects.toThrow('Only an owner or organizer of this group can do that.');
  expect(await queued()).toEqual([]);
});

it('before its migration, asks and announcements still go out and Remind is not offered', async () => {
  on(); const f = await fixture(), c = carrier();
  await t.db.query('alter table emba_reach_message rename column dues_id to dues_id_away');
  try {
    expect(await remindReady(t.db)).toBe(false);
    await expect(remindUnpaid(t.db, f.organizer, f.root)).rejects.toThrow('Loopd is not sending messages yet. Copy the reminder instead.');
    expect(await drainReach(t.db, c.it)).toMatchObject({ on: true, sent: 0, failed: 0, retrying: 0 });
  } finally { await t.db.query('alter table emba_reach_message rename column dues_id_away to dues_id'); }
});
