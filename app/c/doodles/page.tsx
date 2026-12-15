import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { db } from '@/lib/db';
import { DoodleShelf } from '@/components/campus/doodles';
import { ClubGamesShelf, Shelf } from '@/components/campus/game-shelf';
import { CLUB_COOKIE } from '@/lib/clubs/official';
import { clubShelves } from '@/lib/games/shelf';
import { logged } from '@/lib/errors/logged';
import { THANKED, ThanksCard } from '@/components/campus/thanks-card';
import { SignOut } from '@/components/campus/sign-out';
import { SCHOOL_SIGN_IN } from '@/components/campus/door-sign-in';
import { clerkPortalConfigured } from '@/lib/emba/clerk-identity';
import { OPEN_AT, schoolAsked, schoolStanding } from '@/lib/campus/school-ask';
import { DOODLES_PAGE, doodlesFor } from '@/lib/campus/doodles';
import { findCampus } from '@/lib/campus/listings';
import { DEFAULT_CAMPUS } from '@/lib/campus/schools';
import { campusViewer, lookingAt } from '@/lib/campus/session';
import { siteBar } from '../site-bar';
import '@/components/campus/doodles.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Games · Loopd', description: 'Something to play while your group gathers.' };

/**
 * Doodles: the games, each shown being played (openspec/changes/loop-doodles). Open to signed-out visitors, as Conga is. The bar
 * is drawn from the campus the person was last looking at, as on the Ink page. The admin also sees the staged ones.
 * Someone signed in with an email at no school lands here (public/demo/mockups-any-email.html, B): the games are theirs,
 * and the thanks card sits beside the page's name until they put it away.
 */
export default async function DoodlesPage() {
  const [viewer, at] = await Promise.all([campusViewer(), lookingAt()]), campus = at ?? viewer?.campus ?? await findCampus(db(), DEFAULT_CAMPUS);
  if (!campus) notFound();
  // The person's clubs and their games are read beside the bar. A failure there leaves the games anyone plays.
  const [{ bar, foot }, shelves] = await Promise.all([siteBar({ campus, viewer, back: DOODLES_PAGE, on: 'doodles' }),
    viewer ? cookies().then(jar => clubShelves(db(), viewer.personId, jar.get(CLUB_COOKIE)?.value ?? null)).catch(logged('c/doodles: clubShelves', [])) : []]);
  const thanks = viewer && !viewer.campus && !viewer.admin && !(await cookies()).has(THANKED);
  const [asked, standing] = thanks ? await Promise.all([schoolAsked(db(), viewer.personId), schoolStanding(db(), viewer.personId)]) : [null, null];
  return <div className="cs">
    {bar}
    <main className="cs-dd-page">
      {/* The page is its name, the games being played, and Play (public/demo/mockups-doodles-shots.html, B). */}
      <div className="cs-dd-top"><h1 className="cs-dd-head">Games</h1>
        {/* The free poll for finding a time (Loopd When): made here it is its maker's own, for any friends, in no group. */}
        <Link className="cs-btn sm go" href="/when/new">Find a time with friends</Link>
        {thanks && <ThanksCard asked={asked} email={viewer.principal.verifiedEmail ?? null} standing={standing && { school: standing.school, place: standing.place, left: OPEN_AT - standing.people }}
          change={clerkPortalConfigured() ? <SignOut className="cs-btn sm go" to={SCHOOL_SIGN_IN}>Use school email</SignOut> : null} />}</div>
      {/* public/demo/mockups-games-one-place.html, A: the games anyone plays, then a shelf for each club the person is in. */}
      <Shelf name="Anyone can play"><DoodleShelf doodles={doodlesFor(viewer?.admin ?? false)} campus={campus} /></Shelf>
      {shelves.map(shelf => <ClubGamesShelf key={shelf.namespace} shelf={shelf} />)}</main>
    {foot}
  </div>;
}
