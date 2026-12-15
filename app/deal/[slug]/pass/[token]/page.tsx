import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { DEALS } from '@/lib/deal/pledge';
import { passOf } from '@/lib/deal/pass';
import { logged } from '@/lib/errors/logged';

// What a bartender's camera opens from someone's bar code (public/demo/mockups-bar-code.html, "Scanned at the bar"):
// a good code, the drink, who it is and when it is good for. No app and no sign-in. A code that is not good says so.

type Props = { params: Promise<{ slug: string; token: string }> };

export const metadata: Metadata = { title: 'Bar code · Loopd', robots: { index: false } };

const fmt = (iso: string, tz: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o }).format(new Date(iso));
const animal = (n: number) => `/animals/${String(n).padStart(2, '0')}.webp`;

export default async function PassPage({ params }: Props) {
  const { slug, token } = await params, deal = DEALS[slug];
  if (!deal?.pass) notFound();
  const pass = await passOf(db(), slug, token).catch(logged('deal/[slug]/pass/[token]: passOf', null));
  const venue = deal.where.split(',')[0];
  const end = deal.endsAt ?? new Date(Date.parse(deal.startsAt) + 3 * 3600e3).toISOString();
  const when = `${fmt(deal.startsAt, deal.tz, { weekday: 'short', month: 'short', day: 'numeric' })}, ${fmt(deal.startsAt, deal.tz, { hour: 'numeric', minute: '2-digit' })} – ${fmt(end, deal.tz, { hour: 'numeric', minute: '2-digit' })}`;

  if (!pass) return <main className="dl-full">
    <h1>Not a good code</h1>
    <p>This code isn’t on the list for {deal.title} at {venue}.</p>
  </main>;

  return <main className="dl-full">
    <span className="dl-ok" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5 10 17 19 7" /></svg></span>
    <h1>Good code</h1>
    {deal.perk && <span className="dl-what">{deal.perk}</span>}
    <div className="dl-card">
      <span className="dl-pass-who">
        {/* eslint-disable-next-line @next/next/no-img-element -- an icon from public/animals */}
        <img src={animal(pass.face)} alt="" />
        <span>{pass.name ?? 'Someone'}<small>Code #{pass.place} · {deal.title}</small></span>
      </span>
      <p><span>Where</span>{venue}</p>
      <p><span>Good for</span>{when}</p>
    </div>
  </main>;
}
