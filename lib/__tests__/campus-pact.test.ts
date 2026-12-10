// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openTestDb, type TestDb } from '@/test/db';
import { pledge, pledgeCount } from '@/lib/deal/pledge';
import { CampusError } from '@/lib/campus/errors';
import { answerInvite, cantFor, deckOf, emailKey, expirePacts, gatherInvites, goAnyway, nameThem, optOut, pactReady, partyOf, prove, release } from '@/lib/campus/pact';

// Spec: openspec/changes/im-in-if/specs/im-in-if; design D0b, D0c, D5, D9 (phase 1, the deal page).
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => {
  vi.unstubAllEnvs(); vi.stubEnv('SESSION_SECRET', 'a-test-secret-of-length'); vi.stubEnv('PACT_MAIL_WAIT_MINUTES', '');
  await t.db.query('truncate campus_pact_log, campus_pact_optout, campus_pact_mail, campus_pact_attendance, campus_pact_match, campus_pact_commit, campus_pact, campus_pact_invite, campus_pact_party, deal_pledge cascade');
});

const S = 'granny-annies', KEY = 'deal:granny-annies';
const NOW = new Date('2026-12-10T17:00:00Z'); // Thursday noon in New York; the deal is Saturday 5:45pm
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60000);
const at = (name: string) => `${name.toLowerCase()}@cornell.edu`;
/** n people in already, none of them in the story. */
async function seed(n: number) { for (let i = 0; i < n; i++) await pledge(t.db, S, `in${i}@cornell.edu`); }
/** Someone who said Maybe (proven) and has no picks standing: on the deck, not in. */
async function maybe(name: string) {
  const p = await partyOf(t.db, KEY, at(name), name);
  await t.db.query('update campus_pact_party set proven_at=$2 where id=$1', [p.id, NOW.toISOString()]);
  await t.db.query(`insert into campus_pact_commit(event_key,party,type,source,at) values($1,$2,'maybe','deal',$3)`, [KEY, p.id, NOW.toISOString()]);
  return p.id;
}
const partyId = async (name: string) => (await t.db.query<{ id: string }>('select id from campus_pact_party where event_key=$1 and email=$2', [KEY, at(name)])).rows[0].id;
const mail = async () => (await t.db.query<{ kind: string; to: string }>(`select m.kind, p.email as to from campus_pact_mail m join campus_pact_party p on p.id=m.party order by m.kind, p.email`)).rows.map(r => `${r.kind}:${r.to.split('@')[0]}`);
const pacts = async () => (await t.db.query<{ s: string; r: string; status: string; after: string | null }>(
  `select s.name as s, r.email as r, k.status, k.send_after as after from campus_pact k join campus_pact_party s on s.id=k.sender join campus_pact_party r on r.id=k.recipient order by r.email`)).rows;
/** Maya says Maybe with these people and proves her address. */
async function mayaPicks(names: string[], when = NOW) {
  const { party } = await nameThem(t.db, { slug: S, email: at('Maya'), name: 'Maya', picks: names.map(at), now: when });
  await prove(t.db, party, when);
  return party;
}

it('is ready once the migration has run', async () => { expect(await pactReady(t.db)).toBe(true); });

describe('who can be added', () => {
  it('the deck is everyone in, plus proven Maybes; nobody else', async () => {
    await pledge(t.db, S, at('Lina'));
    await maybe('Sam');
    await nameThem(t.db, { slug: S, email: at('Zed'), picks: [at('Lina')], now: NOW }); // Zed never proves
    expect((await deckOf(t.db, S)).map(d => d.email).sort()).toEqual([at('Lina'), at('Sam')]);
  });

  it('refuses someone not on the deck, a fourth person, and only oneself', async () => {
    for (const n of ['Priya', 'Sam', 'Dev', 'Lina']) await maybe(n);
    await expect(nameThem(t.db, { slug: S, email: at('Maya'), picks: [at('Stranger')], now: NOW })).rejects.toThrow(CampusError);
    await expect(nameThem(t.db, { slug: S, email: at('Maya'), picks: ['priya', 'sam', 'dev', 'lina'].map(at), now: NOW })).rejects.toThrow('Three is the most.');
    await expect(nameThem(t.db, { slug: S, email: at('Maya'), picks: [at('Maya')], now: NOW })).rejects.toThrow('Add someone first.');
    await nameThem(t.db, { slug: S, email: at('Maya'), picks: ['priya', 'sam', 'dev'].map(at), now: NOW });
    await expect(nameThem(t.db, { slug: S, email: at('Maya'), picks: [at('Lina')], now: NOW })).rejects.toThrow('Three is the most.');
    expect(await pacts()).toHaveLength(3);
  });

  it('a place frees up when one says no, and the same person is never asked twice', async () => {
    for (const n of ['Priya', 'Sam', 'Dev', 'Lina']) await maybe(n);
    await mayaPicks(['Priya', 'Sam', 'Dev']);
    await answerInvite(t.db, await partyId('Sam'), false, later(1));
    await nameThem(t.db, { slug: S, email: at('Maya'), picks: [at('Lina')], now: later(2) });
    await expect(nameThem(t.db, { slug: S, email: at('Maya'), picks: [at('Sam')], now: later(3) })).rejects.toThrow('You already asked them.');
  });
});

