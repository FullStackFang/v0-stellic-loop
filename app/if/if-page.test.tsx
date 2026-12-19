import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { openTestDb, type TestDb } from '@/test/db';
import { setDb } from '@/lib/db';
import { pledge, pledgeCount } from '@/lib/deal/pledge';
import { gatherInvites, goAnyway, nameThem, partyOf, prove } from '@/lib/campus/pact';
import { drainPactMail, pactToken } from '@/lib/campus/pact-send';
import type { Mail } from '@/lib/email/resend';

// /if/[token], the page an invitation opens (openspec im-in-if, design D11), and the walk on Granny Annie's
// (spec "Granny Annie's is the test"; "Names only for close ties", Looking everywhere). No session anywhere.
const jar = new Map<string, string>();
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (k: string) => jar.has(k) ? { value: jar.get(k) } : undefined, set: (k: string, v: string) => { jar.set(k, v); }, delete: (k: string) => { jar.delete(k); } }) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const missing = new Error('NEXT_NOT_FOUND');
vi.mock('next/navigation', () => ({ notFound: () => { throw missing; }, useRouter: () => ({ refresh: vi.fn() }) }));
const { default: IfPage } = await import('./[token]/page');
const { answerAction } = await import('./[token]/actions');

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); setDb(t.db); });
afterAll(async () => { setDb(null); await t?.close(); });
beforeEach(async () => {
  vi.stubEnv('SESSION_SECRET', 'a-test-secret-of-length');
  vi.stubEnv('PACT_MAIL_WAIT_MINUTES', '');
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://loopd.test');
  vi.stubEnv('PACT_MAIL_FROM', 'hello@loopd.test');
  jar.clear();
  await t.db.query('truncate campus_pact_log, campus_pact_optout, campus_pact_mail, campus_pact_attendance, campus_pact_match, campus_pact_commit, campus_pact, campus_pact_invite, campus_pact_party, deal_pledge cascade');
});
afterEach(cleanup);

const S = 'granny-annies', KEY = `deal:${S}`;
const NOW = new Date('2026-12-10T17:00:00Z');
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60000);
const at = (name: string) => `${name.toLowerCase()}@cornell.edu`;
const page = async (token: string) => render(await IfPage({ params: Promise.resolve({ token }) }));
async function maybe(name: string) {
  const p = await partyOf(t.db, KEY, at(name), name);
  await t.db.query('update campus_pact_party set proven_at=$2 where id=$1', [p.id, NOW.toISOString()]);
  await t.db.query(`insert into campus_pact_commit(event_key,party,type,source,at) values($1,$2,'maybe','deal',$3)`, [KEY, p.id, NOW.toISOString()]);
  return p.id;
}
/** The sender says Maybe with these people and proves the address; two hours on, the run sends what is due. */
async function picks(sender: string, names: string[]) {
  const { party } = await nameThem(t.db, { slug: S, email: at(sender), name: sender, picks: names.map(at), now: NOW });
  await prove(t.db, party, NOW);
  await gatherInvites(t.db, later(121));
  return party;
}
const sent: Mail[] = [];
const carrier = { email: async (mail: Mail) => { sent.push(mail); return { ok: true as const, providerId: null }; } };
const onMails = async () => (await t.db.query<{ who: string; n: number }>(
  `select p.name as who, count(*)::int as n from campus_pact_mail m join campus_pact_party p on p.id=m.party where m.kind='on' group by p.name order by p.name`)).rows;

it('opening records only "opened"; nothing is answered until a press', async () => {
  const sam = await maybe('Sam');
  await picks('Maya', ['Sam']);
  await page(pactToken('if', sam, KEY));
  expect(screen.getByText('Someone wants you there.')).toBeTruthy();
  const { rows: [invite] } = await t.db.query<{ opened: boolean; answer: string | null }>('select opened_at is not null as opened, answer from campus_pact_invite');
  expect(invite).toEqual({ opened: true, answer: null });
  expect((await t.db.query<{ status: string }>('select status from campus_pact')).rows).toEqual([{ status: 'pending' }]);
  expect(await pledgeCount(t.db, S)).toBe(0);
});

