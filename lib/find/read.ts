import ICAL from 'ical.js';
import { parseFeed } from '../campus/import';

// Reading a source's published feed into one shape (openspec loopd-find, design D2). One reader per format.

export type FindItem = {
  /** The source's own id for it. */
  id: string; title: string; about: string | null; host: string | null; place: string | null; address: string | null; lat: number | null; lon: number | null;
  startsAt: string; endsAt: string | null; allDay: boolean; cancelled: boolean; url: string | null; picture: string | null;
};

const ABOUT = 600;
const https = (value: unknown) => { const text = typeof value === 'string' ? value.trim() : ''; return /^https:\/\/\S+$/.test(text) && text.length <= 2000 && URL.canParse(text) ? text : null; };
/** A point, or null when it is missing, malformed or the 0,0 some plugins write for "no place". */
const point = (lat: unknown, lon: unknown) => { const at = [Number(lat), Number(lon)]; return at.every(Number.isFinite) && Math.abs(at[0]) <= 90 && Math.abs(at[1]) <= 180 && (at[0] || at[1]) ? { lat: at[0], lon: at[1] } : { lat: null, lon: null }; };

/** A calendar file, read in its source's time zone. The shared parser gives the event; its map point, picture and own page are read beside it. */
export function readIcs(text: string, tz: string): FindItem[] {
  const items = parseFeed(text, tz), more = new Map<string, Pick<FindItem, 'lat' | 'lon' | 'allDay' | 'url' | 'picture'>>();
  for (const part of new ICAL.Component(ICAL.parse(text)).getAllSubcomponents('vevent')) {
    const occurrence = part.getFirstPropertyValue('recurrence-id'), geo = part.getFirstPropertyValue('geo') as unknown;
    const picture = part.getAllProperties('attach').find(each => /^image\//i.test(String(each.getParameter('fmttype') ?? '')));
    more.set(`${part.getFirstPropertyValue('uid')}${occurrence ? `#${String(occurrence)}` : ''}`.slice(0, 500), {
      ...(Array.isArray(geo) ? point(geo[0], geo[1]) : point(null, null)), allDay: !!(part.getFirstPropertyValue('dtstart') as ICAL.Time | null)?.isDate,
      url: https(part.getFirstPropertyValue('url')), picture: https(picture?.getFirstValue()),
    });
  }
  return items.map(item => {
    const extra = more.get(item.id);
    return { id: item.id, title: item.title, about: item.about?.slice(0, ABOUT) ?? null, host: item.host, place: item.place, address: null, startsAt: item.startsAt, endsAt: item.endsAt, cancelled: item.cancelled,
      lat: extra?.lat ?? null, lon: extra?.lon ?? null, allDay: extra?.allDay ?? false, url: extra?.url ?? item.url, picture: extra?.picture ?? null };
  });
}

/**
 * Luma's calendar file for a city. The event's page is named only in the description, which is read for that and not
 * kept; nor is a picture. A place that is a link means Luma shows it on the event's page only.
 */
export function readLuma(text: string, tz: string): FindItem[] {
  const pages = new Map(new ICAL.Component(ICAL.parse(text)).getAllSubcomponents('vevent').map(part =>
    [String(part.getFirstPropertyValue('uid')), /https:\/\/(?:luma\.com|lu\.ma)\/[\w-]+/.exec(String(part.getFirstPropertyValue('description') ?? ''))?.[0] ?? null]));
  return readIcs(text, tz).map(item => {
    const [place, ...rest] = item.place && !/^https?:/i.test(item.place) ? item.place.split(', ') : [null];
    return { ...item, about: null, picture: null, place, address: rest.join(', ') || null, url: https(pages.get(item.id)) ?? item.url };
  });
}
