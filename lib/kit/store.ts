import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import { there } from '../campus/there';
import type { Principal } from '../emba/access';
import { groupPictures } from '../emba/group-picture';
import { runsGroup, scopeSchema, ToolError, type Scope } from '../tools/core';
import { appUrl } from '../url';
import { DEFAULT_COLOURS, type Brand } from '@/components/kit/card';
import { HYPE, isSize, LAYOUTS, refusedReady, sizesFor, type Layout, type Lines, type Post, type SizeKey, type State } from './kit';
import { importCampaign } from './launchbrief';
import { KINDS, recipe, type Draft, type Facts, type Kind } from './recipes';

// The Campaign kit's reads and writes (openspec tool-nat). Owners and organizers only, through their own sign-in:
// every function checks with runsGroup before it reads or writes. Nothing here sends or posts anything.

/** Whether the Campaign kit migration (20261226100000) has been run. Until it has, the tool says Soon. */
export const kitReady = (q: Q) => there(q, 'emba_team_campaign', "select to_regclass('emba_team_campaign') is not null and to_regclass('emba_team_campaign_post') is not null and to_regclass('emba_team_brand_kit') is not null as ok");

export type BrandKit = Omit<Brand, 'logo'> & { /** The group's picture token, or null. */ picture: string | null; voice: string; avoid: string[]; /** False until the organizer has saved one. */ saved: boolean };
/** The group's brand kit: its own when saved, else its name, its picture and the default colours. */
export async function brandKit(q: Q, scope: Scope): Promise<BrandKit> {
  const { rows: [row] } = await q.query<{ name: string; sub: string | null; accent: string | null; deep: string; dark: string; amber: string; paper: string; ink: string; voice: string; avoid: string[] }>(
    `select coalesce(l.name,o.name) as name,b.sub,b.accent,b.deep,b.dark,b.amber,b.paper,b.ink,b.voice,b.avoid from emba_loop l join emba_organization o on o.id=l.org_id
     left join emba_team_brand_kit b on b.org_id=l.org_id and b.loop_id=l.id where l.org_id=$1 and l.id=$2`, [scope.orgId, scope.loopId]);
  if (!row) throw new ToolError('That group is not here.');
  const picture = (await groupPictures(q, [scope.loopId])).get(scope.loopId) ?? null;
  return row.accent ? { name: row.name, sub: row.sub ?? '', accent: row.accent, deep: row.deep, dark: row.dark, amber: row.amber, paper: row.paper, ink: row.ink, voice: row.voice, avoid: row.avoid.length ? row.avoid : HYPE, picture, saved: true }
    : { name: row.name, sub: '', ...DEFAULT_COLOURS, voice: 'Plain, confident, no hype', avoid: HYPE, picture, saved: false };
}

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const brandSchema = scopeSchema.extend({ sub: z.string().trim().max(60), accent: hex, deep: hex, dark: hex, amber: hex, paper: hex, ink: hex, voice: z.string().trim().max(200), avoid: z.array(z.string().trim().min(1).max(40)).max(40) });
export async function saveBrand(db: Db, principal: Principal, input: unknown): Promise<void> {
  const data = brandSchema.parse(input);
  await runsGroup(db, principal, data);
  await db.query(`insert into emba_team_brand_kit(org_id,loop_id,sub,accent,deep,dark,amber,paper,ink,voice,avoid,updated_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    on conflict(org_id,loop_id) do update set sub=excluded.sub,accent=excluded.accent,deep=excluded.deep,dark=excluded.dark,amber=excluded.amber,paper=excluded.paper,ink=excluded.ink,voice=excluded.voice,avoid=excluded.avoid,updated_by=excluded.updated_by,updated_at=clock_timestamp()`,
    [data.orgId, data.loopId, data.sub, data.accent, data.deep, data.dark, data.amber, data.paper, data.ink, data.voice, data.avoid, principal.personId]);
}

export type EventChoice = { id: string; title: string; month: string; dayOfMonth: string; line: string };
type EventRow = { id: string; title: string; startsAt: string; place: string | null; token: string | null; timezone: string };
const EVENTS = `select e.id,e.name as title,e.starts_at as "startsAt",e.place,e.share_token as token,
    coalesce((select s.timezone from emba_team_state s where s.org_id=e.org_id and s.loop_id=e.loop_id),'UTC') as timezone
  from emba_team_event e where e.org_id=$1 and e.loop_id=$2 and e.state in ('fixed','planned') and e.archived_at is null and e.starts_at>clock_timestamp()`;
