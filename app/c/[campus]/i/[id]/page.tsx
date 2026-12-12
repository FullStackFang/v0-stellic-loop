import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { myActs } from '@/lib/campus/agent-acts';
import { intentPage } from '@/lib/campus/intents';
import { findCampus } from '@/lib/campus/listings';
import { campusViewer, mayUse, signInHref } from '@/lib/campus/session';
import { siteBar } from '../../../site-bar';
import { WantView } from './want-view';
import '../../../no-school.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'A want · Loopd', robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One want (openspec conditional-intents): its title, tags and count, the viewer's own terms, its plans with where the
 * viewer stands, and "What Loopd did for you". It is also the share link: signed out sees the title and the count, and a
 * sign-in that brings them back here to join. Nothing on it says who posted the want or added a plan.
 */
export default async function WantPage({ params }: { params: Promise<{ campus: string; id: string }> }) {
  const { campus: slug, id } = await params, campus = await findCampus(db(), slug);
  if (!campus || !UUID.test(id)) notFound();
  const back = `/c/${campus.slug}/i/${id}`, viewer = await campusViewer();
  const seeing = viewer && mayUse(viewer, campus) ? viewer : null;
  // The bar waits on nothing the want reads, so the two are read side by side.
  const now = new Date(), [read, { bar, foot }] = await Promise.all([intentPage(db(), id, seeing?.personId ?? null, now), siteBar({ campus, viewer, back })]);
  if (!read) notFound();
  // Plans not started yet, and for a day one that started without enough people ("Not enough this time").
  const page = { ...read, plans: read.plans.filter(plan => Date.parse(plan.startsAt) > now.getTime() || (plan.lapsed && Date.parse(plan.startsAt) > now.getTime() - 86400000)) };
  const log = seeing && page.mine ? (await myActs(db(), id, seeing.personId)).map(act => ({ ...act,
    at: new Intl.DateTimeFormat('en-US', { timeZone: campus.tz, weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(act.at)).replace(',', '') })) : [];
  return <>
    <div className="cs">{bar}
      <main className="cs-w cs-w-page">
        <WantView page={page} campus={campus.name} log={log} signIn={seeing ? null : signInHref(back)} otherSchool={!!viewer && !seeing} />
      </main>
    </div>
    {foot}
  </>;
}
