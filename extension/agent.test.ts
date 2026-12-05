import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';

// Spec: openspec/changes/browser-agent-cross-service/specs/service-readers ("One shape for every service", "A hidden guest
// list is not read", "What a reader may send"). The scripts are plain scripts that put what they make on globalThis.
type Guest = { id: string; name: string | null };
type Read = { kind: string; me: string | null; events: { link: string; title: string; starts: string; status: string | null; host: string | null; guestsShown: boolean; guestCount: number | null; guests: Guest[] }[] } | null;
type Luma = { read(doc: Document, href: string): Read; hash(id: string): Promise<string>; slugOf(href: string): string | null };
let luma: Luma;
beforeAll(() => {
  for (const file of ['pages.js', 'readers/luma.js']) (0, eval)(readFileSync(join(__dirname, file), 'utf8'));
  luma = (globalThis as unknown as { LoopdLuma: Luma }).LoopdLuma;
});

const guest = (n: number) => ({ api_id: `usr-guest${String(n).padStart(4, '0')}`, name: `Guest ${n}`, avatar_url: 'https://images.lumacdn.com/a.png', linkedin_handle: '/in/x' });
function page(over: { event?: object; data?: object } = {}, extra = '') {
  const data = {
    event: { url: 'xxt9r305', name: 'Cornell EMBA Holiday Party', start_at: '2026-12-12T23:00:00.000Z', end_at: '2026-12-13T03:00:00.000Z', show_guest_list: true, geo_address_info: { address: 'Old Ezra’s, 1 Main St' }, ...over.event },
    calendar: { api_id: 'cal-1', name: 'Cornell EMBA (unofficial)' },
    hosts: [{ api_id: 'usr-host0001', name: 'Host One' }],
    featured_guests: [guest(1), guest(2)],
    guest_count: 41,
    guest_data: { approval_status: 'approved', email: 'me@cornell.edu', name: 'Me' },
    ...over.data,
  };
  document.body.innerHTML = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { initialData: { data } } } })}</script>${extra}`;
  return document;
}
const HREF = 'https://luma.com/xxt9r305';

describe('the Luma reader', () => {
  it('reads the event, the person’s own status and the guests the page shows, each with their Luma id', () => {
    const got = luma.read(page(), HREF)!;
    expect(got.events).toEqual([expect.objectContaining({ link: HREF, title: 'Cornell EMBA Holiday Party', starts: '2026-12-12T23:00:00.000Z', status: 'going', host: 'Cornell EMBA (unofficial)', guestsShown: true, guestCount: 41 })]);
    expect(got.events[0].guests.map(each => each.id)).toEqual(['usr-host0001', 'usr-guest0001', 'usr-guest0002']);
  });

  it('adds the rows of the full guest list when it is open', () => {
    const got = luma.read(page({}, '<div role="dialog"><a href="/user/usr-guest0003">Guest 3</a><a href="/user/usr-guest0001">Guest 1</a></div>'), HREF)!;
    expect(got.events[0].guests.map(each => each.id)).toEqual(['usr-host0001', 'usr-guest0001', 'usr-guest0002', 'usr-guest0003']);
  });

  it('waitlist, hosting and not registered', () => {
    expect(luma.read(page({ data: { guest_data: { approval_status: 'waitlist' } } }), HREF)!.events[0].status).toBe('waitlist');
    expect(luma.read(page({ data: { user: { api_id: 'usr-host0001' } } }), HREF)!.events[0].status).toBe('hosting');
    expect(luma.read(page({ data: { guest_data: null } }), HREF)!.events[0].status).toBeNull();
  });

  it('reads no guest when the host hides the list', () => {
    const got = luma.read(page({ event: { show_guest_list: false } }, '<a href="/user/usr-guest0009">Guest 9</a>'), HREF)!;
    expect(got.events[0]).toMatchObject({ guestsShown: false, guests: [] });
  });

  it('returns nothing when the layout changed, or the data is another page’s', () => {
    expect(luma.read(page({ event: { name: '' } }), HREF)).toBeNull();
    expect(luma.read(page({ event: { url: 'another-event' } }), HREF)).toBeNull();
    document.body.innerHTML = '<p>new layout</p>';
    expect(luma.read(document, HREF)).toBeNull();
    expect(luma.read(page(), 'https://luma.com/home')).toBeNull();
  });

  it('hashes "luma:<id>" with SHA-256, as the server expects', async () => {
    expect(await luma.hash('usr-guest0001')).toBe(createHash('sha256').update('luma:usr-guest0001').digest('hex'));
  });
});

describe('what the worker lets leave', () => {
  type Listener = (message: object, sender: { id?: string; url?: string }, reply: (value: unknown) => void) => boolean;
  let listener: Listener;
  const fetched: { url: string; body: unknown }[] = [];
  beforeAll(() => {
    const store: Record<string, unknown> = { token: 'T'.repeat(43), base: 'http://localhost:3000' };
    (globalThis as unknown as { chrome: object }).chrome = {
      runtime: { id: 'ext', getManifest: () => ({}), onMessage: { addListener: (fn: Listener) => { listener = fn; } } },
      storage: { local: { get: async () => store, set: async (more: object) => Object.assign(store, more), remove: async () => {} } },
      sidePanel: { setPanelBehavior: () => Promise.resolve() }, action: { onClicked: { addListener: () => {} } },
    };
    globalThis.fetch = vi.fn(async (url: string, init?: { body?: string }) => { fetched.push({ url, body: init?.body ? JSON.parse(init.body) : undefined }); return new Response('{"state":"ok"}'); }) as never;
    (0, eval)(readFileSync(join(__dirname, 'worker.js'), 'utf8'));
  });
  const send = (message: object, url = 'https://luma.com/xxt9r305') => new Promise(done => { if (!listener(message, { id: 'ext', url }, done)) done(false); });

  it('sends the person’s own event with only its fields, and never a guest’s name, picture or link', async () => {
    fetched.length = 0;
    await send({ kind: 'attendance', events: [{ link: HREF, title: 'Party', starts: '2026-12-12T23:00:00Z', status: 'going', guests: 41, guestNames: ['Guest 1'], avatar: 'https://x/a.png' }] });
    await send({ kind: 'guests', link: HREF, codes: ['a'.repeat(64), 'Guest 1', 'b'.repeat(64)], names: ['Guest 1'] });
    expect(fetched.map(each => each.url)).toEqual(['http://localhost:3000/api/ext/attendance', 'http://localhost:3000/api/ext/guests']);
    expect(fetched[0].body).toEqual({ events: [{ link: HREF, title: 'Party', starts: '2026-12-12T23:00:00.000Z', ends: null, place: null, host: null, status: 'going', guests: 41 }] });
    expect(fetched[1].body).toEqual({ link: HREF, codes: ['a'.repeat(64), 'b'.repeat(64)] });
  });

  it('takes these sends only from a Luma page', async () => {
    fetched.length = 0;
    expect(await send({ kind: 'attendance', events: [{ link: HREF, title: 'Party', starts: '2026-12-12T23:00:00Z', status: 'going' }] }, 'https://evil.test/page')).toBe(false);
    expect(await send({ kind: 'self', service: 'luma', h: 'c'.repeat(64) }, 'https://cornell.campusgroups.com/rsvp?id=1')).toBe(false);
    expect(fetched).toEqual([]);
  });
});
