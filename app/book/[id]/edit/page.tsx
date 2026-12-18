import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { bookingView } from '@/lib/booking/booking';
import { cardsReady, payGroups } from '@/lib/booking/hold';
import { holdApi } from '@/lib/pay/hold-api';
import { logged } from '@/lib/errors/logged';
import { localInput } from '@/lib/campus/time';
import { signInHref } from '@/lib/campus/session';
import { getSignedInPrincipal } from '@/lib/emba/portal-session';
import { Ticket } from '../../../when/parts';
import { updateBookingAction } from '../../actions';
import { PlanForm } from '../../plan-form';

const dollars = (cents: number | null) => cents === null ? '' : cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100);

// The organizer changes the outing: the same form, filled in.
export default async function EditBookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ card?: string | string[] }> }) {
  const { id } = await params, said = (await searchParams)?.card, who = await getSignedInPrincipal();
  if (!who) redirect(signInHref(`/book/${id}/edit`));
  const view = await bookingView(db(), who, id);
  if (!view) notFound();
  if (!view.isOrganizer) redirect(`/book/${id}`);
  const local = localInput(view.tz, new Date(view.startsAt));
  const cards = await cardsReady(db()).catch(logged('book/edit: cardsReady', false));
  const groups = cards ? await payGroups(db(), who).catch(logged('book/edit: payGroups', [])) : [];
  const set = cards ? (await db().query<{ card: boolean; orgId: string | null; loopId: string | null; decideAt: string | null }>('select card,pay_org_id as "orgId",pay_loop_id as "loopId",decide_at as "decideAt" from booking where id=$1', [id])).rows[0] : undefined;
  const by = set?.decideAt ? localInput(view.tz, new Date(set.decideAt)) : '';
  return <main className="wn">
    <Ticket stub={<a className="cs-btn sm" href={`/book/${id}`}>Back to the outing</a>}><h1 className="xl">Change <em>{view.title}</em></h1></Ticket>
    <PlanForm action={updateBookingAction.bind(null, id)} making={false} card={cards ? { soon: !holdApi(), groups, on: !!set?.card, group: set?.orgId && set.loopId ? `${set.orgId}/${set.loopId}` : '', date: by.slice(0, 10), time: by.slice(11, 16), said: typeof said === 'string' ? said.slice(0, 200) : undefined } : undefined} values={{
      title: view.title, venue: view.venue, place: view.place ?? '', date: local.slice(0, 10), time: local.slice(11, 16), minutes: String(view.minutes), tz: view.tz,
      price: dollars(view.priceCents), usual: dollars(view.usualCents), need: String(view.need), most: view.most ? String(view.most) : '', includes: view.includes ?? '',
      venmo: view.venmoHandle ?? '', zelle: view.ways.zelle ?? '', cash: view.ways.cash, venueEmail: view.venueEmail ?? '', waiver: view.waiver ?? '', perk: view.perk ?? '', punchEvery: view.punchEvery ? String(view.punchEvery) : '',
    }} />
  </main>;
}
