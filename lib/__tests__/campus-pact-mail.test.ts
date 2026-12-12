// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openTestDb, type TestDb } from '@/test/db';
import type { Mail } from '@/lib/email/resend';
import { DEALS } from '@/lib/deal/pledge';
import { nameThem, partyOf, prove, release } from '@/lib/campus/pact';
import { aboutDeal, drainPactMail, readPactToken, type PactCarrier } from '@/lib/campus/pact-send';
import { pactInviteMail, pactOnMail, pactSender, type PactAbout, type PactLinks } from '@/lib/campus/pact-mail';

// Spec: openspec/changes/im-in-if/specs/im-in-if ("The invitation is a nudge", "Names only for close ties", the privacy requirements); design D0c.
const ABOUT: PactAbout = { title: 'Innovation Wrap Up', photo: null, date: { month: 'Dec', day: '12', full: 'Saturday, December 12' }, time: '5:45 PM', where: "Granny Annie's", offer: { line: '2 drinks for $12', at: 20 }, going: 12 };
const LINKS: PactLinks = { yes: 'https://loopd.test/if/t?a=yes', no: 'https://loopd.test/if/t?a=no', page: 'https://loopd.test/deal/granny-annies', stop: 'https://loopd.test/if/t?a=stop', privacy: 'https://loopd.test/privacy' };
const all = (mail: { subject: string; text: string; html: string }) => `${mail.subject}\n${mail.text}\n${mail.html}`;

describe('the invitation email', () => {
  it.each([
    [{ names: ['Maya'], others: 0 }, 'Maya wants you there'],
    [{ names: [], others: 1 }, 'Someone wants you there'],
    [{ names: [], others: 3 }, '3 people want you there'],
    [{ names: ['Maya', 'Dev'], others: 0 }, 'Maya and Dev want you there'],
    [{ names: ['Maya'], others: 1 }, 'Maya and 1 other want you there'],
    [{ names: ['Maya', 'Dev'], others: 2 }, 'Maya, Dev and 2 others want you there'],
  ])('%j reads "%s"', (from, line) => {
    const mail = pactInviteMail(from, ABOUT, LINKS);
    expect(mail.subject).toBe(line);
    expect(mail.text).toContain(`${line.replace(' there', ' at Innovation Wrap Up')}.`);
    expect(mail.html).toContain(`${line.replace(' you there', ' you&nbsp;at')}</div>`);
    expect(pactSender(from).who).toBe(line.replace(/ wants? you there/, ''));
  });

  it('is a nudge: it never says "if you do"', () => {
    expect(all(pactInviteMail({ names: ['Maya'], others: 2 }, ABOUT, LINKS))).not.toMatch(/if you/i);
  });

  it('a sender who is not close has no way into the email', () => {
    // The caller counts them in `others`; the template is never handed their name.
    expect(all(pactInviteMail({ names: [], others: 1 }, ABOUT, LINKS))).not.toMatch(/Maya/);
  });

  it('carries the event, the deal, both answers and the opt-out, and a picture only when given one', () => {
    const mail = pactInviteMail({ names: [], others: 1 }, ABOUT, LINKS);
    expect(mail.html).not.toContain('<img');
    expect(pactInviteMail({ names: [], others: 1 }, { ...ABOUT, photo: 'https://loopd.test/p.jpg' }, LINKS).html).toContain('<img src="https://loopd.test/p.jpg"');
    for (const part of ['Innovation Wrap Up', 'Saturday, December 12', '5:45 PM · Granny Annie', '8 more and it’s on', '>of 20<', LINKS.yes, LINKS.no, LINKS.stop, LINKS.privacy]) expect(mail.html).toContain(part);
    for (const part of ['2 drinks for $12 once 20 are in. 12 so far.', LINKS.yes, LINKS.no, LINKS.stop]) expect(mail.text).toContain(part);
  });

  it('escapes what people typed', () => {
    const mail = pactInviteMail({ names: ['<b>Sam</b>'], others: 0 }, { ...ABOUT, title: 'Tea & "cake"' }, LINKS);
    expect(mail.html).not.toContain('<b>Sam</b>');
    expect(mail.html).toContain('&lt;b&gt;Sam&lt;/b&gt; wants you&nbsp;at');
    expect(mail.html).toContain('Tea &amp; &quot;cake&quot;');
  });
});

