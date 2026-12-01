import 'server-only';
import { z } from 'zod';
import type { Db, Q } from '../db';
import type { Principal } from '../emba/access';
import { enableAccessRequests, replaceJoinLink } from '../emba/access-requests';
import { hashToken } from '../tokens';
import { appUrl } from '../url';
import { dayAndTime, runsGroup, scopeSchema, ToolError, toolsReady, type Scope } from './core';

// WhatsApp (openspec group-tools-shelf, design D6). No app can post into a WhatsApp group chat, so this tool is two
// ready messages for the organizer to copy and paste there: an invite with the group's join link, and the next
// event. Loopd sends nothing to WhatsApp.

export const inviteMessage = (group: string, link: string) => `Join ${group} on Loopd. It is where we plan what is on and say who is in.\n${link}`;
export type EventFacts = { group: string; title: string; day: string; time: string; place: string | null; link: string };
export const eventMessage = (event: EventFacts) => `${event.group}: ${event.title}\n${event.day}, ${event.time}${event.place ? ` at ${event.place}` : ''}\nSay you are in: ${event.link}`;

/** The group's next dated event that is not an idea, or null when it has none coming. */
export async function nextEvent(q: Q, scope: Scope): Promise<Omit<EventFacts, 'group'> | null> {
  const { rows: [row] } = await q.query<{ title: string; startsAt: string; place: string | null; token: string; timezone: string }>(`select e.name as title,e.starts_at as "startsAt",e.place,e.share_token as token,
      coalesce((select s.timezone from emba_team_state s where s.org_id=e.org_id and s.loop_id=e.loop_id),'UTC') as timezone
    from emba_team_event e where e.org_id=$1 and e.loop_id=$2 and e.state in ('fixed','planned') and e.archived_at is null and e.starts_at>clock_timestamp() order by e.starts_at,e.slug limit 1`, [scope.orgId, scope.loopId]);
  return row ? { title: row.title, ...dayAndTime(row.startsAt, row.timezone), place: row.place, link: appUrl(`/e/${row.token}`) } : null;
}

const joinUrl = (token: string) => appUrl(`/groups/request#token=${token}`);
const current = async (q: Q, scope: Scope) => (await q.query<{ hash: string }>('select token_hash as hash from emba_group_request_link where org_id=$1 and loop_id=$2 and disabled_at is null', [scope.orgId, scope.loopId])).rows[0]?.hash ?? null;
const kept = async (q: Q, scope: Scope) => await toolsReady(q) ? (await q.query<{ token: string }>("select secret as token from group_tool where org_id=$1 and loop_id=$2 and tool='invite'", [scope.orgId, scope.loopId])).rows[0]?.token ?? null : null;

/**
 * Where the invite's link stands. The join link is kept as a hash only (lib/emba/access-requests.ts), so Loopd can
 * give it again only if this page made it. `ready`: here it is. `off`: the group has no join link. `unknown`: it has
 * one, made on Add people, and Loopd cannot read it back.
 */
export type InviteLink = { state: 'ready'; link: string } | { state: 'off' | 'unknown' };
export async function inviteLink(q: Q, scope: Scope): Promise<InviteLink> {
  const hash = await current(q, scope), token = hash ? await kept(q, scope) : null;
  return !hash ? { state: 'off' } : token && hashToken(token) === hash ? { state: 'ready', link: joinUrl(token) } : { state: 'unknown' };
}
/**
 * The join link for the invite, made if the group has none. A link made on Add people cannot be read back, so it is
 * replaced only when the organizer asks for a new one (`fresh`), which stops the old one. The link made here is kept,
 * so the invite can be copied again.
 */
export async function makeInviteLink(db: Db, principal: Principal, input: unknown): Promise<string> {
  const { fresh, ...scope } = scopeSchema.extend({ fresh: z.boolean().default(false) }).parse(input);
  await runsGroup(db, principal, scope);
  const at = await inviteLink(db, scope);
  if (at.state === 'ready') return at.link;
  if (at.state === 'unknown' && !fresh) throw new ToolError('This group already has a join link, made on Add people. Loopd shows a join link once and keeps no copy. Make a new link to use here: the old one stops working.');
  let token: string;
  try { token = at.state === 'off' ? await enableAccessRequests(db, principal, { ...scope, publicLabel: '' }) : await replaceJoinLink(db, principal, scope); }
  catch { throw new ToolError('Only an owner can turn the join link on. Ask an owner to do it on Add people.'); }
  if (await toolsReady(db)) await db.query(`insert into group_tool(org_id,loop_id,tool,secret,connected_by) values($1,$2,'invite',$3,$4)
    on conflict(org_id,loop_id,tool) do update set secret=excluded.secret,connected_by=excluded.connected_by,connected_at=now()`, [scope.orgId, scope.loopId, token, principal.personId]);
  return joinUrl(token);
}
