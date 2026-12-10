import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { findCampus } from '@/lib/campus/listings';
import { DEFAULT_CAMPUS } from '@/lib/campus/schools';
import { campusViewer, signInHref } from '@/lib/campus/session';
import { COHORTS, type Cohort } from '@/lib/people/contacts';
import { gameDeck } from '@/lib/people/close-game';
import { siteBar } from '../../site-bar';
import { guessAction } from '../../close/actions';
import { CloseGame } from '../../close/game';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Who’s close · Loopd', robots: { index: false } };

/** Who's close for the organizer (people-graph D20): guesses about any two classmates, with their directory photos. */
export default async function AdminClosePage({ searchParams }: { searchParams: Promise<{ cohort?: string }> }) {
  const viewer = await campusViewer();
  if (!viewer) redirect(signInHref('/c/admin/close'));
  if (!viewer.admin) notFound();
  const { cohort: asked } = await searchParams, cohort: Cohort = asked && asked in COHORTS ? asked as Cohort : 'emba-nyc-2027';
  const campus = viewer.campus ?? await findCampus(db(), DEFAULT_CAMPUS);
  if (!campus) notFound();
  const { bar, foot } = await siteBar({ campus, viewer, back: '/c/admin/close' });
  return <div className="cs">{bar}<main className="cs-close"><CloseGame deck={await gameDeck(db(), cohort, null)} save={guessAction} /></main>{foot}</div>;
}
