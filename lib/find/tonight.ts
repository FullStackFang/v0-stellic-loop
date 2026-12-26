import { localParts, zoned } from '../campus/time';
import { guardedFetch, type GuardDeps } from '../guarded-fetch';
import { CITIES, lumaFeed } from './cities';
import dated from './data/dated.json';
import regular from './data/date-nights.json';
import spots from './data/spots.json';
import { spread, type Spot } from './interview';
import { readLuma } from './read';

// What is on tonight and tomorrow in New York (openspec loopd-find, spec find-tonight). Two pages are read live: Luma's
// city feed, and the schedule Smalls, Mezzrow and Jazzcultural share. The rest is checked by hand and kept in ./data.
// Nothing is stored, so it needs no migration.

const TZ = CITIES['new-york'].tz, DAY = 86400000;
/** `at`: every start, as instants, soonest first. */
export type Tonight = { title: string; kind: string; place: string; at: string[]; price: string | null; url: string; picture: string | null; /** Where it is, when known. */ spot: Spot | null; /** Said in place of the times, for somewhere open rather than starting. */ label?: string };
export type Day = 'tonight' | 'tomorrow';

/** The local date of a tab. A night runs until 4 am, so at 1 am it is still tonight. */
export const dateOf = (day: Day, now: Date) => localParts(TZ, new Date(now.getTime() - 4 * 3600000 + (day === 'tomorrow' ? DAY : 0))).date;
const at = (date: string, hour: number, minute: number) => zoned(TZ, `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`).toISOString();

/** The map point of a place we know by name (OpenStreetMap). */
const spotOf = (place: string) => (Object.entries(spots).find(([name]) => place.startsWith(name))?.[1] ?? null) as Spot | null;

const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const ROOMS: Record<string, string> = { Smalls: 'Smalls, 183 West 10th St', Mezzrow: 'Mezzrow, 163 West 10th St', Jazzcultural: 'Jazzcultural, 349 West 46th St' };
/** The front page of smallslive.com, which shows the sets of today and tomorrow. */
export function readSmalls(html: string, now: Date): Tonight[] {
  const dates = new Map([-1, 0, 1, 2].map(ahead => {
    const date = localParts(TZ, new Date(now.getTime() + ahead * DAY)).date;
    return [new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(new Date(date)), date];
  }));
  return html.split('<article class="event-display-today-and-tomorrow').slice(1).flatMap(part => {
    const card = part.split('</article>')[0], url = /href="(\/events\/[\w-]+\/)"/.exec(card)?.[1], title = /event-info-title">([\s\S]*?)<\/p>/.exec(card)?.[1], room = /Live at (\w+)</.exec(card)?.[1];
    const words = text(card), date = dates.get(/(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\w{3} \d{1,2})/.exec(words)?.[1] ?? '');
    const said = /(Sets at|From) ([\d:APM &-]+)/.exec(words), times = [...(said?.[2] ?? '').matchAll(/(\d{1,2}):(\d\d) ([AP])M/g)].slice(0, said?.[1] === 'From' ? 1 : undefined);
    if (!url || !title || !room || !ROOMS[room] || !date || !times.length) return [];
    const picture = /<img src="(https:\/\/[^"]+)"/.exec(card)?.[1] ?? null;
    return [{ title: text(title), kind: 'Jazz', place: ROOMS[room], spot: spotOf(room), price: null, url: `https://www.smallslive.com${url}`, picture: picture?.includes('Default_Pic') ? null : picture,
      at: times.map(([, hour, minute, half]) => at(date, Number(hour) % 12 + (half === 'P' ? 12 : 0), Number(minute))) }];
  });
}

