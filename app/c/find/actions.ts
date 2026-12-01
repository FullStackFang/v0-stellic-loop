'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { joinListedGroup } from '@/lib/emba/access-requests';
import { EmbaError } from '@/lib/emba/errors';
import { groupPath } from '@/lib/emba/group-path';
import { bestEvent, clearPhrases, findReady, groupsFound, keepPhrases, PHRASES, readPhrases, splitPasted, wantsFound, fitAll, type Want } from '@/lib/campus/groups-found';
import { setInterest } from '@/lib/campus/interest';
import { campusScreen } from '@/lib/campus/screen';
import { campusViewer } from '@/lib/campus/session';

// Find my groups without a connection (openspec campus-find-my-groups, D10): the same list as find_groups, for the
// signed-in person, under the same rules. The person is in Loopd, so Join and Keep are their own press here.

export type PageGroup = { loopId: string; name: string; members: number; next: { title: string; day: string; time: string; place: string | null } | null; known: string[]; join: 'join' | 'ask' | 'in' };
export type PageEvent = { id: string; title: string; day: string; time: string; place: string | null; known: string[]; going: number; mine: boolean };
export type Found = { ok: true; phrases: string[]; groups: PageGroup[]; event: PageEvent | null; wants: Want[]; campus: string; campusPage: string } | { ok: false; message: string };

export async function findMyGroups(pasted: string): Promise<Found> {
  const viewer = await campusViewer();
  if (!viewer) return { ok: false, message: 'Sign in with your school email to find groups.' };
  if (!viewer.campus) return { ok: false, message: 'Find my groups needs a school email.' };
  if (!await findReady(db())) return { ok: false, message: 'Find my groups is not set up yet.' };
  const phrases = readPhrases(splitPasted(String(pasted ?? '').slice(0, 2000)));
  if (!phrases) return { ok: false, message: `Paste 1 to ${PHRASES.most} short phrases, separated by commas, each at most ${PHRASES.length} letters, digits and spaces.` };
  const campus = viewer.campus, now = new Date();
  const [{ groups, unmatched }, screen] = await Promise.all([groupsFound(db(), viewer.personId, campus, phrases, now),
    campusScreen(db(), campus, { personId: viewer.personId, admin: false }, { now, photos: async () => ({}) })]);
  const ticket = bestEvent(screen.tickets.map(each => ({ ...each, host: each.by })), phrases);
  const wants = await wantsFound(db(), campus.id, ticket ? unmatched.filter(phrase => fitAll(ticket, [phrase]) === 0) : unmatched);
  return { ok: true, phrases, campus: campus.name, campusPage: `/c/${campus.slug}`, wants,
    groups: groups.map(({ orgId: _orgId, ...group }) => { void _orgId; return group; }),
    event: ticket ? { id: ticket.id, title: ticket.title, day: ticket.day, time: ticket.timeOpen ? 'time not set yet' : ticket.time, place: ticket.place, known: ticket.known.map(face => face.first), going: ticket.going, mine: !!ticket.mine } : null };
}

/** Join from the page: the group's own join step, by its mode, for a listed group only. */
export async function joinFromFind(loopId: string): Promise<{ ok: boolean; message: string; href?: string }> {
  const viewer = await campusViewer();
  if (!viewer) return { ok: false, message: 'Sign in to continue.' };
  try {
    const { rows: [scope] } = await db().query<{ orgId: string }>('select org_id as "orgId" from campus_group_listing where loop_id=$1', [loopId]);
    if (!scope) return { ok: false, message: 'This group cannot be joined from here any more.' };
    const { outcome, namespace, slug } = await joinListedGroup(db(), viewer.principal, { orgId: scope.orgId, loopId });
    revalidatePath('/groups', 'layout');
    return outcome === 'joined' ? { ok: true, message: 'You are in.', href: groupPath(namespace, slug) }
      : outcome === 'requested' ? { ok: true, message: 'Request sent. An organizer will answer.' } : { ok: false, message: 'Loopd cannot add you to this group again. Ask one of its organizers.' };
  } catch (error) {
    if (error instanceof EmbaError) return { ok: false, message: error.code === 'conflict' ? 'You are already in, or have already asked.' : 'This group cannot be joined from here any more.' };
    return { ok: false, message: 'Loopd could not do that just now. Try again.' };
  }
}

/** Keep these phrases, in place of any kept before (D8). */
export async function keepFromFind(phrases: string[]): Promise<{ ok: boolean; kept: string[] }> {
  const viewer = await campusViewer(), read = readPhrases(phrases);
  if (!viewer || !read || !await findReady(db())) return { ok: false, kept: [] };
  await keepPhrases(db(), viewer.personId, read);
  revalidatePath('/c/find');
  return { ok: true, kept: read };
}
export async function clearKept(): Promise<{ ok: boolean }> {
  const viewer = await campusViewer();
  if (!viewer || !await findReady(db())) return { ok: false };
  await clearPhrases(db(), viewer.personId);
  revalidatePath('/c/find');
  return { ok: true };
}
/** The event row's Interested, as on the card. */
export async function interestedFromFind(listingId: string, on: boolean): Promise<{ ok: boolean }> {
  const viewer = await campusViewer();
  if (!viewer?.campus || !/^[0-9a-f-]{36}$/.test(listingId)) return { ok: false };
  const { rows } = await db().query('select 1 from campus_listing where id=$1 and campus_id=$2', [listingId, viewer.campus.id]);
  if (!rows.length) return { ok: false };
  await setInterest(db(), viewer.personId, listingId, on);
  return { ok: true };
}
