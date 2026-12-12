import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { setDb } from '@/lib/db';
import { pledge, pledgeCount } from '@/lib/deal/pledge';
import { answerInvite, deckCards, inFor as sayIn, partyOf, prove } from '@/lib/campus/pact';
import { inboxOf, passesOf } from '@/lib/deal/account';
import { fromToken } from '@/lib/campus/pact-send';
import { signed } from '@/lib/campus/intent-mail';
import { youToken } from '@/lib/deal/classmates';

// /deal/[slug]: I'm in with a typed Cornell email, no sign-in (public/demo/mockups-granny-annies.html). Granny Annie's
// carries I'm in, Maybe and Can't with the people sheet (openspec im-in-if; public/demo/mockups-im-in-invite.html).
const jar = new Map<string, string>();
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (k: string) => jar.has(k) ? { value: jar.get(k) } : undefined, set: (k: string, v: string) => { jar.set(k, v); }, delete: (k: string) => { jar.delete(k); } }) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const missing = new Error('NEXT_NOT_FOUND');
vi.mock('next/navigation', () => ({ notFound: () => { throw missing; } }));
// Who is looking: nobody by default; the admin where a test says so.
const looking = vi.hoisted(() => ({ admin: false, email: null as string | null, personId: null as string | null }));
vi.mock('@/lib/campus/session', () => ({ campusViewer: async () => looking.admin || looking.email ? { admin: looking.admin, personId: looking.personId, principal: { verifiedEmail: looking.email } } : null }));
const { default: DealPage, generateMetadata } = await import('./[slug]/page');
const { pledgeAction, forgetAction, inAction, picksAction, cantAction, goAction } = await import('./[slug]/actions');

let t: TestDb;
beforeAll(async () => { t = await openTestDb(); setDb(t.db); });
afterAll(async () => { setDb(null); await t?.close(); });
beforeEach(async () => {
  vi.stubEnv('SESSION_SECRET', 'a-test-secret-of-length');
  jar.clear(); looking.admin = false; looking.email = null; looking.personId = null;
  await t.db.query('truncate campus_pact_log, campus_pact_optout, campus_pact_mail, campus_pact_attendance, campus_pact_match, campus_pact_commit, campus_pact, campus_pact_invite, campus_pact_party, deal_pledge cascade');
});
afterEach(cleanup);

const S = 'granny-annies', KEY = `deal:${S}`;
const page = async (slug = S, search: Record<string, string> = {}) => render(await DealPage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve(search) }));
const form = (email: string) => { const data = new FormData(); data.set('email', email); return data; };
const at = (name: string) => `${name.toLowerCase()}@cornell.edu`;
const as = (name: string) => jar.set('loopd_deal_granny_annies', at(name));
/** Someone who said Maybe with their address proven: on the deck, not in. */
async function maybe(name: string) {
  const p = await partyOf(t.db, KEY, at(name), name);
  await t.db.query('update campus_pact_party set proven_at=now() where id=$1', [p.id]);
  await t.db.query(`insert into campus_pact_commit(event_key,party,type,source) values($1,$2,'maybe','deal')`, [KEY, p.id]);
  return p.id;
}
const idOf = async (name: string) => (await deckCards(t.db, S, null)).find(c => c.name === name)!.id;

it('shows the perk for everyone, the count toward 40 and three answers to a stranger', async () => {
  for (let i = 0; i < 14; i++) await pledge(t.db, S, `p${i}@cornell.edu`);
  await page();
  expect(screen.getByText('$6 house drafts')).toBeTruthy();
  expect(screen.getByText('For everyone who says they\'re in · 12:00 PM – 4:00 PM')).toBeTruthy();
  expect(screen.getByText('14 of 40')).toBeTruthy();
  expect(screen.getByText('40+ of you · 26 to go')).toBeTruthy();
  expect(screen.queryByText(/pay him back|Pay Stephen/)).toBeNull();
  for (const name of ['I’m in', 'Maybe', 'Can’t']) expect(screen.getByRole('button', { name })).toBeTruthy();
  expect(screen.queryByLabelText('Your email')).toBeNull(); // the field comes after the press
});

