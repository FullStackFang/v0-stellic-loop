import 'server-only';
import type { Db, Q } from '../db';
import { there } from './there';

// Event pictures (extension 0.3.0, supabase/migrations/20261204220000_event_photos.sql). A Luma, Posh or Eventbrite
// event's picture is read from its page's og:image when its feed is read. CampusGroups publishes no picture in its feed
// and draws its pages in the browser, so a CampusGroups event gets one only from the extension, from a logged-in
// student's page, for an event open to everyone (lib/campus/ext-panel.ts, "place").

export const photoReady = (q: Q) => there(q, 'campus_photo', "select exists(select 1 from information_schema.columns where table_name='campus_listing' and column_name='photo_url') as ok");

const MOST_URL = 1000, MOST_PAGE = 2_000_000, PER_READ = 25;
/** Event pages Loopd reads a picture from: the sites whose pages carry one in their markup. */
const READ_FROM = /^(?:www\.)?(?:lu\.ma|luma\.com|posh\.vip|eventbrite\.com)$/i;

/** An https address of at most a thousand characters, or null. */
function httpsUrl(value: unknown): URL | null {
  if (typeof value !== 'string' || !value.trim() || value.length > MOST_URL) return null;
  try { const url = new URL(value.trim()); return url.protocol === 'https:' ? url : null; } catch { return null; }
}

/** The page's og:image (or twitter:image), made absolute against the page; null when it has none that is https. */
export function ogImage(html: string, page: string): string | null {
  for (const tag of html.slice(0, MOST_PAGE).match(/<meta\b[^>]*>/gi) ?? []) {
    const name = /\b(?:property|name)\s*=\s*["']?(og:image(?::secure_url|:url)?|twitter:image)["'\s>]/i.exec(tag);
    const content = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (!name || !content) continue;
    const raw = (content[1] ?? content[2] ?? '').replace(/&amp;/g, '&');
    let url: URL | null = null;
    try { url = httpsUrl(new URL(raw, page).href); } catch { url = null; }
    if (url) return url.href;
  }
  return null;
}

/** A picture sent from a CampusGroups page: https, served by campusgroups.com, or null. */
export function campusGroupsPhoto(value: unknown): string | null {
  const url = httpsUrl(value);
  return url && /(^|\.)campusgroups\.com$/i.test(url.hostname) ? url.href : null;
}

export type PageFetcher = (url: string) => Promise<string>;
async function download(url: string): Promise<string> {
  const response = await fetch(url, { headers: { accept: 'text/html' }, signal: AbortSignal.timeout(8000), cache: 'no-store', redirect: 'follow' });
  if (!response.ok) throw new Error(`The page answered ${response.status}`);
  return (await response.text()).slice(0, MOST_PAGE);
}

/**
 * Reads the pictures of a feed's events Loopd has not looked at yet, at most 25 a read, from the sites that carry one.
 * A page with no picture, or that fails, is not asked again; a CampusGroups event is never fetched here.
 */
export async function readFeedPhotos(db: Db, feedId: string, now: Date, fetchPage: PageFetcher = download): Promise<number> {
  if (!await photoReady(db)) return 0;
  const { rows } = await db.query<{ id: string; url: string }>(`select id,source_url as url from campus_listing
    where feed_id=$1 and photo_at is null and source_url is not null and coalesce(ends_at,starts_at)>=$2::timestamptz order by starts_at limit 200`, [feedId, now.toISOString()]);
  let found = 0, asked = 0;
  for (const row of rows) {
    const page = httpsUrl(row.url);
    if (!page || !READ_FROM.test(page.hostname)) continue;
    if (asked++ >= PER_READ) break;
    const photo = await fetchPage(page.href).then(html => ogImage(html, page.href), () => null);
    if (photo) found++;
    await db.query('update campus_listing set photo_url=coalesce($2,photo_url),photo_at=$3 where id=$1', [row.id, photo, now.toISOString()]);
  }
  return found;
}

/** A CampusGroups event's picture from the extension: taken once, when the event has none yet. */
export async function seePhoto(q: Q, listingId: string, value: unknown, now: Date): Promise<boolean> {
  const photo = campusGroupsPhoto(value);
  if (!photo || !await photoReady(q)) return false;
  const { rows } = await q.query('update campus_listing set photo_url=$2,photo_at=$3 where id=$1 and photo_url is null returning id', [listingId, photo, now.toISOString()]);
  return rows.length > 0;
}
