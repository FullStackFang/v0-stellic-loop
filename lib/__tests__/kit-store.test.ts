// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { openTestDb, type TestDb } from '@/test/db';
import { seedEmbaFixture } from '@/test/emba-fixture';
import { registerGroupAddress } from '@/lib/emba/groups';
import { ToolError } from '@/lib/tools/core';
import { createKit, importKit, kitStart, markPost, readKit, readPost, saveBrand, savePost } from '../kit/store';

// openspec tool-nat: a kit made from its recipe is all Draft and sends nothing; Ready is a press that can be refused;
// editing a Ready post's lines returns it to Draft; only the group's owners and organizers reach any of it.
let t: TestDb;
beforeAll(async () => { t = await openTestDb(); }); afterAll(async () => { await t?.close(); }); beforeEach(async () => { await t.reset(); });
async function fixture() {
  const f = await seedEmbaFixture(t.db);
  await t.db.query("update emba_role set role='owner' where person_id=$1", [f.organizer.personId]);
  const root = { orgId: f.orgId, loopId: f.rootId };
  await registerGroupAddress(t.db, f.organizer, { ...root, namespace: 'club', slug: 'workspace' });
  return { ...f, root };
}
const noDate = (root: { orgId: string; loopId: string }, over = {}) => ({ ...root, kind: 'nodate', title: 'Recruiting for next year', link: 'https://example.org/apply', ...over });

it('makes a kit of Draft posts from the recipe, lists it among earlier kits, and sends nothing', async () => {
  const f = await fixture(), id = await createKit(t.db, f.organizer, noDate(f.root)), kit = (await readKit(t.db, f.organizer, { ...f.root, id }))!;
  expect(kit.posts.map(post => [post.layout, post.state, post.postDay])).toEqual([['statement', 'draft', null], ['statement', 'draft', null], ['statement', 'draft', null]]);
  expect(kit.posts[0].captions.LinkedIn).toContain('https://example.org/apply');
  expect((await kitStart(t.db, f.organizer, f.root)).kits).toMatchObject([{ id, title: 'Recruiting for next year', posts: 3, room: 0, ready: 0 }]);
  expect((await t.db.query('select 1 from emba_reach_message')).rows).toEqual([]);
});

it('leaves out the posts the organizer pressed off', async () => {
  const f = await fixture(), id = await createKit(t.db, f.organizer, noDate(f.root, { off: ['how'] }));
  expect((await readKit(t.db, f.organizer, { ...f.root, id }))!.posts.map(post => post.title)).toEqual(['What it is', 'Who it is for']);
});

it('refuses Ready while a fact is missing, takes it once given, and returns an edited Ready post to Draft', async () => {
  const f = await fixture(), id = await createKit(t.db, f.organizer, noDate(f.root, { link: '' })), [post] = (await readKit(t.db, f.organizer, { ...f.root, id }))!.posts;
  expect(post.needs).toEqual(['the event link']);
  await expect(markPost(t.db, f.organizer, { ...f.root, postId: post.id, state: 'ready', fits: true })).rejects.toThrow('Needs the event link.');
  const other = await createKit(t.db, f.organizer, noDate(f.root)), [ok] = (await readKit(t.db, f.organizer, { ...f.root, id: other }))!.posts;
  await expect(markPost(t.db, f.organizer, { ...f.root, postId: ok.id, state: 'ready', fits: false })).rejects.toThrow(/runs off the card/);
  expect(await markPost(t.db, f.organizer, { ...f.root, postId: ok.id, state: 'ready', fits: true })).toBe('ready');
  // A caption alone keeps it Ready; a changed line does not.
  expect(await savePost(t.db, f.organizer, { ...f.root, postId: ok.id, lines: ok.lines, bySize: {}, captions: { ...ok.captions, WhatsApp: 'Shorter.' } })).toBe('ready');
  expect(await savePost(t.db, f.organizer, { ...f.root, postId: ok.id, lines: { ...ok.lines, title: 'NEW HEADLINE' }, bySize: {}, captions: ok.captions })).toBe('draft');
});

it('brings in a LaunchBrief campaign as it stands', async () => {
  const f = await fixture();
  const id = await importKit(t.db, f.organizer, { ...f.root, campaign: { slug: 'example', title: 'Example', cards: ['cards/a.json', 'cards/b.json'] }, cards: {
    'a.json': { slug: 'a', sizes: ['1080x1080', '1200x630', '1920x1080'], title: ['One,', 'two.'], post: { title: 'Announcement', postDate: '2027-01-15', channels: ['LinkedIn'], status: 'DRAFT' }, captions: { LinkedIn: 'A caption.' } },
    'b.json': { slug: 'b', type: 'message', eyebrow: 'Starting in', hero: '30', unit: 'minutes', post: { title: 'Holding slide', status: 'ASSET' } } } });
  const kit = (await readKit(t.db, f.organizer, { ...f.root, id }))!;
  expect(kit.kind).toBe('imported');
  expect(kit.posts.map(post => [post.layout, post.state, post.postDay, post.sizes.length, post.channels])).toEqual([['event', 'draft', '2027-01-15', 3, ['LinkedIn']], ['message', 'asset', null, 1, []]]);
  expect(kit.posts[1].lines.hero).toBe('30');
});

it('keeps the brand kit a group saves and uses defaults until then', async () => {
  const f = await fixture();
  expect((await kitStart(t.db, f.organizer, f.root)).brand).toMatchObject({ saved: false, accent: '#AC140F' });
  await saveBrand(t.db, f.organizer, { ...f.root, sub: 'at Cornell', accent: '#112233', deep: '#800902', dark: '#5E0700', amber: '#FFA53B', paper: '#FAF2E9', ink: '#18120F', voice: 'Plain', avoid: ['synergy'] });
  expect((await kitStart(t.db, f.organizer, f.root)).brand).toMatchObject({ saved: true, accent: '#112233', sub: 'at Cornell', avoid: ['synergy'] });
});

it('is closed to members: they cannot make, read, edit or draw a kit', async () => {
  const f = await fixture(), id = await createKit(t.db, f.organizer, noDate(f.root)), [post] = (await readKit(t.db, f.organizer, { ...f.root, id }))!.posts;
  await expect(createKit(t.db, f.memberA, noDate(f.root))).rejects.toThrow(ToolError);
  await expect(readKit(t.db, f.memberA, { ...f.root, id })).rejects.toThrow(ToolError);
  await expect(savePost(t.db, f.memberA, { ...f.root, postId: post.id, lines: {}, bySize: {}, captions: {} })).rejects.toThrow(ToolError);
  expect(await readPost(t.db, f.memberA, post.id)).toBeNull();
  expect((await readPost(t.db, f.organizer, post.id))!.post.id).toBe(post.id);
});
