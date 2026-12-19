import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { DEALS } from '@/lib/deal/pledge';
import { findCampus } from '@/lib/campus/listings';
import { DEFAULT_CAMPUS } from '@/lib/campus/schools';
import { campusViewer, signInHref } from '@/lib/campus/session';
import { pactReady } from '@/lib/campus/pact';
import { pactCounts, ticksOf } from '@/lib/campus/pact-ticks';
import { siteBar } from '../../site-bar';
import { tickAction } from './actions';
import { logged } from '@/lib/errors/logged';
import './ticks.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Who came · Loopd', robots: { index: false } };

/** Who came (openspec im-in-if, design D12): everyone who answered on a deal, a tick each, and the invitation counts. */
export default async function TicksPage({ searchParams }: { searchParams: Promise<{ deal?: string }> }) {
  const viewer = await campusViewer();
  if (!viewer) redirect(signInHref('/c/admin/ticks'));
  if (!viewer.admin) notFound();
  const { deal: asked } = await searchParams, slug = asked && DEALS[asked] ? asked : 'granny-annies';
  const campus = viewer.campus ?? await findCampus(db(), DEFAULT_CAMPUS);
  if (!campus || !await pactReady(db()).catch(logged('c/admin/ticks: pactReady', false))) notFound();
  const [rows, counts] = await Promise.all([ticksOf(db(), slug), pactCounts(db(), slug)]);
  const { bar, foot } = await siteBar({ campus, viewer, back: '/c/admin/ticks' });
  const said = { in: 'I’m in', maybe: 'Maybe', cant: 'Can’t' } as const;
  return <div className="cs">{bar}<main className="tk">
    <header className="tk-head">
      <h1>{DEALS[slug].title} · who came</h1>
      <a className="cs-btn" href={`/c/admin/ticks/export?deal=${slug}`} download>Download the numbers</a>
    </header>
    <table className="tk-counts">
      <thead><tr><th>Invitation</th><th>Invited</th><th>Sent</th><th>Opened</th><th>Yes</th><th>Confirmed</th><th>Came</th></tr></thead>
      <tbody>{counts.map(c => <tr key={c.email}><th>{c.email === 'named' ? 'Named a sender' : 'Counted only'}</th><td>{c.invited}</td><td>{c.sent}</td><td>{c.opened}</td><td>{c.yes}</td><td>{c.confirmed}</td><td>{c.attended}</td></tr>)}</tbody>
    </table>
    <ul className="tk-list">{rows.map(r => <li key={r.email} className={r.showed === true ? 'came' : r.showed === false ? 'no' : ''}>
      <span><b>{r.name ?? r.email.split('@')[0]}</b><small>{r.email} · {r.going ? 'in' : r.answer ? said[r.answer] : 'answered'}</small></span>
      <form action={tickAction.bind(null, slug, r.email, true)}><button className={`cs-btn${r.showed === true ? ' go' : ''}`} aria-pressed={r.showed === true}>Came</button></form>
      <form action={tickAction.bind(null, slug, r.email, false)}><button className="cs-btn" aria-pressed={r.showed === false}>Didn’t</button></form>
    </li>)}</ul>
  </main>{foot}</div>;
}
