// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openTestDb, type TestDb } from '@/test/db';
import { addSource, findSources, readSources, setSourceOn, type SourceInput } from '@/lib/find/sources';

// Spec: openspec/changes/loopd-find/specs/find-sources (sources, reading a source, what is kept).
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); }); afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.db.query('truncate find_source, find_event cascade'); });
afterEach(() => { vi.unstubAllEnvs(); });

const LES = readFileSync(join(process.cwd(), 'lib/find/__fixtures__/les.ics'), 'utf8');
const NOW = new Date('2026-12-22T15:00:00Z'), LATER = new Date('2026-12-23T15:00:00Z');
const les: SourceInput = { name: 'LES Ecology Center', kind: 'ics', url: 'https://www.lesecologycenter.org/?post_type=tribe_events&ical=1', audience: 'public', tier: 'organization', borough: 'Manhattan' };
const lookup = async () => ['93.184.216.34'];
/** The outside world: one answer for every address, and what it was asked with. */
const site = (body: string, status = 200) => { const asked: { url: string; agent: string }[] = []; return { asked, lookup, fetch: (async (url: string, init: RequestInit) => { asked.push({ url, agent: (init.headers as Record<string, string>)['user-agent'] }); return new Response(body, { status }); }) as unknown as typeof fetch }; };
type Row = { title: string; startsAt: string; endsAt: string | null; allDay: boolean; place: string | null; lat: number | null; lon: number | null; picture: string | null; host: string | null; url: string | null; cancelled: string | null; firstSeen: string; lastSeen: string };
const events = async () => (await t.db.query<Row>(`select title,starts_at as "startsAt",ends_at as "endsAt",all_day as "allDay",place,lat,lon,picture_url as picture,host_name as host,url,cancelled_at as cancelled,first_seen_at as "firstSeen",last_seen_at as "lastSeen" from find_event order by starts_at`)).rows;

describe('adding a source', () => {
  it('keeps what it is, who it is for and where it is, and starts on', async () => {
    await addSource(t.db, les);
    expect(await findSources(t.db, NOW)).toMatchObject([{ name: 'LES Ecology Center', kind: 'ics', audience: 'public', tier: 'organization', borough: 'Manhattan', on: true, lastReadAt: null, upcoming: 0 }]);
  });
  it('takes a webcal address as the https one, and refuses anything else', async () => {
    await addSource(t.db, { ...les, url: 'webcal://example.org/a.ics' });
    expect((await findSources(t.db, NOW))[0].url).toBe('https://example.org/a.ics');
    for (const bad of [{ url: 'http://example.org/a.ics' }, { url: 'no' }, { name: ' ' }, { kind: 'pages' }, { borough: 'Hoboken' }, { audience: 'Not A School' }]) await expect(addSource(t.db, { ...les, url: 'https://example.org/b.ics', ...bad } as SourceInput)).rejects.toThrow();
  });
  it('refuses the same address twice', async () => {
    await addSource(t.db, les);
    await expect(addSource(t.db, les)).rejects.toThrow('already');
  });
});

describe('reading a source', () => {
  it('stores the events of the next 60 days, in UTC, with picture, place and link', async () => {
    await addSource(t.db, les);
    expect(await readSources(t.db, { now: NOW, ...site(LES) })).toEqual({ sources: 1, failed: 0 });
    const all = await events();
    expect(all.map(each => each.title)).toEqual(['Street Tree Care', 'Union Square Compost Drop-Off', 'Mulchfest']);
    expect(all[0]).toMatchObject({ startsAt: '2026-12-26T15:00:00.000Z', endsAt: '2026-12-26T17:00:00.000Z', allDay: false, lat: 40.7112, lon: -73.9775, picture: 'https://www.lesecologycenter.org/wp-content/uploads/trees.jpg', host: 'LES Ecology Center', url: 'https://www.lesecologycenter.org/calendar/street-tree-care/2026-12-26/', cancelled: null });
    expect(all[0].place).toContain('East River Park');
    expect(all[1]).toMatchObject({ lat: null, lon: null, picture: null });
    expect(all[2]).toMatchObject({ allDay: true });
    expect(all[2].cancelled).not.toBeNull();
    expect((await findSources(t.db, NOW))[0]).toMatchObject({ lastOk: true, lastReadAt: NOW.toISOString(), upcoming: 2, pictures: 1 });
  });
  it('a later read updates the same event and keeps when it was first seen', async () => {
    await addSource(t.db, les);
    await readSources(t.db, { now: NOW, ...site(LES) });
    await readSources(t.db, { now: LATER, ...site(LES.replace('20261226T100000', '20261226T110000')) });
    const all = await events();
    expect(all).toHaveLength(3);
    expect(all[0]).toMatchObject({ startsAt: '2026-12-26T16:00:00.000Z', firstSeen: NOW.toISOString(), lastSeen: LATER.toISOString() });
  });
  it.each([['an error', '', 500], ['a page that is not a calendar', '<html>', 200]])('%s is recorded and the earlier events stay', async (_, body, status) => {
    await addSource(t.db, les);
    await readSources(t.db, { now: NOW, ...site(LES) });
    expect(await readSources(t.db, { now: LATER, ...site(body, status) })).toEqual({ sources: 1, failed: 1 });
    expect(await events()).toHaveLength(3);
    const [source] = await findSources(t.db, LATER);
    expect(source).toMatchObject({ lastOk: false, lastReadAt: LATER.toISOString(), upcoming: 2 });
    expect(source.lastResult).toBeTruthy();
  });
  it('one that fails does not stop the next', async () => {
    await addSource(t.db, { ...les, url: 'https://broken.example.org/a.ics' });
    await addSource(t.db, les);
    const good = site(LES), fetcher = ((url: string, init: RequestInit) => url.includes('broken') ? Promise.reject(new Error('down')) : good.fetch(url, init)) as typeof fetch;
    expect(await readSources(t.db, { now: NOW, lookup, fetch: fetcher })).toEqual({ sources: 2, failed: 1 });
    expect(await events()).toHaveLength(3);
  });
  it('one that is off is not read', async () => {
    const { id } = await addSource(t.db, les), world = site(LES);
    await setSourceOn(t.db, id, false);
    expect(await readSources(t.db, { now: NOW, ...world })).toEqual({ sources: 0, failed: 0 });
    expect(world.asked).toEqual([]);
  });
  it('says it is Loopd, with the contact address when there is one', async () => {
    await addSource(t.db, les);
    const plain = site(LES); await readSources(t.db, { now: NOW, ...plain });
    expect(plain.asked[0].agent).toMatch(/Loopd/); expect(plain.asked[0].agent).not.toMatch(/@/);
    vi.stubEnv('CONTACT_EMAIL', 'hello@example.org');
    const named = site(LES); await readSources(t.db, { now: LATER, ...named });
    expect(named.asked[0].agent).toContain('hello@example.org');
  });
});
