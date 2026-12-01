import 'server-only';
import { z } from 'zod';
import type { Q } from '../db';
import { there } from '../campus/there';
import { canAccessLoop, type Principal } from '../emba/access';

// What every tool on a group's shelf shares (openspec group-tools-shelf): whether its table is there, who may set a
// tool up, and the error whose words are safe to show.

/** Thrown with words the Tools page shows as they are. */
export class ToolError extends Error {}

export type Scope = { orgId: string; loopId: string };
export const scopeSchema = z.strictObject({ orgId: z.uuid(), loopId: z.uuid() });

/** Whether the tools migration (20261201110000) has been run. Until it has, Discord and Google Sheets say "Coming soon" (D9). */
export const toolsReady = (q: Q) => there(q, 'group_tool', "select to_regclass('group_tool') is not null as ok");
/** Whether the dues tables (openspec group-dues) are there. Without them the shelf has no Loopd Pay or Venmo tile and the sheet no dues columns. */
export const duesReady = (q: Q) => there(q, 'group_dues', "select to_regclass('group_dues') is not null and to_regclass('group_dues_payment') is not null as ok");

/** Owners and organizers only, through their own sign-in: an assistant sets up no tool. */
export async function runsGroup(q: Q, principal: Principal, scope: Scope): Promise<void> {
  if (principal.clientId !== null || !await canAccessLoop(q, principal, scope.orgId, scope.loopId, 'manage')) throw new ToolError('Only an owner or organizer of this group can set up its tools.');
}

/** The group's name and where it lives on the site, or null when its address is retired. */
export async function groupNamed(q: Q, scope: Scope): Promise<{ name: string; namespace: string; slug: string } | null> {
  return (await q.query<{ name: string; namespace: string; slug: string }>(`select coalesce(l.name,o.name) as name,a.namespace,a.slug from emba_loop l join emba_organization o on o.id=l.org_id
    join emba_group_address a on a.org_id=l.org_id and a.loop_id=l.id and a.retired_at is null where l.org_id=$1 and l.id=$2`, [scope.orgId, scope.loopId])).rows[0] ?? null;
}

export type Role = 'owner' | 'organizer' | 'member' | 'follower';
const RANK: Role[] = ['owner', 'organizer', 'member', 'follower'];
/**
 * Everyone the group is open to, as its Members page lists them: a live role on the group or on a group above it, a
 * live membership and sign-in, and no deleted account. Each with their highest role and the day they joined.
 */
export async function peopleIn(q: Q, scope: Scope): Promise<{ personId: string; name: string; role: Role; joined: string }[]> {
  const { rows } = await q.query<{ personId: string; name: string; roles: Role[]; joined: string }>(`with recursive up as (select id,parent_id from emba_loop where org_id=$1 and id=$2
      union all select l.id,l.parent_id from emba_loop l join up on l.id=up.parent_id where l.org_id=$1)
    select p.id as "personId",p.name,array_agg(distinct r.role)::text[] as roles,to_char(m.joined_at,'YYYY-MM-DD') as joined
    from up join emba_role r on r.org_id=$1 and r.loop_id=up.id and r.revoked_at is null
      join emba_membership m on m.org_id=r.org_id and m.person_id=r.person_id and m.revoked_at is null join person p on p.id=r.person_id
    where exists(select 1 from emba_identity i where i.person_id=p.id and i.revoked_at is null) and not exists(select 1 from emba_deletion_tombstone t where t.person_id=p.id)
    group by p.id,p.name,m.joined_at order by p.name,p.id`, [scope.orgId, scope.loopId]);
  return rows.map(({ roles, ...row }) => ({ ...row, role: RANK.find(role => roles.includes(role)) ?? 'member' }));
}

/** An event's day and time as a member reads them, in the group's timezone: "Tue, Mar 3" and "6:00 AM". */
export function dayAndTime(startsAt: string | Date, timezone: string): { day: string; time: string } {
  const at = new Date(startsAt);
  return { day: new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short', month: 'short', day: 'numeric' }).format(at),
    time: new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: 'numeric', minute: '2-digit' }).format(at) };
}
