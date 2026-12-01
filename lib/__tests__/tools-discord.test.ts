// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { authenticate, type Principal } from '@/lib/emba/access';
import { createWorkspace } from '@/lib/emba/workspaces';
import { addEvent } from '@/lib/emba/team-events';
import { proposeIdea } from '@/lib/emba/team-ideas';
import { setInterest } from '@/lib/emba/team-interest';
import { postAnnouncement } from '@/lib/emba/team-records';
import { connectDiscord, disconnectDiscord, discordState, DISCORD, postToDiscord, webhookAddress } from '@/lib/tools/discord';

// Spec: openspec/changes/group-tools-shelf/specs/group-tools (Discord). Discord itself is never called: fetch is a stub.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from emba_deletion_tombstone'); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const HOOK = 'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJ-0123456789';
async function person(email: string, name = 'P') {
  const row = await makePerson(t.db, name);
  await t.db.query("insert into emba_identity(issuer,subject,person_id,verified_at) values('https://issuer.test',$1,$2,now())", [row.id, row.id]);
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
  const ana = await person('ana@cornell.edu', 'Ana Alvarez'), ben = await person('ben@cornell.edu', 'Ben Brook');
  await join(ana); await join(ben);
  return { owner, ana, ben, scope };
}
/** Discord, answering every post with `status`. */
function discord(status = 200) {
  const calls = vi.fn(async (...sent: [string | URL | Request, RequestInit?]) => new Response(sent.length ? status === 200 ? '{}' : 'no' : null, { status }));
  vi.stubGlobal('fetch', calls);
  return calls;
}
const said = (calls: ReturnType<typeof discord>, n = 0) => JSON.parse(String(calls.mock.calls[n][1]?.body)) as { content: string; allowed_mentions: { parse: string[] } };

describe('the webhook address', () => {
  it('takes only an address on Discord\'s own webhook path', () => {
    expect(webhookAddress(` ${HOOK} `)).toBe(HOOK);
    expect(webhookAddress(HOOK.replace('discord.com', 'discordapp.com'))).toContain('discordapp.com');
    for (const bad of ['https://example.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz', HOOK.replace('https', 'http'), HOOK.replace('discord.com', 'discord.com.evil.test'),
      HOOK.replace('discord.com', 'user@discord.com'), HOOK.replace('discord.com', 'discord.com:8443'), 'https://discord.com/api/users/@me', `${HOOK}/slack`, `${HOOK}?wait=true`, 'not a link', '']) expect(webhookAddress(bad)).toBeNull();
  });
});

describe('connecting', () => {
  it('refuses another site\'s address and asks it for nothing', async () => {
    const { owner, scope } = await world(), calls = discord();
    await expect(connectDiscord(t.db, owner, { ...scope, address: 'https://hooks.example.com/api/webhooks/1/abc' })).rejects.toThrow('not a Discord webhook');
    expect(calls).not.toHaveBeenCalled();
    expect(await discordState(t.db, scope)).toBe('off');
  });
  it('saves nothing when Discord refuses the test post', async () => {
    const { owner, scope } = await world(), calls = discord(404);
    await expect(connectDiscord(t.db, owner, { ...scope, address: HOOK })).rejects.toThrow('did not work');
    expect(calls).toHaveBeenCalledTimes(1);
    expect((await t.db.query('select 1 from group_tool')).rows).toEqual([]);
  });
  it('saves after one test post, to Discord only, and can be disconnected', async () => {
    const { owner, scope } = await world(), calls = discord();
    await connectDiscord(t.db, owner, { ...scope, address: HOOK });
    expect(calls).toHaveBeenCalledTimes(1);
    expect(String(calls.mock.calls[0][0])).toBe(`${HOOK}?wait=true`);
    expect(calls.mock.calls[0][1]).toMatchObject({ method: 'POST', redirect: 'manual' });
    expect(said(calls)).toEqual({ content: 'Loopd is connected to Run Club.', allowed_mentions: { parse: [] } });
    expect(await discordState(t.db, scope)).toBe('on');
    await disconnectDiscord(t.db, owner, scope);
    expect(await discordState(t.db, scope)).toBe('off');
  });
  it('is for owners and organizers on the site', async () => {
    const { owner, ana, scope } = await world(), calls = discord();
    await expect(connectDiscord(t.db, ana, { ...scope, address: HOOK })).rejects.toThrow('Only an owner or organizer');
    await expect(connectDiscord(t.db, { ...owner, clientId: 'some-assistant' }, { ...scope, address: HOOK })).rejects.toThrow('Only an owner or organizer');
    await expect(disconnectDiscord(t.db, ana, scope)).rejects.toThrow('Only an owner or organizer');
    expect(calls).not.toHaveBeenCalled();
  });
});

