import type { Metadata } from 'next';
import Link from 'next/link';
import { db } from '@/lib/db';
import { bookingReady } from '@/lib/booking/booking';
import { cardsReady, payGroups } from '@/lib/booking/hold';
import { holdApi } from '@/lib/pay/hold-api';
import { signInHref } from '@/lib/campus/session';
import { getSignedInPrincipal } from '@/lib/emba/portal-session';
import { Ticket } from '../../when/parts';
import { createBookingAction } from '../actions';
import { PlanForm } from '../plan-form';
import { logged } from '@/lib/errors/logged';

export const metadata: Metadata = { title: 'Book a group · Loopd', description: 'One link: everyone taps in for a ticket, you book and pay the venue, they pay you back.' };

// Making an outing. Signed out, the page says what it is and the action is to sign in.
export default async function NewBookingPage() {
  const who = await getSignedInPrincipal();
  const head = <Ticket stub="One link for the group chat. Each person taps in and gets a ticket; you book and pay the venue once, and they pay you back."><h1 className="xl">Book a group <em>at a group price.</em></h1></Ticket>;
  if (!who) return <main className="wn">{head}<Link className="cs-btn go wn-big" href={signInHref('/book/new')}>Sign in to start</Link></main>;
  if (!await bookingReady(db()).catch(logged('book/new: bookingReady', false))) return <main className="wn">{head}<p className="wn-note">Group booking is not set up on this site yet.</p></main>;
  // Paying by card is offered once its tables are there; with no Stripe keys it reads "Coming soon".
  const cards = await cardsReady(db()).catch(logged('book/new: cardsReady', false));
  const groups = cards ? await payGroups(db(), who).catch(logged('book/new: payGroups', [])) : [];
  return <main className="wn">{head}<PlanForm action={createBookingAction} values={{}} making card={cards ? { soon: !holdApi(), groups, on: false, group: '', date: '', time: '' } : undefined} /></main>;
}
