import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { DEALS, cookieName, type Deal, type Step, cameBy, dealEmail, dealReady, knownEmail, placeOf, pledgeCount, pledgers, viaOf } from '@/lib/deal/pledge';
import { LIVE } from '@/lib/live';
import { BarPass, type BarPassProps } from './bar-pass';
import { accountPledge, passFor } from '@/lib/deal/account';
import { campusViewer } from '@/lib/campus/session';
import { deckCards, mineOn, pactReady } from '@/lib/campus/pact';
import { classDeck, classmateOf, youCookie, type Classmate } from '@/lib/deal/classmates';
import { fromOf, fromToken } from '@/lib/campus/pact-send';
import { appUrl } from '@/lib/url';
import { forgetAction, removeAction } from './actions';
import { addressedScope } from '@/lib/emba/groups';
import { ROOT_SLUG } from '@/lib/emba/group-path';
import { chipPage } from '@/lib/chip/chip';
import { ChipWindow } from '@/app/chip/window';
import '@/app/chip/chip.css';
import { PledgeForm, SendLink } from './form';
import { PrintStillMap } from '@/components/campus/print-still-map';
import { PactAnswer, type PactProps } from './pact';
import { clubOfEmail } from '@/lib/clubs/official';
import { gamesHref } from '@/lib/clubs/bar';
import { GameIcon } from '@/components/campus/game-icons';
import { logged } from '@/lib/errors/logged';

// A group deal opened from a QR code. On a laptop the whole page fits one screen: the title, a row of when / where /
// host across the page, then three columns: the photo over the map, the deal card with I'm in, who's in (the room,
// design B of public/demo/mockups-deal-overdrive.html) over about. A phone gets one column, the deal card first.

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

const say = (deal: Deal, o: Intl.DateTimeFormatOptions) => fmt(deal.startsAt, deal.tz, o);
/**
 * What the people sheet needs (openspec im-in-if): this phone's person and their side, the deck by first name, and the
 * links to share. `from`: a shared link's token; its sender is named only when they are in.
 */
