import type { Metadata } from 'next';
import { sharePreview } from '@/lib/share-preview';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { db } from '@/lib/db';
import { bookingReady, bookingView, type BookingView, type DeskRow, type Mine } from '@/lib/booking/booking';
import { holdView, type CardRow, type HoldView } from '@/lib/booking/hold';
import { holdApi } from '@/lib/pay/hold-api';
import { CardSheet, Sure } from '../card-sheet';
import { firstName, money, oweText, shareText, stamp, tile, venueMail, waiverText, whenText } from '@/lib/booking/words';
import { signInHref } from '@/lib/campus/session';
import { getSignedInPrincipal } from '@/lib/emba/portal-session';
import { Face, Panel, Seats, Ticket, Tile } from '../../when/parts';
import { Copy } from '../../when/[id]/pick';
import * as act from '../actions';
import { Act, Press } from '../act';
import { logged } from '@/lib/errors/logged';

type Props = { params: Promise<{ id: string }>; searchParams?: Promise<{ sign?: string; saved?: string | string[] }> };
const NO_CARDS: HoldView = { state: 'off', decideAt: null, payGroup: null, mine: null, rows: null, money: null };
const WAY = { venmo: 'Venmo', zelle: 'Zelle', cash: 'cash' } as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const view = await bookingView(db(), null, (await params).id).catch(logged('book/[id]: bookingView', null));
  if (!view) return { title: 'Loopd', robots: { index: false } };
  const title = `${view.title} · ${whenText(view.startsAt, view.tz)}`;
  const description = view.bookedAt ? `Booked for ${view.count}. Tap in for your ticket.` : view.on ? `Going ahead: ${view.count} in, ${money(view.priceCents)} each.` : `${view.count} of ${view.need} in. ${view.need - view.count} more and it's ${money(view.priceCents)} each.`;
  // The address is the key to the outing, so it is kept out of search; a chat app shows these words under the link.
  return { title: `${title} · Loopd`, description, robots: { index: false }, ...sharePreview(title, description) };
}

/** The holder's own ticket: the outing, its state, their spot and name on the stub. */
function TicketCard({ view, mine, name, face }: { view: BookingView; mine: Mine; name: string; face: string }) {
  const state = view.bookedAt ? <span className="bk-tag ok">Booked · {view.confirmation}</span> : view.on ? <span className="bk-tag sun">Going ahead · booking now</span> : <span className="bk-tag">Holds once {view.need} are in</span>;
  return <div className="bk-tix">
    <div><small>Your ticket</small><b>{view.title} · {whenText(view.startsAt, view.tz)}</b><span>{view.venue}{view.place ? `, ${view.place}` : ''}{view.includes ? ` · ${view.includes}` : ''}</span>{state}</div>
    <div className="bk-tix-stub"><Face of={{ personId: 'me', name, face }} /><b>#{mine.spot}</b><span>{firstName(name)}</span></div>
  </div>;
}

function Account({ view, mine, id }: { view: BookingView; mine: Mine; id: string }) {
  const organizer = firstName(view.organizer.name);
  if (mine.account?.memberNo) return <div className="bk-box"><span className="bk-tag ok">{view.venue} account</span><p>{mine.account.state === 'made' ? `Made for you by ${organizer}` : 'Linked'} · member {mine.account.memberNo}</p></div>;
  if (mine.account?.state === 'make') return <div className="bk-box"><span className="bk-tag sun">{view.venue} account</span><p>{organizer} is making it with your name and email.</p></div>;
  return <div className="bk-box"><span className="bk-tag">{view.venue} account</span><p>The venue wants one per person. One tap and {organizer} makes it, or link yours.</p>
    <div className="wn-acts">
      <Act action={act.askAccountAction.bind(null, id)}><Press className="cs-btn go sm">Make one for me</Press></Act>
    </div>
    <Act action={act.linkAccountAction.bind(null, id)} className="bk-inline"><input name="memberNo" placeholder="Member number or email there" maxLength={40} aria-label="Your member number or the email you used there" /><Press className="cs-btn sm">Link mine</Press></Act>
  </div>;
}