describe('the three moments', () => {
  it('posts once when an event is added: title, day, time, place and a link', async () => {
    const { owner, scope } = await world(), calls = discord();
    await connectDiscord(t.db, owner, { ...scope, address: HOOK });
    expect(await addEvent(t.db, owner, { ...scope, slug: 'tuesday-run', name: 'Tuesday run', startsAt: '2099-03-03T06:00', place: 'Arts Quad' })).toMatchObject({ saved: true });
    expect(calls).toHaveBeenCalledTimes(2);
    const { content } = said(calls, 1);
    for (const part of ['Run Club', 'Tuesday run', 'Tue, Mar 3', '6:00 AM', 'Arts Quad']) expect(content).toContain(part);
    expect(content).toMatch(/https:\/\/loop\.test\/e\/[0-9a-f]{32}/);
    expect(content).not.toMatch(/Olga|Owner|cornell\.edu/);
    // An event with no date is a label for records: there is nothing to turn up to, and nothing is posted.
    await addEvent(t.db, owner, { ...scope, slug: 'kit', name: 'Kit' });
    expect(calls).toHaveBeenCalledTimes(2);
  });
  it('posts nothing anywhere when Discord is not connected', async () => {
    const { owner, scope } = await world(), calls = discord();
    expect(await addEvent(t.db, owner, { ...scope, slug: 'tuesday-run', name: 'Tuesday run', startsAt: '2099-03-03T06:00', place: 'Arts Quad' })).toMatchObject({ saved: true });
    expect(await postAnnouncement(t.db, owner, { ...scope, text: 'Bring water.', send: true })).toMatchObject({ saved: true });
    expect(calls).not.toHaveBeenCalled();
  });
  it('posts "It\'s on" once, when an idea gets the people it needs', async () => {
    const { owner, ana, ben, scope } = await world(), calls = discord();
    await connectDiscord(t.db, owner, { ...scope, address: HOOK });
    const idea = await proposeIdea(t.db, ana, { ...scope, name: 'Sunday long run', needed: 2, startsAt: '2099-03-08T09:00', place: 'Beebe Lake' });
    if (!idea.saved) throw new Error('idea not saved');
    expect(calls).toHaveBeenCalledTimes(1);
    expect(await setInterest(t.db, ben, { ...scope, event: idea.event.slug })).toMatchObject({ saved: true, event: { idea: { state: 'planned' } } });
    expect(calls).toHaveBeenCalledTimes(2);
    const { content } = said(calls, 1);
    expect(content).toMatch(/^It's on\./);
    for (const part of ['Run Club', 'Sunday long run', 'Sun, Mar 8', '9:00 AM', 'Beebe Lake', 'https://loop.test/e/']) expect(content).toContain(part);
    expect(content).not.toMatch(/Ana|Ben|Alvarez|Brook|cornell\.edu/);
    // One more person in changes nothing: it is already on.
    expect(await setInterest(t.db, owner, { ...scope, event: idea.event.slug })).toMatchObject({ saved: true });
    expect(calls).toHaveBeenCalledTimes(2);
  });
  it('posts when an announcement is sent to members, and not when it is only kept', async () => {
    const { owner, scope } = await world(), calls = discord();
    await connectDiscord(t.db, owner, { ...scope, address: HOOK });
    expect(await postAnnouncement(t.db, owner, { ...scope, text: 'Ana still owes $10.' })).toMatchObject({ saved: true });
    expect(calls).toHaveBeenCalledTimes(1);
    expect(await postAnnouncement(t.db, owner, { ...scope, text: 'Ana still owes $10.', send: true })).toMatchObject({ saved: true });
    expect(calls).toHaveBeenCalledTimes(2);
    const { content } = said(calls, 1);
    expect(content).toContain('Run Club');
    expect(content).toContain('https://loop.test/groups/run-club/team');
    // The channel may hold people who are not in the group: the words stay in Loopd.
    expect(content).not.toMatch(/Ana|owes|\$10|Olga|cornell\.edu/);
  });
});

describe('a channel that keeps failing', () => {
  it('stops after three failed posts in a row, and never stops the event from being saved', async () => {
    const { owner, scope } = await world();
    discord();
    await connectDiscord(t.db, owner, { ...scope, address: HOOK });
    const calls = discord(404);
    for (let n = 1; n <= DISCORD.failures + 1; n++) expect(await addEvent(t.db, owner, { ...scope, slug: `run-${n}`, name: `Run ${n}`, startsAt: '2099-03-03T06:00' })).toMatchObject({ saved: true });
    // No fourth is tried.
    expect(calls).toHaveBeenCalledTimes(DISCORD.failures);
    expect(await discordState(t.db, scope)).toBe('attention');
    expect(await postToDiscord(t.db, scope, 'hello')).toBe('off');
    // Connecting again starts it afresh.
    discord();
    await connectDiscord(t.db, owner, { ...scope, address: HOOK });
    expect(await discordState(t.db, scope)).toBe('on');
  });
  it('counts only failures in a row, and a fetch that throws is a failure, not an error', async () => {
    const { owner, scope } = await world();
    discord();
    await connectDiscord(t.db, owner, { ...scope, address: HOOK });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down'); }));
    expect(await postToDiscord(t.db, scope, 'one')).toBe('failed');
    expect(await postToDiscord(t.db, scope, 'two')).toBe('failed');
    discord();
    expect(await postToDiscord(t.db, scope, 'three')).toBe('sent');
    discord(500);
    expect(await postToDiscord(t.db, scope, 'four')).toBe('failed');
    expect(await discordState(t.db, scope)).toBe('on');
  });
});