it('a token that is not an invitation is not found', async () => {
  const sam = await maybe('Sam');
  await expect(page(pactToken('stop', sam, KEY))).rejects.toBe(missing);
  await expect(page('nonsense')).rejects.toBe(missing);
});

it('looking everywhere: a sender not marked close is named nowhere Sam can reach, before or after his yes', async () => {
  const NAME = 'Zanzibarina';
  const sam = await maybe('Sam');
  await picks(NAME, ['Sam']);
  sent.length = 0;
  await drainPactMail(t.db, carrier, { now: later(122) });
  const invite = sent.find(m => m.to === at('Sam'))!;
  expect(invite.subject).toBe('Someone wants you there');
  expect(JSON.stringify(invite)).not.toContain(NAME); // subject, text, HTML, headers' unsubscribe link
  const token = /\/if\/([^?"]+)\?a=yes/.exec(invite.html)![1];
  expect(Buffer.from(token.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('latin1')).not.toContain(NAME);
  expect(token).toBe(pactToken('if', sam, KEY));
  const before = await page(token);
  expect(before.container.innerHTML).not.toContain(NAME);
  cleanup();
  expect(await answerAction(token, true)).toBeUndefined();
  const after = await page(token);
  expect(after.container.innerHTML).not.toContain(NAME);
  expect(screen.getByText('You’re in.')).toBeTruthy();
  expect(jar.get('loopd_deal_granny_annies')).toBe(at('Sam')); // the deal page knows this phone now
});

describe('the walk on Granny Annie’s', () => {
  it('12 in; Maya picks Priya, Sam and Dev; Sam says I’m in from his link: 14 in, and each of them is told once', async () => {
    for (let i = 0; i < 12; i++) await pledge(t.db, S, `in${i}@cornell.edu`);
    const ids = { Priya: await maybe('Priya'), Sam: await maybe('Sam'), Dev: await maybe('Dev') };
    await picks('Maya', ['Priya', 'Sam', 'Dev']);
    expect(await pledgeCount(t.db, S)).toBe(12);
    const token = pactToken('if', ids.Sam, KEY);
    const before = await page(token);
    expect(before.container.innerHTML).not.toContain('Maya'); // not marked close
    expect(screen.getByText(/\$6 house drafts for everyone in\. 12 in\./)).toBeTruthy();
    cleanup();
    await answerAction(token, true);
    expect(await pledgeCount(t.db, S)).toBe(14);
    expect(await onMails()).toEqual([{ who: 'Maya', n: 1 }, { who: 'Sam', n: 1 }]);
    await answerAction(token, true); // a second press changes nothing
    expect(await onMails()).toEqual([{ who: 'Maya', n: 1 }, { who: 'Sam', n: 1 }]);
    expect(await pledgeCount(t.db, S)).toBe(14);
  });

  it('with only a no: 12 in, Maya is told once, and Go anyway makes 13', async () => {
    for (let i = 0; i < 12; i++) await pledge(t.db, S, `in${i}@cornell.edu`);
    const sam = await maybe('Sam');
    const maya = await picks('Maya', ['Sam']);
    await answerAction(pactToken('if', sam, KEY), false);
    await page(pactToken('if', sam, KEY));
    expect(screen.getByText('Not this time.')).toBeTruthy();
    expect(await pledgeCount(t.db, S)).toBe(12);
    const { rows } = await t.db.query<{ kind: string }>('select kind from campus_pact_mail where party=$1 order by kind', [maya]);
    expect(rows.map(r => r.kind)).toEqual(['declined', 'prove']);
    await goAnyway(t.db, maya);
    expect(await pledgeCount(t.db, S)).toBe(13);
  });
});
