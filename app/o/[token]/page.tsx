import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { listCampuses } from '@/lib/campus/listings';
import { outingByToken, outingPreview } from '@/lib/campus/outings';
import { DEALS } from '@/lib/deal/pledge';
import { sharePreview } from '@/lib/share-preview';
import { Week } from '../../c/week';
import { logged } from '@/lib/errors/logged';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ token: string }> };

/** What the link shows in a chat: the event, when and where, and the deal's own picture when the plan is one of the deals. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const plan = await outingPreview(db(), (await params).token).catch(logged('o/[token]: outingPreview', null));
  if (!plan) return { robots: { index: false } };
  const when = plan.startsAt ? new Intl.DateTimeFormat('en-US', { timeZone: plan.tz, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(plan.startsAt)) : null;
  const description = [when, plan.place?.split(',')[0]].filter(Boolean).join(' · ') || 'Come along.';
  const deal = DEALS[/\/deal\/([a-z0-9-]+)/.exec(plan.link ?? '')?.[1] ?? ''];
  return { title: `${plan.title} · Loopd`, description, robots: { index: false }, ...sharePreview(plan.title, description, deal?.share ?? plan.photo) };
}

/** A share link to one outing: the campus screen with that event's panel open and "Join". An unknown link is not found. */
export default async function OutingLinkPage({ params }: Props) {
  const { token } = await params;
  // A plan that is one of the deals opens the deal page itself, as its card does.
  const plan = await outingPreview(db(), token).catch(logged('o/[token]: outingPreview', null)), deal = DEALS[/\/deal\/([a-z0-9-]+)/.exec(plan?.link ?? '')?.[1] ?? ''];
  if (deal) redirect(`/deal/${deal.slug}`);
  const outing = await outingByToken(db(), token);
  const campus = outing && (await listCampuses(db())).find(each => each.id === outing.campusId);
  if (!outing || !campus) notFound();
  return <Week campus={campus} back={`/o/${token}`} link={{ token, outingId: outing.id, listingId: outing.listingId }} />;
}
