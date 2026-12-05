// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { createWorkspace } from '@/lib/emba/workspaces';
import { findCampus } from '@/lib/campus/listings';
import { giveConsent } from '@/lib/campus/agent';
import { membersGo } from '@/lib/home/members-go';

// Where a group's members go (public/demo/mockups-organizer-optics.html, A): organizers only, counts only, nothing
// under three members, and an event from someone's Luma only when the organizer could see it themself.
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { process.env.LOOPD_GUEST_KEY = 'k'.repeat(40); t = await openTestDb(); });
afterAll(async () => { delete process.env.LOOPD_GUEST_KEY; await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); await t.db.query('delete from campus_listing'); });

const NOW = new Date('2026-12-05T15:00:00Z'), at = (days: number) => new Date(NOW.getTime() + days * 86400000).toISOString();
async function person(name: string) {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
  return (await authenticate(t.db, 'test', async () => ({ issuer: 'https://issuer.test', subject: row.id, expiresAt: Date.parse('2100-01-01'), verifiedEmail: `${row.id}@cornell.edu` })))!;
}
type Scope = { orgId: string; loopId: string };
const join = async (scope: Scope, who: Principal, role = 'member') => {
  await t.db.query('insert into emba_membership(org_id,person_id) values($1,$2) on conflict do nothing', [scope.orgId, who.personId]);
  await t.db.query('insert into emba_role(org_id,loop_id,person_id,role) values($1,$2,$3,$4)', [scope.orgId, scope.loopId, who.personId, role]);
};
/** Maya runs EMBA Social; Dev, Noor, Sam and Abe are members and have turned on reading their events; Fay follows. */
async function world() {
  const maya = await person('Maya Lead');
  vi.stubEnv('LOOP_PILOT_OWNER_SUBJECTS', maya.subject);
  const group = await createWorkspace(t.db, maya, { name: 'EMBA Social', description: '', namespace: 'embasocial' }), scope = { orgId: group.orgId, loopId: group.loopId };
  const [dev, noor, sam, abe, fay] = [await person('Dev Shah'), await person('Noor Ali'), await person('Sam Okafor'), await person('Abe Lin'), await person('Fay Follower')];
  for (const who of [dev, noor, sam, abe]) { await join(scope, who); await giveConsent(t.db, who.personId, NOW); }
  await join(scope, fay, 'follower'); await giveConsent(t.db, fay.personId, NOW);
  return { maya, dev, noor, sam, abe, fay, scope };
}
async function listing(title: string, { origin = 'hand', days = 3, host = null as string | null, tags = [] as string[], service = null as string | null } = {}) {
  const cornell = (await findCampus(t.db, 'cornell'))!;
  const { rows: [row] } = await t.db.query<{ id: string }>('insert into campus_listing(campus_id,origin,title,starts_at,host_name) values($1,$2,$3,$4,$5) returning id', [cornell.id, origin, title, at(days), host]);
  if (tags.length) await t.db.query("insert into campus_listing_reading(listing_id,text_hash,tags,open,open_conf,model) values($1,repeat('0',64),$2,true,1,'test')", [row.id, tags]);
  if (service) await t.db.query("insert into campus_event_link(link,listing_id,service,matched_by) values($1,$2,$3,'new')", [`https://luma.com/${row.id.slice(0, 8)}`, row.id, service]);
  return row.id;
}
const going = (who: Principal, id: string, status = 'going') => t.db.query("insert into campus_attendance(person_id,listing_id,service,status) values($1,$2,'luma',$3)", [who.personId, id, status]);

describe('where members go', () => {
  it('is for the group’s owners and organizers only, never a member or an assistant', async () => {
    const { maya, dev, scope } = await world();
    expect(await membersGo(t.db, dev, scope, NOW)).toBeNull();
    const assistant = await authenticate(t.db, 'test', async () => ({ issuer: maya.issuer, subject: maya.subject, expiresAt: Date.parse('2100-01-01'), clientId: 'assistant' }));
    expect(await membersGo(t.db, assistant!, scope, NOW)).toBeNull();
    expect(await membersGo(t.db, maya, scope, NOW)).toMatchObject({ members: 5, reading: 4 });
  });

  it('counts members going and interested, by event, with no names, and leaves out an event fewer than three go to', async () => {
    const { maya, dev, noor, sam, abe, fay, scope } = await world();
    const party = await listing('Holiday party', { service: 'luma', host: 'Cornell EMBA (unofficial)', tags: ['parties'] });
    const talk = await listing('Founders talk', { host: 'eLab', tags: ['founders'] });
    await going(dev, party); await going(noor, party); await going(sam, party, 'interested'); await going(fay, party);
    await going(dev, talk); await going(abe, talk);
    const got = (await membersGo(t.db, maya, scope, NOW))!;
    expect(got.events).toEqual([expect.objectContaining({ id: party, title: 'Holiday party', source: 'Luma', going: 2, interested: 1 })]);
    expect(got.topics).toEqual([{ tag: 'parties', members: 3 }]);
    expect(got.hosts).toEqual([{ name: 'Cornell EMBA (unofficial)', source: 'Luma', events: 1, members: 3 }]);
    expect(JSON.stringify(got)).not.toMatch(/Dev|Noor|Sam|Fay|Abe/);
  });

  it('does not count a member who has not turned reading on, or one who hid the event', async () => {
    const { maya, dev, noor, sam, scope } = await world();
    const party = await listing('Holiday party');
    for (const who of [dev, noor, sam]) await going(who, party);
    await t.db.query('update campus_consent set withdrawn_at=now() where person_id=$1', [sam.personId]);
    expect((await membersGo(t.db, maya, scope, NOW))!.events).toEqual([]);
    await t.db.query('update campus_consent set withdrawn_at=null where person_id=$1', [sam.personId]);
    await t.db.query('update campus_attendance set hidden_at=now() where person_id=$1', [noor.personId]);
    expect((await membersGo(t.db, maya, scope, NOW))!.events).toEqual([]);
  });

  it('shows an event that came only from someone’s Luma as the week shows it: the organizer knows the group’s own members (design D6)', async () => {
    const { maya, dev, noor, sam, scope } = await world();
    const dinner = await listing('Invitation-only dinner', { origin: 'service', service: 'luma' });
    for (const who of [dev, noor, sam]) await going(who, dinner);
    expect((await membersGo(t.db, maya, scope, NOW))!.events.map(event => [event.title, event.going])).toEqual([['Invitation-only dinner', 3]]);
  });

  it('looks only at the next thirty days', async () => {
    const { maya, dev, noor, sam, scope } = await world();
    const later = await listing('Spring gala', { days: 40 }), past = await listing('Last week', { days: -7 });
    for (const who of [dev, noor, sam]) { await going(who, later); await going(who, past); }
    expect((await membersGo(t.db, maya, scope, NOW))!.events).toEqual([]);
  });
});