const local = (row: EventRow, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: row.timezone, ...options }).format(new Date(row.startsAt));
/** What the code knows of an event: its local day and start, its place and its public link. */
function eventFacts(row: EventRow, group: string): Facts {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: row.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(row.startsAt));
  const zone = new Intl.DateTimeFormat('en-US', { timeZone: row.timezone, timeZoneName: 'shortGeneric' }).formatToParts(new Date(row.startsAt)).find(part => part.type === 'timeZoneName')?.value ?? null;
  return { group, title: row.title, day, time: local(row, { hour: 'numeric', minute: '2-digit' }), zone, place: row.place, link: row.token ? appUrl(`/e/${row.token}`) : null, speaker: null, feedback: null };
}

export type KitRow = { id: string; title: string; kind: string; posts: number; room: number; ready: number; posted: number; createdAt: string };
/** The job's first screen: the group's coming events and its earlier kits, newest first. */
export async function kitStart(db: Db, principal: Principal, input: unknown): Promise<{ events: EventChoice[]; kits: KitRow[]; brand: BrandKit }> {
  const scope = scopeSchema.parse(input);
  await runsGroup(db, principal, scope);
  const [events, kits, brand] = await Promise.all([
    db.query<EventRow>(`${EVENTS} order by e.starts_at,e.slug limit 8`, [scope.orgId, scope.loopId]),
    db.query<KitRow>(`select c.id,c.title,c.kind,count(p.id) filter(where p.state<>'asset')::int as posts,count(p.id) filter(where p.state='asset')::int as room,
        count(p.id) filter(where p.state in ('ready','posted'))::int as ready,count(p.id) filter(where p.state='posted')::int as posted,c.created_at as "createdAt"
      from emba_team_campaign c left join emba_team_campaign_post p on p.campaign_id=c.id where c.org_id=$1 and c.loop_id=$2 and c.archived_at is null group by c.id order by c.created_at desc limit 12`, [scope.orgId, scope.loopId]),
    brandKit(db, scope)]);
  return { brand, kits: kits.rows, events: events.rows.map(row => ({ id: row.id, title: row.title, month: local(row, { month: 'short' }), dayOfMonth: local(row, { day: 'numeric' }),
    line: [`${local(row, { weekday: 'short' })} ${local(row, { hour: 'numeric', minute: '2-digit' })}`, row.place ?? 'Online'].join(' · ') })) };
}

