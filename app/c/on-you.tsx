import { cache } from 'react';
import { cookies } from 'next/headers';
import { OnYouPanel, type Going } from '@/components/campus/on-you';
import { PANEL_GROUP } from '@/lib/home/landing';
import { onYouView } from '@/lib/campus/on-you';
import { campusViewer } from '@/lib/campus/session';
import { barClub } from '@/lib/clubs/bar';
import { db } from '@/lib/db';
import { duesReady } from '@/lib/dues/dues';
import { logged } from '@/lib/errors/logged';

/**
 * What the counters are drawn from, read once per page view. A page that will draw them calls startOnYou as soon as it
 * knows someone is signed in, without waiting for it, so the read runs beside the page's own reads and not after
 * them: the counters then arrive with the page, and not seconds behind it.
 */
export const onYouRead = cache(async () => {
  const viewer = await campusViewer();
  return viewer && onYouView(viewer.principal).catch(error => { console.error('on you', error); return null; });
});
/** Starts that read and lets it run. */
export const startOnYou = () => { void onYouRead().catch(logged('c/on-you: onYouRead', null)); };

/**
 * The "Groups" and "On you" counters for the top bar (openspec loop-on-you). Groups is drawn for a signed-in person who is in a
 * group, is on an official club's list (`club`: the one opened last is the current group when the page is no group's) or is going to something this week (`going`), On you for one who is in a group; for anyone else there is nothing. It is read beside the week, never before it: the campus screen does not wait for it, and if it
 * cannot be read the screen is drawn without it.
 */
export async function OnYou({ going = [] }: { going?: Going[] } = {}) {
  // A failure here must not turn a page that is already drawn into the error page: the bar is drawn without its counters.
  const viewer = await campusViewer().catch(logged('counters: who is signed in', null));
  if (!viewer) return null;
  const [view, club, money, jar] = await Promise.all([onYouRead().catch(logged('counters: on you', null)), barClub(viewer.personId), duesReady(db()).catch(logged('counters: dues ready', false)), Promise.resolve().then(cookies).catch(() => null)]);
  // The group the switcher showed last: an address only, matched against the person's own groups, so a stale or forged one shows nothing.
  const last = jar?.get(PANEL_GROUP)?.value ?? null;
  return view || going.length || club ? <OnYouPanel view={view ?? { count: 0, items: [], more: 0, claims: [], groups: [], mine: [] }} going={going} club={club} money={money} last={last} /> : null;
}