describe('the "It\'s on" email', () => {
  it('names the others it is given, and nobody when given none', () => {
    expect(pactOnMail(['Sam'], ABOUT, LINKS).text).toContain('You and Sam are in.');
    expect(pactOnMail(['Sam', 'Dev', 'Priya'], ABOUT, LINKS).html).toContain('It’s on. You and Sam, Dev and Priya are&nbsp;in.');
    expect(pactOnMail([], ABOUT, LINKS).text).toContain('You’re in.');
    expect(pactOnMail(['Sam'], ABOUT, LINKS).html).toContain(LINKS.stop);
    expect(pactOnMail(['Sam'], ABOUT, LINKS).html).toContain(LINKS.page);
  });
});

// Design D0c and D8: the wait, one email per reader per event, at most one a day, no reminder, sending behind a switch.
describe('the queue', () => {
  let t: TestDb;
  beforeAll(async () => { t = await openTestDb(); });
  afterAll(async () => { await t?.close(); });
  beforeEach(async () => {
    vi.unstubAllEnvs(); vi.stubEnv('SESSION_SECRET', 'a-test-secret-of-length'); vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://loopd.test'); vi.stubEnv('PACT_MAIL_WAIT_MINUTES', '');
    await t.db.query('truncate campus_pact_log, campus_pact_optout, campus_pact_mail, campus_pact_match, campus_pact_commit, campus_pact, campus_pact_invite, campus_pact_party, deal_pledge, contact cascade');
  });
  const S = 'granny-annies', KEY = 'deal:granny-annies', NOW = new Date('2026-12-10T17:00:00Z');
  const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60000), at = (name: string) => `${name.toLowerCase()}@cornell.edu`;
  async function maybe(name: string) {
    const p = await partyOf(t.db, KEY, at(name), name);
    await t.db.query('update campus_pact_party set proven_at=$2 where id=$1', [p.id, NOW.toISOString()]);
    await t.db.query(`insert into campus_pact_commit(event_key,party,type,source,at) values($1,$2,'maybe','deal',$3)`, [KEY, p.id, NOW.toISOString()]);
  }
  async function picks(name: string, who: string[], when: Date) {
    const { party } = await nameThem(t.db, { slug: S, email: at(name), name, picks: who.map(at), now: when });
    await prove(t.db, party, when);
    return party;
  }
  async function close(a: string, b: string) {
    const { rows } = await t.db.query<{ id: string }>(`insert into contact(email,source) values($1,'invite'),($2,'invite') returning id`, [at(a), at(b)]);
    await t.db.query(`insert into contact_tie_mark(from_id,to_id,source,level) values($1,$2,'organizer',3)`, [rows[0].id, rows[1].id]);
  }
  function carrier(): { mails: Mail[]; it: PactCarrier } {
    const mails: Mail[] = [];
    return { mails, it: { from: 'loopd@loopd.test', email: async mail => { mails.push(mail); return { ok: true, providerId: 're_1' }; } } };
  }
  const to = (mails: Mail[], name: string) => mails.filter(m => m.to === at(name));

  it('with sending off, the invitation is queued with its time and nothing leaves', async () => {
    await maybe('Sam');
    await picks('Maya', ['Sam'], NOW);
    const run = await drainPactMail(t.db, { email: null }, { now: later(120) });
    expect(run).toMatchObject({ gathered: 1, sent: 0 });
    const { rows } = await t.db.query<{ kind: string; sent: boolean }>(`select kind, sent_at is not null as sent from campus_pact_mail order by kind`);
    expect(rows).toEqual([{ kind: 'invite', sent: false }, { kind: 'prove', sent: false }]);
  });

  it('three picks whose waits are over arrive as one email, naming only the close one', async () => {
    await maybe('Sam');
    await close('Maya', 'Sam');
    await picks('Maya', ['Sam'], NOW);
    await picks('Dev', ['Sam'], later(30));
    await picks('Zanzibarina', ['Sam'], later(90));
    const { mails, it: c } = carrier();
    await drainPactMail(t.db, c, { now: later(119) });
    expect(to(mails, 'Sam')).toHaveLength(0);
    // A pick still in its wait never leaves with another's email (deal-people-from-the-class D7): all three are due at 210.
    expect(await drainPactMail(t.db, c, { now: later(210) })).toMatchObject({ gathered: 1 });
    const [sam] = to(mails, 'Sam');
    expect(sam.subject).toBe('Maya and 2 others want you there');
    const everything = `${sam.subject}${sam.text}${sam.html}${sam.unsubscribeUrl}`;
    expect(everything).not.toMatch(/Zanzibarina|Dev/);
    // The link carries the reader and the event, nothing about a sender.
    const token = /\/if\/([^?"]+)\?a=yes/.exec(sam.html)![1];
    expect(readPactToken(token)).toMatchObject({ action: 'if', eventKey: KEY });
    // One send per row, and no reminder however long it waits.
    for (const m of [211, 600, 2000]) await drainPactMail(t.db, c, { now: later(m) });
    expect(to(mails, 'Sam')).toHaveLength(1);
  });

  it('a pick taken back in the wait sends nothing', async () => {
    await maybe('Sam');
    const maya = await picks('Maya', ['Sam'], NOW);
    await release(t.db, maya, at('Sam'), later(10));
    const { mails, it: c } = carrier();
    await drainPactMail(t.db, c, { now: later(300) });
    expect(to(mails, 'Sam')).toHaveLength(0);
  });

  it('at most one invitation a day: a pick after the email waits for the next day', async () => {
    await maybe('Sam');
    await picks('Maya', ['Sam'], NOW);
    const { mails, it: c } = carrier();
    await drainPactMail(t.db, c, { now: later(120) });
    await picks('Lina', ['Sam'], later(130));
    await drainPactMail(t.db, c, { now: later(300) });
    expect(to(mails, 'Sam')).toHaveLength(1);
    await drainPactMail(t.db, c, { now: later(120 + 24 * 60 + 1) });
    expect(to(mails, 'Sam').map(m => m.subject)).toEqual(['Someone wants you there', 'Someone wants you there']);
  });

  it('a pick less than three hours before the deadline skips the wait', async () => {
    await maybe('Sam');
    const late = new Date('2026-12-12T12:15:00Z'); // 2h45m before the 10am cut
    await picks('Maya', ['Sam'], late);
    const { mails, it: c } = carrier();
    await drainPactMail(t.db, c, { now: late });
    expect(to(mails, 'Sam')).toHaveLength(1);
  });

  it('the wait follows PACT_MAIL_WAIT_MINUTES', async () => {
    vi.stubEnv('PACT_MAIL_WAIT_MINUTES', '30');
    await maybe('Sam');
    await picks('Maya', ['Sam'], NOW);
    const { mails, it: c } = carrier();
    await drainPactMail(t.db, c, { now: later(30) });
    expect(to(mails, 'Sam')).toHaveLength(1);
  });

  it('the deal reads in its own time zone; a perk is the offer, for everyone in (at 0), whatever the count', () => {
    expect(aboutDeal(DEALS[S], 12)).toMatchObject({ date: { month: 'Dec', day: '12', full: 'Saturday, December 12' }, time: '12:00 PM', where: "Granny Annie's", offer: { line: '$6 house drafts', at: 0 }, going: 12 });
    expect(aboutDeal(DEALS[S], 45).offer).toEqual({ line: '$6 house drafts', at: 0 });
  });
});
