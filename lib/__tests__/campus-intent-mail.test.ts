// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import type { Mail, SendResult } from '@/lib/email/resend';
import { findCampus } from '@/lib/campus/listings';
import { addPlan, answerAgain, answerPlan, intentPage, joinIntent, metAgain, postIntent } from '@/lib/campus/intents';
import { drainIntentMail, linkToken, pressLink, readLinkToken, type Carrier } from '@/lib/campus/intent-mail';

// Spec: openspec/changes/conditional-intents/specs/conditional-intents ("Answering a plan") and intent-repeat; design D7, D8.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); vi.unstubAllEnvs(); vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://loopd.test'); vi.stubEnv('SESSION_SECRET', 'a-test-secret-of-length'); });

const NOW = new Date('2026-11-17T17:00:00Z'); // noon on Tuesday in New York
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60000);
const WED = { starts: '2026-11-18T18:00', place: 'Southpoint Park' }, AFTER_WED = new Date('2026-11-19T12:00:00Z');
const person = async (name: string) => (await makePerson(t.db, name)).id;
function carrier(answer: SendResult = { ok: true, providerId: 're_1' }) {
  const mails: Mail[] = [];
  const it: Carrier = { from: 'loopd@loopd.test', email: async mail => { mails.push(mail); return answer; },
    address: async personId => { const { rows: [row] } = await t.db.query<{ name: string }>('select name from person where id=$1', [personId]); return `${row.name.split(' ')[0].toLowerCase()}@cornell.edu`; } };
  return { mails, it };
}
async function twoOnAWant() {
  const [adder, ben] = [await person('Zed Adder'), await person('Ben Bloom')];
  const id = (await postIntent(t.db, adder, (await findCampus(t.db, 'cornell'))!, { title: 'Run the island' }, NOW)).id;
  await joinIntent(t.db, ben, id, {}, 'typed', NOW);
  return { adder, ben, id };
}
const rows = async () => (await t.db.query<{ kind: string; attempts: number; sent: boolean }>('select kind,attempts,sent_at is not null as sent from campus_intent_mail order by kind,created_at')).rows;

describe('the outbox', () => {
  it('sends each email once, and never names who added the plan', async () => {
    const { adder, ben, id } = await twoOnAWant(), { mails, it: c } = carrier();
    await addPlan(t.db, adder, id, WED, NOW);
    expect(await drainIntentMail(t.db, c, { now: later(1) })).toMatchObject({ sent: 1 });
    expect(await drainIntentMail(t.db, c, { now: later(2) })).toMatchObject({ sent: 0 });
    expect(mails.map(mail => mail.to)).toEqual(['ben@cornell.edu']);
    expect(mails[0].subject).toBe('Run the island: Wed 6:00 PM?');
    for (const mail of mails) expect(`${mail.subject} ${mail.text} ${mail.html}`).not.toMatch(/zed|adder/i);
    expect(mails[0].text).toContain('https://loopd.test/api/intent-link/');
    void ben;
  });
  it('tells both once the plan is on', async () => {
    const { adder, ben, id } = await twoOnAWant(), { mails, it: c } = carrier();
    const plan = (await addPlan(t.db, adder, id, WED, NOW)).id;
    await answerPlan(t.db, ben, plan, 'can', later(1));
    await drainIntentMail(t.db, c, { now: later(2) });
    expect(mails.filter(mail => mail.subject.startsWith('It\'s on')).map(mail => mail.to).sort()).toEqual(['ben@cornell.edu', 'zed@cornell.edu']);
    // Ben had already answered, so his ask is over and not sent.
    expect(mails.filter(mail => mail.subject.endsWith('?'))).toEqual([]);
  });
  it('tries up to four times, then stops', async () => {
    const { adder, id } = await twoOnAWant(), { mails, it: c } = carrier({ ok: false, retry: true });
    await addPlan(t.db, adder, id, WED, NOW);
    for (let n = 0; n < 6; n++) await drainIntentMail(t.db, c, { now: later(10 + n * 5) });
    expect(mails).toHaveLength(4);
    expect(await rows()).toEqual([{ kind: 'asked', attempts: 4, sent: false }]);
  });
  it('with sending off, queues and sends nothing', async () => {
    const { adder, id } = await twoOnAWant();
    await addPlan(t.db, adder, id, WED, NOW);
    expect(await drainIntentMail(t.db, { address: async () => 'x@y.z', email: null }, { now: later(1) })).toMatchObject({ sent: 0 });
    expect(await rows()).toEqual([{ kind: 'asked', attempts: 0, sent: false }]);
  });
  it('sends no ask to someone who joined after the plan was added', async () => {
    const { adder, id } = await twoOnAWant(), late = await person('Lou Late'), { mails, it: c } = carrier();
    await addPlan(t.db, adder, id, WED, NOW);
    await joinIntent(t.db, late, id, {}, 'typed', later(1));
    await drainIntentMail(t.db, c, { now: later(2) });
    expect(mails.map(mail => mail.to)).toEqual(['ben@cornell.edu']);
  });
});

