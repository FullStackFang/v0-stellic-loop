import { unstable_cache } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { siteBar } from '@/app/c/site-bar';
import { listCampuses } from '@/lib/campus/listings';
import { campusViewer, signInHref } from '@/lib/campus/session';
import { localParts, timeLabel } from '@/lib/campus/time';
import { db } from '@/lib/db';
import { CITIES } from '@/lib/find/cities';
import { pick, readLive, type Day } from '@/lib/find/tonight';
import { Interview } from './interview';
import nights from '@/lib/find/data/nights-in.json';
import './find.css';

export const dynamic = 'force-dynamic';
const kept = unstable_cache(() => readLive(), ['find-live-spots'], { revalidate: 1800 });

/** The bear asks, what does not fit falls off the wall, and three are left, for tonight or tomorrow (openspec loopd-find, spec find-search). Admins only for now (design D11). */
export default async function FindPage() {
  const viewer = await campusViewer();
  if (!viewer) redirect(signInHref('/find'));
  if (!viewer.admin) notFound();
  const [campuses, live] = await Promise.all([listCampuses(db()), kept()]);
  const campus = viewer.campus ?? campuses[0];
  if (!campus) notFound();
  const now = new Date(), tz = CITIES['new-york'].tz;
  const hourOf = (start: string) => localParts(tz, new Date(start)).hour, evening = (start: string) => hourOf(start) >= 17 || hourOf(start) < 4;
  const said = (at: string[]) => at.length > 3 ? `${timeLabel(tz, at[0])} to ${timeLabel(tz, at[at.length - 1])}` : at.map(start => timeLabel(tz, start)).join(' or ');
  const items = (['tonight', 'tomorrow'] as Day[]).flatMap(day => pick(day, live, now).map(({ at, label, ...item }, n) => ({ ...item, id: `${day}${n}`, day, when: label ?? said(at), early: !evening(at[0]), evening: at.some(evening) ? label ?? said(at.filter(evening)) : null })));
  const { bar, foot } = await siteBar({ campus, viewer, back: '/find' });
  return <div className="cs">{bar}<main className="fd"><Interview items={items} nights={nights} /></main>{foot}</div>;
}
