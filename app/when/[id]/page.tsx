import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { db } from '@/lib/db';
import { getSignedInPrincipal } from '@/lib/emba/portal-session';
import { clerkPortalConfigured } from '@/lib/emba/clerk-identity';
import { listCampuses } from '@/lib/campus/listings';
import { schoolOf } from '@/lib/campus/schools';
import { DoorSignIn } from '@/components/campus/door-sign-in';
import { facesOf } from '@/lib/when/faces';
import { claimGuest, guestOf, guestsOn } from '@/lib/when/guests';
import { pollView, type Person, type PollView } from '@/lib/when/polls';
import { dayText, mapUrl, meetingSpan, shareMessage } from '@/lib/when/send';
import { lengthText, slotLabel, slotsOf, type Threshold } from '@/lib/when/slots';
import { inviteEmailAction, saveAnswerAction } from '../actions';
import { guestKey } from '../guest-key';
import { Face, Panel, Seats, Ticket, Tile, type Shown } from '../parts';
import { Grid } from './grid';
import { Ways } from './ways';
import { Copy, CopyLink, Opened, Pick } from './pick';
import { pollClub, pollGroup } from '@/lib/when/groups';
import { placeSpot } from '@/lib/when/places';
import { logged } from '@/lib/errors/logged';

type Props = { params: Promise<{ id: string }>; searchParams?: Promise<{ edit?: string; pick?: string; in?: string }> };
const REACHED: Record<Threshold, string> = { majority: 'majority reached', two_thirds: 'two thirds reached', everyone: 'everyone can' };
const zoneName = (zone: string) => new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortGeneric' }).formatToParts(new Date()).find(part => part.type === 'timeZoneName')?.value ?? zone;

/** The club a poll is from, read once for the page and the words about it. */
const clubOf = cache((id: string) => pollClub(db(), id).catch(logged('when/[id]: pollClub', null)));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const view = await pollView(db(), null, (await params).id).catch(logged('when/[id]: pollView', null));
  // The address is the key to the poll, so it is kept out of search.
  // What a chat app writes beside the poll's picture (opengraph-image.tsx) when the link is pasted.
  const title = view ? `${view.title} · Loopd` : 'Loopd', zone = view?.frame.timezone ?? 'UTC';
  const club = view ? await clubOf(view.id) : null, asker = view ? `${view.organizer.name}${club ? ` of ${club.name}` : ''}` : '';
  const description = !view ? undefined : view.chosen ? `It is on: ${dayText(view.chosen.at, zone)}, ${meetingSpan(view.chosen, zone)}. Add it to your calendar.` : `${asker} asks when you can make it. Add your times.`;
  return { title, description, robots: { index: false }, openGraph: { title: view?.title ?? 'Loopd', description, siteName: 'Loopd', type: 'website' }, twitter: { card: 'summary_large_image', title: view?.title ?? 'Loopd', description } };
}

/** A poll's name for its ticket: a word with a hyphen in it ("Dan-o-palooza") stays whole and goes to the next line, unless it is too long to. */
const whole = (title: string) => title.split(/(\S*-\S*)/).map((part, n) => n % 2 && part.length <= 22 ? <span key={n} style={{ whiteSpace: 'nowrap' }}>{part}</span> : part);

/** The words to pass on by hand, with a way to send them and a way to copy them. */
function PassOn({ tab, view }: { tab: string; view: PollView }) {
  const message = shareMessage(view);
  return <Panel tab={tab}><p className="wn-msg" title={message}>{message}</p><div className="wn-acts">
    <Copy text={message} /><a className="cs-btn" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
  </div></Panel>;
}

