import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { bookingView } from '@/lib/booking/booking';
import { localInput } from '@/lib/campus/time';
import { signInHref } from '@/lib/campus/session';
import { getSignedInPrincipal } from '@/lib/emba/portal-session';
import { Ticket } from '../../../when/parts';
import { updateBookingAction } from '../../actions';
import { PlanForm } from '../../plan-form';

const dollars = (cents: number | null) => cents === null ? '' : cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100);

// The organizer changes the outing: the same form, filled in.
export default async function EditBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, who = await getSignedInPrincipal();
  if (!who) redirect(signInHref(`/book/${id}/edit`));
  const view = await bookingView(db(), who, id);
  if (!view) notFound();
  if (!view.isOrganizer) redirect(`/book/${id}`);
  const local = localInput(view.tz, new Date(view.startsAt));
  return <main className="wn">
    <Ticket stub={<a className="cs-btn sm" href={`/book/${id}`}>Back to the outing</a>}><h1 className="xl">Change <em>{view.title}</em></h1></Ticket>
    <PlanForm action={updateBookingAction.bind(null, id)} making={false} values={{
      title: view.title, venue: view.venue, place: view.place ?? '', date: local.slice(0, 10), time: local.slice(11, 16), minutes: String(view.minutes), tz: view.tz,
      price: dollars(view.priceCents), usual: dollars(view.usualCents), need: String(view.need), most: view.most ? String(view.most) : '', includes: view.includes ?? '',
      venmo: view.venmoHandle ?? '', zelle: view.ways.zelle ?? '', cash: view.ways.cash, venueEmail: view.venueEmail ?? '', waiver: view.waiver ?? '', perk: view.perk ?? '', punchEvery: view.punchEvery ? String(view.punchEvery) : '',
    }} />
  </main>;
}
