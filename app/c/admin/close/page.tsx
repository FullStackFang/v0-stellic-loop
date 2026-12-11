import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { findCampus } from '@/lib/campus/listings';
import { DEFAULT_CAMPUS } from '@/lib/campus/schools';
import { campusViewer, signInHref } from '@/lib/campus/session';
import { officialClubs } from '@/lib/clubs/official';
import { gameDeck } from '@/lib/people/close-game';
import { siteBar } from '../../site-bar';
import { guessAction } from '../../close/actions';
import { CloseGame } from '../../close/game';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Who’s close · Loopd', robots: { index: false } };

/**
 * Who's close for the organizer (people-graph D20): guesses about any two people placed in one official club, with
 * their directory photos. `?club=<namespace>` picks the club; without it, the first club made from a class list.
 */
export default async function AdminClosePage({ searchParams }: { searchParams: Promise<{ club?: string }> }) {
  const viewer = await campusViewer();
  if (!viewer) redirect(signInHref('/c/admin/close'));
  if (!viewer.admin) notFound();
  const { club: asked } = await searchParams, clubs = await officialClubs(db());
  const club = clubs.find(each => each.namespace === asked) ?? clubs.find(each => each.cohort) ?? clubs[0];
  const campus = viewer.campus ?? await findCampus(db(), DEFAULT_CAMPUS);
  if (!campus) notFound();
  const { bar, foot } = await siteBar({ campus, viewer, back: '/c/admin/close' });
  return <div className="cs">{bar}<main className="cs-close">
    {club ? <CloseGame deck={await gameDeck(db(), club, null)} save={guessAction} />
      : <p className="cs-close-none">No official club yet. Make the class a club on the directory first.</p>}
  </main>{foot}</div>;
}
