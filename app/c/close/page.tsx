import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { findCampus } from '@/lib/campus/listings';
import { DEFAULT_CAMPUS } from '@/lib/campus/schools';
import { campusViewer, lookingAt, signInHref } from '@/lib/campus/session';
import { gameDeck } from '@/lib/people/close-game';
import { siteBar } from '../site-bar';
import { sayAction } from './actions';
import { CloseGame } from './game';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Who’s close · Loopd', description: 'A quick game: who you hang out with in your class.' };

/**
 * Who's close for a classmate (people-graph D20): every question is about them and the people in their class, with
 * animal faces only (directory photos stay the admin's). What they say is kept for the admin and the agents, never shown
 * to anyone else in the class.
 */
export default async function ClosePage() {
  const viewer = await campusViewer();
  if (!viewer) redirect(signInHref('/c/close'));
  const campus = await lookingAt() ?? viewer.campus ?? await findCampus(db(), DEFAULT_CAMPUS);
  if (!campus) notFound();
  const { bar, foot } = await siteBar({ campus, viewer, back: '/c/close' });
  const { rows: [mine] } = await db().query<{ id: string; cohort: string }>(
    `select id, cohort from contact where person_id = $1 and cohort is not null order by created_at limit 1`, [viewer.personId]).catch(() => ({ rows: [] }));
  return <div className="cs">{bar}<main className="cs-close">
    {mine ? <CloseGame deck={await gameDeck(db(), mine.cohort, mine.id)} save={sayAction} />
      : <p className="cs-close-none">Who’s close is open to classes on Loopd. Sign in with the email your class list has for you to play.</p>}
  </main>{foot}</div>;
}