describe('the sender proves the address first', () => {
  it('nothing is queued for the picks until the link is pressed', async () => {
    for (const n of ['Priya', 'Sam']) await maybe(n);
    const { party, proven } = await nameThem(t.db, { slug: S, email: at('Maya'), name: 'Maya', picks: [at('Priya'), at('Sam')], now: NOW });
    expect(proven).toBe(false);
    expect((await pacts()).map(p => p.after)).toEqual([null, null]);
    expect(await mail()).toEqual(['prove:maya']);
    expect(await gatherInvites(t.db, later(600))).toBe(0);
    await prove(t.db, party, later(10));
    expect((await pacts()).map(p => p.after)).toEqual([later(130).toISOString(), later(130).toISOString()]);
  });

  it('someone typing another person\'s address sends nothing to anyone', async () => {
    await maybe('Priya');
    await nameThem(t.db, { slug: S, email: at('Sam'), picks: [at('Priya')], now: NOW });
    await gatherInvites(t.db, later(24 * 60));
    expect(await mail()).toEqual(['prove:sam']);
  });
});

describe('only confirmed people are counted', () => {
  it('the walk: 12 in, Maya picks three, Sam\'s yes makes it 14 and both are told once', async () => {
    await seed(12);
    for (const n of ['Priya', 'Sam', 'Dev']) await maybe(n);
    await mayaPicks(['Priya', 'Sam', 'Dev']);
    expect(await pledgeCount(t.db, S)).toBe(12);
    await answerInvite(t.db, await partyId('Sam'), true, later(150));
    expect(await pledgeCount(t.db, S)).toBe(14);
    expect(await mail()).toEqual(['on:maya', 'on:sam', 'prove:maya']);
    const { rows: [m] } = await t.db.query<{ parties: { party: string; with: string[] }[] }>('select parties from campus_pact_match');
    expect(m.parties).toHaveLength(2);
    // Priya and Dev can still say yes; Maya's picks of them stand.
    expect((await pacts()).map(p => p.status)).toEqual(['pending', 'pending', 'accepted']);
  });

  it('the walk with only a no: 12 stays 12, Maya is told once, Go anyway makes 13', async () => {
    await seed(12);
    await maybe('Sam');
    const maya = await mayaPicks(['Sam']);
    await answerInvite(t.db, await partyId('Sam'), false, later(150));
    expect(await pledgeCount(t.db, S)).toBe(12);
    expect(await mail()).toEqual(['declined:maya', 'prove:maya']);
    await goAnyway(t.db, maya, later(160));
    expect(await pledgeCount(t.db, S)).toBe(13);
  });

  it('someone already in gets no invitation and holds the condition at once', async () => {
    await pledge(t.db, S, at('Lina'));
    const { party } = await nameThem(t.db, { slug: S, email: at('Maya'), picks: [at('Lina')], now: NOW });
    expect(await pledgeCount(t.db, S)).toBe(1); // not proven yet
    expect((await pacts())[0]).toMatchObject({ status: 'accepted', after: null });
    await prove(t.db, party, later(5));
    expect(await pledgeCount(t.db, S)).toBe(2);
    expect(await gatherInvites(t.db, later(600))).toBe(0);
  });

  it('two maybes that name each other confirm each other', async () => {
    await maybe('Sam');
    const maya = await mayaPicks(['Sam']);
    expect(await pledgeCount(t.db, S)).toBe(0);
    await nameThem(t.db, { slug: S, email: at('Sam'), picks: [at('Maya')], now: later(5) });
    expect(await pledgeCount(t.db, S)).toBe(2);
    expect(maya).toBeTruthy();
  });

  it('a chain confirms all three at C\'s yes, and nobody before', async () => {
    for (const n of ['Ben', 'Cat']) await maybe(n);
    await mayaPicks(['Ben']);
    await nameThem(t.db, { slug: S, email: at('Ben'), picks: [at('Cat')], now: later(1) });
    expect(await pledgeCount(t.db, S)).toBe(0);
    await answerInvite(t.db, await partyId('Cat'), true, later(200));
    expect(await pledgeCount(t.db, S)).toBe(3);
    expect((await t.db.query('select 1 from campus_pact_match')).rows).toHaveLength(1);
  });
});

