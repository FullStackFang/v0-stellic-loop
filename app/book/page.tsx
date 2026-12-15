import type { Metadata } from 'next';
import Link from 'next/link';
import { db } from '@/lib/db';
import { bookingReady, myBookings } from '@/lib/booking/booking';
import { whenText } from '@/lib/booking/words';
import { signInHref } from '@/lib/campus/session';
import { getSignedInPrincipal } from '@/lib/emba/portal-session';
import { Panel, Ticket } from '../when/parts';
import { logged } from '@/lib/errors/logged';

export const metadata: Metadata = { title: 'Your outings · Loopd', robots: { index: false } };

// The outings someone organizes or holds a ticket for, and the way to make one.
export default async function BookingsPage() {
  const who = await getSignedInPrincipal();
  const head = <Ticket stub={<Link className="cs-btn go sm" href="/book/new">Book a group</Link>}><h1 className="xl">Your <em>outings</em></h1></Ticket>;
  if (!who) return <main className="wn">{head}<Link className="cs-btn go wn-big" href={signInHref('/book')}>Sign in</Link></main>;
  if (!await bookingReady(db()).catch(logged('book: bookingReady', false))) return <main className="wn">{head}<p className="wn-note">Group booking is not set up on this site yet.</p></main>;
  const list = await myBookings(db(), who);
  return <main className="wn">{head}
    <Panel tab="Outings">{list.length ? <ul className="bk-rows">{list.map(each => <li key={each.id}><div><b><Link href={`/book/${each.id}`}>{each.title}</Link></b><small>{whenText(each.startsAt, each.tz)} · {each.venue}</small></div>
      <span className={`bk-tag${each.booked ? ' ok' : ''}`}>{each.booked ? `Booked · ${each.count}` : `${each.count} of ${each.need}`}</span>{each.organizing && <span className="bk-tag ink">Yours</span>}<Link className="cs-btn sm" href={`/book/${each.id}`}>Open</Link></li>)}</ul>
      : <p>No outings yet. Make one and paste the link in your group chat.</p>}</Panel>
  </main>;
}