const link = z.union([z.literal(''), z.url().max(500).refine(value => /^https:\/\//.test(value), 'https only')]);
const startSchema = scopeSchema.extend({ kind: z.enum(Object.keys(KINDS) as [Kind, ...Kind[]]), eventId: z.uuid().optional(), title: z.string().trim().max(200).default(''),
  speaker: z.string().trim().max(120).default(''), link: link.default(''), feedback: link.default(''), off: z.array(z.string().max(80)).max(40).default([]) });

/** The facts of what a campaign is for: an event of the group, or a line the organizer typed. */
async function factsFor(q: Q, scope: Scope, data: z.infer<typeof startSchema>, group: string): Promise<Facts> {
  if (data.kind === 'nodate' || !data.eventId) {
    if (!data.title) throw new ToolError('Say what the campaign is for.');
    return { group, title: data.title, day: null, time: null, zone: null, place: null, link: data.link || null, speaker: null, feedback: null };
  }
  const { rows: [row] } = await q.query<EventRow>(`${EVENTS} and e.id=$3`, [scope.orgId, scope.loopId, data.eventId]);
  if (!row) throw new ToolError('That event is no longer coming up.');
  const facts = eventFacts(row, group);
  // D10: the link is wherever people register. A registration link the organizer gives comes before the Loopd link.
  return { ...facts, link: data.link || facts.link, speaker: data.speaker || null, feedback: data.feedback || null };
}

/** The posts a campaign would get, for the "which posts" screen. Nothing is saved. */
export async function previewKit(db: Db, principal: Principal, input: unknown): Promise<Pick<Draft, 'key' | 'title' | 'postDay' | 'postTime' | 'optional' | 'state'>[]> {
  const data = startSchema.parse(input);
  await runsGroup(db, principal, data);
  const brand = await brandKit(db, data);
  return recipe(data.kind, await factsFor(db, data, data, brand.name)).map(({ key, title, postDay, postTime, optional, state }) => ({ key, title, postDay, postTime, optional, state }));
}

async function insertPosts(q: Q, campaignId: string, posts: readonly (Draft & { bySize?: Partial<Record<SizeKey, Lines>> })[]): Promise<void> {
  for (const [position, post] of posts.entries()) await q.query(`insert into emba_team_campaign_post(campaign_id,position,key,title,post_day,post_time,layout,lines,by_size,sizes,channels,captions,state,needs)
    values($1,$2,$3,$4,$5::date,$6,$7,$8::jsonb,$9::jsonb,$10,$11,$12::jsonb,$13,$14)`, [campaignId, position, post.key, post.title, post.postDay, post.postTime, post.layout, JSON.stringify(post.lines), JSON.stringify(post.bySize ?? {}),
    post.sizes, post.channels, JSON.stringify(post.captions), post.state, post.needs]);
}

/** Makes a kit from its recipe: every post a Draft, cards for the room as Assets. Nothing is sent or posted. Answers the kit's id. */
export async function createKit(db: Db, principal: Principal, input: unknown): Promise<string> {
  const data = startSchema.parse(input);
  await runsGroup(db, principal, data);
  return db.tx(async q => {
    const brand = await brandKit(q, data), facts = await factsFor(q, data, data, brand.name);
    // Optional posts are off unless asked for; any post can be left out. `off` holds the keys left out, `on:<key>` an optional one put in.
    const posts = recipe(data.kind, facts).filter(post => post.optional ? data.off.includes(`on:${post.key}`) : !data.off.includes(post.key));
    if (!posts.length) throw new ToolError('A kit needs at least one post.');
    const { rows: [made] } = await q.query<{ id: string }>('insert into emba_team_campaign(org_id,loop_id,title,kind,event_id,created_by) values($1,$2,$3,$4,$5,$6) returning id',
      [data.orgId, data.loopId, facts.title, data.kind, data.kind === 'nodate' ? null : data.eventId ?? null, principal.personId]);
    await insertPosts(q, made.id, posts);
    return made.id;
  });
}

const importSchema = scopeSchema.extend({ campaign: z.unknown(), cards: z.record(z.string().max(200), z.unknown()) });
/** Brings in a LaunchBrief campaign file with its card files, as it stands: the same lines, sizes, channels, captions, days and states. */
export async function importKit(db: Db, principal: Principal, input: unknown): Promise<string> {
  const data = importSchema.parse(input);
  await runsGroup(db, principal, data);
  const { title, posts } = importCampaign(data.campaign, data.cards);
  return db.tx(async q => {
    const { rows: [made] } = await q.query<{ id: string }>("insert into emba_team_campaign(org_id,loop_id,title,kind,created_by) values($1,$2,$3,'imported',$4) returning id", [data.orgId, data.loopId, title.slice(0, 200), principal.personId]);
    await insertPosts(q, made.id, posts);
    return made.id;
  });
}

type PostRow = Omit<Post, 'sizes' | 'layout'> & { sizes: string[]; layout: string };
const POSTS = `select p.id,p.position,p.title,to_char(p.post_day,'YYYY-MM-DD') as "postDay",p.post_time as "postTime",p.layout,p.lines,p.by_size as "bySize",p.sizes,p.channels,p.captions,p.state,p.needs from emba_team_campaign_post p`;
const asPost = (row: PostRow): Post => ({ ...row, layout: (row.layout in LAYOUTS ? row.layout : 'event') as Layout, sizes: row.sizes.filter(isSize) });

export type Kit = { id: string; title: string; kind: string; posts: Post[]; brand: BrandKit };
/** A kit with its posts in posting order, or null when the group has none by that id. */
export async function readKit(db: Db, principal: Principal, input: unknown): Promise<Kit | null> {
  const data = scopeSchema.extend({ id: z.uuid() }).parse(input);
  await runsGroup(db, principal, data);
  const { rows: [kit] } = await db.query<{ id: string; title: string; kind: string }>('select id,title,kind from emba_team_campaign where id=$1 and org_id=$2 and loop_id=$3 and archived_at is null', [data.id, data.orgId, data.loopId]);
  if (!kit) return null;
  const [posts, brand] = await Promise.all([db.query<PostRow>(`${POSTS} where p.campaign_id=$1 order by p.position`, [kit.id]), brandKit(db, data)]);
  return { ...kit, posts: posts.rows.map(asPost), brand };
}

/** One post with its group, for the picture routes. Null unless the caller runs the group. */
export async function readPost(db: Db, principal: Principal, postId: string): Promise<{ post: Post; brand: BrandKit; kit: string } | null> {
  if (!z.uuid().safeParse(postId).success) return null;
  const { rows: [row] } = await db.query<PostRow & { orgId: string; loopId: string; kit: string }>(`${POSTS.replace(' from ', ',c.org_id as "orgId",c.loop_id as "loopId",c.title as kit from ')} join emba_team_campaign c on c.id=p.campaign_id where p.id=$1 and c.archived_at is null`, [postId]);
  if (!row) return null;
  const scope = { orgId: row.orgId, loopId: row.loopId };
  try { await runsGroup(db, principal, scope); } catch { return null; }
  return { post: asPost(row), brand: await brandKit(db, scope), kit: row.kit };
}

const linesSchema = z.record(z.string().regex(/^[a-zA-Z]{1,20}$/), z.string().max(2000));
const editSchema = scopeSchema.extend({ postId: z.uuid(), lines: linesSchema, bySize: z.record(z.string(), linesSchema), captions: z.record(z.string().max(40), z.string().max(4000)) });
/** Saves a post's lines and captions. Changing the lines of a Ready post returns it to Draft (D5); a caption alone does not. Answers the post's state. */
export async function savePost(db: Db, principal: Principal, input: unknown): Promise<State> {
  const data = editSchema.parse(input);
  await runsGroup(db, principal, data);
  const bySize = Object.fromEntries(Object.entries(data.bySize).filter(([size, lines]) => isSize(size) && Object.keys(lines).length));
  const { rows: [row] } = await db.query<{ state: State }>(`update emba_team_campaign_post p set lines=$2::jsonb,by_size=$3::jsonb,captions=$4::jsonb,updated_at=clock_timestamp(),
      state=case when p.state='ready' and (p.lines<>$2::jsonb or p.by_size<>$3::jsonb) then 'draft' else p.state end
    from emba_team_campaign c where p.id=$1 and c.id=p.campaign_id and c.org_id=$5 and c.loop_id=$6 returning p.state`, [data.postId, JSON.stringify(data.lines), JSON.stringify(bySize), JSON.stringify(data.captions), data.orgId, data.loopId]);
  if (!row) throw new ToolError('That post is not in this group.');
  return row.state;
}

const stateSchema = scopeSchema.extend({ postId: z.uuid(), state: z.enum(['draft', 'ready', 'posted']), fits: z.boolean() });
/** A person marks a post Ready, Posted or back to Draft. Ready is refused, with the reason, for a missing fact, an empty caption or a line off the card. */
export async function markPost(db: Db, principal: Principal, input: unknown): Promise<State> {
  const data = stateSchema.parse(input);
  await runsGroup(db, principal, data);
  return db.tx(async q => {
    const { rows: [row] } = await q.query<PostRow>(`${POSTS} join emba_team_campaign c on c.id=p.campaign_id where p.id=$1 and c.org_id=$2 and c.loop_id=$3 for update of p`, [data.postId, data.orgId, data.loopId]);
    if (!row) throw new ToolError('That post is not in this group.');
    const post = asPost(row);
    if (post.state === 'asset') throw new ToolError('A card for the room is not posted.');
    if (data.state !== 'draft') { const refused = refusedReady(post, data.fits); if (refused) throw new ToolError(refused); }
    if (post.sizes.some(size => !sizesFor(post.layout).includes(size))) throw new ToolError('This card is not drawn at one of its sizes.');
    await q.query('update emba_team_campaign_post set state=$2,updated_at=clock_timestamp() where id=$1', [data.postId, data.state]);
    return data.state;
  });
}

/** A kit by its id alone, for the download route. Null unless the caller runs its group. */
export async function readKitById(db: Db, principal: Principal, id: string): Promise<Kit | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const { rows: [row] } = await db.query<{ orgId: string; loopId: string }>('select org_id as "orgId",loop_id as "loopId" from emba_team_campaign where id=$1 and archived_at is null', [id]);
  if (!row) return null;
  try { return await readKit(db, principal, { ...row, id }); } catch { return null; }
}