function Owe({ view, mine, id }: { view: BookingView; mine: Mine; id: string }) {
  const organizer = firstName(view.organizer.name), price = money(view.priceCents);
  if (view.isOrganizer) return <div className="bk-box"><span className="bk-tag ink">You pay the venue</span><p>{view.bookedAt ? `You paid ${money(view.paidCents ?? 0)} for ${view.count}. The others pay you back.` : 'When it is booked you pay for everyone; the others pay you back.'}</p></div>;
  if (!view.bookedAt) return <p className="bk-fine">{organizer} pays the venue for everyone. Once it&apos;s booked you pay {organizer} back {price}, any way you like.</p>;
  if (mine.back === 'got') return <div className="bk-box ok"><p><b>Paid back</b> {price} by {WAY[mine.way ?? 'cash']}. You&apos;re all set.</p></div>;
  if (mine.back === 'said') return <div className="bk-box sun"><p>You said you paid by {WAY[mine.way ?? 'cash']}. Waiting for {organizer} to see it.</p></div>;
  const ways = (['venmo', 'zelle', 'cash'] as const).filter(way => way === 'venmo' ? view.ways.venmo : way === 'zelle' ? view.ways.zelle : view.ways.cash);
  return <div className="bk-box bk-owe"><p className="bk-big">You owe {organizer} {price} <small>no rush</small></p>
    <Act action={act.wayAction.bind(null, id)} className="bk-ways">{ways.map(way => <Press key={way} name="way" value={way} className={`cs-btn sm${mine.way === way ? ' go' : ''}`}>{WAY[way][0].toUpperCase() + WAY[way].slice(1)}</Press>)}</Act>
    {mine.way === 'venmo' && view.venmoLink && <a className="cs-btn sm bk-venmo" href={view.venmoLink} target="_blank" rel="noreferrer">Open Venmo with {price} filled in</a>}
    {mine.way === 'zelle' && <p>Zelle {organizer} at <b>{view.ways.zelle}</b>, {price}.</p>}
    {mine.way === 'cash' && <p>Hand {organizer} {price} when you see them.</p>}
    {mine.way && <Act action={act.paidAction.bind(null, id)}><input type="hidden" name="way" value={mine.way} /><Press className="cs-btn go">I paid {organizer}</Press></Act>}
  </div>;
}

function Punch({ view, visits }: { view: BookingView; visits: number }) {
  if (!view.punchEvery) return null;
  const every = view.punchEvery, into = visits % every, next = into === every - 1;
  return <div className="bk-punch"><div><b>{next ? `Next visit: ${view.perk ?? 'the perk'}` : `${every - 1 - into} more, then ${view.perk ?? 'the perk'}`}</b><span>{visits} {visits === 1 ? 'visit' : 'visits'} to {view.venue} with the group</span></div>
    <span className="bk-dots" aria-hidden="true">{Array.from({ length: every }, (_, at) => <i key={at} className={`${at < into ? 'on' : ''}${at === every - 1 ? ' perk' : ''}`} />)}</span></div>;
}