/** The places checked by hand that are on for a date. A place whose day its site did not state says so. */
export function regulars(date: string): Tonight[] {
  const weekday = new Date(date).getUTCDay();
  if (date > regular.until) return [];
  type When = { days?: number[]; date?: string; time: string; what?: string; url?: string; sure?: boolean };
  type Place = { name: string; kind: string; address: string; url: string; picture?: string; from?: string; to?: string; closed?: string[][]; when: When[] };
  return (regular.places as Place[]).flatMap(place => {
    if ((place.from && date < place.from) || (place.to && date > place.to) || place.closed?.some(([from, to]) => date >= from && date <= to)) return [];
    const on = place.when.filter(when => when.date ? when.date === date : !regular.holidays.includes(date) && when.days?.includes(weekday));
    const items = on.flatMap((when): Tonight[] => {
      const clock = (hour: string, minute: string) => at(date, Number(hour) % 12 + 12, Number(minute));
      const said = /^(?:about |from )?(\d{1,2}):(\d\d)(?: or (\d{1,2}):(\d\d))? pm/.exec(when.time), until = /(?:until|to) (\d{1,2}):(\d\d) pm/.exec(when.time), films = /^films/.test(when.time);
      // Somewhere open is worth setting out for until two hours before it shuts; a cinema, until nine.
      const starts = said ? [clock(said[1], said[2]), ...(said[3] ? [clock(said[3], said[4])] : [])] : until ? [new Date(Date.parse(clock(until[1], until[2])) - 2 * 3600000).toISOString()] : films ? [clock('9', '00')] : [];
      if (!starts.length) return [];
      return [{ title: when.what ?? place.name, kind: place.kind, place: when.what ? `${place.name}, ${place.address}` : place.address, spot: spotOf(place.name), at: starts, price: when.sure === false ? 'Check the day first' : /\$\d+/.exec(when.time)?.[0] ?? (/free/.test(when.time) ? 'Free' : null), url: when.url ?? place.url, picture: place.picture ?? null,
        ...(said ? {} : until ? { label: `until ${Number(until[1])}${until[2] === '00' ? '' : `:${until[2]}`}pm` } : { label: 'films all evening' }) }];
    });
    // Two sets a night at one place are one thing to go to.
    return items.reduce<Tonight[]>((kept, item) => {
      const same = kept.find(each => each.title === item.title && !each.label && !item.label);
      if (same) { same.at = [...new Set([...same.at, ...item.at])].sort(); same.price ??= item.price; } else kept.push(item);
      return kept;
    }, []);
  });
}

const SITES = [
  { name: 'Smalls', url: 'https://www.smallslive.com/', accept: 'text/html', read: readSmalls },
  { name: 'Luma', url: lumaFeed('new-york'), accept: 'text/calendar', read: (ics: string): Tonight[] => readLuma(ics, TZ).filter(item => !item.cancelled && !item.allDay && item.url).map(item => ({ title: item.title, kind: 'Event', place: item.place ?? 'Place on its page', spot: item.lat !== null && item.lon !== null ? [item.lat, item.lon] : null, at: [item.startsAt], price: null, url: item.url!, picture: null })) },
];
/** The sites read live. One that fails is left out and logged, and the others still show. */
export async function readLive(now = new Date(), deps: GuardDeps = {}): Promise<Tonight[]> {
  return (await Promise.all(SITES.map(async site => {
    try {
      const got = await guardedFetch(site.url, { mode: 'feed' }, { ...deps, accept: site.accept, agent: 'Mozilla/5.0 (compatible; LoopdFind/1.0)' });
      if (got.ok) return site.read(got.text, now);
      console.error('find tonight', site.name, got.reason);
    } catch (error) { console.error('find tonight', site.name, error); }
    return [];
  }))).flat();
}

/** Everything still to start on a day, in the order it is offered: three at a time, no two of a kind together while there is a choice, those with a picture first. */
export function pick(day: Day, live: Tonight[], now: Date): Tonight[] {
  const date = dateOf(day, now), from = Math.max(now.getTime(), zoned(TZ, `${date}T04:00`).getTime()), until = zoned(TZ, `${date}T04:00`).getTime() + DAY;
  const byHand = dated.map(item => ({ ...item, spot: spotOf(item.place), at: item.at.map(local => zoned(TZ, local).toISOString()) }));
  return spread([...byHand, ...live, ...regulars(date)].map(item => ({ ...item, at: item.at.filter(start => Date.parse(start) > from && Date.parse(start) < until) })).filter(item => item.at.length));
}