describe('taking back, Can\'t, and the log', () => {
  it('a pick taken back in the wait sends nothing', async () => {
    await maybe('Sam');
    const maya = await mayaPicks(['Sam']);
    expect(await release(t.db, maya, at('Sam'), later(10))).toBe(true);
    expect(await gatherInvites(t.db, later(200))).toBe(0);
    // Added again before anything went out: back in the wait.
    await nameThem(t.db, { slug: S, email: at('Maya'), picks: [at('Sam')], now: later(20) });
    expect((await pacts())[0].status).toBe('pending');
  });

  it('Can\'t takes back the person\'s own picks', async () => {
    await maybe('Sam');
    await mayaPicks(['Sam']);
    await cantFor(t.db, S, at('Maya'), later(5));
    expect((await pacts())[0].status).toBe('released');
  });

  it('a yes and a later Can\'t are both kept, in order', async () => {
    await maybe('Sam');
    await mayaPicks(['Sam']);
    await answerInvite(t.db, await partyId('Sam'), true, later(150));
    await cantFor(t.db, S, at('Sam'), later(160));
    const { rows } = await t.db.query<{ type: string }>('select type from campus_pact_commit where party=$1 order by at, id', [await partyId('Sam')]);
    expect(rows.map(r => r.type)).toEqual(['maybe', 'in', 'cant']);
    const { rows: log } = await t.db.query<{ kind: string }>('select kind from campus_pact_log where party=$1 order by at, id', [await partyId('Sam')]);
    expect(log.map(l => l.kind)).toEqual(['accepted', 'commit:in', 'confirmed', 'commit:cant']);
  });
});

describe('invitations', () => {
  it('an opted-out address gets nothing, and the sender is not told', async () => {
    await maybe('Sam');
    await optOut(t.db, await partyId('Sam'), NOW);
    expect((await t.db.query('select 1 from campus_pact_optout where email_key=$1', [emailKey(at('Sam'))])).rows).toHaveLength(1);
    await mayaPicks(['Sam']);
    expect(await gatherInvites(t.db, later(200))).toBe(0);
    expect(await mail()).toEqual(['prove:maya']);
  });
});

describe('the deadline', () => {
  const CUT = new Date('2026-12-12T19:45:00Z'); // 2:45pm Saturday in New York
  it('unanswered picks expire at the cut, and the sender hears once', async () => {
    for (const n of ['Priya', 'Sam']) await maybe(n);
    await mayaPicks(['Priya', 'Sam']);
    expect(await expirePacts(t.db, new Date(CUT.getTime() - 60000))).toBe(0);
    expect(await expirePacts(t.db, CUT)).toBe(2);
    expect(await expirePacts(t.db, new Date(CUT.getTime() + 60000))).toBe(0);
    expect(await mail()).toEqual(['expired:maya', 'prove:maya']);
  });

  it('a pick made after the cut lasts until the start, and skips the wait', async () => {
    await maybe('Sam');
    const after = new Date(CUT.getTime() + 30 * 60000);
    await mayaPicks(['Sam'], after);
    expect((await pacts())[0].after).toBe(after.toISOString());
    expect(await expirePacts(t.db, new Date(after.getTime() + 60000))).toBe(0);
    expect(await expirePacts(t.db, new Date('2026-12-12T22:45:00Z'))).toBe(1);
  });
});
