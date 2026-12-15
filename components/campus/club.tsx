'use client';

import { useEffect } from 'react';
import { CLUB_COOKIE } from '@/lib/clubs/cookie';
import './club.css';

// An official club in the Groups panel (components/campus/on-you.tsx) and in its head (openspec official-club D5, D6; public/demo/mockups-official-club.html).

/** One club as the Groups panel shows it. `picture` is the group's drawn picture, or null for the rings' colour. */
export type BarClubItem = { name: string; short: string; href: string; picture: string | null };
/** The person's clubs for the Groups panel: the one opened last first, then the rest (`more`). */
export type BarClub = BarClubItem & { more: BarClubItem[] };

/** The check seal: a filled circle in the school colour with an ink check. */
export const Seal = () => <span className="cs-seal" aria-hidden="true"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.3l2.3 2.3 4.7-5" /></svg></span>;

/** "Official club", the dark pill under a club's name. */
export const OfficialPill = () => <span className="cs-official"><Seal />Official club</span>;

/** Remembers the club being opened, so the Groups panel has it as the current group next time. Drawn by the head of an official club. */
export function RememberClub({ namespace }: { namespace: string }) {
  useEffect(() => { document.cookie = `${CLUB_COOKIE}=${encodeURIComponent(namespace)}; path=/; max-age=31536000; samesite=lax`; }, [namespace]);
  return null;
}
