// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { connectExt } from '@/lib/campus/ext';
import { findCampus } from '@/lib/campus/listings';
import { giveConsent, laptopHash } from '@/lib/campus/agent';
import { POST as ATTENDANCE } from './attendance/route';
import { POST as GUESTS } from './guests/route';
import { POST as SELF } from './self/route';
import { POST as UNSHARE } from './unshare/route';
import { GET as WEEK } from './week/route';

// Spec: openspec/changes/browser-agent-cross-service/specs (service-readers "What a reader may send", own-attendance
// "You're going", "Hide from Loopd", attendance-consent "One consent at Connect").
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { process.env.LOOPD_GUEST_KEY = 'k'.repeat(40); t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from campus_listing'); });

const EXT = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
const headers = (token: string, origin = EXT) => ({ origin, authorization: `Bearer ${token}`, 'content-type': 'application/json' });
const post = async (route: (request: Request) => Promise<Response>, token: string, body: object, origin = EXT) => {
  const res = await route(new Request('http://loop.test/api/ext/x', { method: 'POST', headers: headers(token, origin), body: JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
};
const week = async (token: string) => (await WEEK(new Request('http://loop.test/api/ext/week', { headers: headers(token) }))).json();
async function member(name: string, consent: boolean) {
  const cornell = (await findCampus(t.db, 'cornell'))!;
  const { id } = await makePerson(t.db, name);
  await t.db.query('insert into campus_person(person_id,campus_id) values($1,$2)', [id, cornell.id]);
  if (consent) await giveConsent(t.db, id);
  return { id, token: await connectExt(t.db, id) };
}
const party = { link: 'https://luma.com/xxt9r305', title: 'Cornell EMBA Holiday Party', starts: new Date(Date.now() + 2 * 86400000).toISOString(), status: 'going', guests: 41 };

describe('the agent sends', () => {
  it('answers off and keeps nothing without the consent; the week says so', async () => {
    const ana = await member('Ana Lopez', false);
    expect((await post(ATTENDANCE, ana.token, { events: [party] })).body).toEqual({ state: 'off' });
    expect((await t.db.query('select count(*)::int as n from campus_attendance')).rows[0].n).toBe(0);
    expect(await week(ana.token)).toMatchObject({ state: 'week', consent: false, going: [] });
  });

  it('keeps the person’s own event, shows it in You’re going with the guest count, and hides it on request', async () => {
    const ana = await member('Ana Lopez', true);
    expect((await post(ATTENDANCE, ana.token, { events: [party] })).body).toEqual({ state: 'ok', kept: 1 });
    const got = await week(ana.token);
    expect(got).toMatchObject({ consent: true, going: [{ title: 'Cornell EMBA Holiday Party', status: 'going', guests: 41, hide: true, link: { href: 'https://luma.com/xxt9r305', source: 'Luma' } }] });
    expect((await post(UNSHARE, ana.token, { listing: got.going[0].id })).body).toEqual({ state: 'ok' });
    expect((await week(ana.token)).going).toEqual([]);
  });

  it('takes guest hashes and the person’s own hash; names are never part of what is kept', async () => {
    const ana = await member('Ana Lopez', true);
    await post(ATTENDANCE, ana.token, { events: [party] });
    const codes = ['usr-aaaaaaaa', 'usr-bbbbbbbb'].map(id => laptopHash('luma', id));
    expect((await post(GUESTS, ana.token, { link: party.link, codes, names: ['Bea Park', 'Cy Moss'] })).body).toEqual({ state: 'ok', kept: 2 });
    expect((await post(SELF, ana.token, { service: 'luma', h: laptopHash('luma', 'usr-ana00001') })).body).toEqual({ state: 'ok', result: 'joined' });
    expect(JSON.stringify((await t.db.query('select * from campus_guest_code, campus_code_claim')).rows)).not.toMatch(/Bea|Cy Moss/);
  });

  it('refuses a web page', async () => {
    const ana = await member('Ana Lopez', true);
    expect((await post(ATTENDANCE, ana.token, { events: [party] }, 'https://evil.test')).status).toBe(403);
  });
});