function WaiverSheet({ view, id, name }: { view: BookingView; id: string; name: string }) {
  return <Panel tab={`${view.venue}'s waiver`}>
    <p className="bk-legal">{view.waiver}</p>
    <Act action={act.signAction.bind(null, id)} className="bk-sign"><div className="wn-fields">
      <label className="wn-f wide"><span>Full legal name</span><input name="fullName" defaultValue={name} required maxLength={100} autoComplete="name" /></label>
      <label className="wn-f"><span>Date of birth</span><input name="birthDate" type="date" required autoComplete="bday" /></label>
      <label className="wn-f"><span>Phone</span><input name="phone" type="tel" required maxLength={30} autoComplete="tel" /></label>
      <label className="wn-f wide"><span>Emergency contact and their number</span><input name="emergency" required maxLength={120} placeholder="Name, phone" /></label>
      <label className="bk-tick wide"><input type="checkbox" name="adult" required />I&apos;ve read the release above and I&apos;m 18 or older.</label>
      <label className="wn-f wide"><span>Type your name to sign</span><input name="signature" className="bk-sig" required maxLength={100} /></label>
    </div>
    <p className="bk-fine">{firstName(view.organizer.name)} and {view.venue} see what you enter here, for the booking. Nobody else does.</p>
    <Press className="cs-btn go wn-big">Sign</Press></Act>
    <div className="wn-acts wn-mid"><Link className="cs-btn sm" href={`/book/${id}`}>Not now</Link></div>
  </Panel>;
}

/** Where the holder's own card stands (openspec pay-if-it-goes; public/demo/mockups-pay-if-it-goes.html). */
function CardBox({ view, hold, card, pay }: { view: BookingView; hold: HoldView; card: CardRow; /** The sheet to pay in, for a card that was refused. */ pay: ReactNode }) {
  const price = money(view.priceCents), by = hold.decideAt ? stamp(hold.decideAt, view.tz) : '', end = card.last4 ? ` ending ${card.last4}` : '';
  if (card.state === 'paid') return <div className="bk-box ok"><p className="bk-big">It&apos;s on. You&apos;re going.</p><p>{price} charged to your card{end}. Your receipt is in your email.</p></div>;
  if (card.state === 'refunded') return <div className="bk-box"><p className="bk-big">Refunded</p><p>{price} is on its way back to your card{end}.</p></div>;
  if (card.state === 'failed') return <div className="bk-box bk-warn"><p className="bk-big">Your card did not go through</p><p>It&apos;s going ahead. Pay {price} now to keep your spot.</p>{pay}</div>;
  if (hold.state === 'lapsed') return <div className="bk-box"><p className="bk-big">It didn&apos;t reach {view.need}.</p><p>Nothing was charged. Your card has been forgotten.</p></div>;
  if (hold.state === 'on') return <div className="bk-box ok"><p className="bk-big">It&apos;s on.</p><p>Your card{end} is being charged {price}.</p></div>;
  return <div className="bk-box"><p className="bk-big">You&apos;re in.</p><p>Card{end} saved. Not charged unless {view.need} are in by {by}.</p></div>;
}

const cardTag = (row: DeskRow, card: CardRow | undefined, hold: HoldView, organizerId: string, price: string) => row.personId === organizerId ? <span className="bk-tag ink">Organizer</span>
  : card?.state === 'paid' ? <span className="bk-tag ok">{price} charged</span>
  : card?.state === 'failed' ? <span className="bk-tag bad">Not paid</span>
  : card?.state === 'refunded' ? <span className="bk-tag">Refunded</span>
  : hold.state === 'lapsed' ? <span className="bk-tag">Nothing charged</span> : <span className="bk-tag sun">{price} if it goes</span>;
const cardNote = (card: CardRow | undefined, hold: HoldView) => card?.state === 'paid' ? 'paid by card' : card?.state === 'failed' ? (card.asked ? 'card declined · asked again' : 'card declined when charged')
  : card?.state === 'refunded' ? 'refunded' : hold.state === 'lapsed' ? 'card forgotten' : card?.state === 'saved' ? 'card saved, not charged' : undefined;