it('HumAi is open to anyone too: any email is in, a non-address is refused and saves nothing', async () => {
  expect(await pledgeAction('humai-demo-day', null, form('not an address'))).toEqual({ error: 'That doesn’t look like an email address.' });
  expect((await t.db.query('select * from deal_pledge')).rows).toHaveLength(0);
  expect(await pledgeAction('humai-demo-day', null, form(' Me@Gmail.com '))).toBeNull();
  expect((await t.db.query('select email from deal_pledge')).rows).toEqual([{ email: 'me@gmail.com' }]);
});

it('Granny Annie’s is open to anyone: any email is in, a non-address is refused', async () => {
  expect(await inAction(S, { name: 'Me', email: 'not an address' })).toEqual({ error: 'That doesn’t look like an email address.' });
  expect(await inAction(S, { name: 'Jo', email: ' Jo@Gmail.com ' })).toBeNull();
  expect((await t.db.query('select email from deal_pledge')).rows).toEqual([{ email: 'jo@gmail.com' }]);
});

it('once in, the page shows the code to show the bartender, and the code opens a good pass', async () => {
  for (let i = 0; i < 4; i++) await pledge(t.db, S, `p${i}@cornell.edu`);
  expect(await inAction(S, { name: 'Jo', email: 'jo@gmail.com' })).toBeNull();
  await page();
  expect(screen.getByText('Show the bartender')).toBeTruthy();
  expect(screen.getByText('Code #5')).toBeTruthy();
  expect(screen.getByText('You\'re #5 toward Loopd’s first dollar')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Download' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Bring someone' })).toBeTruthy();
  expect(screen.queryByText(/You're in · #5/)).toBeNull(); // the card says who they are
  cleanup();
  const { passOf, passToken } = await import('@/lib/deal/pass');
  const party = (await t.db.query<{ id: string }>('select id from campus_pact_party where email=$1', ['jo@gmail.com'])).rows[0].id;
  expect(await passOf(t.db, S, passToken(party, S))).toMatchObject({ name: 'Jo', place: 5 });
  expect(await passOf(t.db, S, fromToken(party, S))).toBeNull(); // a shared link's token is not a pass
  expect(await passOf(t.db, S, 'nonsense')).toBeNull();
  const { default: PassPage } = await import('./[slug]/pass/[token]/page');
  render(await PassPage({ params: Promise.resolve({ slug: S, token: passToken(party, S) }) }));
  expect(screen.getByText('Good code')).toBeTruthy();
  expect(screen.getByText('Code #5 · Innovation Wrap Up')).toBeTruthy();
  cleanup();
  render(await PassPage({ params: Promise.resolve({ slug: S, token: 'nonsense' }) }));
  expect(screen.getByText('Not a good code')).toBeTruthy();
});

