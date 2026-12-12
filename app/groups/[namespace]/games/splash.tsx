'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { GameIcon } from '@/components/campus/game-icons';
import type { Game } from '@/lib/games/store';

// The splash before each game (openspec club-games-nyt D3), NYT style: the game's mark, its name in large serif, one line,
// How to play and Play, then the date, the round and the club. The first time a person opens a game, How to play opens
// by itself. Play moves into the game on the same page, with no round trip.

export type SplashInfo = {
  game: Game; title: string; line: string; how: [string, string, string];
  date: string; round: number; club: string;
  /** Classmates who played today: animal faces only, and how many. */
  faces: string[]; played: number;
  /** Never played this game before: the sheet opens by itself. */
  first: boolean;
  /** Today's address, for Back. */
  back: string;
};

const HELP = <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.4M12 17h.01" /></svg>;
const BACK = <svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg>;

function HowToPlay({ info, close }: { info: SplashInfo; close: () => void }) {
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, [close]);
  return <div className="kg-sheet" onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div role="dialog" aria-modal="true" aria-label="How to play">
      <h2 className="kg-disp">How to play</h2>
      <ol>{info.how.map(line => <li key={line}>{line}</li>)}</ol>
      <button type="button" className="kg-btn" ref={el => el?.focus()} onClick={close}>Got it</button>
    </div>
  </div>;
}

export function Splash({ info, children }: { info: SplashInfo; children: ReactNode }) {
  const [playing, setPlaying] = useState(false), [sheet, setSheet] = useState(info.first);
  const close = () => setSheet(false);
  if (!playing) return <section className="kg-spl" aria-label={info.title}>
    <GameIcon game={info.game} className="kg-ic" />
    <h1 className="kg-disp">{info.title}</h1>
    <p>{info.line}</p>
    <div className="kg-bts">
      <button type="button" className="kg-btn kg-out" onClick={() => setSheet(true)}>How to play</button>
      <button type="button" className="kg-btn" onClick={() => setPlaying(true)}>Play</button>
    </div>
    {info.played > 0 && <>
      {/* eslint-disable-next-line @next/next/no-img-element -- animal icons from public/animals */}
      <div className="kg-faces" aria-hidden="true">{info.faces.map((src, i) => <img key={i} className="kg-face" src={src} alt="" />)}</div>
      <small>{info.played} {info.played === 1 ? 'classmate' : 'classmates'} played today</small>
    </>}
    <div className="kg-meta"><span>{info.date}</span><span>Round {info.round} · {info.club}</span></div>
    {sheet && <HowToPlay info={info} close={close} />}
  </section>;
  return <div className="kg-play">
    <div className="kg-top">
      <Link className="kg-ib" href={info.back} aria-label="Back to Today">{BACK}</Link>
      <span className="kg-ttl kg-disp">{info.title}</span>
      <button type="button" className="kg-ib" aria-label="How to play" onClick={() => setSheet(true)}>{HELP}</button>
    </div>
    {children}
    {sheet && <HowToPlay info={info} close={close} />}
  </div>;
}