async function pactProps(slug: string, email: string | null, place: number | null, count: number, inLine: string, fine: string, from: string | string[] | undefined, me: Classmate | null, hint: string | null, via: string | null): Promise<PactProps> {
  const deal = DEALS[slug], q = db(), [first] = deal.steps, venue = deal.where.split(',')[0];
  const mine = email ? await mineOn(q, slug, email) : null;
  // A classmate on their own link sees the class, in their order, their people first (deal-people-from-the-class D3-D5).
  const classView = me ? await classDeck(q, slug, me) : null;
  const firstIds = new Set(classView?.first.map(c => c.id));
  const state = place ? 'in' : mine?.last === 'maybe' ? 'maybe' : mine?.last === 'cant' ? 'cant' : 'new';
  const when = `${say(deal, { weekday: 'short' })} ${say(deal, { hour: 'numeric', minute: '2-digit' })}`;
  const deal20 = deal.perk ? `Everyone in gets ${deal.perk}.` : first ? count >= first.at ? `It’s on: ${first.offer}.` : `At ${first.at} it’s ${first.offer}.` : '';
  const sender = state === 'new' || state === 'cant' ? await fromOf(q, typeof from === 'string' ? from : undefined, slug) : null;
  return {
    slug, state, place, count, fine, inLine, title: deal.title, photo: deal.photo ?? null, anyone: !!deal.anyone, hint, via,
    // Once in on a deal with a bar code, the code card says who they are: the pills and the line under it are enough.
    compact: state === 'in' && !!deal.pass,
    me: { email, name: me?.name ?? mine?.name ?? null, face: mine?.face ?? null },
    classmate: !!me,
    deck: classView ? [...classView.first, ...classView.deck.filter(c => !firstIds.has(c.id))] : await deckCards(q, slug, email),
    first: classView?.first ?? [],
    picks: mine?.picks ?? [], words: mine?.words ?? null, with: mine?.with ?? [], proven: mine?.proven ?? false,
    from: sender && sender.id !== mine?.party ? { token: String(from), name: sender.name, face: sender.face } : null,
    share: state === 'in' ? {
      text: `I’m in for ${deal.title}, ${when} at ${venue}. ${count} so far. ${deal20} Coming?`.replace(/\s+/g, ' '),
      url: appUrl(mine ? `/deal/${slug}?from=${fromToken(mine.party, slug)}` : `/deal/${slug}`),
    } : null,
    invite: { text: `${deal.title}, ${when} at ${venue}. ${count} in so far. ${deal20} Coming?`.replace(/\s+/g, ' '), url: appUrl(`/deal/${slug}`) },
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const deal = DEALS[(await params).slug];
  if (!deal) return { title: 'Loopd' };
  // What a sent link shows in Messages or WhatsApp: the event, when and where, and its picture.
  const title = `${deal.title} · Loopd`, description = `${say(deal, { weekday: 'long', month: 'long', day: 'numeric' })}, ${say(deal, { hour: 'numeric', minute: '2-digit' })} · ${deal.where.split(',')[0]}, ${deal.area}${deal.perk ? ` · ${deal.perk} for everyone in` : ''}`;
  const share = deal.share ?? deal.photo, images = share ? [deal.share ? { url: `${LIVE}${share}`, width: 1200, height: 630, alt: deal.title } : `${LIVE}${share}`] : undefined;
  return { title, description, robots: { index: false }, openGraph: { title: deal.title, description, images, url: `${LIVE}/deal/${deal.slug}`, siteName: 'Loopd', type: 'website' }, twitter: { card: deal.photo ? 'summary_large_image' : 'summary', title: deal.title, description, images } };
}

const pin = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M8 14.5s4.8-4.3 4.8-8a4.8 4.8 0 1 0-9.6 0c0 3.7 4.8 8 4.8 8Z" /><circle cx="8" cy="6.5" r="1.7" /></svg>;
const out = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5" /></svg>;
const stamp = (iso: string) => iso.replace(/[-:]|\.\d+/g, '');
const fmt = (iso: string, tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o }).format(new Date(iso));