/** The organizer's cards: each person's card, and what was or would be charged, what Stripe takes, and what lands. */
function CardDesk({ view, hold, id }: { view: BookingView; hold: HoldView; id: string }) {
  const desk = view.desk ?? [], sums = hold.money, price = money(view.priceCents), on = hold.state === 'on';
  return <Panel tab="Cards">
    {sums && <div className="bk-sum bk-card-sum"><div><b>{money(sums.cents)}</b><span>{on ? `charged, ${sums.count} × ${price}` : hold.state === 'lapsed' ? 'charged' : `if it goes, ${sums.count} × ${price}`}</span></div>
      <div><b>{money(sums.feeCents)}</b><span>card fees (Stripe)</span></div><div><b>{money(sums.loopdCents)}</b><span>Loopd takes</span></div>
      <div className="ok"><b>{money(sums.landsCents)}</b><span>{on ? 'lands' : 'would land'} in {hold.payGroup ?? 'your group'}&apos;s account</span></div></div>}
    <p>{on ? 'It reached the number, so every saved card was charged.' : hold.state === 'lapsed' ? `It did not reach ${view.need} in time. Nobody was charged.` : hold.state === 'soon' ? 'Paying by card is coming soon on this site.' : `Cards are saved at I'm in and charged together at ${view.need}, if that is by ${hold.decideAt ? stamp(hold.decideAt, view.tz) : 'the time set'}.`}</p>
    <ul className="bk-rows">{desk.map(row => { const card = hold.rows?.[row.personId]; return <Row key={row.personId} row={row} note={cardNote(card, hold)}>
      {cardTag(row, card, hold, view.organizer.personId, price)}
      {card?.state === 'failed' && !card.asked && <Act action={act.askAgainAction.bind(null, id)}><input type="hidden" name="personId" value={row.personId} /><Press className="cs-btn sm go">Ask again</Press></Act>}
      {card?.state === 'paid' && <Act action={act.refundCardAction.bind(null, id)}><input type="hidden" name="personId" value={row.personId} /><Sure word="Refund" sure={`Refund ${price}`} /></Act>}
    </Row>; })}</ul>
  </Panel>;
}

const tagFor = (row: DeskRow, booked: boolean, organizerId: string) => row.personId === organizerId ? <span className="bk-tag ink">Organizer</span>
  : !booked ? <span className="bk-tag">Ticket #{row.spot}</span>
  : row.back === 'got' ? <span className="bk-tag ok">Paid back · {WAY[row.way ?? 'cash']}</span>
  : row.back === 'said' ? <span className="bk-tag sun">Says paid · {WAY[row.way ?? 'cash']}</span> : <span className="bk-tag">Owes</span>;

function Row({ row, children, note }: { row: DeskRow; children?: ReactNode; note?: ReactNode }) {
  return <li><Face of={row} /><div><b>{row.name}</b><small>#{row.spot}{note ? <> · {note}</> : null}</small></div>{children}</li>;
}

