import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { DEALS, cookieName, dealReady, placeOf, pledgeCount, schoolEmail } from '@/lib/deal/pledge';
import { forgetAction } from './actions';
import { PledgeForm } from './form';
import '../deal.css';

// A group deal opened from a QR code: the count toward each step, and I'm in with a Cornell email. No sign-in.
// The look is public/demo/mockups-granny-annies.html.

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const deal = DEALS[(await params).slug];
  return { title: deal ? `${deal.title} · Loopd` : 'Loopd', robots: { index: false } };
}

export default async function DealPage({ params }: Props) {
  const { slug } = await params, deal = DEALS[slug];
  if (!deal) notFound();
  const ready = await dealReady(db()).catch(() => false);
  const count = ready ? await pledgeCount(db(), slug) : 0;
  const email = schoolEmail((await cookies()).get(cookieName(slug))?.value ?? '');
  const place = ready && email ? await placeOf(db(), slug, email) : null;
  const [first] = deal.steps, top = deal.steps[deal.steps.length - 1].at * 1.1, on = count >= first.at;
  const next = deal.steps.find(step => count < step.at);

  return <main className="dl">
    <div className="dl-bar"><i aria-hidden="true" />Loopd<span className="dl-sp" /><span className="dl-tag">Cornell Tech</span></div>
    <article className="dl-ev">
      <div className={`dl-hero${on ? ' lit' : ''}`}>
        <span className="dl-tag ink dl-deal">Deal · {first.label}</span>
        <div className="dl-count"><b>{count}</b><small>in</small></div>
      </div>
      <div className="dl-body">
        <h1>{deal.title}</h1>
        <p className="dl-meta">{deal.when} · {deal.where}</p>
        <div className="dl-track" role="img" aria-label={`${count} in`}>
          <div className="dl-fill" style={{ width: `${Math.min(count, top) / top * 100}%` }} />
          {deal.steps.map(step => <span key={step.at} className={`dl-stop${count >= step.at ? ' hit' : ''}`} style={{ left: `${step.at / top * 100}%` }}>{step.at}</span>)}
        </div>
        <div className="dl-steps">{deal.steps.map((step, i) => <div key={step.at} className={`dl-step${i ? ' two' : ''}${count >= step.at ? ' hit' : ''}`}>
          <small>{step.label}</small><b>{step.offer}</b>{step.was && <s>{step.was}</s>}
          <span className={`dl-tag${count >= step.at ? ' green' : ''}`}>{count >= step.at ? "It's on" : `${step.at - count} to go`}</span>
        </div>)}</div>
        {!ready ? <p className="dl-note">This deal opens soon.</p>
          : place ? null
          : <PledgeForm slug={slug} label={on ? "I'm in · 2 drinks" : "I'm in"} note={on ? `Two drinks held for you. Pay ${deal.organizer} back after.` : `Free to say yes. You pay only if it reaches ${first.at}.`} />}
      </div>
    </article>
    {place && <section className="dl-ticket" aria-label="Your ticket">
      <div className="dl-face"><small>You're in · #{place}</small><b>{deal.title}</b>
        <p>{on ? `It's on. ${deal.organizer} will write to ${email} with how to pay him back.` : `${next ? next.at - count : 0} more and it's on. ${deal.organizer} will write to ${email}.`}</p></div>
      <form action={forgetAction.bind(null, slug)} className="dl-not"><span>{email}</span><button type="submit" className="dl-pill">Not you?</button></form>
    </section>}
  </main>;
}