it('I’m in opens one field; then the person is in, the phone remembers it, and Not you? forgets it', async () => {
  await page();
  fireEvent.click(screen.getByRole('button', { name: 'I’m in' }));
  expect(screen.getByLabelText('Your email')).toBeTruthy();
  expect(screen.getByLabelText('Your first name')).toBeTruthy();
  cleanup();
  expect(await inAction(S, { name: ' Ab ', email: ' Ab123@Cornell.edu' })).toBeNull();
  await page();
  expect(screen.getByText('Show the bartender')).toBeTruthy();
  expect(screen.getByText('Code #1')).toBeTruthy();
  expect(screen.getByText(/ab123@cornell.edu/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Bring someone' })).toBeTruthy();
  cleanup();
  await forgetAction(S);
  await page();
  expect(screen.getByRole('button', { name: 'I’m in' })).toBeTruthy();
  expect(screen.getByText('1 of 40')).toBeTruthy();
});

it('says the goal is reached at 40', async () => {
  for (let i = 0; i < 40; i++) await pledge(t.db, S, `p${i}@cornell.edu`);
  await page();
  expect(screen.getByText('40+ of you · on')).toBeTruthy();
});

it('a plain RSVP (no steps) shows the count, the room, no deal, and keeps its one field', async () => {
  for (let i = 0; i < 3; i++) await pledge(t.db, 'humai-demo-day', `p${i}@cornell.edu`);
  await page('humai-demo-day');
  expect(screen.getByText('RSVP')).toBeTruthy();
  expect(screen.getByText('3 in', { selector: 'h3 span' })).toBeTruthy();
  expect(screen.queryByText(/pay him back/)).toBeNull();
  expect(screen.getByRole('img', { name: 'HumAi Demo Day' }).getAttribute('src')).toBe('/deal/humai-demo-day.webp');
  expect(screen.getByLabelText('Your email').getAttribute('placeholder')).toBe('Your email · Cornell if you have one');
  expect(screen.queryByRole('button', { name: 'Maybe' })).toBeNull();
  expect(await pledgeAction('humai-demo-day', null, form('ab1@cornell.edu'))).toBeNull();
  cleanup();
  await page('humai-demo-day');
  expect(screen.getByText("You're in · #4")).toBeTruthy();
  expect(screen.getByText(/write to ab1@cornell.edu before it starts/)).toBeTruthy();
  // Once in there is something left to do: keep the date, and bring the group.
  expect(screen.getByRole('link', { name: 'Add to calendar' }).getAttribute('href')).toContain('calendar.google.com');
  expect(screen.getByRole('button', { name: 'Send to your group' })).toBeTruthy();
});

it('shows the admin who is in, by name where Loopd knows one, and nobody else', async () => {
  await t.db.query("insert into contact(email,name,source) values('ana@cornell.edu','Ana Lopez','sign_in') on conflict (email) do update set name=excluded.name");
  await pledge(t.db, 'humai-demo-day', 'ana@cornell.edu'); await pledge(t.db, 'humai-demo-day', 'zed@cornell.edu');
  await page('humai-demo-day');
  expect(screen.queryByText('Ana Lopez')).toBeNull();
  expect(screen.queryByText('zed@cornell.edu')).toBeNull();
  cleanup(); looking.admin = true;
  await page('humai-demo-day');
  expect(screen.getByText('only you see this')).toBeTruthy();
  expect(screen.getAllByRole('listitem').filter(li => li.closest('.dl-names')).map(li => li.textContent)).toEqual(['Ana Lopezana@cornell.eduRemove', 'zedzed@cornell.eduRemove']);
  expect(screen.getByRole('button', { name: 'Remove Ana Lopez' })).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Ana Lopez' })).toBeTruthy();
  await t.db.query("delete from contact where email='ana@cornell.edu'");
});

it('an unknown deal is not found', async () => {
  await expect(page('nope')).rejects.toBe(missing);
});

describe('Maybe → I’d go with…', () => {
  it('opens one person at a time, by first name only; someone in says so', async () => {
    await maybe('Dev');
    await inFor('Lina');
    jar.clear();
    await page();
    fireEvent.click(screen.getByRole('button', { name: 'Maybe' }));
    expect(screen.getByRole('dialog', { name: 'I’d go with…' })).toBeTruthy();
    expect(screen.getByText('Dev', { selector: 'b' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByText('In already · pick Lina and you’re in now')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lina too' }));
    expect(screen.getByRole('button', { name: 'Done · 1' })).toBeTruthy();
    expect(document.body.innerHTML).not.toMatch(/@cornell\.edu/);
  });

  it('sends with one field; the page then says who you would go with until it is on', async () => {
    await seed(12);
    for (const n of ['Priya', 'Sam', 'Dev']) await maybe(n);
    const ids = [await idOf('Priya'), await idOf('Sam'), await idOf('Dev')];
    expect(await picksAction(S, { answer: 'maybe', ids, name: 'Maya', email: at('Maya') })).toBeNull();
    await page();
    expect(screen.getByText(/Maybe · You’d go with Priya, Sam or Dev\./)).toBeTruthy();
    expect(screen.getByText(/Press the link we sent maya@cornell.edu/)).toBeTruthy();
    expect(screen.getByText('12 in')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Go anyway' })).toBeTruthy();
    expect(await pledgeCount(t.db, S)).toBe(12);
  });

  it('a pick taken off the tabs is taken back', async () => {
    for (const n of ['Priya', 'Sam']) await maybe(n);
    await picksAction(S, { answer: 'maybe', ids: [await idOf('Priya'), await idOf('Sam')], name: 'Maya', email: at('Maya') });
    await picksAction(S, { answer: 'maybe', ids: [await idOf('Priya')], name: 'Maya', email: at('Maya') });
    const { rows } = await t.db.query<{ email: string; status: string }>('select r.email, k.status from campus_pact k join campus_pact_party r on r.id=k.recipient order by r.email');
    expect(rows).toEqual([{ email: at('Priya'), status: 'pending' }, { email: at('Sam'), status: 'released' }]);
  });

  it('Go anyway puts them in; Can’t takes them out again', async () => {
    await maybe('Priya');
    await picksAction(S, { answer: 'maybe', ids: [await idOf('Priya')], name: 'Maya', email: at('Maya') });
    expect(await goAction(S)).toBeNull();
    expect(await pledgeCount(t.db, S)).toBe(1);
    expect(await cantAction(S)).toBeNull();
    expect(await pledgeCount(t.db, S)).toBe(0);
    await page();
    expect(screen.getByText('You can’t make it. Changed your mind?')).toBeTruthy();
  });

  it('confirmed: the page says it is on with them', async () => {
    await inFor('Priya');
    jar.clear();
    await picksAction(S, { answer: 'maybe', ids: [await idOf('Priya')], name: 'Maya', email: at('Maya') });
    const maya = (await t.db.query<{ id: string }>('select id from campus_pact_party where email=$1', [at('Maya')])).rows[0].id;
    await prove(t.db, maya);
    await page();
    expect(screen.getByText(/It’s on with Priya\./)).toBeTruthy();
    expect(await pledgeCount(t.db, S)).toBe(2);
  });
});

describe('I’m in → Bring someone', () => {
  it('the sheet opens on its own after I’m in: the link first, then only the Maybes', async () => {
    await maybe('Dev');
    await inFor('Lina');
    jar.clear();
    await page();
    fireEvent.click(screen.getByRole('button', { name: 'I’m in' }));
    fireEvent.change(screen.getByLabelText('Your first name'), { target: { value: 'Maya' } });
    fireEvent.change(screen.getByLabelText('Your email'), { target: { value: at('Maya') } });
    fireEvent.submit(within(screen.getByRole('dialog')).getByRole('button', { name: 'I’m in' }).closest('form')!);
    expect(await screen.findByText('Who should come with you?')).toBeTruthy();
    expect(screen.getByText('Said Maybe · tell them you’re in')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dev' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Lina' })).toBeNull();
    expect(await pledgeCount(t.db, S)).toBe(2);
  });

  it('a pick is an invitation: it never holds the sender, and a yes counts only the reader', async () => {
    await seed(12);
    await maybe('Priya');
    await inFor('Maya');
    expect(await picksAction(S, { answer: 'in', ids: [await idOf('Priya')] })).toBeNull();
    expect(await pledgeCount(t.db, S)).toBe(13);
    const priya = (await t.db.query<{ id: string }>('select id from campus_pact_party where email=$1', [at('Priya')])).rows[0].id;
    await answerInvite(t.db, priya, true);
    expect(await pledgeCount(t.db, S)).toBe(14);
  });

  it('the shared link names its sender while they are in, and nothing else does', async () => {
    await inFor('Maya');
    const maya = (await t.db.query<{ id: string }>('select id from campus_pact_party where email=$1', [at('Maya')])).rows[0].id;
    jar.clear();
    await page(S, { from: fromToken(maya, S) });
    expect(screen.getByText('Maya is in')).toBeTruthy();
    cleanup();
    await page(S, { from: fromToken(maya, S).slice(0, -2) + 'xx' });
    expect(screen.queryByText(/Maya/)).toBeNull();
    cleanup();
    await page(S);
    expect(screen.queryByText(/Maya/)).toBeNull();
    cleanup();
    as('Maya');
    await cantAction(S);
    jar.clear();
    await page(S, { from: fromToken(maya, S) });
    expect(screen.queryByText(/Maya/)).toBeNull();
  });

  it('the shared link is short, a long one sent before still works, and the admin sees who brought whom', async () => {
    await inFor('Maya');
    const maya = (await t.db.query<{ id: string }>('select id from campus_pact_party where email=$1', [at('Maya')])).rows[0].id;
    const code = fromToken(maya, S);
    expect(code).toMatch(/^[0-9a-f]{12}$/);
    jar.clear();
    await page(S, { from: signed('pact-from:', [maya, `deal:${S}`]) });
    expect(screen.getByText('Maya is in')).toBeTruthy();
    cleanup();
    expect(await inAction(S, { name: 'Sam', email: at('Sam'), from: code })).toBeNull();
    jar.clear(); looking.admin = true;
    await page(S);
    expect(screen.getByText(/via Maya/)).toBeTruthy();
  });
});

async function seed(n: number) { for (let i = 0; i < n; i++) await pledge(t.db, S, `in${i}@cornell.edu`); }
/** I'm in from the sheet, as this phone. */
async function inFor(name: string) { expect(await inAction(S, { name, email: at(name) })).toBeNull(); }

// openspec deal-people-from-the-class: a classmate on their own link, and a typed address that has one.
describe('a classmate on their own link', () => {
  const ids = new Map<string, string>();
  beforeEach(async () => {
    await t.db.query('truncate deal_personal_link, contact cascade');
    for (const full of ['Nat Brown', 'Lydia Chen', 'Sam Ortiz']) {
      const { rows: [c] } = await t.db.query<{ id: string }>(`insert into contact(email,name,cohort,source) values($1,$2,'emba-nyc-2027','directory') returning id`, [at(full.split(' ')[0]), full]);
      ids.set(full.split(' ')[0], c.id);
    }
    for (const [a, b] of [['Nat', 'Lydia'], ['Lydia', 'Nat']]) await t.db.query(`insert into contact_tie_mark(from_id,to_id,source,level) values($1,$2,'organizer',3)`, [ids.get(a), ids.get(b)]);
  });
  const link = (name: string) => jar.set('loopd_you_granny_annies', youToken(ids.get(name)!, S));

  it('knows Nat without typing; after I’m in, Lydia comes first, and nothing says why', async () => {
    link('Nat');
    await page();
    expect(screen.getByText(/On your own link as Nat/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'I’m in' }));
    expect(await screen.findByText('Lydia isn’t in yet')).toBeTruthy();
    expect(screen.queryByLabelText('Your email')).toBeNull();
    expect(screen.getByText('Lydia will see it’s from you, within half an hour.')).toBeTruthy();
    expect(screen.queryByText(/close/i)).toBeNull();
    expect(await pledgeCount(t.db, S)).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.getByText('The class · they’ll see it’s from you')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sam' })).toBeTruthy();
    await vi.waitFor(async () => {
      const { rows } = await t.db.query<{ kind: string }>(`select kind from campus_pact_log where kind like 'prompt_%' order by at, id`);
      expect(rows.map(r => r.kind)).toEqual(['prompt_shown', 'prompt_not_now']);
    });
  });

  it('Maybe starts with Lydia, and asks Nat for nothing', async () => {
    link('Nat');
    await page();
    fireEvent.click(screen.getByRole('button', { name: 'Maybe' }));
    expect(screen.getByRole('button', { name: 'Lydia too' })).toBeTruthy();
    expect(screen.getByText('not in yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lydia too' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done · 1' }));
    expect(screen.queryByLabelText('Your email')).toBeNull();
  });

  it('a typed address with its own link is refused, saves nothing, and shows nothing of theirs', async () => {
    await t.db.query(`insert into deal_personal_link(slug,contact_id) values($1,$2)`, [S, ids.get('Nat')]);
    expect(await inAction(S, { name: 'Nat', email: at('Nat') })).toEqual({ error: 'This address has its own link. Check your Cornell email.' });
    expect(await picksAction(S, { answer: 'maybe', ids: [], words: 'if', name: 'Nat', email: at('Nat') })).toEqual({ error: 'This address has its own link. Check your Cornell email.' });
    expect(await cantAction(S, { email: at('Nat') })).toEqual({ error: 'This address has its own link. Check your Cornell email.' });
    expect((await t.db.query('select 1 from deal_pledge')).rows).toHaveLength(0);
    expect(jar.size).toBe(0);
    await page();
    fireEvent.click(screen.getByRole('button', { name: 'Maybe' }));
    expect(screen.queryByText(/Lydia/)).toBeNull();
  });

  it('Not you? forgets the link', async () => {
    link('Nat');
    await forgetAction(S);
    expect(jar.size).toBe(0);
  });
});

it('a scan of the printed code is counted, and so is the I’m in that follows it; a plain visit is not', async () => {
  const counted = async () => (await t.db.query(`select kind, detail->>'via' as via from campus_pact_log where kind like 'via_%' order by id`)).rows;
  await page('humai-demo-day');
  await page('humai-demo-day', { via: 'not a tag!' });
  expect(await counted()).toEqual([]);
  await page('humai-demo-day', { via: 'qr' });
  const data = form('jo@gmail.com'); data.set('via', 'qr');
  expect(await pledgeAction('humai-demo-day', null, data)).toBeNull();
  expect(await inAction(S, { name: 'Jo', email: 'jo@gmail.com', via: 'qr' })).toBeNull();
  expect(await counted()).toEqual([{ kind: 'via_arrived', via: 'qr' }, { kind: 'via_in', via: 'qr' }, { kind: 'via_in', via: 'qr' }]);
});

it('someone signed in starts with their own email in the field, and is not in until they say so', async () => {
  looking.email = 'ana@cornell.edu';
  await page('humai-demo-day');
  expect((screen.getByLabelText('Your email') as HTMLInputElement).value).toBe('ana@cornell.edu');
  expect(screen.queryByText(/You're in/)).toBeNull();
});

it('someone signed in who said I’m in on another phone is known here, and Not you? still forgets them', async () => {
  expect(await inAction(S, { name: 'Jo', email: 'jo@gmail.com' })).toBeNull();
  jar.clear(); // another phone: no cookie
  looking.email = 'jo@gmail.com';
  await page();
  expect(screen.getByText('Show the bartender')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'I’m in' })).toBeNull();
  cleanup();
  expect(await cantAction(S)).toBeNull(); // the presses know them too
  expect((await t.db.query(`select c.type from campus_pact_commit c join campus_pact_party p on p.id=c.party where p.email='jo@gmail.com' order by c.at desc, c.id desc limit 1`)).rows).toEqual([{ type: 'cant' }]);
  await forgetAction(S);
  await page();
  expect(screen.getByRole('button', { name: 'I’m in' })).toBeTruthy();
});

it('someone signed in is known even when this browser once kept another address that is not in', async () => {
  expect(await inAction(S, { name: 'Jo', email: 'jo@gmail.com' })).toBeNull();
  jar.clear(); jar.set('loopd_deal_granny_annies', 'test@gmail.com'); // typed here once, never in
  looking.email = 'jo@gmail.com';
  await page();
  expect(screen.getByText('Show the bartender')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'I’m in' })).toBeNull();
});

it('a sent link shows the event, when and where, and its picture', async () => {
  const meta = await generateMetadata({ params: Promise.resolve({ slug: S }), searchParams: Promise.resolve({}) });
  expect(meta.description).toBe('Saturday, December 12, 12:00 PM · Granny Annie\'s, Roosevelt Island · $6 house drafts for everyone in');
  expect(meta.openGraph).toMatchObject({ title: 'Innovation Wrap Up', images: [{ url: 'https://www.getloopdin.social/deal/granny-annies-share.jpg', width: 1200, height: 630 }] });
});

describe('one person, one I’m in', () => {
  /** An account signed in with Gmail whose class-list contact (a Cornell address) is tied to it. */
  async function account(gmail: string, cornell: string) {
    const p = await makePerson(t.db, 'Kim');
    await t.db.query('delete from contact where email = $1', [cornell]);
    await t.db.query("insert into contact (email, name, source, person_id) values ($1, 'Kim Lee', 'directory', $2)", [cornell, p.id]);
    looking.email = gmail; looking.personId = p.id;
    return p.id;
  }

  it('reads Gmail’s dots and any +tag as the same inbox', () => {
    expect(inboxOf(' J.Doe+bar@GMail.com')).toBe('jdoe@gmail.com');
    expect(inboxOf('j.doe@googlemail.com')).toBe('jdoe@gmail.com');
    expect(inboxOf('j.doe+x@cornell.edu')).toBe('j.doe@cornell.edu');
  });

  it('keeps one I’m in when the same inbox says it again another way', async () => {
    expect(await inAction(S, { name: 'Jo', email: 'jdoe@gmail.com' })).toBeNull();
    jar.clear();
    expect(await inAction(S, { name: 'Jo', email: 'J.Doe+bar@gmail.com' })).toBeNull();
    expect(await pledgeAction(S, null, form('j.d.o.e@gmail.com'))).toBeNull();
    expect((await t.db.query('select email from deal_pledge')).rows).toEqual([{ email: 'jdoe@gmail.com' }]);
    expect(jar.get('loopd_deal_granny_annies')).toBe('jdoe@gmail.com');
  });

  it('signed in with another address, the account’s own I’m in shows its code and is never made twice', async () => {
    await account('kim@gmail.com', 'kl123@cornell.edu');
    await sayIn(t.db, { slug: S, email: 'kl123@cornell.edu', name: 'Kim' });
    await page();
    expect(screen.getByText('Show the bartender')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Maybe' })).toBeNull();
    cleanup();
    expect(await inAction(S, { name: 'Kim', email: 'kim@gmail.com' })).toBeNull();
    expect((await t.db.query('select email from deal_pledge')).rows).toEqual([{ email: 'kl123@cornell.edu' }]);
    expect(await pledgeCount(t.db, S)).toBe(1);
  });

  it('someone in from before the people sheet gets their code too', async () => {
    await account('kim@gmail.com', 'kl123@cornell.edu');
    await pledge(t.db, S, 'kl123@cornell.edu');
    await page();
    expect(screen.getByText('Show the bartender')).toBeTruthy();
    expect(screen.getByText('Code #1')).toBeTruthy();
  });

  it('carries the code to the main page until the deal is over, and none for someone not in', async () => {
    const personId = await account('kim@gmail.com', 'kl123@cornell.edu');
    const during = new Date('2026-12-12T18:00:00Z'), after = new Date('2026-12-12T21:30:00Z');
    expect(await passesOf(t.db, personId, 'kim@gmail.com', during)).toEqual([]);
    await sayIn(t.db, { slug: S, email: 'kl123@cornell.edu', name: 'Kim' });
    const [held, ...rest] = await passesOf(t.db, personId, 'kim@gmail.com', during);
    expect(rest).toEqual([]);
    expect(held).toMatchObject({ slug: S, title: 'Innovation Wrap Up', headline: '$6 house drafts', name: 'Kim', place: 1, line: "Granny Annie's · today until 4:00 PM" });
    expect(held.grid.size).toBeGreaterThan(20);
    expect(await passesOf(t.db, personId, 'kim@gmail.com', after)).toEqual([]);
    const { BarCodePill } = await import('@/app/c/bar-code');
    render(<BarCodePill passes={[held]} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Your code/ }));
    const card = screen.getByRole('dialog', { name: 'Your code for Innovation Wrap Up' });
    expect(within(card).getByText('Show the bartender')).toBeTruthy();
    expect(within(card).getByRole('link', { name: 'Open Innovation Wrap Up' })).toHaveAttribute('href', '/deal/granny-annies');
    fireEvent.click(within(card).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
