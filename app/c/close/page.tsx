import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { findCampus } from '@/lib/campus/listings';
import { DEFAULT_CAMPUS } from '@/lib/campus/schools';
import { campusViewer, lookingAt, signInHref } from '@/lib/campus/session';
import { CLUB_COOKIE, myClubs } from '@/lib/clubs/official';
import { siteBar } from '../site-bar';
import { logged } from '@/lib/errors/logged';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Who’s close · Loopd', description: 'A quick game: who you hang out with in your class.' };

/**
 * Who's close moved into each official club (openspec official-club D8): this old address sends a classmate to their
 * club's Games page, the one they opened last first. Someone in no club is told how to get in.
 */
export default async function ClosePage() {
  const viewer = await campusViewer();
  if (!viewer) redirect(signInHref('/c/close'));
  const [club] = await myClubs(db(), viewer.personId, (await cookies()).get(CLUB_COOKIE)?.value ?? null).catch(logged('c/close: myClubs', []));
  if (club) redirect(`/groups/${club.namespace}/games`);
  const campus = await lookingAt() ?? viewer.campus ?? await findCampus(db(), DEFAULT_CAMPUS);
  if (!campus) notFound();
  const { bar, foot } = await siteBar({ campus, viewer, back: '/c/close' });
  return <div className="cs">{bar}<main className="cs-close">
    <p className="cs-close-none">Who’s close is open to classes on Loopd. Sign in with the email your class list has for you to play.</p>
  </main>{foot}</div>;
}