// Loopd When, one poll: to answer while it is open, for its organizer to pick the time, and the result once it is sent.
export default async function WhenPage({ params, searchParams }: Props) {
  const { id } = await params, query = await searchParams ?? {}, who = await getSignedInPrincipal(), key = await guestKey();
  // Someone who answered with only a name and has now signed in: those answers become their account's.
  if (who && key) await claimGuest(db(), who, key).catch(error => console.error('when claim', error));
  const guest = who ? null : await guestOf(db(), key).catch(logged('when/[id]: guestOf', null)), viewer = who ?? guest;
  const view = await pollView(db(), viewer, id);
  if (!view) notFound();
  // Everything else the page shows waits only on the poll, so it is read together and not one after the other.
  const [guests, faces, spot, group, club, campuses] = await Promise.all([
    // Until the guest table is there (supabase/migrations/20261122020000_when_guest.sql) there are no guests, and the page still opens.
    guestsOn(db(), view.id).catch(logged('when/[id]: guestsOn', new Map<string, { email: string | null }>())),
    facesOf(db(), [...view.answered.map(each => each.personId), view.organizer.personId, ...(who ? [who.personId] : [])]),
    // A place the campus list knows opens at its own spot, under the name the list has for it; any other is searched for by the words typed.
    view.place ? placeSpot(db(), view.organizer.personId, view.place).catch(logged('when/[id]: placeSpot', null)) : null,
    pollGroup(db(), who, view.id), clubOf(view.id),
    // For the sign-in card beside the poll's ticket at ?in=1.
    who ? [] : listCampuses(db())]);
  const zone = view.frame.timezone, here = `/when/${view.id}`;
  const shown = (each: Person): Shown => ({ ...each, face: guests.has(each.personId) ? '' : faces.get(each.personId) ?? '/animals/01.webp' }), answered = view.answered.map(shown);
  const count = <span><b>{view.answered.length} of {view.size}</b> have answered</span>;
  const top = view.best[0]?.people.length ?? 0, met = top >= view.needed;

  // The result: the time is set.
  // Where it is, as a pill that opens the place on a map.
  const place = view.place && <a className="cs-pill wn-place" href={spot ? mapUrl(spot.name, spot) : mapUrl(view.place)} target="_blank" rel="noreferrer">{view.place}</a>;
  // Who it is from, on the ticket: an official club to anyone with the link, any other group to its own members.
  const from = club ?? (group && { name: group.name, href: group.href, picture: null });
  // eslint-disable-next-line @next/next/no-img-element -- a drawing served from the database at its own address
  const fromTag = from && <Link className={`wn-gtag${from.picture ? '' : ' plain'}`} href={from.href} aria-label={`From ${from.name}`}>{from.picture && <img src={from.picture} alt="" />}{from.name}</Link>;
  if (view.chosen && !query.edit) {
    const label = slotLabel(view.chosen.at, zone), isIn = view.chosen.in.map(shown), out = view.chosen.out.map(shown), me = viewer?.personId ?? null, sentTo = guest ? guests.get(guest.personId)?.email : null;
    const size = Math.max(view.size, isIn.length + out.length), mine = [...isIn, ...out].find(each => each.personId === me);
    const row = (each: Shown, inIt: boolean) => each.personId === me
      ? <li key={each.personId} className="now"><Face of={each} /><b>You</b><span className={`cs-pill${inIt ? ' hot' : ''}`}>{inIt ? 'You\'re in' : 'Can\'t make it'}</span></li>
      : <li key={each.personId} className={inIt ? '' : 'out'}><Face of={each} /><b>{each.name}</b><span className={`cs-pill${inIt ? ' yes' : ''}`}>{inIt ? each.personId === view.organizer.personId ? 'In · asked' : 'In' : 'Can\'t make it'}</span></li>;
    return <main className="wn">
      <Opened pollId={view.id} />
      <Ticket met={isIn.length >= view.needed} tile={<Tile met top={label.dow} big={`${label.date} ${label.month}`} />}
        stub={<><Seats people={isIn} size={size} me={me} /><span><b>{isIn.length} of {size}</b> can make it{isIn.length >= view.needed ? ` · ${REACHED[view.threshold]}` : ''}</span></>}>
        <h1 className="xl">{label.dowLong}, {meetingSpan(view.chosen, zone)}. <em>It&apos;s on.</em></h1>
        {(fromTag || place) && <p>{fromTag}{place && <>At {place}</>}</p>}
      </Ticket>
      {view.chosen.note && <Panel tab={`${view.organizer.name} says`}><p className="wn-msg">{view.chosen.note}</p></Panel>}
      <Panel tab={view.title}><ul className="wn-rows">
        {mine && row(mine, isIn.includes(mine))}{isIn.filter(each => each !== mine).map(each => row(each, true))}{out.filter(each => each !== mine).map(each => row(each, false))}
      </ul></Panel>
      <a className="cs-btn go wn-big" href={`${here}/calendar.ics`} download>Add to my calendar</a>
      {who && (mine || view.isOrganizer) && <p className="wn-note">Also in your email, with the invite attached.</p>}
      {sentTo && isIn.includes(mine!) && <p className="wn-note">Also sent to {sentTo}, with the invite attached.</p>}
      <div className="wn-acts wn-mid">
        <Link className="cs-btn sm" href={`${here}?edit=1`}>{mine || who ? 'Update your answer' : 'Add your times'}</Link>
        {!view.isOrganizer && <Link className="cs-btn sm" href="/when/new">Find a time for your own group</Link>}
        {who && (mine || view.isOrganizer) && <Link className="cs-btn sm" href={`${here}/again`}>Ask the group again</Link>}
        {who && <Link className="cs-btn sm" href="/when">Your polls</Link>}
      </div>
      {view.isOrganizer && <PassOn tab="Tell the rest" view={view} />}
    </main>;
  }

  // The organizer picks: once the poll is ready for them, or sooner if they ask to.
  if (view.status === 'open' && view.isOrganizer && view.best.length > 0 && (view.ready || query.pick) && !query.edit) {
    return <main className="wn">
      <Ticket tile={<Tile met={met} top={view.ready ? 'Ready' : 'So far'} big={`${top} of ${view.size}`} />} stub={<><Seats people={answered} size={view.size} />{count}</>}>
        <h1 className="xl">{met ? 'Enough can make it.' : view.ready ? 'Answers are in.' : 'Not everyone has answered.'} <em>Pick the time.</em></h1>
      </Ticket>
      <Pick pollId={view.id} minutes={view.minutes} step={view.frame.step} goesTo={new Set([view.organizer.personId, ...view.answered.map(each => each.personId).filter(each => guests.get(each)?.email !== null)]).size} as={view.organizer.name}
        choices={view.best.map(slot => { const label = slotLabel(slot.at, zone), n = slot.people.length; return { at: slot.at, dow: label.dow, date: `${label.date} ${label.month}`, time: label.time, hour: label.hour, minute: label.minute, line: `${n} of ${view.size}${n >= view.needed ? ` · ${REACHED[view.threshold]}` : ''}`, people: slot.people.map(shown) }; })} />
      <div className="wn-acts wn-mid"><Link className="cs-btn sm" href={`${here}?edit=1`}>Change my times</Link><Link className="cs-btn sm" href={`${here}/change`}>Edit the poll</Link><Link className="cs-btn sm" href="/when">Your polls</Link></div>
    </main>;
  }

  // Answering, or looking before signing in. The ticket says who asked; its stub, drawn by the grid, says who can make a time.
  const slots = slotsOf(view.frame), set = view.chosen && slotLabel(view.chosen.at, zone);
  const free = Object.fromEntries(Object.entries(view.free).map(([at, people]) => [at, people.filter(each => each.personId !== viewer?.personId).map(shown)]));
  const tile = <Face of={shown(view.organizer)} />;
  const title = <><h1>{whole(view.title)}</h1>
    <p>{fromTag}{view.organizer.name} asked for {lengthText(view.minutes)}{place && <> at {place}</>} · {view.answered.length} of {view.size} answered{group && group.guests > 0 ? ` (${group.guests} from outside ${group.name})` : ''}{set && ` · set for ${set.dow} ${set.time}`}</p></>;
  const best = view.best.map(slot => { const label = slotLabel(slot.at, zone); return { at: slot.at, dow: label.dow, date: `${label.date} ${label.month}`, time: label.time, line: `${slot.people.length} of ${view.size} can make it`, people: slot.people.map(shown) }; });
  const mine = view.isOrganizer && !view.chosen;
  // The sign-in card beside the poll's ticket at ?in=1. The usual way in is the bar's "Sign in", which opens over the poll.
  const schools = campuses.filter(campus => schoolOf(campus.slug) === campus.slug).map(({ slug, name, domains }) => ({ slug, name, domains }));
  const door = <DoorSignIn schools={schools} routing="hash" configured={clerkPortalConfigured()} back={here} />;
  const tail = <CopyLink />;
  // Under both columns, on one line on a laptop: the message to pass on, then the other places to go.
  const band = (mine || view.chosen || who) && <div className="wn-band">
    {mine && <PassOn tab="Pass it on" view={view} />}
    <div className="wn-acts wn-mid">
      {view.chosen && <Link className="cs-btn sm" href={here}>Back to the result</Link>}
      {mine && view.best.length > 0 && <Link className="cs-btn sm" href={`${here}?pick=1`}>Pick the time now</Link>}
      {mine && <Link className="cs-btn sm" href={`${here}/change`}>Edit the poll</Link>}
      {group && <Link className="cs-btn sm" href={group.href}>{group.name}</Link>}
      {who && <Link className="cs-btn sm" href="/when">Your polls</Link>}
    </div>
  </div>;
  // Signing in, without leaving the poll: its ticket, the sign-in card, and straight back here afterwards.
  if (!who && query.in) {
    return <main className="wn wn-in">
      <div className="wn-col"><Ticket tile={tile} stub="Sign in and you are back on this poll, ready to add your times.">{title}</Ticket>
        <div className="wn-acts wn-mid"><Link className="cs-btn sm" href={here}>Back to the poll</Link></div></div>
      {door}
    </main>;
  }
  const zonePill = <span className="cs-pill">Times are in {zoneName(zone)}</span>;
  return <main className="wn wn-two wn-fit">
    <Opened pollId={view.id} />
    {who
      ? <Grid slots={slots} free={free} me={shown({ personId: who.personId, name: 'You' })} mine={view.mine?.slots ?? []} draft={view.mine?.draft ?? false} onSave={saveAnswerAction.bind(null, view.id)} tile={tile} title={title} best={best} tail={tail} size={view.size}
          tab={view.mine?.draft ? 'Your times from last time. Change them, then save' : undefined}
          after={view.chosen ? 'Saved. The time stays as it is.' : who.verifiedEmail ? `The result comes to ${who.verifiedEmail}` : 'Saved. You get an email when the time is set.'}>{zonePill}</Grid>
      : <Grid slots={slots} free={free} me={{ personId: guest?.personId ?? 'guest', name: guest?.name ?? '', face: '' }} mine={view.mine?.slots ?? []} onSave={saveAnswerAction.bind(null, view.id)} tile={tile} title={title} best={best} tail={tail} size={view.size}
          guest={{ name: guest?.name ?? '', email: guest ? guests.get(guest.personId)?.email ?? null : null }} onEmail={inviteEmailAction.bind(null, view.id)} ways={<Ways back={here} configured={clerkPortalConfigured()} />}>{zonePill}</Grid>}
    {band}
  </main>;
}
