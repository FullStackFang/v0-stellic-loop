// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openTestDb, type TestDb } from '@/test/db';
import type { Mail } from '@/lib/email/resend';
import { pledge } from '@/lib/deal/pledge';
import { cantFor, gatherInvites, goAnyway, inFor, nameThem, optOut, partyOf, prove } from '@/lib/campus/pact';
import { drainPactMail, type PactCarrier } from '@/lib/campus/pact-send';
import { classDeck, classEmails, classmateOf, classmateParty, classmatesOf, hasOwnLink, openedLink, readYou, sendClassLinks, youToken, type Classmate } from '@/lib/deal/classmates';

// Spec: openspec/changes/deal-people-from-the-class (deal-class-deck; im-in-if as modified); design D2-D7.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => {
  vi.unstubAllEnvs(); vi.stubEnv('SESSION_SECRET', 'a-test-secret-of-length'); vi.stubEnv('PACT_MAIL_WAIT_MINUTES', ''); vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://loopd.test');
  await t.db.query('truncate deal_personal_link, campus_pact_log, campus_pact_optout, campus_pact_mail, campus_pact_match, campus_pact_commit, campus_pact, campus_pact_invite, campus_pact_party, deal_pledge, contact cascade');
});

const S = 'granny-annies', KEY = 'deal:granny-annies', COHORT = 'emba-nyc-2027';
const NOW = new Date('2026-12-11T22:00:00Z'); // Friday 5pm in New York; the deal is Saturday 5:45pm
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60000);
const at = (name: string) => `${name.split(' ')[0].toLowerCase()}@cornell.edu`;
const ids = new Map<string, string>();
/** A classmate in the directory, by full name. */
async function contact(full: string, o: { email?: string; cohort?: string } = {}) {
  const { rows: [c] } = await t.db.query<{ id: string }>(`insert into contact(email,name,cohort,source) values($1,$2,$3,'directory') returning id`, [o.email ?? at(full), full, o.cohort ?? COHORT]);
  ids.set(full.split(' ')[0], c.id);
  return c.id;
}
const me = async (name: string): Promise<Classmate> => (await classmateOf(t.db, S, youToken(ids.get(name)!, S)))!;
async function mark(a: string, b: string, level: number, source: 'organizer' | 'member' = 'organizer', both = source === 'organizer') {
  await t.db.query(`insert into contact_tie_mark(from_id,to_id,source,level) values($1,$2,$3,$4)`, [ids.get(a), ids.get(b), source, level]);
  if (both) await t.db.query(`insert into contact_tie_mark(from_id,to_id,source,level) values($1,$2,$3,$4)`, [ids.get(b), ids.get(a), source, level]);
}
const names = (cards: { name: string }[]) => cards.map(c => c.name);
/** A classmate on their link presses something: proven, then the pick. */
async function asks(name: string, who: string[], answer: 'in' | 'maybe', now = NOW) {
  const m = await me(name);
  await classmateParty(t.db, S, m, now);
  if (answer === 'in') await inFor(t.db, { slug: S, email: m.email, name: m.name, now });
  const emails = await classEmails(t.db, S, who.map(w => `c:${ids.get(w)}`));
  return nameThem(t.db, { slug: S, email: m.email, name: m.name, picks: emails, answer, now, named: true, classmates: await classmatesOf(t.db, S) });
}
function carrier(): { mails: Mail[]; it: PactCarrier } {
  const mails: Mail[] = [];
  return { mails, it: { from: 'loopd@loopd.test', email: async mail => { mails.push(mail); return { ok: true, providerId: 're_1' }; } } };
}

