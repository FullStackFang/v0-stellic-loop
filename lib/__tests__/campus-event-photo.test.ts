// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePerson, openTestDb, type TestDb } from '@/test/db';
import { campusGroupsPhoto, ogImage, readFeedPhotos, seePhoto } from '@/lib/campus/event-photo';
import { roomListing } from '@/lib/campus/ext';
import { weekFor } from '@/lib/campus/ext-panel';
import { findCampus } from '@/lib/campus/listings';

// Event pictures for the extension's side panel (extension 0.3.0, supabase/migrations/20261204220000_event_photos.sql).
vi.mock('server-only', () => ({}));
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); });
afterAll(async () => { await t?.close(); });
beforeEach(async () => { await t.reset(); await t.db.query('delete from campus_feed'); });

const NOW = new Date('2026-11-17T17:00:00Z');
let item = 0;
async function feedWith(pages: string[]) {
  const cornell = (await findCampus(t.db, 'cornell'))!;
  const { rows: [feed] } = await t.db.query<{ id: string }>("insert into campus_feed(campus_id,source,url) values($1,'Luma',$2) returning id", [cornell.id, `https://feeds.test/${++item}.ics`]);
  const ids: string[] = [];
  for (const page of pages) {
    const { rows: [row] } = await t.db.query<{ id: string }>(`insert into campus_listing(campus_id,origin,feed_id,feed_item_id,title,starts_at,source_url) values($1,'feed',$2,$3,'An event',$4,$5) returning id`,
      [cornell.id, feed.id, `i${++item}`, new Date(NOW.getTime() + 86400000).toISOString(), page]);
    await t.db.query("insert into campus_listing_reading(listing_id,text_hash,tags,open,open_conf,model) values($1,repeat('0',64),'{}',true,1,'test')", [row.id]);
    ids.push(row.id);
  }
  return { cornell, feed: feed.id, ids };
}
const photoOf = async (id: string) => (await t.db.query<{ photo: string | null; at: string | null }>('select photo_url as photo,photo_at as at from campus_listing where id=$1', [id])).rows[0];

describe('a picture from an event page', () => {
  it('reads og:image, either attribute order, made absolute; never http', () => {
    expect(ogImage('<head><meta property="og:image" content="https://images.lumacdn.com/a.jpg"></head>', 'https://lu.ma/x')).toBe('https://images.lumacdn.com/a.jpg');
    expect(ogImage('<meta content=\'/cover.png?a=1&amp;b=2\' property=\'og:image\'>', 'https://posh.vip/e/x')).toBe('https://posh.vip/cover.png?a=1&b=2');
    expect(ogImage('<meta name="twitter:image" content="https://img.evbuc.com/b.jpg">', 'https://eventbrite.com/e/x')).toBe('https://img.evbuc.com/b.jpg');
    expect(ogImage('<meta property="og:image" content="http://insecure.test/a.jpg">', 'https://lu.ma/x')).toBeNull();
    expect(ogImage('<meta property="og:title" content="No picture">', 'https://lu.ma/x')).toBeNull();
  });
  it('a CampusGroups picture is taken only from campusgroups.com over https', () => {
    expect(campusGroupsPhoto('https://static-prod-us-east-1.campusgroups.com/upload/cornell/2026/banner.jpg')).toBe('https://static-prod-us-east-1.campusgroups.com/upload/cornell/2026/banner.jpg');
    expect(campusGroupsPhoto('https://campusgroups.com.evil.test/a.jpg')).toBeNull();
    expect(campusGroupsPhoto('http://cornell.campusgroups.com/a.jpg')).toBeNull();
    expect(campusGroupsPhoto('javascript:alert(1)')).toBeNull();
    expect(campusGroupsPhoto(`https://cornell.campusgroups.com/${'a'.repeat(1001)}`)).toBeNull();
  });
});

describe('pictures of a feed’s events', () => {
  it('fetches Luma, Posh and Eventbrite pages once each, never CampusGroups, and shows the picture in the week', async () => {
    const { ids: [luma, posh, cg] } = await feedWith(['https://lu.ma/demo-night', 'https://posh.vip/e/rooftop', 'https://cornell.campusgroups.com/rsvp?id=77']);
    const asked: string[] = [];
    const page = async (url: string) => { asked.push(url); return url.includes('lu.ma') ? '<meta property="og:image" content="https://images.lumacdn.com/demo.jpg">' : '<title>none</title>'; };
    const { rows: [{ feed }] } = await t.db.query<{ feed: string }>('select feed_id as feed from campus_listing where id=$1', [luma]);
    expect(await readFeedPhotos(t.db, feed, NOW, page)).toBe(1);
    expect(asked.sort()).toEqual(['https://lu.ma/demo-night', 'https://posh.vip/e/rooftop']);
    expect((await photoOf(luma)).photo).toBe('https://images.lumacdn.com/demo.jpg');
    // A page with no picture is marked looked at, so the next hour does not fetch it again.
    expect(await photoOf(posh)).toMatchObject({ photo: null });
    expect((await photoOf(posh)).at).not.toBeNull();
    expect(await photoOf(cg)).toEqual({ photo: null, at: null });
    asked.length = 0;
    await readFeedPhotos(t.db, feed, NOW, page);
    expect(asked).toEqual([]);

    const { id: me } = await makePerson(t.db, 'Mo');
    await t.db.query("insert into campus_person(person_id,campus_id) values($1,(select id from campus where slug='cornell'))", [me]);
    const got = await weekFor(t.db, me, NOW, { base: 'https://loop.test', photos: async () => ({}) });
    if (got.state !== 'week') throw new Error('no week');
    expect(got.events.find(each => each.id === luma)?.photo).toBe('https://images.lumacdn.com/demo.jpg');
    expect(got.events.find(each => each.id === cg)?.photo).toBeNull();
  });
});

describe('a CampusGroups picture from the extension', () => {
  it('an open event with no picture asks for one, takes the first, and keeps it', async () => {
    const page = 'https://cornell.campusgroups.com/rsvp?id=88', { ids: [cg] } = await feedWith([page]);
    const { id: me } = await makePerson(t.db, 'Ana');
    await t.db.query("insert into campus_person(person_id,campus_id) values($1,(select id from campus where slug='cornell'))", [me]);
    expect(await roomListing(t.db, me, page, NOW)).toMatchObject({ id: cg, photo: true });
    expect(await seePhoto(t.db, cg, 'https://evil.test/a.jpg', NOW)).toBe(false);
    expect(await seePhoto(t.db, cg, 'https://cornell.campusgroups.com/upload/a.jpg', NOW)).toBe(true);
    expect(await seePhoto(t.db, cg, 'https://cornell.campusgroups.com/upload/b.jpg', NOW)).toBe(false);
    expect((await photoOf(cg)).photo).toBe('https://cornell.campusgroups.com/upload/a.jpg');
    expect(await roomListing(t.db, me, page, NOW)).toMatchObject({ id: cg, photo: false });
  });
});
