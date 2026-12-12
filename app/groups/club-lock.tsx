'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { JoinClub } from './join-club';
import '@/components/campus/foot.css';

export type LockedSection = { label: string; href: string; icon: ReactNode };

const Lock = () => <svg className="gs-lock" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="5.5" width="8" height="5.5" rx="1.4" /><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" /></svg>;

/**
 * An official club's sections for a classmate on its list who has not joined (public/demo/mockups-classmate-games-only.html,
 * B): shown with a lock, never hidden. A press opens the one ask card (InkAsk's look) with Join the club, in place of
 * going there. Escape or Not now closes it. Games stays open beside these.
 */
export function LockedSections({ sections, namespace, club }: { sections: LockedSection[]; namespace: string; club: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key);
  }, [open]);
  return <>
    {sections.map(each => <Link key={each.label} href={each.href} aria-label={`${each.label}, for members`} aria-expanded={open} data-locked
      onClick={event => { event.preventDefault(); setOpen(now => !now); }}>
      {each.icon}<b><Lock />{each.label}</b><span>Members only</span>
    </Link>)}
    {open && <div className="cs-ft-ask cs-ink-ask gs-lock-ask" role="dialog" aria-label={`Join ${club}`}>
      <span className="cs-ft-ask-tab">Members only</span>
      <h3>Join {club}</h3>
      <p>Its plans, members and dues are for people in the club. You’re on the class list, so it’s one press.</p>
      <div className="gs-lock-acts"><JoinClub namespace={namespace} /><button type="button" className="gs-lock-not" onClick={() => setOpen(false)}>Not now</button></div>
    </div>}
  </>;
}
