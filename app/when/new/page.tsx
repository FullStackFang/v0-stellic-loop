import type { Metadata } from 'next';
import { addDays } from '@/lib/days';
import { isWeekend } from '@/lib/when/slots';
import { getSignedInPrincipal } from '@/lib/emba/portal-session';
import { signInHref } from '@/lib/campus/session';
import { db } from '@/lib/db';
import { groupByRef, myPollGroups } from '@/lib/when/groups';
import { placeIdeas } from '@/lib/when/places';
import { Ticket } from '../parts';
import { CreateForm } from './create-form';
import { logged } from '@/lib/errors/logged';

export const metadata: Metadata = { title: 'Find a time · Loopd', description: 'One link. Everyone paints the times they can make, and you pick the one that works.' };

// Loopd When, screen 1: the plan for a poll. Signed out, the form is all there and the action is to sign in.
export default async function NewWhenPage({ searchParams }: { searchParams?: Promise<{ group?: string | string[] }> } = {}) {
  const who = await getSignedInPrincipal(), today = new Date().toISOString().slice(0, 10);
  // Started from a group's page: the poll is for that group, and its size is the group's.
  // Who it is for follows where the person came from: a group's "Find a time" names the group in the address; opened
  // on its own it is nobody's but its maker's, a link for their own friends. "Who is it for" on the form changes it.
  const asked = (await searchParams)?.group, ref = typeof asked === 'string' && asked !== 'none' ? asked : '';
  const groups = who ? await myPollGroups(db(), who).catch(logged('when/new: myPollGroups', [])) : [];
  const group = who && ref ? await groupByRef(db(), who, ref).catch(logged('when/new: groupByRef', null)) : null, here = ref ? `/when/new?group=${encodeURIComponent(ref)}` : '/when/new';
  // Weekends start left out, so the days offered first are weekdays: from three days on, to the Friday of a five day run.
  let startDate = addDays(today, 3), endDate: string;
  while (isWeekend(startDate)) startDate = addDays(startDate, 1);
  for (endDate = addDays(startDate, 4); isWeekend(endDate);) endDate = addDays(endDate, -1);
  const ideas = who ? await placeIdeas(db(), who.personId).catch(logged('when/new: placeIdeas', [])) : [];
  // The form asks three things: what, which hours, which days. The rest starts as below and is changed on the poll's
  // own "change" page: the answers close the day before the first day, and a poll for no group counts who answered.
  return <main className="wn wn-make wn-short">
    <CreateForm places={ideas} groups={groups} signIn={who ? null : signInHref(here)} today={today} group={group ? { ref: group.ref, name: group.name, size: group.size, href: group.href } : undefined}
      head={<Ticket stub={group ? `For ${group.name}. It shows on the group's page, and anyone with the link can answer.` : 'One link. It tells you when a time works, and you pick.'}><h1 className="xl">Find a time that works for <em>{group ? group.name : 'everyone'}.</em></h1></Ticket>}
      first={{ title: '', startDate, endDate, hourStart: '17', hourEnd: '22', expectedSize: String(group ? Math.min(200, Math.max(2, group.size)) : 2), by: addDays(startDate, -1), threshold: 'two_thirds', weekends: '0', duration: '60', place: '' }} />
  </main>;
}
