import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { receiptView } from '@/lib/booking/booking';
import { money, stamp, whenText } from '@/lib/booking/words';
import { CampusError } from '@/lib/campus/errors';
import { signInHref } from '@/lib/campus/session';
import { getSignedInPrincipal } from '@/lib/emba/portal-session';
import { Print } from '../../act';

export const metadata: Metadata = { title: 'Receipt · Loopd', robots: { index: false } };

// The venue's page (design D7): one sheet for the whole group, then each signed waiver on its own page. The browser's
// "Save as PDF" makes the file, each waiver on a page of its own.
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, who = await getSignedInPrincipal();
  if (!who) redirect(signInHref(`/book/${id}/receipt`));
  let view;
  try { view = await receiptView(db(), who, id); } catch (error) {
    if (error instanceof CampusError) return <main className="wn"><p className="wn-note bad">{error.message}</p><div className="wn-acts wn-mid"><a className="cs-btn sm" href={`/book/${id}`}>Back to the outing</a></div></main>;
    throw error;
  }
  if (!view) notFound();
  const desk = view.desk, signed = desk.filter(row => row.waiver), when = whenText(view.startsAt, view.tz);
  return <main className="bk-print">
    <div className="wn-acts wn-mid bk-noprint"><Print /><a className="cs-btn" href={`/book/${id}`}>Back to the outing</a></div>
    <article className="bk-paper">
      <header><div className="bk-mark">Loopd<small>Group booking receipt</small></div><div className="bk-to"><b>{view.venue}</b>{view.place && <span>{view.place}</span>}{view.venueEmail && <span>{view.venueEmail}</span>}</div></header>
      <h2>{view.title} · {desk.length} {desk.length === 1 ? 'person' : 'people'}</h2>
      <p>Organized and paid by {view.organizer.name}</p>
      <div className="bk-facts"><div><span>When</span><b>{when}</b></div><div><span>Booking</span><b>{view.confirmation ?? 'Not booked yet'}</b></div><div><span>Rate</span><b>{money(view.priceCents)} × {desk.length}</b></div>{view.hasWaiver && <div><span>Waivers</span><b>{signed.length} of {desk.length} signed</b></div>}</div>
      <table><thead><tr><th>#</th><th>Name</th><th>Member no.</th>{view.hasWaiver && <th>Waiver signed</th>}<th>Rate</th></tr></thead>
        <tbody>{desk.map(row => <tr key={row.personId}><td>{row.spot}</td><td>{row.waiver?.fullName ?? row.name}</td><td>{row.account?.memberNo ?? <em>to make</em>}</td>{view.hasWaiver && <td>{row.waiver ? `Yes · ${stamp(row.waiver.signedAt, view.tz)}` : <em>Not yet</em>}</td>}<td>{money(view.priceCents)}</td></tr>)}</tbody></table>
      <div className="bk-tot"><span>Group rate, {desk.length} × {money(view.priceCents)}</span><b>{money(desk.length * view.priceCents)}</b></div>
      <div className="bk-tot plain"><span>{view.bookedAt ? 'Paid by the organizer, one payment' : 'To be paid by the organizer at booking'}</span><b>{money(view.paidCents ?? 0)}</b></div>
      {view.hasWaiver && <p className="bk-small">Each waiver is {view.venue}&apos;s own release, signed by the person in Loopd with their typed name and the time; the signed copies follow this page. People pay the organizer back between themselves: {view.venue} is owed nothing more for this group.</p>}
      <div className="bk-lines"><div><i>{view.organizer.name}</i>Organizer</div><div>For {view.venue}</div></div>
    </article>
    {signed.map(row => <article key={row.personId} className="bk-paper bk-waiver">
      <header><div className="bk-mark">{view.venue}<small>Release of liability · signed in Loopd</small></div><div className="bk-to"><b>{row.waiver!.fullName}</b><span>{when} · ticket #{row.spot}</span></div></header>
      <p className="bk-legal">{view.waiver}</p>
      <dl><dt>Full name</dt><dd>{row.waiver!.fullName}</dd><dt>Date of birth</dt><dd>{row.waiver!.birthDate}</dd><dt>Phone</dt><dd>{row.waiver!.phone}</dd><dt>Emergency contact</dt><dd>{row.waiver!.emergency}</dd><dt>Confirmed 18 or older</dt><dd>Yes</dd><dt>Signed</dt><dd>{stamp(row.waiver!.signedAt, view.tz)}{row.waiver!.current ? '' : ' (an earlier wording)'}</dd></dl>
      <div className="bk-lines"><div><i>{row.waiver!.signature}</i>Signature, typed</div></div>
    </article>)}
  </main>;
}
