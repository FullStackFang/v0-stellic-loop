import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { keptPhrases } from '@/lib/campus/groups-found';
import { findCampus } from '@/lib/campus/listings';
import { DEFAULT_CAMPUS } from '@/lib/campus/schools';
import { campusViewer, lookingAt, signInHref } from '@/lib/campus/session';
import { siteBar } from '../site-bar';
import { FindForm } from './find-form';
import '../no-school.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Find my groups · Loopd' };

const HERE = '/c/find';

/**
 * Find my groups without connecting an assistant (openspec campus-find-my-groups, D10): copy a prompt into any
 * assistant, paste back what it said, and get the same list find_groups gives, with Join and Keep. Open to signed-out
 * visitors, who see both steps and are asked to sign in at "Find my groups". Kept words are shown here, with Clear.
 */
export default async function FindPage() {
  const viewer = await campusViewer(), campus = viewer?.campus ?? await lookingAt() ?? await findCampus(db(), DEFAULT_CAMPUS);
  if (!campus) notFound();
  const [{ bar, foot }, kept] = await Promise.all([siteBar({ campus, viewer, back: HERE }), viewer ? keptPhrases(db(), viewer.personId) : []]);
  return <>
    <div className="cs">{bar}
      <div className="cs-ns">
        <div className="cs-ns-band"><h1 className="cs-ns-rank">Find my <em>groups</em></h1>
          <p>{viewer?.campus ? <>Groups at <b>{viewer.campus.name}</b> that fit what you do, who you know in them, and when they meet next.</> : viewer ? 'Find my groups needs a school email.' : 'Groups at your school that fit what you do, who you know in them, and when they meet next.'}</p></div>
        <FindForm signIn={viewer ? null : signInHref(HERE)} kept={kept} />
      </div>
    </div>
    {foot}
  </>;
}
