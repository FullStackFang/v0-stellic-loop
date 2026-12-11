'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CLUB_COOKIE } from '@/lib/clubs/cookie';
import './club.css';

// An official club in the bar and in its head (openspec official-club D5, D6; public/demo/mockups-official-club.html).

/** One club as the bar shows it. `picture` is the group's drawn picture, or null for the rings' colour. */
export type BarClubItem = { name: string; short: string; href: string; picture: string | null };
/** The person's clubs for the bar: the one opened last first, then the rest (`more`). */
export type BarClub = BarClubItem & { more: BarClubItem[] };

/** The check seal: a filled circle in the school colour with an ink check. */
export const Seal = () => <span className="cs-seal" aria-hidden="true"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.3l2.3 2.3 4.7-5" /></svg></span>;

/** "Official club", the dark pill under a club's name. */
export const OfficialPill = () => <span className="cs-official"><Seal />Official club</span>;

const Crest = ({ picture }: { picture: string | null }) => <span className="cs-crest" style={picture ? { backgroundImage: `url(${picture})` } : undefined} />;

/**
 * The club pill: the club's picture, its name and the seal, leading to its Games page. With two or more clubs it shows
 * the first with "+n" and opens a short list of all of them (closed on Escape and on a press anywhere else).
 * `phone` is the copy that sits beside the menu button on a phone, with the short name.
 */
export function ClubPill({ club, phone = false }: { club: BarClub; phone?: boolean }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => { if (!box.current?.contains(event.target as Node)) setOpen(false); }, key = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    addEventListener('pointerdown', away); addEventListener('keydown', key);
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', key); };
  }, [open]);
  const cls = `cs-club${phone ? ' cs-club-phone' : ' cs-club-wide'}`;
  const face = <><Crest picture={club.picture} /><span className="cs-club-name">{phone ? club.short : club.name}</span><Seal /></>;
  if (!club.more.length) return <Link className={cls} href={club.href} aria-label={`${club.name}, official club`}>{face}</Link>;
  const all = [club, ...club.more];
  return <div className={`${cls} cs-club-many`} ref={box}>
    <button type="button" aria-expanded={open} aria-label={`${club.name} and ${club.more.length} more ${club.more.length === 1 ? 'club' : 'clubs'}`} onClick={() => setOpen(now => !now)}>
      {face}<small>+{club.more.length}</small></button>
    {open && <div className="cs-club-list" role="dialog" aria-label="Your clubs">
      {all.map(each => <Link key={each.href} href={each.href} onClick={() => setOpen(false)}><Crest picture={each.picture} /><span>{each.name}</span><Seal /></Link>)}
    </div>}
  </div>;
}

/** Remembers the club being opened, so the bar shows it first next time. Drawn by the head of an official club. */
export function RememberClub({ namespace }: { namespace: string }) {
  useEffect(() => { document.cookie = `${CLUB_COOKIE}=${encodeURIComponent(namespace)}; path=/; max-age=31536000; samesite=lax`; }, [namespace]);
  return null;
}