describe('the links', () => {
  it('does what it says for its person, and a changed link does nothing', async () => {
    const { adder, ben, id } = await twoOnAWant(), plan = (await addPlan(t.db, adder, id, WED, NOW)).id;
    const token = linkToken(ben, plan, 'can');
    expect(readLinkToken(`${token.slice(0, -2)}xx`)).toBeNull();
    expect(readLinkToken(linkToken(ben, plan, 'leave').replace(/^[^.]+/, token.split('.')[0]))).toBeNull();
    expect(await pressLink(t.db, token, later(1))).toMatchObject({ done: expect.any(String) });
    expect((await intentPage(t.db, id, ben, later(2)))!.plans[0]).toMatchObject({ going: 2, standing: { kind: 'going' } });
    expect(await pressLink(t.db, linkToken(ben, plan, 'leave'), later(3))).toMatchObject({ done: expect.any(String) });
    expect((await intentPage(t.db, id, ben, later(4)))!.mine).toBe(false);
  });
});

describe('same time next week', () => {
  async function ran() {
    const { adder, ben, id } = await twoOnAWant(), plan = (await addPlan(t.db, adder, id, WED, NOW)).id;
    await answerPlan(t.db, ben, plan, 'can', later(1));
    await t.db.query('update campus_outing_member set checked_in_at=$2 where outing_id=(select outing_id from campus_intent_plan where id=$1)', [plan, '2026-11-18T23:05:00Z']);
    return { adder, ben, id, plan };
  }
  it('asks the people who went, once, the morning after', async () => {
    await ran();
    const { it: c } = carrier();
    expect(await drainIntentMail(t.db, c, { now: AFTER_WED })).toMatchObject({ asked: 2 });
    expect(await drainIntentMail(t.db, c, { now: new Date(AFTER_WED.getTime() + 3600000) })).toMatchObject({ asked: 0 });
    expect((await rows()).filter(row => row.kind === 'again')).toHaveLength(2);
  });
  it('makes next week’s plan once; nobody is going until their terms hold; then it counts as met again', async () => {
    const { adder, ben, id, plan } = await ran();
    const next = await answerAgain(t.db, adder, plan, true, AFTER_WED);
    expect(await answerAgain(t.db, ben, plan, false, AFTER_WED)).toBe(next);
    const view = (await intentPage(t.db, id, adder, AFTER_WED))!;
    const ahead = view.plans.find(each => each.id === next)!;
    expect(ahead).toMatchObject({ when: 'Wed 6:00 PM', place: 'Southpoint Park', going: 0, standing: { kind: 'waiting', more: 1 } });
    expect(await answerAgain(t.db, ben, plan, true, AFTER_WED)).toBe(next);
    expect((await intentPage(t.db, id, adder, AFTER_WED))!.plans.find(each => each.id === next)).toMatchObject({ going: 2, on: true });
    expect(await metAgain(t.db, id)).toBe(false);
    await t.db.query('update campus_outing_member set checked_in_at=now() where outing_id=(select outing_id from campus_intent_plan where id=$1)', [next]);
    expect(await metAgain(t.db, id)).toBe(true);
  });
  it('carries each person’s terms to next week', async () => {
    const { adder, ben, id, plan } = await ran();
    await t.db.query('update campus_intent_member set min_people=3 where intent_id=$1 and person_id=$2', [id, ben]);
    const next = await answerAgain(t.db, adder, plan, true, AFTER_WED);
    await answerAgain(t.db, ben, plan, true, AFTER_WED);
    // Ben said at least 3, so two yeses put nobody as going, and he is told it takes one more.
    expect((await intentPage(t.db, id, ben, AFTER_WED))!.plans.find(each => each.id === next)).toMatchObject({ going: 0, standing: { kind: 'waiting', more: 1 } });
  });
});