export default async function DealPage({ params, searchParams }: Props) {
  const { slug } = await params, deal = DEALS[slug];
  if (!deal) notFound();
  const ready = await dealReady(db()).catch(logged('deal/[slug]: dealReady', false));
  const count = ready ? await pledgeCount(db(), slug) : 0;
  const jar = await cookies();
  // A personal link is the only way a phone is a classmate; otherwise the address typed on this phone, if any.
  // Signed in, the account's address counts too, so an answer given on another phone is known here.
  const me = deal.cohort && ready ? await classmateOf(db(), slug, jar.get(youCookie(slug))?.value).catch(logged('deal/[slug]: classmateOf', null)) : null;
  const viewer = await campusViewer().catch(logged('deal/[slug]: campusViewer', null)), kept = jar.get(cookieName(slug))?.value;
  // Signed in, and this phone holds no address that is in: the account's own I'm in, under whichever of its addresses
  // it was given. (An address typed here once, and not in, used to hide the account's own yes.) An empty cookie is
  // "Not you?": the account stays forgotten on this browser.
  const typed = kept ? dealEmail(slug, kept) : null, typedIn = typed && ready ? await placeOf(db(), slug, typed) : null;
  const theirs = !me && kept !== '' && !typedIn && viewer && ready ? await accountPledge(db(), slug, viewer.personId, viewer.principal.verifiedEmail).catch(logged('deal/[slug]: accountPledge', null)) : null;
  const email = me?.email ?? theirs ?? knownEmail(slug, kept, viewer?.principal?.verifiedEmail);
  const place = ready && email ? await placeOf(db(), slug, email) : null;
  // The admin sees who they are: a name on each face and the list under the room. Everyone else sees animals only.
  const admin = !!viewer?.admin, who = admin && ready ? await pledgers(db(), slug) : null;
  // Someone signed in starts with their own email in the field; a marked visit (the QR code's ?via=qr) is counted.
  const search = await searchParams, via = viaOf(search.via), hint = dealEmail(slug, viewer?.principal?.verifiedEmail ?? '');
  if (ready) await cameBy(db(), slug, 'via_arrived', via);
  const named = (at: number) => who?.[at] ? who[at].name ?? who[at].email.split('@')[0] : undefined;
  // No steps: a plain RSVP. The card says how many are coming and the room has a seat for each, with room to spare.
  const [first, second] = deal.steps, rsvp = !first, on = rsvp || count >= first.at;
  const togo = (step: Step) => count >= step.at ? `${step.label} · on` : `${step.label} · ${step.at - count} to go`;
  const end = deal.endsAt ?? new Date(Date.parse(deal.startsAt) + 3 * 3600e3).toISOString(); // without an end, a guess: three hours
  const venue = deal.where.split(',')[0], street = deal.where.split(',').slice(1).join(',').trim();

  // A chair: an animal once someone sits in it, otherwise empty (paler in the back room).
  const chairs = (from: number, to: number, back = false) => Array.from({ length: to - from }, (_, k) => from + k < count
    // eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals
    ? <img key={k} className="dl-face" style={{ animationDelay: `${(from + k) * 45}ms` }} src={`/animals/${String((from + k) % 48 + 1).padStart(2, '0')}.webp`} alt={named(from + k) ?? ''} title={named(from + k)} />
    : <i key={k} className={`dl-chair${back ? ' back' : ''}`} />);
  const open = second ? Math.max(0, Math.min(1, (count - first.at) / (second.at - first.at))) : 0;

  const hours = `${fmt(deal.startsAt, deal.tz, { hour: 'numeric', minute: '2-digit' })} – ${fmt(end, deal.tz, { hour: 'numeric', minute: '2-digit' })}`;
  // A perk is everyone's from the first yes: nothing to reach, nobody to pay back. Its steps are only the count's goals.
  const inLine = deal.perk ? `${deal.perk} are yours, ${hours}. ${deal.organizer} will write to ${email} before it starts.` : rsvp ? `${deal.organizer} will write to ${email} before it starts.` : on ? `It's on. ${deal.organizer} will write to ${email} with how to pay him back.` : `${first.at - count} more and it's on. ${deal.organizer} will write to ${email}.`;
  const fine = deal.perk ? `Free to say yes. Everyone in gets ${deal.perk}.` : rsvp ? 'Free. Bring your group.' : on ? `Two drinks held for you. Pay ${deal.organizer} back after.` : `Free to say yes. You pay only if ${first.at} come.`;
  const pact = deal.pact && ready && await pactReady(db()).catch(logged('deal/[slug]: pactReady', false)) ? await pactProps(slug, email, place, count, inLine, fine, search.from, me, hint, via) : null;

  const calendar = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(deal.title)}&dates=${stamp(deal.startsAt)}/${stamp(end)}&location=${encodeURIComponent(`${deal.where}, ${deal.area}`)}&details=${encodeURIComponent(deal.about)}`;
  const join = !ready ? <p className="dl-fine">This opens soon.</p>
    : pact ? <PactAnswer {...pact} />
    : place ? <div className="dl-in">
        <b>You&apos;re in · #{place}</b>
        <p>{inLine}</p>
        <form action={forgetAction.bind(null, slug)}><button type="submit" className="dl-pill">Not you?</button></form>
        {/* What is left to do once in: keep the date, and bring the group. */}
        <div className="dl-seg two dl-next"><a className="dl-b go" href={calendar} target="_blank" rel="noopener noreferrer">Add to calendar</a><SendLink text={`${deal.title}, ${say(deal, { weekday: 'short' })} ${say(deal, { hour: 'numeric', minute: '2-digit' })} at ${venue}. ${count} in so far. Coming?`} url={appUrl(`/deal/${slug}`)} /></div>
      </div>
    : <><PledgeForm slug={slug} label={"I'm in"} anyone={deal.anyone} hint={hint} via={via} />
        <p className="dl-fine">{fine}</p></>;

  // Once in, the code to show at the bar takes the deal card's place (public/demo/mockups-bar-code.html, "A, with B's card").
  const pass: BarPassProps | null = deal.pass && pact && place && email ? await passFor(db(), slug, email, { place, name: pact.me.name }) : null;

  // The Loopd Pay button (lib/deal/pledge.ts, `pay`): there only while that group takes gifts and this server can take cards.
  const payKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';
  const payScope = deal.pay && payKey ? await addressedScope(db(), deal.pay, ROOT_SLUG).catch(logged('deal/[slug]: addressedScope', null)) : null;
  const payPage = payScope ? await chipPage(db(), payScope).catch(logged('deal/[slug]: chipPage', null)) : null;

  // Once in, a classmate on a club's class list is offered the club's games (public/demo/mockups-classmate-games-only.html, 1).
  const classClub = place && email ? await clubOfEmail(db(), email).catch(logged('deal/[slug]: clubOfEmail', null)) : null;
  const know = classClub && <a className="dl-know" href={gamesHref(classClub.namespace)}>
    <GameIcon game="close" className="dl-know-ic" />
    <span><b>Know your class</b>Quick games with {classClub.name}, while you wait.</span>
    <span className="dl-know-go">Play</span>
  </a>;

  const directions = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${deal.where}, ${deal.area}, New York`)}`;
  const seats = Math.max(20, Math.ceil((count + 1) / 10) * 10);
  return <main className={`dl${deal.photo ? '' : ' dl-nophoto'}`}>
    <h1 className="dl-title">{deal.title}</h1>

    {/* When, where and who hosts: one row of three across the page. */}
    <div className={`dl-facts${payScope && payPage ? ' dl-paid' : ''}`}>
      <a className="dl-fact" href={calendar} target="_blank" rel="noopener noreferrer">
        <span className="dl-tile"><small>{fmt(deal.startsAt, deal.tz, { month: 'short' })}</small>{fmt(deal.startsAt, deal.tz, { day: 'numeric' })}</span>
        <span><b>{fmt(deal.startsAt, deal.tz, { weekday: 'long', month: 'long', day: 'numeric' })}</b>{fmt(deal.startsAt, deal.tz, { hour: 'numeric', minute: '2-digit' })} – {fmt(end, deal.tz, { hour: 'numeric', minute: '2-digit' })} · Add to calendar</span>
      </a>
      <a className="dl-fact" href={directions} target="_blank" rel="noopener noreferrer">
        <span className="dl-tile">{pin}</span>
        <span><b>{venue} {out}</b>{street}, {deal.area}</span>
      </a>
      <p className="dl-fact">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed logo */}
        {deal.hostLogo ? <img className="dl-tile dl-logo" src={deal.hostLogo} alt="" /> : <span className="dl-tile dl-ini" aria-hidden="true">{deal.host[0]}</span>}
        <span><b>Hosted by {deal.host}</b>Cornell Tech</span>
      </p>
    </div>
    {/* Giving opens in a window over this page; the button sits at the end of the host's line, so nothing moves. */}
    {payScope && payPage && <div className="ch-here dl-pay"><ChipWindow scope={payScope} path={`/chip/${deal.pay}`} group={payPage.group} presets={payPage.presets} stripeKey={payKey} back={null} /></div>}

    {deal.photo && <figure className="dl-cover">
      {/* eslint-disable-next-line @next/next/no-img-element -- one fixed picture, already sized for the page */}
      <img src={deal.photo} alt={deal.title} />
    </figure>}
    <PrintStillMap at={deal.at} venue={venue} title={deal.where} />

    {pass ? <section className="dl-deal dl-deal-pass" aria-label="Your code">
      <BarPass {...pass} />
      {first && <div className="dl-pass-goal">
        <p>{count >= first.at ? <>{first.offer} · reached</> : <>You&apos;re #{place} toward {first.offer}</>}<small>{Math.min(count, first.at)} of {first.at}</small></p>
        <i className="dl-meter" style={{ '--fill': `${Math.min(100, count / first.at * 100)}%` } as CSSProperties} />
      </div>}
      <div className="dl-join">{join}</div>
      {know}
    </section> : <section className="dl-deal" aria-label="The deal">
      <p className="dl-deal-top"><span>{rsvp ? 'RSVP' : deal.perk ? 'Everyone in' : 'Group deal'}</span><span>{count} in</span></p>
      <div className="dl-deal-body">
        {deal.perk && <div className="dl-step"><b>{deal.perk}</b><span>For everyone who says they&apos;re in · {hours}</span></div>}
        {first && <div className={`dl-step${deal.perk ? ' dl-step-2' : ''}`}>
          <b>{first.offer}{first.was && <s>{first.was}</s>}</b>
          <i className="dl-meter" style={{ '--fill': `${Math.min(100, count / first.at * 100)}%` } as CSSProperties} />
          <span>{togo(first)}</span>
        </div>}
        {second && <div className="dl-step dl-step-2"><b>{second.offer}</b><span>{togo(second)}</span></div>}
        <ol className="dl-how">
          <li>{deal.anyone ? <>Say you&apos;re in with your email. Anyone can.</> : <>Say you&apos;re in with your Cornell email. Free to say yes.</>}</li>
          <li>{deal.pass && deal.perk ? <>You get a code. Show it at the bar for {deal.perk}.</> : deal.perk ? <>Everyone in gets {deal.perk} at {venue}.</> : first ? <>At {first.at}, it&apos;s on: {deal.organizer} writes to you with how to pay him back.</> : <>{deal.organizer} writes to you before it starts.</>}</li>
          <li>Come {fmt(deal.startsAt, deal.tz, { weekday: 'long' })} {deal.endsAt ? <>any time, {hours}</> : <>from {fmt(deal.startsAt, deal.tz, { hour: 'numeric', minute: '2-digit' })}</>}.</li>
        </ol>
        <div className="dl-join">{join}</div>
        {know}
      </div>
    </section>}

    {/* Who's in, drawn as a printed floor plan in the campus map's Print look (app/c/campus.css .cs-near): ink lines
        with the school colour printed a little off register, halftone for what is not open yet, a postage stamp. */}
    <section className="dl-who dl-sheet" aria-label={`${count} in`}>
      <header className="dl-band">
        <p>Floor plan · {venue} · {street}</p>
        <h2>Who&apos;s in · {count}</h2>
      </header>
      <div className="dl-floor">
        {first ? <div className="dl-room">
          <h3>{second ? 'Front table' : 'The room'} <span>{Math.min(count, first.at)} of {first.at}</span></h3>
          <div className="dl-chairs">{chairs(0, first.at)}</div>
        </div> : <div className="dl-room">
          <h3>The room <span>{count} in</span></h3>
          <div className="dl-chairs">{chairs(0, seats)}</div>
        </div>}
        {second && <div className={`dl-room dl-back${count >= second.at ? ' open' : ''}`}>
          <h3>The back room <span>at {second.at}</span></h3>
          <div className="dl-chairs dl-inside">{chairs(first.at, second.at, true)}</div>
          {count < second.at && <div className="dl-door" style={{ '--open': `${Math.round(open * 100)}%` } as CSSProperties}>
            <span className="dl-stamp"><span><b>{second.at - count} more</b><small>opens the door</small></span></span>
          </div>}
        </div>}
        {who && who.length > 0 && <div className="dl-room">
          <h3>Names <span>only you see this</span></h3>
          <ol className="dl-names">{who.map(each => <li key={each.email}><span><b>{each.name ?? each.email.split('@')[0]}</b><small>{each.email}{each.via && <> · via {each.via}</>}</small></span><form action={removeAction.bind(null, slug, each.email)}><button className="dl-chip dl-remove" aria-label={`Remove ${each.name ?? each.email}`}>Remove</button></form></li>)}</ol>
        </div>}
      </div>
    </section>

    <section className="dl-about">
      <h2 className="dl-deal-top">About</h2>
      <p>{deal.about}</p>
    </section>
  </main>;
}