describe('personal links (D2)', () => {
  it('a token stands for one classmate on one deal; a bad or foreign one for nobody', async () => {
    await contact('Nat Brown');
    await contact('Outsider Person', { cohort: 'other-2027' });
    const token = youToken(ids.get('Nat')!, S);
    expect(await classmateOf(t.db, S, token)).toEqual({ contactId: ids.get('Nat'), email: at('Nat'), name: 'Nat' });
    expect(readYou(token.slice(0, -2) + 'xx', S)).toBeNull();
    expect(readYou(token, 'humai-demo-day')).toBeNull();
    expect(await classmateOf(t.db, S, youToken(ids.get('Outsider')!, S))).toBeNull();
  });

  it('opening proves nothing and answers nothing; the first press proves', async () => {
    await contact('Nat Brown');
    const nat = await me('Nat');
    await openedLink(t.db, S, nat.contactId, NOW);
    expect((await t.db.query('select 1 from campus_pact_party where proven_at is not null')).rows).toHaveLength(0);
    expect((await t.db.query('select 1 from campus_pact_commit')).rows).toHaveLength(0);
    await classmateParty(t.db, S, nat, later(1));
    expect((await t.db.query<{ name: string }>('select name from campus_pact_party where proven_at is not null')).rows).toEqual([{ name: 'Nat' }]);
  });

  it('sends each classmate one link, skips the opted out, and lists addresses that cannot get one', async () => {
    vi.stubEnv('PACT_MAIL_SENDING', 'on');
    await contact('Nat Brown'); await contact('Lydia Chen'); await contact('Sam Ortiz'); await contact('Gmail Gus', { email: 'gus@gmail.com' });
    await optOut(t.db, (await partyOf(t.db, KEY, at('Sam'))).id, NOW);
    const { mails, it: c } = carrier();
    expect(await sendClassLinks(t.db, S, { sender: c.email, from: 'loopd@loopd.test', gapMs: 0 })).toMatchObject({ sent: 2, before: 0, skipped: ['Gmail Gus (not a cornell.edu address)'] });
    expect(await sendClassLinks(t.db, S, { sender: c.email, from: 'loopd@loopd.test', gapMs: 0 })).toMatchObject({ sent: 0, before: 2 });
    expect(mails.map(m => m.to).sort()).toEqual([at('Lydia'), at('Nat')]);
    const nat = mails.find(m => m.to === at('Nat'))!;
    expect(nat.subject).toBe('Nat, your link for Innovation Wrap Up');
    expect(nat.html).toContain(`/deal/${S}/you/${youToken(ids.get('Nat')!, S)}`);
    expect(nat.html).not.toContain('Lydia');
    expect(await hasOwnLink(t.db, S, at('Nat'))).toBe(true);
    expect(await hasOwnLink(t.db, S, at('Sam'))).toBe(false);
  });

  it('sends nothing while sending is off, and a failed send can be pressed again', async () => {
    await contact('Nat Brown');
    const { mails, it: c } = carrier();
    expect((await sendClassLinks(t.db, S, { sender: c.email, gapMs: 0, from: 'x@loopd.test' })).off).toMatch(/Sending is off/);
    vi.stubEnv('PACT_MAIL_SENDING', 'on');
    expect(await sendClassLinks(t.db, S, { sender: async () => ({ ok: false, retry: true }), from: 'x@loopd.test', gapMs: 0 })).toMatchObject({ sent: 0, failed: 1 });
    expect(await sendClassLinks(t.db, S, { sender: c.email, from: 'x@loopd.test', gapMs: 0 })).toMatchObject({ sent: 1 });
    expect(mails).toHaveLength(1);
  });
});

describe('the class and its order (D3, D4)', () => {
  beforeEach(async () => {
    for (const n of ['Nat Brown', 'Lydia Chen', 'Sam Ortiz', 'Priya Shah', 'Ana Lopez', 'Zoe Park']) await contact(n);
    await contact('Ana Kim', { email: 'akim@cornell.edu' });
  });

  it('marked people first, strongest first; then in; then Maybe; then A to Z; never me, no address', async () => {
    await mark('Nat', 'Lydia', 3); await mark('Nat', 'Sam', 2);
    await pledge(t.db, S, at('Zoe'));
    const priya = await partyOf(t.db, KEY, at('Priya'), 'Priya');
    await prove(t.db, priya.id, NOW);
    await t.db.query(`insert into campus_pact_commit(event_key,party,type,source,at) values($1,$2,'maybe','deal',$3)`, [KEY, priya.id, NOW.toISOString()]);
    const { deck } = await classDeck(t.db, S, await me('Nat'));
    expect(names(deck)).toEqual(['Lydia', 'Sam', 'Zoe', 'Priya', 'Ana K.', 'Ana L.']);
    expect(deck.find(c => c.name === 'Lydia')!.id).toBe(`c:${ids.get('Lydia')}`);
    expect(JSON.stringify(deck)).not.toContain('@');
  });

  it('another person’s own answer about me does not move them; my own answer does', async () => {
    await mark('Priya', 'Nat', 3, 'member');
    expect(names((await classDeck(t.db, S, await me('Nat'))).deck)[0]).toBe('Ana K.');
    await mark('Nat', 'Zoe', 2, 'member');
    expect(names((await classDeck(t.db, S, await me('Nat'))).deck)[0]).toBe('Zoe');
  });
});

