import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { DEALS, cookieName, dealReady, placeOf, pledgeCount, schoolEmail } from '@/lib/deal/pledge';
import { forgetAction } from './actions';
import { PledgeForm } from './form';

// A group deal opened from a QR code. On a laptop the whole page fits one screen: the title, a row of when / where /
// host across the page, then three columns: the photo over the map, the deal card with I'm in, who's in (the room,
// design B of public/demo/mockups-deal-overdrive.html) over about. A phone gets one column, the deal card first.

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const deal = DEALS[(await params).slug];
  return { title: deal ? `${deal.title} · Loopd` : 'Loopd', robots: { index: false } };
}

const pin = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M8 14.5s4.8-4.3 4.8-8a4.8 4.8 0 1 0-9.6 0c0 3.7 4.8 8 4.8 8Z" /><circle cx="8" cy="6.5" r="1.7" /></svg>;
const out = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5" /></svg>;
const stamp = (iso: string) => iso.replace(/[-:]|\.\d+/g, '');
const fmt = (iso: string, tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o }).format(new Date(iso));

export default async function DealPage({ params }: Props) {
  const { slug } = await params, deal = DEALS[slug];
  if (!deal) notFound();
  const ready = await dealReady(db()).catch(() => false);
  const count = ready ? await pledgeCount(db(), slug) : 0;
  const email = schoolEmail((await cookies()).get(cookieName(slug))?.value ?? '');
  const place = ready && email ? await placeOf(db(), slug, email) : null;
  const [first, second] = deal.steps, on = count >= first.at;
  const togo = (step: typeof first) => count >= step.at ? `${step.label} · on` : `${step.label} · ${step.at - count} to go`;
  const end = new Date(Date.parse(deal.startsAt) + 3 * 3600e3).toISOString(); // the end is a guess: three hours
  const venue = deal.where.split(',')[0], street = deal.where.split(',').slice(1).join(',').trim();

  // A chair: an animal once someone sits in it, otherwise empty (paler in the back room).
  const chairs = (from: number, to: number, back = false) => Array.from({ length: to - from }, (_, k) => from + k < count
    // eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals
    ? <img key={k} className="dl-face" style={{ animationDelay: `${(from + k) * 45}ms` }} src={`/animals/${String((from + k) % 48 + 1).padStart(2, '0')}.webp`} alt="" />
    : <i key={k} className={`dl-chair${back ? ' back' : ''}`} />);
  const half = (a: number, b: number) => Math.round((a + b) / 2);
  const open = second ? Math.max(0, Math.min(1, (count - first.at) / (second.at - first.at))) : 0;

  const join = !ready ? <p className="dl-fine">This opens soon.</p>
    : place ? <div className="dl-in">
        <b>You&apos;re in · #{place}</b>
        <p>{on ? `It's on. ${deal.organizer} will write to ${email} with how to pay him back.` : `${first.at - count} more and it's on. ${deal.organizer} will write to ${email}.`}</p>
        <form action={forgetAction.bind(null, slug)}><button type="submit" className="dl-pill">Not you?</button></form>
      </div>
    : <><PledgeForm slug={slug} label={"I'm in"} />
        <p className="dl-fine">{on ? `Two drinks held for you. Pay ${deal.organizer} back after.` : `Free to say yes. You pay only if ${first.at} come.`}</p></>;

  const calendar = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(deal.title)}&dates=${stamp(deal.startsAt)}/${stamp(end)}&location=${encodeURIComponent(`${deal.where}, ${deal.area}`)}&details=${encodeURIComponent(deal.about)}`;
  const directions = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${deal.where}, ${deal.area}, New York`)}`;
  const [lat, lon] = deal.at, box = [lon - .006, lat - .0025, lon + .006, lat + .0025].map(n => n.toFixed(4)).join('%2C');
  return <main className="dl">
    <h1 className="dl-title">{deal.title}</h1>

    {/* When, where and who hosts: one row of three across the page. */}
    <div className="dl-facts">
      <a className="dl-fact" href={calendar} target="_blank" rel="noopener noreferrer">
        <span className="dl-tile"><small>{fmt(deal.startsAt, deal.tz, { month: 'short' })}</small>{fmt(deal.startsAt, deal.tz, { day: 'numeric' })}</span>
        <span><b>{fmt(deal.startsAt, deal.tz, { weekday: 'long', month: 'long', day: 'numeric' })}</b>{fmt(deal.startsAt, deal.tz, { hour: 'numeric', minute: '2-digit' })} – {fmt(end, deal.tz, { hour: 'numeric', minute: '2-digit' })} · Add to calendar</span>
      </a>
      <a className="dl-fact" href={directions} target="_blank" rel="noopener noreferrer">
        <span className="dl-tile">{pin}</span>
        <span><b>{venue} {out}</b>{street}, {deal.area}</span>
      </a>
      <p className="dl-fact">
        <span className="dl-tile dl-ini" aria-hidden="true">{deal.host[0]}</span>
        <span><b>Hosted by {deal.host}</b>Cornell Tech</span>
      </p>
    </div>

    <figure className="dl-cover">
      {/* eslint-disable-next-line @next/next/no-img-element -- a stand-in photo from Unsplash until the venue sends one */}
      <img src={deal.photo} alt={`Inside ${venue}`} />
    </figure>
    <iframe className="dl-map" title={`Map of ${deal.where}`} src={`https://www.openstreetmap.org/export/embed.html?bbox=${box}&layer=mapnik&marker=${lat}%2C${lon}`} />

    <section className="dl-deal" aria-label="The deal">
      <p className="dl-deal-top"><span>Group deal</span><span>{count} in</span></p>
      <div className="dl-deal-body">
        <div className="dl-step">
          <b>{first.offer}{first.was && <s>{first.was}</s>}</b>
          <i className="dl-meter" style={{ '--fill': `${Math.min(100, count / first.at * 100)}%` } as CSSProperties} />
          <span>{togo(first)}</span>
        </div>
        {second && <div className="dl-step dl-step-2"><b>{second.offer}</b><span>{togo(second)}</span></div>}
        <ol className="dl-how">
          <li>Say you&apos;re in with your Cornell email. Free to say yes.</li>
          <li>At {first.at}, it&apos;s on: {deal.organizer} writes to you with how to pay him back.</li>
          <li>Come {fmt(deal.startsAt, deal.tz, { weekday: 'long' })} from {fmt(deal.startsAt, deal.tz, { hour: 'numeric', minute: '2-digit' })}.</li>
        </ol>
        <div className="dl-join">{join}</div>
      </div>
    </section>

    <section className="dl-who" aria-label={`${count} in`}>
      <h2 className="dl-h">Who&apos;s in<span>{count}</span></h2>
      <div className="dl-plan">
        <div className="dl-room">
          <h3>Front table <span>{Math.min(count, first.at)} of {first.at}</span></h3>
          <div className="dl-table">
            <div className="dl-chairs">{chairs(0, half(0, first.at))}</div>
            <div className="dl-wood">{venue}</div>
            <div className="dl-chairs">{chairs(half(0, first.at), first.at)}</div>
          </div>
        </div>
        {second && <div className={`dl-room dl-back${count >= second.at ? ' open' : ''}`}>
          <h3>The back room <span>at {second.at}</span></h3>
          <div className="dl-table dl-inside">
            <div className="dl-chairs">{chairs(first.at, half(first.at, second.at), true)}</div>
            <div className="dl-wood">Back room</div>
            <div className="dl-chairs">{chairs(half(first.at, second.at), second.at, true)}</div>
          </div>
          {count < second.at && <div className="dl-door" style={{ '--open': `${Math.round(open * 100)}%` } as CSSProperties}>
            <span><b>{second.at - count} more</b>and the door opens</span>
          </div>}
        </div>}
      </div>
    </section>

    <section className="dl-about">
      <h2 className="dl-h">About</h2>
      <p>{deal.about}</p>
    </section>
  </main>;
}
