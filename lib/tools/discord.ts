import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import type { Principal } from '../emba/access';
import { groupPath } from '../emba/group-path';
import { guardedFetch } from '../guarded-fetch';
import { appUrl } from '../url';
import { dayAndTime, groupNamed, runsGroup, scopeSchema, ToolError, toolsReady, type Scope } from './core';

// Discord (openspec group-tools-shelf, design D3). An owner or organizer pastes a channel's webhook address. Loopd then
// posts there on three moments: an event is added, an idea gets the people it needs ("It's on"), and an announcement
// is sent to members. A post carries the group's name, the event's facts and a link. It never carries a member's
// name, an email or anything about dues, and an announcement's own words stay in Loopd: the channel may hold people
// who are not in the group.

export const DISCORD = { hosts: ['discord.com', 'discordapp.com'], failures: 3, ms: 5_000, length: 1900 } as const;

/** The address as Loopd keeps it, or null for anything that is not `https://discord.com/api/webhooks/<id>/<token>`. */
export function webhookAddress(raw: string): string | null {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { return null; }
  if (url.protocol !== 'https:' || !(DISCORD.hosts as readonly string[]).includes(url.hostname) || url.port || url.username || url.password || url.search || url.hash) return null;
  return /^\/api\/webhooks\/\d{5,25}\/[A-Za-z0-9_-]{20,200}$/.test(url.pathname) ? `https://${url.hostname}${url.pathname}` : null;
}

/** One post. True when Discord took it. It leaves through the guarded fetch, to Discord's hosts only, and pings nobody. */
async function send(address: string, content: string): Promise<boolean> {
  const body = JSON.stringify({ content: content.slice(0, DISCORD.length), allowed_mentions: { parse: [] } });
  // `wait` makes Discord answer with the message, so a post that was taken can be told from one that was not.
  const sent = await guardedFetch(`${address}?wait=true`, { mode: 'link', hosts: DISCORD.hosts }, { accept: 'application/json',
    // Saving an event waits for this, so it is given five seconds and no more.
    fetch: (url, init) => fetch(url, { ...init, method: 'POST', body, headers: { ...(init?.headers as Record<string, string>), 'content-type': 'application/json' },
      signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(DISCORD.ms)]) : AbortSignal.timeout(DISCORD.ms) }) });
  return sent.ok;
}

/**
 * Connects the group to a Discord channel. The address is saved only after one test post is taken, and is never shown
 * again. Connecting again replaces the address and clears the count of failed posts.
 */
export async function connectDiscord(db: Db, principal: Principal, input: unknown): Promise<void> {
  const { address: raw, ...scope } = scopeSchema.extend({ address: z.string().max(400) }).parse(input);
  await runsGroup(db, principal, scope);
  if (!await toolsReady(db)) throw new ToolError('Discord is coming soon.');
  const address = webhookAddress(raw), group = await groupNamed(db, scope);
  if (!address) throw new ToolError('That is not a Discord webhook address. In Discord, open the channel\'s settings, then Integrations, then Webhooks, and copy the webhook URL.');
  if (!group) throw new ToolError('That group is not there any more.');
  if (!await send(address, `Loopd is connected to ${group.name}.`)) throw new ToolError('That address did not work: Discord refused the test post. Nothing was saved.');
  await db.query(`insert into group_tool(org_id,loop_id,tool,secret,setting,connected_by) values($1,$2,'discord',$3,'{"failures":0}',$4)
    on conflict(org_id,loop_id,tool) do update set secret=excluded.secret,setting=excluded.setting,connected_by=excluded.connected_by,connected_at=now()`, [scope.orgId, scope.loopId, address, principal.personId]);
}
export async function disconnectDiscord(db: Db, principal: Principal, input: unknown): Promise<void> {
  const scope = scopeSchema.parse(input);
  await runsGroup(db, principal, scope);
  if (await toolsReady(db)) await db.query("delete from group_tool where org_id=$1 and loop_id=$2 and tool='discord'", [scope.orgId, scope.loopId]);
}

