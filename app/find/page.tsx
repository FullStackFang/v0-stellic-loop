import { unstable_cache } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { siteBar } from '@/app/c/site-bar';
import { listCampuses } from '@/lib/campus/listings';
import { campusViewer, signInHref } from '@/lib/campus/session';
import { timeLabel } from '@/lib/campus/time';
import { db } from '@/lib/db';
import { CITIES } from '@/lib/find/cities';
import { pick, readLive, type Day } from '@/lib/find/tonight';
import { Three } from './three';
import './find.css';

export const dynamic = 'force-dynamic';
const kept = unstable_cache(() => readLive(), ['find-tonight'], { revalidate: 1800 });

/** What is on tonight or tomorrow, three at a time (openspec loopd-find, spec find-tonight). Admins only for now (design D11). */
export default async function FindPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const viewer = await campusViewer();
  if (!viewer) redirect(signInHref('/find'));
  if (!viewer.admin) notFound();
  const [{ day: asked }, campuses, live] = await Promise.all([searchParams, listCampuses(db()), kept()]);
  const campus = viewer.campus ?? campuses[0];
  if (!campus) notFound();
  const now = new Date(), tz = CITIES['new-york'].tz, tonight = pick('tonight', live, now);
  // Too late for tonight: it opens on tomorrow.
  const day: Day = asked === 'tomorrow' || (!asked && !tonight.length) ? 'tomorrow' : 'tonight';
  const items = (day === 'tonight' ? tonight : pick('tomorrow', live, now)).map(({ at, ...item }) => ({ ...item, when: at.length > 3 ? `${timeLabel(tz, at[0])} to ${timeLabel(tz, at[at.length - 1])}` : at.map(start => timeLabel(tz, start)).join(' or ') }));
  const { bar, foot } = await siteBar({ campus, viewer, back: '/find' });
  return <div className="cs">{bar}<main className="fd"><Three key={day} day={day} items={items} /></main>{foot}</div>;
}