describe('your people first (D5)', () => {
  beforeEach(async () => {
    for (const n of ['Nat Brown', 'Lydia Chen', 'Sam Ortiz', 'Priya Shah', 'Dev Rao']) await contact(n);
    await mark('Nat', 'Lydia', 3);
  });

  it('Nat and Lydia, both ways; an acquaintance is not prompted', async () => {
    await mark('Nat', 'Priya', 1);
    expect(names((await classDeck(t.db, S, await me('Nat'))).first)).toEqual(['Lydia']);
    expect(names((await classDeck(t.db, S, await me('Lydia'))).first)).toEqual(['Nat']);
  });

  it('leaves out someone who said Can’t, opted out, or was already picked', async () => {
    await mark('Nat', 'Sam', 2); await mark('Nat', 'Dev', 2);
    await cantFor(t.db, S, at('Lydia'), NOW);
    await optOut(t.db, (await partyOf(t.db, KEY, at('Sam'))).id, NOW);
    expect(names((await classDeck(t.db, S, await me('Nat'))).first)).toEqual(['Dev']);
    await asks('Nat', ['Dev'], 'in');
    expect((await classDeck(t.db, S, await me('Nat'))).first).toEqual([]);
  });
});

describe('naming and timing (D6, D7)', () => {
  beforeEach(async () => {
    for (const n of ['Nat Brown', 'Lydia Chen', 'Dev Rao', 'Sam Ortiz']) await contact(n);
  });
  const subjects = (mails: Mail[], name: string) => mails.filter(m => m.to === at(name)).map(m => m.subject);

  it('a pick from the class reaches the directory address, frozen as a named invitation', async () => {
    await asks('Nat', ['Lydia'], 'in');
    const { rows } = await t.db.query<{ kind: string; named: boolean; email: string; name: string; after: string }>(
      `select k.kind, k.named, r.email, r.name, k.send_after as after from campus_pact k join campus_pact_party r on r.id=k.recipient`);
    expect(rows).toEqual([{ kind: 'invite', named: true, email: at('Lydia'), name: 'Lydia', after: later(10).toISOString() }]);
  });

  it('Named and fast: outside the daily limit, alone, "Nat is in and wants you there"', async () => {
    const { mails, it: c } = carrier();
    // Someone's Maybe pick of Lydia went out this afternoon.
    const sam = await nameThem(t.db, { slug: S, email: at('Sam'), name: 'Sam', picks: [], words: 'if Lydia', now: later(-300) });
    await prove(t.db, sam.party, later(-300));
    await t.db.query(`insert into campus_pact(event_key,sender,recipient,status,source,send_after,created_at) values($1,$2,$3,'pending','deal',$4,$4)`,
      [KEY, sam.party, (await partyOf(t.db, KEY, at('Lydia'), 'Lydia')).id, later(-180).toISOString()]);
    await drainPactMail(t.db, c, { now: later(-170) });
    expect(subjects(mails, 'Lydia')).toEqual(['Someone wants you there']);
    // Dev's Maybe pick of her is an hour old when Nat asks.
    await asks('Dev', ['Lydia'], 'maybe', later(-60));
    await asks('Nat', ['Lydia'], 'in');
    await drainPactMail(t.db, c, { now: later(9) });
    expect(subjects(mails, 'Lydia')).toHaveLength(1);
    await drainPactMail(t.db, c, { now: later(10) });
    expect(subjects(mails, 'Lydia')).toEqual(['Someone wants you there', 'Nat is in and wants you there']);
    const nat = mails[mails.length - 1];
    expect(`${nat.text}${nat.html}`).not.toContain('Dev');
    // A pick not yet due: Dev's waits its two hours, and then the daily limit, as before.
    const { rows } = await t.db.query<{ status: string; invited: boolean }>(
      `select k.status, k.invite_id is not null as invited from campus_pact k join campus_pact_party s on s.id=k.sender where s.email=$1`, [at('Dev')]);
    expect(rows).toEqual([{ status: 'pending', invited: false }]);
  });

  it('Maybe then Go anyway: the Maybe pick still names nobody', async () => {
    const { party } = await asks('Dev', ['Sam'], 'maybe');
    await goAnyway(t.db, party, later(5));
    const { mails, it: c } = carrier();
    await drainPactMail(t.db, c, { now: later(121) });
    expect(subjects(mails, 'Sam')).toEqual(['Someone wants you there']);
  });

  it('a classmate’s Maybe sends no check email', async () => {
    await asks('Nat', ['Lydia'], 'maybe');
    expect((await t.db.query(`select 1 from campus_pact_mail where kind='prove'`)).rows).toHaveLength(0);
    expect(await gatherInvites(t.db, later(120))).toBe(1);
  });
});