/** off: not connected. attention: three posts in a row failed, so Loopd stopped posting until it is connected again. */
export type DiscordState = 'off' | 'on' | 'attention';
const held = async (q: Q, scope: Scope) => (await q.query<{ address: string; failures: number }>(
  "select secret as address,coalesce((setting->>'failures')::int,0) as failures from group_tool where org_id=$1 and loop_id=$2 and tool='discord'", [scope.orgId, scope.loopId])).rows[0];
export async function discordState(q: Q, scope: Scope): Promise<DiscordState> {
  const row = await toolsReady(q) ? await held(q, scope) : undefined;
  return !row ? 'off' : row.failures >= DISCORD.failures ? 'attention' : 'on';
}

/**
 * Posts to the group's channel, if it has one that still works. It never throws: what the post is about is saved
 * already, and a post that fails must not undo it. `words` is asked for only when there is a channel to post to.
 */
export async function postToDiscord(db: Db, scope: Scope, words: string | (() => Promise<string | null>)): Promise<'off' | 'sent' | 'failed'> {
  try {
    const row = await toolsReady(db) ? await held(db, scope) : undefined;
    if (!row || row.failures >= DISCORD.failures) return 'off';
    const content = typeof words === 'string' ? words : await words();
    if (!content) return 'off';
    const ok = await send(row.address, content);
    // Counted against the address that was posted to, so a channel connected in the meantime starts clean.
    await db.query(`update group_tool set setting=jsonb_set(setting,'{failures}',to_jsonb(case when $4::boolean then 0 else coalesce((setting->>'failures')::int,0)+1 end))
      where org_id=$1 and loop_id=$2 and tool='discord' and secret=$3`, [scope.orgId, scope.loopId, row.address, ok]);
    return ok ? 'sent' : 'failed';
  } catch { return 'failed'; }
}

type EventFacts = { group: string; title: string; day: string; time: string; place: string | null; link: string };
const facts = (event: EventFacts) => `${event.group}: ${event.title}\n${event.day}, ${event.time}${event.place ? ` · ${event.place}` : ''}\n${event.link}`;
export const eventAddedPost = (event: EventFacts) => facts(event);
export const itsOnPost = (event: EventFacts) => `It's on. ${facts(event)}`;
export const announcementPost = (group: string, link: string) => `${group} has a new announcement for its members.\n${link}`;

/**
 * Tells the channel about an event: `added` when an owner or organizer added it, `on` when an idea got the people it
 * needs and became a plan. Called after the write is saved. An event with no date is a label for records and is not
 * posted.
 */
export async function eventPosted(db: Db, scope: Scope, eventId: string, moment: 'added' | 'on'): Promise<void> {
  await postToDiscord(db, scope, async () => {
    const { rows: [row] } = await db.query<{ group: string; title: string; startsAt: string; place: string | null; token: string; timezone: string }>(`select coalesce(l.name,o.name) as "group",e.name as title,e.starts_at as "startsAt",e.place,e.share_token as token,
        coalesce((select s.timezone from emba_team_state s where s.org_id=e.org_id and s.loop_id=e.loop_id),'UTC') as timezone
      from emba_team_event e join emba_loop l on l.org_id=e.org_id and l.id=e.loop_id join emba_organization o on o.id=e.org_id
      where e.org_id=$1 and e.loop_id=$2 and e.id=$3 and e.archived_at is null and e.starts_at is not null`, [scope.orgId, scope.loopId, eventId]);
    if (!row) return null;
    const event = { group: row.group, title: row.title, ...dayAndTime(row.startsAt, row.timezone), place: row.place, link: appUrl(`/e/${row.token}`) };
    return moment === 'on' ? itsOnPost(event) : eventAddedPost(event);
  });
}
/** Tells the channel that an announcement went out to members, with the way to the group. Called after it is saved. */
export async function announcementPosted(db: Db, scope: Scope): Promise<void> {
  await postToDiscord(db, scope, async () => {
    const group = await groupNamed(db, scope);
    return group && announcementPost(group.name, appUrl(`${groupPath(group.namespace, group.slug)}/team`));
  });
}
