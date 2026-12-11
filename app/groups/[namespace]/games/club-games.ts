import { db } from '@/lib/db';
import type { Principal } from '@/lib/emba/access';
import { ROOT_SLUG, type GroupRoute } from '@/lib/emba/group-path';
import { groupPictures, groupTile, type TileProps } from '@/lib/emba/group-picture';
import { openGroup } from '@/lib/emba/portal-session';
import { duesReady } from '@/lib/dues/dues';
import { clubAt, myClubs } from '@/lib/clubs/official';

type Inside = { namespace: string; slug: string; orgName: string; loopId: string };
/** What a club's Games pages draw for one person. */
export type ClubGames = {
  club: { orgId: string; loopId: string; namespace: string; name: string };
  group: { namespace: string; slug: string; orgName: string };
  tile: TileProps; manager: boolean; money: boolean;
  /** A member; otherwise a placed classmate who has not joined, who sees "Join the club". */
  member: boolean;
  /** The person's own contact placed in the club, which their answers are from: null when they have none. */
  mine: string | null;
  /** The groups directly inside the club the person can open, and whether they may start one there. */
  inside: Inside[]; canStart: boolean;
};

/**
 * The gate of a club's Games pages (openspec official-club D7): 'none' for anything that is not a top-level official
 * club (not found), 'closed' for someone who is neither a member nor on the club's list (the group's usual page).
 */
export async function clubGames(principal: Principal, route: GroupRoute): Promise<ClubGames | 'none' | 'closed'> {
  if ((route.slug ?? ROOT_SLUG) !== ROOT_SLUG) return 'none';
  const club = await clubAt(db(), route.namespace);
  if (!club) return 'none';
  const scope = { orgId: club.orgId, loopId: club.loopId };
  const [opened, { rows: [own] }] = await Promise.all([
    openGroup(principal, { namespace: club.namespace }, async at => Promise.all([groupTile(db(), principal, at), duesReady(db()).catch(() => false)])).catch(() => null),
    db().query<{ id: string }>('select c.id from contact c join group_contact gc on gc.contact_id = c.id and gc.org_id = $1 and gc.loop_id = $2 where c.person_id = $3 limit 1', [club.orgId, club.loopId, principal.personId]),
  ]);
  const base = { club, mine: own?.id ?? null };
  if (opened) {
    const [tile, money] = opened.data;
    return { ...base, group: opened.group, tile, money, manager: opened.group.canStart, member: true, canStart: opened.group.canStart,
      inside: opened.group.inside.filter(each => each.depth === 0) };
  }
  const listed = (await myClubs(db(), principal.personId)).find(each => each.namespace === club.namespace);
  if (!listed || listed.member) return 'closed';
  const picture = (await groupPictures(db(), [club.loopId]).catch(() => new Map<string, string>())).get(club.loopId) ?? null;
  return { ...base, group: { namespace: club.namespace, slug: ROOT_SLUG, orgName: club.name }, tile: { scope, picture, pane: null }, money: false, manager: false, member: false, canStart: false, inside: [] };
}

/** The Who's close ticket's numbers: whose animals are on its strip (never a photo), how many are placed, and how many have played. */
export async function closeTicket(club: { orgId: string; loopId: string }): Promise<{ faces: string[]; people: number; played: number }> {
  const [{ rows: people }, { rows: [played] }] = await Promise.all([
    db().query<{ id: string; personId: string | null }>('select c.id, c.person_id as "personId" from contact c join group_contact gc on gc.contact_id = c.id and gc.org_id = $1 and gc.loop_id = $2 order by c.name, c.email', [club.orgId, club.loopId]),
    db().query<{ n: number }>(
      `select count(distinct m.from_id)::int as n from contact_tie_mark m join group_contact gc on gc.contact_id = m.from_id and gc.org_id = $1 and gc.loop_id = $2 where m.source = 'member'`, [club.orgId, club.loopId]),
  ]);
  return { faces: people.slice(0, 12).map(each => each.personId ?? each.id), people: people.length, played: played?.n ?? 0 };
}
