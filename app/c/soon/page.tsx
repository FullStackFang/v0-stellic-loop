import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { SoonList } from '@/components/campus/soon';
import { findCampus } from '@/lib/campus/listings';
import { DEFAULT_CAMPUS } from '@/lib/campus/schools';
import { campusViewer, lookingAt, signInHref } from '@/lib/campus/session';
import { SOON_PAGE, soonList } from '@/lib/campus/soon';
import { siteBar } from '../site-bar';
import { addSoonLine, dropSoon, moveSoon, wantSoon } from './actions';
import { logged } from '@/lib/errors/logged';
import '@/components/campus/soon.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Coming soon · Loopd', description: 'What Loopd is building next.' };

/**
 * Coming soon (public/demo/mockups-coming-soon.html): what is being built, what is next and what just shipped, open to
 * signed-out visitors as Doodles is. Anyone signed in says which they want. The admin has a second face of the same
 * list, Manage, with the lines kept to them. The bar is drawn from the campus the person was last looking at.
 */
export default async function SoonPage() {
  const viewer = await campusViewer(), campus = await lookingAt() ?? viewer?.campus ?? await findCampus(db(), DEFAULT_CAMPUS);
  if (!campus) notFound();
  const [{ bar, foot }, rows] = await Promise.all([siteBar({ campus, viewer, back: SOON_PAGE }), soonList(db(), { personId: viewer?.personId ?? null, admin: viewer?.admin ?? false }).catch(logged('c/soon: soonList', []))]);
  return <div className="cs">
    {bar}
    <main className="cs-soon"><SoonList rows={rows} admin={viewer?.admin ?? false} signIn={viewer ? null : signInHref(SOON_PAGE)} actions={{ want: wantSoon, add: addSoonLine, move: moveSoon, drop: dropSoon }} /></main>
    {foot}
  </div>;
}