/** The organizer's side (the right of public/demo/mockups-climb-booking.html): each step done by hand is one press. */
function Desk({ view, id, hold }: { view: BookingView; id: string; hold: HoldView }) {
  const desk = view.desk ?? [], booked = !!view.bookedAt, others = desk.filter(row => row.personId !== view.organizer.personId);
  const owing = others.filter(row => row.back !== 'got'), unsigned = desk.filter(row => !row.waiver), accounts = desk.filter(row => row.account?.memberNo);
  const share = shareText(view, hold.state === 'open' && hold.decideAt ? stamp(hold.decideAt, view.tz) : undefined), names = desk.map(row => row.name);
  return <div className="bk-desk">
    <Panel tab="Pass it on"><p className="wn-msg">{share}</p><div className="wn-acts"><Copy text={share} /><a className="cs-btn" href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a></div></Panel>

    <Panel tab="Book and pay the venue">
      {booked ? <><div className="bk-box ok"><p>Booked for {view.count}, confirmation <b>{view.confirmation}</b>. You paid {money(view.paidCents ?? 0)}. Every ticket shows it.</p></div>
          <Act action={act.unbookAction.bind(null, id)} className="wn-acts wn-mid"><Press className="cs-btn sm">Undo booked</Press></Act></>
        : view.on ? <><p>{view.count} are in. Email {view.venue}, pay for all {view.count} ({money(view.count * view.priceCents)}), then type the confirmation number.</p>
          <div className="wn-acts"><a className="cs-btn" href={venueMail(view, view.venueEmail, names)}>Write the email to {view.venue}</a></div>
          <Act action={act.bookedAction.bind(null, id)} className="bk-inline"><input name="confirmation" placeholder="Confirmation number" required maxLength={60} aria-label="Confirmation number" /><Press className="cs-btn go sm">Paid and booked</Press></Act></>
        : <p>Opens when {view.need} are in. {view.count} so far.</p>}
    </Panel>

    {hold.state !== 'off' ? <CardDesk view={view} hold={hold} id={id} /> : <Panel tab="Tickets and who owes you">
      {booked && <div className="bk-sum"><div><b>{money(view.paidCents ?? 0)}</b><span>you paid {view.venue}</span></div><div className="ok"><b>{money((others.length - owing.length) * view.priceCents)}</b><span>paid back</span></div><div className="sun"><b>{money(owing.length * view.priceCents)}</b><span>still owed, {owing.length}</span></div></div>}
      {!booked && <p>{view.count} {view.count === 1 ? 'ticket' : 'tickets'} out. Nobody owes anything until you book.</p>}
      <ul className="bk-rows">{desk.map(row => <Row key={row.personId} row={row} note={row.way && row.personId !== view.organizer.personId ? `paying by ${WAY[row.way]}` : undefined}>
        {tagFor(row, booked, view.organizer.personId)}
        {booked && row.personId !== view.organizer.personId && (row.back === 'got'
          ? <Act action={act.undoGotAction.bind(null, id)}><input type="hidden" name="personId" value={row.personId} /><Press className="cs-btn sm">Undo</Press></Act>
          : <Act action={act.gotAction.bind(null, id)}><input type="hidden" name="personId" value={row.personId} /><Press className={`cs-btn sm${row.back === 'said' ? ' go' : ''}`}>{row.back === 'said' ? 'I see it · Got it' : 'Got it'}</Press></Act>)}
      </Row>)}</ul>
      {booked && owing.length > 0 && <><p className="wn-msg">{oweText(view, owing.map(row => firstName(row.name)), { venmo: view.venmoHandle, zelle: view.ways.zelle, cash: view.ways.cash })}</p><div className="wn-acts"><Copy text={oweText(view, owing.map(row => firstName(row.name)), { venmo: view.venmoHandle, zelle: view.ways.zelle, cash: view.ways.cash })} /></div></>}
    </Panel>}

    <Panel tab={`${view.venue} accounts`}>
      <p>Make the ones asked for on the venue&apos;s site or at its desk with their name and email, then type the member number.</p>
      <ul className="bk-rows">{desk.map(row => <Row key={row.personId} row={row} note={row.account?.memberNo ? `member ${row.account.memberNo}` : row.account?.state === 'make' ? 'asked you to make one' : 'not chosen yet'}>
        {row.account?.memberNo ? <span className="bk-tag ok">{row.account.state === 'made' ? 'Made' : 'Linked'}</span>
          : row.account?.state === 'make' ? <Act action={act.madeAccountAction.bind(null, id)} className="bk-inline sm"><input type="hidden" name="personId" value={row.personId} /><input name="memberNo" placeholder="Member no." required maxLength={40} aria-label={`${row.name}'s member number`} /><Press className="cs-btn go sm">Made it</Press></Act>
          : <span className="bk-tag">Waiting</span>}
      </Row>)}</ul>
    </Panel>

    <Panel tab={`For ${view.venue}`}>
      <div className="bk-sum">{view.hasWaiver && <div className={unsigned.length ? 'sun' : 'ok'}><b>{desk.length - unsigned.length} of {desk.length}</b><span>waivers signed</span></div>}<div className={accounts.length < desk.length ? 'sun' : 'ok'}><b>{accounts.length} of {desk.length}</b><span>accounts</span></div><div className={booked ? 'ok' : ''}><b>{booked ? money(view.paidCents ?? 0) : '$0'}</b><span>{booked ? 'paid, one payment' : 'not paid yet'}</span></div></div>
      <p>One page with everyone&apos;s name, member number, when each signed the waiver, and what you paid, with the signed waivers after it. Save it as a PDF and send it with the booking, or bring it.</p>
      <div className="wn-acts"><Link className="cs-btn go" href={`/book/${id}/receipt`}>Open the receipt</Link></div>
      {view.hasWaiver && unsigned.length > 0 && <><p className="wn-msg">{waiverText(view, unsigned.map(row => firstName(row.name)))}</p><div className="wn-acts"><Copy text={waiverText(view, unsigned.map(row => firstName(row.name)))} /></div></>}
    </Panel>

    {booked && <Panel tab="Who came">
      <p>Tick who came.{view.punchEvery ? ` Each tick is a visit on their card: ${view.perk ?? 'the perk'} every ${view.punchEvery}.` : ''}</p>
      <ul className="bk-rows">{desk.map(row => <Row key={row.personId} row={row} note={`${row.visits} ${row.visits === 1 ? 'visit' : 'visits'}`}>
        {row.came && <span className="bk-tag ok">Came</span>}
        <Act action={act.cameAction.bind(null, id)}><input type="hidden" name="personId" value={row.personId} /><input type="hidden" name="came" value={row.came ? '' : 'true'} /><Press className={`cs-btn sm${row.came ? '' : ' go'}`}>{row.came ? 'Undo' : 'Came'}</Press></Act>
      </Row>)}</ul>
    </Panel>}

    <div className="wn-acts wn-mid"><Link className="cs-btn sm" href={`/book/${id}/edit`}>Edit the outing</Link><Act action={act.cancelBookingAction.bind(null, id)}><Press className="cs-btn sm">Call it off</Press></Act><Link className="cs-btn sm" href="/book">Your outings</Link></div>
  </div>;
}

