import { expect, it } from 'vitest';
import { dateOf, pick, readLive, readSmalls, regulars, type Tonight } from '../find/tonight';

// Spec: openspec/changes/loopd-find/specs/find-tonight.
const card = (title: string, room: string, day: string, times: string, img = 'https://pics.test/a.jpg') => `<article class="event-display-today-and-tomorrow item "><a href="/events/1-a/"><img src="${img}"/></a><div class="title5 venue">Live at ${room}</div>
  <p class="event-info-title">${title}</p><div class="title5 sets">${day}</div><div class="title5 sets">${times}</div></article>`;
const noon = new Date('2026-12-24T17:00:00Z');
const thing = (title: string, kind: string, at: string, picture: string | null = 'https://pics.test/a.jpg'): Tonight => ({ title, kind, place: 'Here', at: [at], price: null, url: `https://x.test/${title}`, picture, spot: null });

it('reads the sets of each Smalls room, and only the start of a jam', () => {
  const [trio, jam] = readSmalls(card('Tom &amp; Friends', 'Mezzrow', 'Thu Dec 24', 'Sets at 6:00 PM &amp; 7:30 PM') + card('Jam', 'Smalls', 'Thu Dec 24', 'From 11:55 PM - 4:00 AM', 'https://pics.test/JC_Default_Pic.jpeg'), noon);
  expect(trio).toMatchObject({ title: 'Tom & Friends', place: 'Mezzrow, 163 West 10th St', at: ['2026-12-24T23:00:00.000Z', '2026-12-25T00:30:00.000Z'], url: 'https://www.smallslive.com/events/1-a/' });
  expect(jam).toMatchObject({ at: ['2026-12-25T04:55:00.000Z'], picture: null });
});
it('leaves out a card it cannot read', () => {
  expect(readSmalls(card('A', 'Elsewhere', 'Thu Dec 24', 'Sets at 6:00 PM') + card('B', 'Smalls', 'Thu Dec 24', 'TBA') + card('C', 'Smalls', 'Thu Jan 28', 'Sets at 6:00 PM'), noon)).toEqual([]);
});
it('on Christmas Eve offers tonight’s events, three of different kinds first', () => {
  const items = pick('tonight', [], noon);
  expect(items.map(item => item.title)).toContain('Carols under the Arch');
  expect(new Set(items.slice(0, 3).map(item => item.kind)).size).toBe(3);
  expect(items.flatMap(item => item.at).every(at => at > noon.toISOString() && at < '2026-12-25T09:00')).toBe(true);
});
it('drops a start that has passed, and the event with its last one', () => {
  const late = pick('tonight', [], new Date('2026-12-25T00:30:00Z')), botti = late.find(item => item.title === 'Chris Botti');
  expect(late.map(item => item.title)).not.toContain('Carols under the Arch');
  expect(botti?.at).toEqual(['2026-12-25T02:30:00.000Z']);
});
it('is still tonight at 1 am, and keeps a live event with no picture for later', () => {
  expect(dateOf('tonight', new Date('2026-12-25T06:00:00Z'))).toBe('2026-12-24');
  const items = pick('tomorrow', [thing('Plain', 'Event', '2026-12-26T00:00:00Z', null), thing('Pictured', 'Film', '2026-12-26T00:00:00Z')], noon).map(item => item.title);
  expect(items.indexOf('Pictured')).toBeLessThan(items.indexOf('Plain'));
});
it('offers regular places on an ordinary day but not on a holiday', () => {
  expect(regulars('2027-01-13').length).toBeGreaterThan(5);
  expect(regulars('2026-12-25').every(item => item.title !== 'Village Vanguard')).toBe(true);
  expect(regulars('2027-02-01')).toEqual([]);
});
it('shows each show’s own times for a date, a museum until two hours before it shuts, and two sets as one night out', () => {
  const saturday = regulars('2026-12-26'), named = (title: string) => saturday.filter(item => item.title === title);
  expect(named('Hamilton')).toMatchObject([{ at: ['2026-12-26T18:00:00.000Z', '2026-12-27T00:00:00.000Z'] }]);
  expect(named('Whitney Museum')).toMatchObject([{ at: ['2026-12-26T21:00:00.000Z'], label: 'until 6pm' }]);
  expect(named('Village Vanguard')).toMatchObject([{ at: ['2026-12-27T01:00:00.000Z', '2026-12-27T03:00:00.000Z'] }]);
  expect(regulars('2027-01-05').map(item => item.title)).not.toContain('Hamilton');
});
it('shows what it can when a site fails', async () => {
  const fetch = (async (url: string) => url.includes('smallslive') ? new Response(card('Trio', 'Smalls', 'Thu Dec 24', 'Sets at 6:00 PM')) : new Response('', { status: 500 })) as typeof globalThis.fetch;
  expect((await readLive(noon, { fetch, lookup: async () => ['93.184.216.34'] })).map(item => item.title)).toEqual(['Trio']);
});