// One outing: the head anyone with the link sees, then the holder's ticket and what they still need to do, and for the
// organizer the desk beside it.
export default async function BookingPage({ params, searchParams }: Props) {
  const { id } = await params, query = await searchParams ?? {}, who = await getSignedInPrincipal(), here = `/book/${id}`;
  if (!await bookingReady(db()).catch(logged('book/[id]: bookingReady', false))) notFound();
  const view = await bookingView(db(), who, id);
  if (!view) notFound();
  const hold = await holdView(db(), who, id, holdApi()).catch(logged('book/[id]: holdView', NO_CARDS)), cards = hold.state !== 'off';
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '', saved = typeof query.saved === 'string' ? query.saved : null, by = hold.decideAt ? stamp(hold.decideAt, view.tz) : '', each = money(view.priceCents);
  const organizer = firstName(view.organizer.name), went = hold.state === 'on';
  /** The sheet a card is given in: to hold a spot while it waits, or to pay now once it has gone. */
  const sheet = (word: string) => <CardSheet id={id} stripeKey={key} back={saved} open={{ word, plate: went ? `${each} now` : `${each} if it goes` }} title={went ? 'Pay for my spot' : 'Hold my spot'} go={went ? `Pay ${each}` : 'Save my spot'}
    promise={went ? <><b>It&apos;s going ahead.</b> Your card is charged {each} now.</> : <><b>Not charged now.</b> {each} only if {view.need} are in by {by}.</>} />;
  const mine = view.mine, me = mine ? view.holders.find(each => each.personId === who?.personId) : undefined, day = tile(view.startsAt, view.tz);
  const head = <Ticket met={view.on} tile={<Tile met={view.on} top={day.top} big={day.big} />}
    stub={<><Seats people={view.holders} size={Math.max(view.need, view.count)} me={who?.personId ?? null} /><span>{view.bookedAt ? <><b>Booked</b> for {view.count}</> : hold.state === 'lapsed' ? <><b>{view.count} of {view.need}</b> · it didn&apos;t go</> : view.on ? <><b>{view.count} in</b> · going ahead</> : <><b>{view.count} of {view.need}</b> in</>}</span></>}>
    <h1>{view.title}</h1>
    <p>{whenText(view.startsAt, view.tz)} · {view.venue}{view.place ? `, ${view.place}` : ''}{view.includes ? ` · ${view.includes}` : ''}</p>
    <p className="bk-price"><b>{money(view.priceCents)}</b>{view.usualCents && <s>{money(view.usualCents)}</s>} each when {view.need} or more go · {cards ? `charged only if ${view.need} are in by ${by}` : `${organizer} pays the venue`}</p>
  </Ticket>;

  if (mine && me && query.sign && view.hasWaiver && !mine.signedAt) return <main className="wn">{head}<WaiverSheet view={view} id={id} name={me.name} /></main>;

  const side = mine && me ? <>
    <TicketCard view={view} mine={mine} name={me.name} face={me.face} />
    <Account view={view} mine={mine} id={id} />
    {view.hasWaiver && (mine.signedAt
      ? <div className="bk-box ok"><span className="bk-tag ok">Waiver signed</span><p>{view.venue}&apos;s release, signed {stamp(mine.signedAt, view.tz)}.</p></div>
      : <div className="bk-box"><span className="bk-tag sun">Waiver</span><p>{view.venue}&apos;s own release. Sign it here in a minute and skip the desk.</p><div className="wn-acts"><Link className="cs-btn go" href={`${here}?sign=1`}>Sign the waiver</Link></div></div>)}
    {cards && hold.mine?.state ? <CardBox view={view} hold={hold} card={hold.mine} pay={key && went ? sheet('Pay now') : null} />
      : cards ? <div className="bk-box"><span className="bk-tag ink">You pay the venue</span><p>Everyone else pays by card, into {hold.payGroup ?? 'your group'}&apos;s account, only if it goes.</p></div>
      : <Owe view={view} mine={mine} id={id} />}
    <Punch view={view} visits={mine.visits} />
    {!view.bookedAt && !view.isOrganizer && (!cards || hold.state === 'open') && <Act action={act.leaveAction.bind(null, id)} className="wn-acts wn-mid"><Press className="cs-btn sm">{cards ? 'Step out' : "I can't make it"}</Press></Act>}
  </> : hold.state === 'lapsed' ? <div className="bk-box"><p className="bk-big">It didn&apos;t reach {view.need}.</p><p>Nobody was charged.</p></div>
    : view.bookedAt ? <p className="wn-note">It&apos;s booked for {view.count}. Ask {firstName(view.organizer.name)} if there&apos;s room for one more.</p>
    : view.full ? <p className="wn-note">It&apos;s full: {view.count} have tickets.</p>
    : who && cards ? (hold.state === 'soon' || !key ? <p className="wn-note">Paying by card is coming soon, so this one cannot be joined yet.</p>
      : <>{sheet("I'm in")}<p className="bk-fine">{went ? `It is going ahead: ${each} is charged as you join.` : `You pay ${each} only if ${view.need} are in by ${by}. If not, nothing is charged.`}</p></>)
    : who ? <><Act action={act.joinAction.bind(null, id)}><Press className="cs-btn go wn-big">I&apos;m in</Press></Act><p className="bk-fine">You get your ticket right away. {firstName(view.organizer.name)} pays the venue; you pay {firstName(view.organizer.name)} back after.</p></>
    : <><Link className="cs-btn go wn-big" href={signInHref(here)}>Sign in for your ticket</Link><p className="bk-fine">One tap with Google or your email, then you&apos;re back here.</p></>;

  return <main className={`wn${view.isOrganizer ? ' bk-two' : ''}`}>
    <div className="bk-col">{head}{side}</div>
    {view.isOrganizer && <Desk view={view} id={id} hold={hold} />}
  </main>;
}
